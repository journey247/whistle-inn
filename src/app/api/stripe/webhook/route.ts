import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { randomBytes } from 'crypto';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/email';
import { freeNightsEmailHtml } from '@/lib/free-nights';
import { poolHeatSummary } from '@/lib/add-ons';
import { notifyAdminOfPayment, NotificationType } from '@/lib/notifications';
import { SITE_URL } from '@/config/property';
import { getProperty } from '@/lib/property';
import { getStripe, getConnectState, saveChargesEnabled, onAccount } from '@/lib/stripe';
import { CARD_ON_FILE_NOTICE } from '@/lib/damage-charge';
import { policyEmailBlock } from '@/lib/cancellationPolicy';
import { reportFailure, alertOnce, escapeHtml } from '@/lib/alerts';
import { formatStayDate } from '@/lib/stay-dates';
import { conflictingBookingWhere, conflictingExternalWhere } from '@/lib/availability';
import { holdHadLapsed, lapsedRefundIdempotencyKey } from '@/lib/checkout-hold';
import { refreshFeedsNow } from '@/lib/ical-sync';
import type { Booking } from '@/generated/prisma/client';

/** Generate a cryptographically secure, URL-safe cancellation token */
function generateCancellationToken(): string {
    return randomBytes(32).toString('hex'); // 64 hex chars — effectively unguessable
}

export const dynamic = 'force-dynamic';

const stripe = getStripe();

/**
 * Check if a booking_confirmation email has already been sent for this booking.
 * Uses the EmailLog table as a deduplication record.
 */
async function hasConfirmationBeenSent(bookingId: string): Promise<boolean> {
    const existing = await prisma.emailLog.findFirst({
        where: {
            bookingId,
            template: 'booking_confirmation',
        },
    });
    return !!existing;
}

/**
 * Refund a guest whose payment landed after their hold lapsed and whose dates
 * were taken in the meantime, and tell the guest and the owner.
 *
 * Throws if Stripe cannot refund, so the webhook answers 500 and Stripe
 * redelivers; the idempotency key keeps that to one refund.
 */
type RefundReason = 'hold_lapsed' | 'channel_booking';

const REFUND_WORDING: Record<RefundReason, { owner: string; note: string; guest: string; metadata: string }> = {
    hold_lapsed: {
        owner: 'after their checkout hold expired. Those dates had already been booked',
        note: 'Paid after the checkout hold expired; the dates had been booked by someone else.',
        guest: 'arrived after your booking hold expired, and those dates were reserved by another guest in the meantime.',
        metadata: 'paid_after_hold_lapsed',
    },
    channel_booking: {
        owner: 'while the same dates were being booked on Airbnb/VRBO. The channel booking arrived first',
        note: 'Paid while the dates were booked on another channel (found by the fresh calendar check at payment).',
        guest: 'arrived just after those dates were reserved by another guest through a different booking site.',
        metadata: 'dates_taken_on_channel',
    },
};

async function refundLateCheckout(
    stripeClient: Stripe,
    booking: Booking,
    session: Stripe.Checkout.Session,
    paymentIntentId: string | undefined,
    account: string | null,
    reason: RefundReason = 'hold_lapsed',
) {
    const words = REFUND_WORDING[reason];
    const guestEmail = session.customer_details?.email || booking.email;
    const guestName = session.customer_details?.name || booking.guestName;
    const dates = `${formatStayDate(booking.startDate, 'full')} to ${formatStayDate(booking.endDate, 'full')}`;

    if (!paymentIntentId) {
        await alertOnce({
            key: `late-payment-no-intent:${booking.id}`,
            type: 'booking_conflict',
            title: 'A late payment needs a manual refund',
            message: `${guestName} (${guestEmail}) paid for ${dates} after the booking hold expired, and those dates were already taken. ` +
                `The payment could not be refunded automatically (Stripe session ${session.id}). Refund it from the Stripe dashboard.`,
            audience: ['owner', 'ops'],
        });
        return;
    }

    await stripeClient.refunds.create({
        payment_intent: paymentIntentId,
        ...(booking.platformFee > 0 && { refund_application_fee: true }),
        metadata: { bookingId: booking.id, reason: words.metadata },
    }, { ...(onAccount(account) ?? {}), idempotencyKey: lapsedRefundIdempotencyKey(booking.id) });

    await prisma.booking.update({
        where: { id: booking.id },
        data: {
            status: 'cancelled',
            expiresAt: null,
            stripePaymentIntentId: paymentIntentId,
            notes: [booking.notes, `${words.note} Refunded in full automatically on ${new Date().toISOString().slice(0, 10)}.`]
                .filter(Boolean).join('\n'),
        },
    });

    await alertOnce({
        key: `late-payment-refunded:${booking.id}`,
        type: 'booking_conflict',
        title: 'A payment was refunded: the dates were already taken',
        message: `${guestName} (${guestEmail}) paid for ${dates} ${words.owner}, ` +
            `so the payment was refunded in full and no booking was made. You may want to reach out and offer other dates.`,
        audience: ['owner'],
    });

    try {
        const property = await getProperty();
        await sendEmail({
            to: guestEmail,
            subject: `Your ${property.name} payment has been refunded`,
            body: `
                <p>Hi ${escapeHtml(guestName)},</p>
                <p>We're sorry — your payment for <strong>${escapeHtml(dates)}</strong> ${words.guest}</p>
                <p>We have refunded the full amount. It should appear on your statement within 5–10 business days.</p>
                <p>We'd love to host you on other dates: <a href="${SITE_URL}">${SITE_URL}</a></p>
                <p>${escapeHtml(property.hostName)} &amp; the ${escapeHtml(property.name)} team</p>`,
            bookingId: booking.id,
        });
    } catch (emailErr) {
        console.error(`Failed to send late-payment refund email for booking ${booking.id}:`, emailErr);
    }
}

export async function POST(request: Request) {
    if (!stripe) {
        console.error('Stripe not initialized - check STRIPE_SECRET_KEY');
        return NextResponse.json({ error: 'Payment service unavailable' }, { status: 503 });
    }

    try {
        // Read raw body for signature verification
        const buf = Buffer.from(await request.arrayBuffer());
        const sig = request.headers.get('stripe-signature');
        // Two endpoints can point here: the platform's own events, and the
        // Connect endpoint for events on owners' connected accounts. Each has
        // its own signing secret.
        const secrets = [process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_CONNECT_WEBHOOK_SECRET]
            .map(s => s?.trim())
            .filter((s): s is string => !!s && !s.toLowerCase().includes('placeholder') && !s.toLowerCase().includes('waiting'));

        if (!sig) {
            console.error('Missing Stripe signature');
            return new Response('Missing signature', { status: 400 });
        }

        if (secrets.length === 0) {
            console.error('Webhook secret not configured');
            return new Response('Webhook secret not configured', { status: 500 });
        }

        let event: Stripe.Event | null = null;
        let lastError = '';
        for (const secret of secrets) {
            try {
                event = stripe!.webhooks.constructEvent(buf, sig, secret);
                break;
            } catch (err: any) {
                lastError = err.message;
            }
        }
        if (!event) {
            console.error('⚠️  Webhook signature verification failed:', lastError);
            return new Response(`Webhook signature verification failed: ${lastError}`, { status: 400 });
        }

        // A platform's Connect endpoint receives events for every connected
        // account, including other owners' sites. Only act on this site's.
        if (event.account) {
            const { accountId } = await getConnectState();
            if (event.account !== accountId) {
                return NextResponse.json({ received: true, ignored: 'other account' });
            }
        }

        // Handle the event types
        switch (event.type) {
            case 'checkout.session.completed': {
                const session = event.data.object as Stripe.Checkout.Session;
                const bookingId = session.metadata?.bookingId as string | undefined;

                if (!bookingId) {
                    console.warn('Checkout session completed without booking ID');
                    break;
                }

                try {
                    // Validate booking exists and is in correct state
                    const existingBooking = await prisma.booking.findUnique({
                        where: { id: bookingId },
                        // The room is named in the confirmation email: a guest
                        // who booked one bedroom should not be told the house is theirs.
                        include: { room: { select: { name: true } } },
                    });

                    if (!existingBooking) {
                        console.error(`Booking ${bookingId} not found for session ${session.id}`);
                        break;
                    }

                    // The payment must have been taken on the account the
                    // booking was sent to, or a refund later would fail.
                    if ((event.account ?? null) !== (existingBooking.stripeAccountId ?? null)) {
                        console.error(`Session ${session.id} completed on ${event.account ?? 'the platform'}, but booking ${bookingId} expects ${existingBooking.stripeAccountId ?? 'the platform'} — ignoring`);
                        break;
                    }

                    const paymentIntentId = typeof session.payment_intent === 'string'
                        ? session.payment_intent
                        : (session.payment_intent as Stripe.PaymentIntent | null)?.id;

                    // The card saved for damage charges (see lib/damage-charge).
                    // A booking without it is still paid; if Stripe can't be
                    // read now, the event is answered 500 once everything else
                    // is done, and the redelivery fills the card in below.
                    const stripeCustomerId = typeof session.customer === 'string'
                        ? session.customer
                        : session.customer?.id ?? null;
                    const readSavedCard = async (): Promise<string | null> => {
                        if (!paymentIntentId || !stripeCustomerId) return null;
                        const pi = await stripe!.paymentIntents.retrieve(paymentIntentId, undefined, onAccount(event.account));
                        return typeof pi.payment_method === 'string' ? pi.payment_method : pi.payment_method?.id ?? null;
                    };

                    if (existingBooking.status === 'paid') {
                        if (stripeCustomerId && !existingBooking.stripePaymentMethodId) {
                            // Redelivery after the card couldn't be read: throws
                            // again (500, another redelivery) if Stripe is still down.
                            const pm = await readSavedCard();
                            await prisma.booking.update({
                                where: { id: bookingId },
                                data: { stripeCustomerId, stripePaymentMethodId: pm },
                            });
                            console.log(`Booking ${bookingId}: saved card filled in on redelivery`);
                        } else {
                            console.log(`Booking ${bookingId} already marked as paid`);
                        }
                        break;
                    }

                    if (session.payment_status !== 'paid') {
                        // Card-only checkout is paid on completion; anything
                        // else must not be confirmed as a paid booking.
                        console.warn(`Session ${session.id} completed with payment_status=${session.payment_status} — not confirming booking ${bookingId}`);
                        break;
                    }

                    // Already refunded by the lapsed-hold branch below (a redelivery).
                    if (existingBooking.status === 'cancelled' && paymentIntentId
                        && existingBooking.stripePaymentIntentId === paymentIntentId) {
                        console.log(`Booking ${bookingId}: late payment already refunded`);
                        break;
                    }

                    // A fresh look at Airbnb/VRBO before confirming: a channel
                    // booking made while this guest was on the payment page
                    // would otherwise only surface at the next sync, as a
                    // double booking. Refund now instead.
                    await refreshFeedsNow();
                    const channelClash = await prisma.externalBooking.findFirst({
                        where: conflictingExternalWhere(existingBooking.startDate, existingBooking.endDate),
                        select: { id: true },
                    });
                    if (channelClash) {
                        await refundLateCheckout(stripe!, existingBooking, session, paymentIntentId, event.account ?? null, 'channel_booking');
                        break;
                    }

                    // Paid after the hold lapsed: the dates may have been sold
                    // since. Re-hold them only if still free, in one serializable
                    // transaction so a concurrent checkout cannot slip between
                    // the check and the hold.
                    const paidAt = new Date(event.created * 1000);
                    if (holdHadLapsed(existingBooking, paidAt)) {
                        const now = new Date();
                        const stillFree = await prisma.$transaction(async (tx) => {
                            const clash = await tx.booking.findFirst({
                                where: {
                                    AND: [
                                        conflictingBookingWhere(existingBooking.startDate, existingBooking.endDate, existingBooking.roomId, now),
                                        { id: { not: bookingId } },
                                    ],
                                },
                                select: { id: true },
                            });
                            const external = await tx.externalBooking.findFirst({
                                where: conflictingExternalWhere(existingBooking.startDate, existingBooking.endDate),
                                select: { id: true },
                            });
                            if (clash || external) return false;
                            await tx.booking.update({
                                where: { id: bookingId },
                                data: { status: 'pending', expiresAt: new Date(now.getTime() + 10 * 60 * 1000) },
                            });
                            return true;
                        }, { isolationLevel: 'Serializable' });

                        if (!stillFree) {
                            await refundLateCheckout(stripe!, existingBooking, session, paymentIntentId, event.account ?? null);
                            break;
                        }
                        console.log(`Booking ${bookingId}: paid after its hold lapsed, dates still free — confirming`);
                    }

                    // Generate a secure cancellation token (one-time, stored on booking)
                    const cancellationToken = generateCancellationToken();

                    let stripePaymentMethodId: string | null = null;
                    let cardReadError: unknown = null;
                    try {
                        stripePaymentMethodId = await readSavedCard();
                    } catch (pmErr) {
                        cardReadError = pmErr;
                        console.error(`Could not read the saved card for booking ${bookingId}:`, pmErr);
                    }

                    // Update booking as paid, capturing all guest details from Stripe
                    // Clear expiresAt — paid bookings hold dates permanently
                    const updatedBooking = await prisma.booking.update({
                        where: { id: bookingId },
                        data: {
                            status: 'paid',
                            expiresAt: null,
                            cancellationToken,
                            guestName: session.customer_details?.name || existingBooking.guestName,
                            email: session.customer_details?.email || existingBooking.email,
                            stripePaymentIntentId: paymentIntentId,
                            stripeCustomerId,
                            stripePaymentMethodId,
                        },
                    });

                    // Count the coupon use now that payment has actually landed.
                    // Guarded by the `status === 'paid'` early-return above, so a
                    // redelivered webhook won't double-count.
                    if (existingBooking.couponId) {
                        try {
                            await prisma.coupon.update({
                                where: { id: existingBooking.couponId },
                                data: { usedCount: { increment: 1 } },
                            });
                        } catch (couponError) {
                            console.error(`Failed to increment coupon ${existingBooking.couponId} for booking ${bookingId}:`, couponError);
                            // Continue — the booking is paid; a miscount is recoverable
                        }
                    }

                    // Send admin notification for successful payment
                    try {
                        const paymentAmount = session.amount_total ? session.amount_total / 100 : updatedBooking.totalPrice;
                        await notifyAdminOfPayment(NotificationType.PAYMENT_SUCCESS, updatedBooking, paymentAmount);
                    } catch (notificationError) {
                        console.error(`Failed to send payment success notification for booking ${bookingId}:`, notificationError);
                        // Continue - don't fail webhook because notification failed
                    }

                    // Send confirmation email — deduplicated via EmailLog
                    const recipientEmail = session.customer_details?.email || existingBooking.email;
                    const alreadySent = await hasConfirmationBeenSent(bookingId);

                    if (alreadySent) {
                        console.log(`Confirmation email already sent for booking ${bookingId} — skipping duplicate`);
                    } else {
                        try {
                            const property = await getProperty();
                            const baseUrl = SITE_URL;
                            const cancelUrl = `${baseUrl}/cancel/${cancellationToken}`;
                            const guestName = session.customer_details?.name || existingBooking.guestName;
                            const checkIn = formatStayDate(existingBooking.startDate, 'full');
                            const checkOut = formatStayDate(existingBooking.endDate, 'full');
                            const amount = (session.amount_total ? session.amount_total / 100 : existingBooking.totalPrice).toFixed(2);
                            const accommodation = existingBooking.room
                                ? existingBooking.room.name
                                : 'The whole house';
                            const poolHeating = poolHeatSummary(existingBooking.poolHeatDays, existingBooking.poolHeatFee);

                            await sendEmail({
                                to: recipientEmail,
                                templateName: 'booking_confirmation',
                                variables: {
                                    guestName,
                                    bookingId,
                                    startDate: checkIn,
                                    endDate: checkOut,
                                    amount,
                                    accommodation,
                                    poolHeating,
                                    cancelUrl,
                                },
                                bookingId,
                                fallbackSubject: `Your ${property.name} booking is confirmed! 🎉`,
                                appendHtml: freeNightsEmailHtml(existingBooking) + policyEmailBlock(property.cancellation, { day: existingBooking.startDate, time: property.checkinTime }, property.siteUrl),
                                fallbackHtml: `
                                    <p>Hi ${escapeHtml(guestName)},</p>
                                    <p>Your stay at <strong>${escapeHtml(property.name)}</strong> is confirmed!</p>
                                    <ul>
                                      <li><strong>Your booking:</strong> ${escapeHtml(accommodation)}</li>
                                      <li><strong>Check-in:</strong> ${checkIn}</li>
                                      <li><strong>Check-out:</strong> ${checkOut}</li>
                                      ${poolHeating ? `<li><strong>Add-on:</strong> ${escapeHtml(poolHeating)}</li>` : ''}
                                      <li><strong>Total paid:</strong> $${amount}</li>
                                      <li><strong>Booking ID:</strong> ${bookingId}</li>
                                    </ul>
                                    <p>We look forward to hosting you. If you need to cancel, you can do so here:<br>
                                    <a href="${cancelUrl}">${cancelUrl}</a></p>
                                    <p><em>${CARD_ON_FILE_NOTICE}</em> <a href="${escapeHtml(`${property.siteUrl}/house-rules`)}">Read the house rules</a>.</p>
                                    <p>See you soon!<br>${escapeHtml(property.hostName)} &amp; the ${escapeHtml(property.name)} team</p>
                                `,
                            });
                            console.log(`Confirmation email sent to ${recipientEmail} for booking ${bookingId}`);
                        } catch (emailError) {
                            console.error(`Failed to send confirmation email for booking ${bookingId}:`, emailError);
                            // Continue - do not fail the webhook because email failed
                        }
                    }

                    console.log(`Booking ${bookingId} successfully confirmed via webhook`);

                    // Everything else is done; ask Stripe to redeliver so the
                    // saved card gets filled in (the paid branch above).
                    if (cardReadError) throw cardReadError;
                } catch (dbErr) {
                    // Rethrown so the outer handler answers 500 and Stripe
                    // redelivers. Answering 200 here (as this used to) told
                    // Stripe the event was handled, so a paid booking whose
                    // update failed stayed pending, expired, and released its
                    // dates. A redelivery is safe: the paid check above makes
                    // the confirmation run once.
                    throw dbErr;
                }
                break;
            }

            case 'checkout.session.expired': {
                // The guest left Stripe's page without paying: release the
                // dates now rather than when the hold runs out. Only the
                // booking's current session may release it.
                const session = event.data.object as Stripe.Checkout.Session;
                const bookingId = session.metadata?.bookingId;
                if (bookingId) {
                    const released = await prisma.booking.updateMany({
                        where: { id: bookingId, status: 'pending', stripeSessionId: session.id },
                        data: { status: 'cancelled', expiresAt: null },
                    });
                    if (released.count) console.log(`Booking ${bookingId}: checkout expired, dates released`);
                }
                break;
            }

            case 'payment_intent.payment_failed': {
                const paymentIntent = event.data.object as Stripe.PaymentIntent;
                console.warn(`Payment failed for intent: ${paymentIntent.id}`);

                // Try to find the associated booking
                const booking = await prisma.booking.findFirst({
                    where: { stripePaymentIntentId: paymentIntent.id }
                });

                if (booking) {
                    try {
                        const paymentAmount = paymentIntent.amount ? paymentIntent.amount / 100 : booking.totalPrice;
                        await notifyAdminOfPayment(NotificationType.PAYMENT_FAILED, booking, paymentAmount);
                    } catch (notificationError) {
                        console.error(`Failed to send payment failed notification for booking ${booking.id}:`, notificationError);
                    }
                }

                break;
            }

            case 'account.updated': {
                // Onboarding finished (or Stripe paused the account): this
                // decides whether new checkouts go to the owner's account.
                const account = event.data.object as Stripe.Account;
                await saveChargesEnabled(account.id, !!account.charges_enabled);
                break;
            }

            default:
                console.log(`Unhandled event type: ${event.type}`);
        }

        return NextResponse.json({ received: true });
    } catch (err: any) {
        await reportFailure('Stripe webhook', err);
        return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
    }
}
