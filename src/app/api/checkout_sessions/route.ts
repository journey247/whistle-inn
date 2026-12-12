import { NextResponse } from 'next/server';
import { getClientIp } from '@/lib/adminAuth';
import { rateLimit } from '@/lib/rateLimit';
import Stripe from 'stripe';
import { prisma } from '@/lib/prisma';
import { calculateQuote, QuoteError } from '@/lib/pricing-server';
import { publicOrigin, isSerializationFailure } from '@/lib/request-helpers';
import { notifyAdminOfBooking, NotificationType } from '@/lib/notifications';
import { getBookableRoomBySlug } from '@/lib/property';
import { conflictingBookingWhere, conflictingExternalWhere } from '@/lib/availability';
import { refreshFeedsNow } from '@/lib/ical-sync';
import { reportFailure } from '@/lib/alerts';
import { getCheckoutSettings } from '@/lib/checkout-settings';
import { PROPERTY_DEFAULTS } from '@/config/property';
import { getProperty } from '@/lib/property';
import { getStripe, getChargeAccountId, onAccount, adFeePercent, feeParams } from '@/lib/stripe';
import { attributionFromCookieHeader, adFeeFor } from '@/lib/attribution';
import { cardOnFileParams, CARD_ON_FILE_NOTICE } from '@/lib/damage-charge';
import { checkRulesAgreement } from '@/lib/house-rules';
import { CHECKOUT_HOLD_MS, checkoutPageExpiresAt } from '@/lib/checkout-hold';
import { releaseOwnHold, rememberHold } from '@/lib/own-checkout-hold';
import { isMissingTermsUrlError, termsConsentParams } from '@/lib/checkout-terms';
import { formatStayDate, parseStayDate, toStayDayUTC } from '@/lib/stay-dates';

export const dynamic = 'force-dynamic';

const stripe = getStripe();

const MINIMUM_NIGHTS = PROPERTY_DEFAULTS.pricingDefaults.minimumNights;

/**
 * Release a pending booking that never made it to Stripe.
 *
 * The pending booking is created before the Checkout Session so the dates are
 * held atomically against concurrent requests. If session creation then fails,
 * those dates would stay blocked for the full 30-minute expiry window for a
 * booking that can never be paid — so cancel it immediately.
 *
 * No coupon adjustment is needed: usedCount is only incremented by the webhook
 * on successful payment, which by definition never happened here.
 *
 * Best-effort: never throws, since the caller is already handling an error.
 */
async function releaseBooking(bookingId: string) {
    try {
        await prisma.booking.update({
            where: { id: bookingId },
            data: { status: 'cancelled', expiresAt: null },
        });
    } catch (releaseErr) {
        console.error(`Failed to release pending booking ${bookingId}:`, releaseErr);
    }
}

// Each successful checkout creates a pending booking that holds those dates
// for 30 minutes, so an unthrottled endpoint lets anyone take the calendar
// offline by scripting requests. 5 per 10 minutes is well above what a real
// guest needs.
const CHECKOUT_LIMIT = 5;
const CHECKOUT_WINDOW_MS = 10 * 60 * 1000;

export async function POST(request: Request) {
    try {
        const ip = getClientIp(request);
        if (!(await rateLimit(`checkout:${ip}`, CHECKOUT_LIMIT, CHECKOUT_WINDOW_MS))) {
            return NextResponse.json(
                { error: 'Too many booking attempts. Please wait a few minutes and try again.' },
                { status: 429 }
            );
        }

        const body = await request.json();
        const { startDate, endDate, guestCount: rawGuestCount, guestName, guestEmail, roomSlug } = body;

        if (!startDate || !endDate) {
            return NextResponse.json({ error: 'Missing dates' }, { status: 400 });
        }

        // Resolve the room first: a single-room booking has its own capacity,
        // its own minimum stay and its own nightly price, so most of the
        // validation below depends on which of the two products this is.
        if (roomSlug !== undefined && roomSlug !== null && roomSlug !== '') {
            if (typeof roomSlug !== 'string' || !(await getBookableRoomBySlug(roomSlug))) {
                return NextResponse.json({ error: 'Unknown room' }, { status: 400 });
            }
        }
        const requestedRoomSlug: string | null = roomSlug || null;

        // Validate and sanitize guestCount against the same limit the booking
        // modal enforces (see /api/settings/public): the property's capacity.
        const property = await getProperty();
        const maxGuests = property.maxGuests;

        const guestCount = parseInt(String(rawGuestCount ?? 1), 10);
        if (isNaN(guestCount) || guestCount < 1 || guestCount > maxGuests) {
            return NextResponse.json({ error: `Guest count must be between 1 and ${maxGuests}` }, { status: 400 });
        }

        // Validate guest info
        if (!guestName || typeof guestName !== 'string' || guestName.trim().length < 2) {
            return NextResponse.json({ error: 'Valid guest name is required' }, { status: 400 });
        }
        if (!guestEmail || typeof guestEmail !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
            return NextResponse.json({ error: 'Valid guest email is required' }, { status: 400 });
        }

        // The guest must agree to the house rules (damage charges rely on them).
        const rules = checkRulesAgreement(property.houseRules, body.agreedToHouseRules);
        if (!rules.ok) {
            return NextResponse.json({ error: rules.error }, { status: 400 });
        }

        // Calendar days → midnight UTC, whatever zone the browser is in.
        const start = parseStayDate(startDate);
        const end = parseStayDate(endDate);

        if (!start || !end) {
            return NextResponse.json({ error: 'Invalid date format' }, { status: 400 });
        }

        // Use server-side quote calculation for security. The quote also
        // reports the constraints for this product — a single room has a
        // shorter minimum stay and a smaller capacity than the whole house.
        let quote;
        try {
            quote = await calculateQuote(start, end, {
                couponCode: body.couponCode,
                roomSlug: requestedRoomSlug,
                poolHeatDays: body.poolHeatDays,
            });
        } catch (quoteErr) {
            if (quoteErr instanceof QuoteError) {
                return NextResponse.json({ error: quoteErr.message }, { status: 400 });
            }
            throw quoteErr;
        }

        const { nights, accommodationTotal, cleaningFee, poolHeatDays, poolHeatFee, total, discountAmount, couponId, tax } = quote;

        // Where the guest came from — set by AttributionCapture on an ad click.
        const attribution = attributionFromCookieHeader(request.headers.get('cookie'));
        const minimumNights = quote.constraints.minimumNights || MINIMUM_NIGHTS;

        // A room booking must have a Room row: without one there is no id to
        // attach, and the booking would be stored as a whole-property buyout —
        // silently taking the entire house off the calendar at one room's price.
        if (requestedRoomSlug && !quote.roomId) {
            console.error(`No Room row for slug "${requestedRoomSlug}" — refusing single-room checkout`);
            return NextResponse.json(
                { error: 'That room cannot be booked online yet. Please contact us to reserve it.' },
                { status: 503 }
            );
        }

        // Room capacity is per room and overrides the property-wide cap.
        if (quote.constraints.maxGuests > 0 && guestCount > quote.constraints.maxGuests) {
            return NextResponse.json(
                { error: `${quote.roomName ?? "That room"} sleeps up to ${quote.constraints.maxGuests} guests` },
                { status: 400 }
            );
        }

        if (nights < minimumNights) {
            return NextResponse.json({ error: `Minimum ${minimumNights} night stay required` }, { status: 400 });
        }

        if (nights < 1) {
            return NextResponse.json({ error: 'Invalid duration' }, { status: 400 });
        }

        // While online checkout is paused the guest's details are still taken,
        // as a request the owner approves from the admin panel. Approval runs
        // the conflict check again and only then holds the dates.
        const checkoutSettings = await getCheckoutSettings();
        const isRequestOnly = !checkoutSettings.onlineCheckoutEnabled;

        // Pull Airbnb's calendar fresh before selling dates, so a booking made
        // there minutes ago is caught below (the regular sync can be stale).
        if (!isRequestOnly) await refreshFeedsNow();

        // A guest trying again after leaving Stripe's page must not be blocked
        // by the hold from their own first try.
        await releaseOwnHold(request);

        // --- Atomic conflict check + booking creation ---
        // Use a serializable transaction so the read + write cannot be interleaved
        // with another concurrent checkout request for the same dates.
        const booking = await prisma.$transaction(async (tx) => {
            // Check for conflicting internal bookings, scoped to this room.
            // A buyout collides with everything; a room collides with itself
            // and with any buyout. Expired pending bookings no longer hold
            // their dates and are excluded either way.
            const now = new Date();
            const conflictingBookings = await tx.booking.findMany({
                where: conflictingBookingWhere(start, end, quote.roomId, now),
            });

            // Check for conflicting external (Airbnb/VRBO) bookings. Those
            // channels list the whole house, so they block a single room too.
            const conflictingExternal = await tx.externalBooking.findMany({
                where: conflictingExternalWhere(start, end),
            });

            if (conflictingBookings.length > 0 || conflictingExternal.length > 0) {
                throw Object.assign(new Error('These dates are already booked'), { code: 'CONFLICT' });
            }

            // Create the pending booking atomically with the conflict check.
            // expiresAt: CHECKOUT_HOLD_MS — outlasts Stripe's payment page
            // (see lib/checkout-hold). After it, the dates are free again.
            // A request holds nothing (no expiry, not pending) until approved.
            const newBooking = await tx.booking.create({
                data: {
                    startDate: start,
                    endDate: end,
                    guestName: guestName.trim(),
                    email: guestEmail.trim().toLowerCase(),
                    guestCount,
                    roomId: quote.roomId,
                    totalPrice: total,
                    discount: discountAmount,
                    poolHeatDays,
                    poolHeatFee,
                    cleaningFee,
                    taxableAmount: tax.taxableAmount,
                    occupancyTax: tax.totAmount,
                    occupancyTaxRate: tax.totRate,
                    assessmentTax: tax.assessmentAmount,
                    assessmentRate: tax.assessmentRate,
                    taxExempt: tax.exempt,
                    source: attribution.source,
                    utmSource: attribution.utmSource,
                    utmMedium: attribution.utmMedium,
                    utmCampaign: attribution.utmCampaign,
                    couponId: couponId || undefined,
                    houseRulesAcceptedAt: rules.acceptedText ? now : null,
                    houseRulesText: rules.acceptedText,
                    status: isRequestOnly ? 'requested' : 'pending',
                    expiresAt: isRequestOnly ? null : new Date(now.getTime() + CHECKOUT_HOLD_MS),
                }
            });

            // NOTE: coupon usedCount is deliberately NOT incremented here.
            // It is incremented in the Stripe webhook once payment actually
            // succeeds. Counting it at checkout creation meant abandoned
            // checkouts permanently burned uses off a limited promo.

            return newBooking;
        }, {
            // Serializable isolation prevents phantom reads / race conditions
            isolationLevel: 'Serializable',
        });

        if (isRequestOnly) {
            try {
                await notifyAdminOfBooking(NotificationType.BOOKING_REQUESTED, booking);
            } catch (notificationError) {
                console.error(`Failed to send booking request notification for booking ${booking.id}:`, notificationError);
            }
            return NextResponse.json({
                requested: true,
                bookingId: booking.id,
                contactName: checkoutSettings.contactName,
                contactPhone: checkoutSettings.contactPhone,
            });
        }

        // Send admin notification for new booking (outside transaction — non-critical)
        try {
            await notifyAdminOfBooking(NotificationType.BOOKING_CREATED, booking);
        } catch (notificationError) {
            console.error(`Failed to send new booking notification for booking ${booking.id}:`, notificationError);
            // Continue — don't fail checkout because notification failed
        }

        // Create Stripe Checkout Session
        let session: any;
        const isProduction = process.env.NODE_ENV === 'production';

        // stripe is null when the key is missing/placeholder/corrupted.
        // In development we fall back to a mock session so the flow can be
        // exercised without keys. In production that fallback would mark a
        // booking as paid without any payment, so we refuse instead.
        if (!stripe && isProduction) {
            await releaseBooking(booking.id);
            await reportFailure('Checkout', new Error('STRIPE_SECRET_KEY missing or invalid in production — guests cannot pay'));
            return NextResponse.json(
                { error: 'Payments are temporarily unavailable. Please contact us to complete your booking.' },
                { status: 503 }
            );
        }

        const isMock = !stripe;

        // The owner's connected account, when one is ready to take charges.
        // Recorded on the booking so refunds go to the same account later.
        const chargeAccountId = isMock ? null : await getChargeAccountId();
        const platformFee = chargeAccountId ? adFeeFor(attribution.source, quote.subtotal, adFeePercent()) : 0;

        // Where Stripe sends the guest back: never the caller-chosen Origin header.
        const origin = publicOrigin(request);

        if (isMock) {
            console.log('Using mock Stripe session');
            session = {
                id: 'cs_test_mock_' + Date.now(),
                url: `${origin}/success?session_id=cs_test_mock_${Date.now()}&booking_id=${booking.id}`
            };
        } else {
            try {
                // Calculate line items handling discounts
                const finalAccommodationPrice = Math.max(0, accommodationTotal - discountAmount);
                const accommodationDescription = discountAmount > 0
                    ? `${nights} nights stay (Discount applied: -$${discountAmount})`
                    : `${nights} nights stay`;

                const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
                    {
                        price_data: {
                            currency: 'usd',
                            product_data: {
                                name: quote.roomName
                                    ? `${property.name} — ${quote.roomName}`
                                    : `${property.name} — Whole House`,
                                description: accommodationDescription,
                            },
                            unit_amount: Math.round(finalAccommodationPrice * 100),
                        },
                        quantity: 1,
                    },
                ];

                if (cleaningFee > 0) {
                    lineItems.push({
                        price_data: {
                            currency: 'usd',
                            product_data: { name: 'Cleaning Fee' },
                            unit_amount: Math.round(cleaningFee * 100),
                        },
                        quantity: 1,
                    });
                }

                if (poolHeatFee > 0) {
                    lineItems.push({
                        price_data: {
                            currency: 'usd',
                            product_data: {
                                name: 'Pool Heating (to 100°F)',
                                description: `${poolHeatDays} day${poolHeatDays !== 1 ? 's' : ''}`,
                            },
                            unit_amount: Math.round(poolHeatFee * 100),
                        },
                        quantity: 1,
                    });
                }

                // Occupancy tax goes on its own lines so the receipt shows
                // exactly what is remitted to the county, separate from rent.
                if (tax.totAmount > 0) {
                    lineItems.push({
                        price_data: {
                            currency: 'usd',
                            product_data: { name: `Transient Occupancy Tax (${tax.totRate}%)` },
                            unit_amount: Math.round(tax.totAmount * 100),
                        },
                        quantity: 1,
                    });
                }
                if (tax.assessmentAmount > 0) {
                    lineItems.push({
                        price_data: {
                            currency: 'usd',
                            product_data: { name: `${tax.assessmentLabel} (${tax.assessmentRate}%)` },
                            unit_amount: Math.round(tax.assessmentAmount * 100),
                        },
                        quantity: 1,
                    });
                }

                const checkInDate  = formatStayDate(start);
                const checkOutDate = formatStayDate(end);

                const terms = termsConsentParams(origin);
                const sessionParams: Stripe.Checkout.SessionCreateParams = {
                    allowed_payment_method_types: ['card'],
                    consent_collection: terms.consent_collection,
                    // Saves the card so the owner can charge it for damage later.
                    ...cardOnFileParams(feeParams(chargeAccountId, platformFee)),
                    line_items: lineItems,
                    mode: 'payment',
                    // Close Stripe's page before our hold ends (Stripe's default is 24 hours).
                    expires_at: checkoutPageExpiresAt(new Date()),
                    customer_email: guestEmail.trim().toLowerCase(),
                    success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}&booking_id=${booking.id}`,
                    cancel_url: `${origin}/?canceled=true`,
                    phone_number_collection: { enabled: true },
                    custom_text: {
                        submit: { message: `Check-in: ${checkInDate} · Check-out: ${checkOutDate} · ${nights} night${nights !== 1 ? 's' : ''}. ${CARD_ON_FILE_NOTICE}` },
                        terms_of_service_acceptance: terms.terms_of_service_acceptance,
                    },
                    metadata: {
                        bookingId: booking.id,
                        guestCount: String(guestCount),
                        couponId: couponId || '',
                        roomSlug: quote.roomSlug || '',
                        roomName: quote.roomName || 'Whole property',
                        checkIn: toStayDayUTC(start),
                        checkOut: toStayDayUTC(end),
                        nights: String(nights),
                        poolHeatDays: String(poolHeatDays),
                    },
                };
                try {
                    session = await stripe.checkout.sessions.create(sessionParams, onAccount(chargeAccountId));
                } catch (termsErr) {
                    // No Terms of service URL in the Stripe Dashboard yet: take
                    // the payment without the checkbox rather than lose the guest.
                    if (!isMissingTermsUrlError(termsErr)) throw termsErr;
                    console.error('[Stripe] Terms checkbox refused (set Terms of service URL in Dashboard → Settings → Public details); continuing without it');
                    const { consent_collection: _c, ...withoutTerms } = sessionParams;
                    session = await stripe.checkout.sessions.create({
                        ...withoutTerms,
                        custom_text: { submit: sessionParams.custom_text!.submit },
                    }, onAccount(chargeAccountId));
                }
            } catch (err: any) {
                const isAuthFailure = err.statusCode === 401 || err.type === 'StripeAuthenticationError';

                // Mock fallback on auth failure is a DEV convenience only. In
                // production it would hand the guest a fake success URL, so we
                // release the held dates and surface a real error instead.
                if (isAuthFailure && !isProduction) {
                    console.warn('[Stripe] Auth failed - Using Mock Session Fallback (dev only)');
                    session = {
                        id: 'cs_test_mock_' + Date.now(),
                        url: `${origin}/success?session_id=cs_test_mock_${Date.now()}&booking_id=${booking.id}`
                    };
                } else {
                    if (isAuthFailure) {
                        console.error('CRITICAL: Stripe rejected the API key in production — refusing checkout');
                    }
                    await releaseBooking(booking.id);
                    throw err;
                }
            }
        }

        // Update booking with the session ID
        await prisma.booking.update({
            where: { id: booking.id },
            data: { stripeSessionId: session.id, stripeAccountId: chargeAccountId, platformFee }
        });

        const response = NextResponse.json({
            sessionId: session.id,
            bookingId: booking.id,
            url: session.url
        });
        rememberHold(response, session.id);
        return response;
    } catch (err: any) {
        if (err.code === 'CONFLICT') {
            return NextResponse.json({ error: 'These dates are already booked' }, { status: 409 });
        }
        // Two guests booking the same dates at the same moment: Postgres
        // aborts one serializable transaction. To that guest it is the same
        // as the dates being taken, not a server failure.
        if (isSerializationFailure(err)) {
            return NextResponse.json({ error: 'Those dates were just booked by someone else. Please choose different dates.' }, { status: 409 });
        }
        // A guest who could not pay is a lost booking: tell us, not just the logs.
        await reportFailure('Checkout', err);
        return NextResponse.json({ error: 'Something went wrong starting your booking. Please try again, or call us to book.' }, { status: 500 });
    }
}
