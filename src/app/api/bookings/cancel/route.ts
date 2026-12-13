import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { calculateRefund } from '@/lib/cancellationPolicy';
import { paidBreakdown } from '@/lib/booking-refund';
import { sendEmail } from '@/lib/email';
import { notifyAdminOfBooking, NotificationType } from '@/lib/notifications';
import { getProperty } from '@/lib/property';
import { getStripe, onAccount } from '@/lib/stripe';
import { formatStayDate } from '@/lib/stay-dates';
import { alertOnce, escapeHtml } from '@/lib/alerts';
import { guestCancelRefundKey, refundOutcome, cancelMessage, cancelEmailRefundLine } from '@/lib/guest-cancel';

export const dynamic = 'force-dynamic';

// ── GET /api/bookings/cancel?token=<cancellationToken> ────────────────────────
// Returns booking details + refund preview. No side-effects.
export async function GET(request: Request) {
    try {
        const url = new URL(request.url);
        const token = url.searchParams.get('token');

        // Validate token is exactly 64 lowercase hex chars — any other value is invalid
        if (!token || !/^[a-f0-9]{64}$/.test(token)) {
            return NextResponse.json({ error: 'Invalid cancellation link.' }, { status: 400 });
        }

        const booking = await prisma.booking.findUnique({
            where: { cancellationToken: token },
        });

        if (!booking) {
            return NextResponse.json({ error: 'Invalid or expired cancellation link.' }, { status: 404 });
        }

        if (booking.status === 'cancelled') {
            return NextResponse.json({ error: 'This booking has already been cancelled.' }, { status: 410 });
        }

        if (booking.status !== 'paid') {
            return NextResponse.json({ error: 'Only confirmed (paid) bookings can be cancelled via this link.' }, { status: 400 });
        }

        const property = await getProperty();
        const refund = calculateRefund(
            await paidBreakdown(booking),
            { day: booking.startDate, time: property.checkinTime },
            booking.createdAt,
            new Date(),
            property.cancellation,
        );

        return NextResponse.json({
            booking: {
                id: booking.id,
                guestName: booking.guestName,
                startDate: booking.startDate,
                endDate: booking.endDate,
                totalPrice: booking.totalPrice,
                status: booking.status,
            },
            refund,
        });
    } catch (err: any) {
        console.error('[Cancel GET] Failed to retrieve booking details');
        return NextResponse.json({ error: 'Failed to retrieve booking details.' }, { status: 500 });
    }
}

// ── POST /api/bookings/cancel ─────────────────────────────────────────────────
// Executes the cancellation: refund → update DB → send email.
export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { token } = body;

        // Validate token format — must be exactly 64 lowercase hex chars
        if (!token || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
            return NextResponse.json({ error: 'Invalid cancellation link.' }, { status: 400 });
        }

        const booking = await prisma.booking.findUnique({
            where: { cancellationToken: token },
        });

        if (!booking) {
            return NextResponse.json({ error: 'Invalid or expired cancellation link.' }, { status: 404 });
        }

        if (booking.status === 'cancelled') {
            return NextResponse.json({ error: 'This booking has already been cancelled.' }, { status: 410 });
        }

        if (booking.status !== 'paid') {
            return NextResponse.json({ error: 'Only confirmed (paid) bookings can be cancelled via this link.' }, { status: 400 });
        }

        // Calculate refund BEFORE making any changes
        const property = await getProperty();
        const refund = calculateRefund(
            await paidBreakdown(booking),
            { day: booking.startDate, time: property.checkinTime },
            booking.createdAt,
            new Date(),
            property.cancellation,
        );
        const percentLabel = refund.tier === 'full' ? 'full' : 'partial';

        // ── Claim the cancellation atomically ───────────────────────────────
        // Two presses of the button at once used to both pass the status check
        // above and both refund — two partial refunds can add up to a full
        // one. Only the request that flips paid → cancelled carries on.
        const claimed = await prisma.booking.updateMany({
            where: { id: booking.id, status: 'paid', cancellationToken: token },
            data: { status: 'cancelled', expiresAt: null, cancellationToken: null },
        });
        if (claimed.count === 0) {
            return NextResponse.json({ error: 'This booking has already been cancelled.' }, { status: 410 });
        }

        // ── Stripe refund ────────────────────────────────────────────────────
        let refunded = false;
        let refundError = '';

        if (refund.refundAmount > 0) {
            const stripe = getStripe();
            if (!booking.stripePaymentIntentId) {
                refundError = 'the booking has no Stripe payment on record';
            } else if (!stripe) {
                refundError = 'Stripe is not configured (STRIPE_SECRET_KEY missing or invalid)';
            } else {
                try {
                    const stripeRefund = await stripe.refunds.create({
                        payment_intent: booking.stripePaymentIntentId,
                        amount: Math.round(refund.refundAmount * 100),
                        // Partial refunds return the same share of the ad fee.
                        ...(booking.platformFee > 0 && { refund_application_fee: true }),
                        metadata: { bookingId: booking.id, reason: 'guest_cancelled' },
                    }, { ...(onAccount(booking.stripeAccountId) ?? {}), idempotencyKey: guestCancelRefundKey(booking.id) });
                    refunded = true;
                    console.log(`[Cancel] Refunded $${refund.refundAmount} (${refund.tier}) for booking ${booking.id}, refund: ${stripeRefund.id}`);
                } catch (refundErr: any) {
                    refundError = refundErr?.message || String(refundErr);
                    console.error(`[Cancel] Stripe refund failed for booking ${booking.id}:`, refundError);
                }
            }
        }

        const outcome = refundOutcome(refund.refundAmount, refunded);

        if (outcome === 'failed') {
            // The booking stays cancelled (the guest asked for that); the
            // money is owed, so a person must send it.
            await alertOnce({
                key: `cancel-refund-failed:${booking.id}`,
                type: 'system_failure',
                title: `Refund needed: ${booking.guestName} cancelled and is owed $${refund.refundAmount.toFixed(2)}`,
                message: `${booking.guestName} (${booking.email}) cancelled booking ${booking.id} ` +
                    `(${formatStayDate(booking.startDate, 'full')} to ${formatStayDate(booking.endDate, 'full')}). ` +
                    `They are owed a ${percentLabel} refund of $${refund.refundAmount.toFixed(2)}, but it could not be sent automatically: ${refundError}.\n\n` +
                    'Send it from your Stripe dashboard (Payments → find the payment → Refund). The guest has been told you will.',
                audience: ['owner', 'ops'],
            });
        }

        // ── Record what happened ─────────────────────────────────────────────
        const refundNote =
            outcome === 'none' ? 'None'
            : outcome === 'sent' ? `$${refund.refundAmount} (${percentLabel})`
            : `$${refund.refundAmount} (${percentLabel}) OWED — automatic refund failed: ${refundError}`;
        const updated = await prisma.booking.update({
            where: { id: booking.id },
            data: {
                notes: [
                    booking.notes,
                    `Guest self-cancelled on ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}. Refund: ${refundNote}.`,
                ].filter(Boolean).join('\n'),
            },
        });

        // ── Send cancellation email to guest ─────────────────────────────────
        try {
            const checkIn = formatStayDate(booking.startDate, 'full');
            const checkOut = formatStayDate(booking.endDate, 'full');

            await sendEmail({
                to: booking.email,
                templateName: 'booking_cancellation',
                variables: {
                    guestName: booking.guestName,
                    startDate: checkIn,
                    endDate: checkOut,
                    bookingId: booking.id,
                    refunded: outcome === 'sent' ? 'yes' : 'no',
                },
                bookingId: booking.id,
                fallbackSubject: `Your ${property.name} booking has been cancelled`,
                fallbackHtml: `
                    <p>Hi ${escapeHtml(booking.guestName)},</p>
                    <p>Your booking at <strong>${escapeHtml(property.name)}</strong> has been cancelled.</p>
                    <ul>
                      <li>Check-in: ${checkIn}</li>
                      <li>Check-out: ${checkOut}</li>
                      <li>Booking ID: ${booking.id}</li>
                    </ul>
                    ${cancelEmailRefundLine(outcome, refund.refundAmount, percentLabel)}
                    <p>If you have questions, please reply to this email or contact us directly.</p>
                `,
            });
        } catch (emailErr) {
            console.error(`[Cancel] Failed to send cancellation email for booking ${booking.id}:`, emailErr);
        }

        // ── Notify admin ─────────────────────────────────────────────────────
        try {
            await notifyAdminOfBooking(NotificationType.BOOKING_CANCELLED, updated);
        } catch (notifyErr) {
            console.error(`[Cancel] Admin notification failed for booking ${booking.id}:`, notifyErr);
        }

        return NextResponse.json({
            success: true,
            refund,
            refundStatus: outcome,
            message: cancelMessage(outcome, refund.refundAmount),
        });
    } catch (err: any) {
        console.error('[Cancel POST]', err);
        return NextResponse.json({ error: 'Failed to process cancellation. Please contact us directly.' }, { status: 500 });
    }
}
