import { NextResponse } from 'next/server';
import { escapeHtml } from '@/lib/html';
import { randomBytes } from 'crypto';
import { prisma } from '@/lib/prisma';
import { notifyAdminOfBooking, NotificationType } from '@/lib/notifications';
import { requireAdmin, adminErrorResponse } from '@/lib/adminAuth';
import { sendEmail } from '@/lib/email';
import { freeNightsEmailHtml } from '@/lib/free-nights';
import { poolHeatSummary } from '@/lib/add-ons';
import { SITE_URL } from '@/config/property';
import { getProperty } from '@/lib/property';
import { getStripe, onAccount } from '@/lib/stripe';
import { policyEmailBlock } from '@/lib/cancellationPolicy';
import { formatStayDate } from '@/lib/stay-dates';

export const dynamic = 'force-dynamic';

// ── GET /api/admin/bookings/[id] ──────────────────────────────────────────────
export async function GET(request: Request) {
    try {
        await requireAdmin(request);
        const url = new URL(request.url);
        const id = url.pathname.split('/').pop();
        if (!id) return NextResponse.json({ error: 'Booking id required' }, { status: 400 });

        const booking = await prisma.booking.findUnique({ where: { id } });
        if (!booking) return NextResponse.json({ error: 'Not found' }, { status: 404 });
        return NextResponse.json(booking);
    } catch (err: any) {
        console.error(err);
        return adminErrorResponse(err, 'Failed to fetch booking');
    }
}

// ── PATCH /api/admin/bookings/[id] ────────────────────────────────────────────
export async function PATCH(request: Request) {
    try {
        const property = await getProperty();
        await requireAdmin(request);
        const url = new URL(request.url);
        const id = url.pathname.split('/').pop();
        if (!id) return NextResponse.json({ error: 'Booking id required' }, { status: 400 });

        const body = await request.json();
        const { status, notes } = body;

        const existing = await prisma.booking.findUnique({ where: { id } });
        if (!existing) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });

        // A request has never been checked against the calendar since it was
        // made. Marking it pending or paid here would skip that check and can
        // double-book the house, so it has to go through the approve endpoint.
        if (existing.status === 'requested' && (status === 'pending' || status === 'paid')) {
            return NextResponse.json(
                { error: 'Use Approve to accept a booking request — it re-checks availability first.' },
                { status: 400 }
            );
        }

        // ── Cancellation handling ────────────────────────────────────────────
        if (status === 'cancelled' && existing.status !== 'cancelled') {
            // Issue Stripe refund if the booking was paid
            if (existing.status === 'paid' && existing.stripePaymentIntentId) {
                const stripe = getStripe();
                if (stripe) {
                    try {
                        // Refund on the account that took the payment (the owner's, under Connect).
                        await stripe.refunds.create(
                            {
                                payment_intent: existing.stripePaymentIntentId,
                                // Give back the provider's ad fee too: no fee on a cancelled stay.
                                ...(existing.platformFee > 0 && { refund_application_fee: true }),
                            },
                            onAccount(existing.stripeAccountId)
                        );
                        console.log(`[Cancel] Refunded payment intent ${existing.stripePaymentIntentId} for booking ${id}`);
                    } catch (refundErr: any) {
                        // Log but don't block — admin may cancel even if Stripe refund fails (e.g. already refunded)
                        console.error(`[Cancel] Stripe refund failed for booking ${id}:`, refundErr.message);
                    }
                } else {
                    console.log('[Cancel] Skipping Stripe refund (mock/placeholder key active)');
                }
            }

            // Send cancellation email to guest using DB template if available,
            // falling back to a sensible plain-text email.
            try {
                const checkIn = formatStayDate(existing.startDate, 'full');
                const checkOut = formatStayDate(existing.endDate, 'full');

                await sendEmail({
                    to: existing.email,
                    templateName: 'booking_cancellation',   // use DB template if seeded
                    variables: {
                        guestName: existing.guestName,
                        startDate: checkIn,
                        endDate: checkOut,
                        bookingId: existing.id,
                        refunded: existing.status === 'paid' ? 'yes' : 'no',
                    },
                    bookingId: existing.id,
                    // Fallback subject + body used when the DB template doesn't exist
                    fallbackSubject: `Your ${property.name} booking has been cancelled`,
                    fallbackHtml: `
                        <p>Hi ${escapeHtml(existing.guestName)},</p>
                        <p>Your booking at <strong>${escapeHtml(property.name)}</strong> has been cancelled.</p>
                        <ul>
                          <li>Check-in: ${checkIn}</li>
                          <li>Check-out: ${checkOut}</li>
                          <li>Booking ID: ${existing.id}</li>
                        </ul>
                        ${existing.status === 'paid'
                            ? '<p>A full refund has been initiated and should appear within 5–10 business days.</p>'
                            : ''}
                        <p>If you have questions, please reply to this email or contact us directly.</p>
                    `,
                });
            } catch (emailErr) {
                console.error(`[Cancel] Failed to send cancellation email for booking ${id}:`, emailErr);
                // Non-blocking — cancellation still proceeds
            }
        }

        // ── Persist the update ───────────────────────────────────────────────
        const updateData: any = { status };
        if (notes !== undefined) updateData.notes = notes;

        // Clear expiresAt when transitioning out of pending in either direction:
        // - cancelled → no longer holds dates, expiry is irrelevant
        // - paid (manual mark-as-paid) → permanent hold, no TTL needed
        if (status === 'cancelled' || status === 'paid') {
            updateData.expiresAt = null;
        }

        const updated = await prisma.booking.update({ where: { id }, data: updateData });

        // ── Post-update side effects ─────────────────────────────────────────
        // Unpaid holds are not bookings to the owner: she was never told of them.
        if (status === 'cancelled' && existing.status === 'paid') {
            try {
                await notifyAdminOfBooking(NotificationType.BOOKING_CANCELLED, updated);
            } catch (notifyErr) {
                console.error(`[Cancel] Admin notification failed for booking ${id}:`, notifyErr);
            }
        }

        // If manually marked paid (rare — normally handled by webhook), generate token + send confirmation
        if (status === 'paid' && existing.status !== 'paid') {
            try {
                // Generate cancellation token if not already set
                const cancellationToken = updated.cancellationToken || randomBytes(32).toString('hex');
                if (!updated.cancellationToken) {
                    await prisma.booking.update({
                        where: { id: updated.id },
                        data: { cancellationToken },
                    });
                }

                const baseUrl = SITE_URL;
                const cancelUrl = `${baseUrl}/cancel/${cancellationToken}`;
                const checkIn = formatStayDate(updated.startDate, 'full');
                const checkOut = formatStayDate(updated.endDate, 'full');

                await sendEmail({
                    to: updated.email,
                    templateName: 'booking_confirmation',
                    variables: {
                        guestName: updated.guestName,
                        startDate: checkIn,
                        endDate: checkOut,
                        bookingId: updated.id,
                        amount: String(updated.totalPrice),
                        poolHeating: poolHeatSummary(updated.poolHeatDays, updated.poolHeatFee),
                        cancelUrl,
                    },
                    bookingId: updated.id,
                    fallbackSubject: `Your ${property.name} booking is confirmed! 🎉`,
                    appendHtml: freeNightsEmailHtml(updated) + policyEmailBlock(property.cancellation, { day: updated.startDate, time: property.checkinTime }, property.siteUrl),
                    fallbackHtml: `
                        <p>Hi ${escapeHtml(updated.guestName)},</p>
                        <p>Your stay at <strong>${escapeHtml(property.name)}</strong> is confirmed!</p>
                        <ul>
                          <li><strong>Check-in:</strong> ${checkIn}</li>
                          <li><strong>Check-out:</strong> ${checkOut}</li>
                          ${updated.poolHeatDays > 0 ? `<li><strong>Add-on:</strong> ${escapeHtml(poolHeatSummary(updated.poolHeatDays, updated.poolHeatFee))}</li>` : ''}
                          <li><strong>Total paid:</strong> $${updated.totalPrice}</li>
                          <li><strong>Booking ID:</strong> ${updated.id}</li>
                        </ul>
                        <p>Need to cancel? <a href="${cancelUrl}">Click here</a></p>
                    `,
                });
            } catch (e) {
                console.error('[Paid] Failed sending confirmation email after manual mark-paid:', e);
            }
        }

        return NextResponse.json(updated);
    } catch (err: any) {
        console.error(err);
        return adminErrorResponse(err, 'Failed to update booking');
    }
}

// ── DELETE /api/admin/bookings/[id] ───────────────────────────────────────────
// Permanently removes a booking record. Only allowed on cancelled bookings
// to prevent accidental deletion of active/paid stays.
export async function DELETE(request: Request) {
    try {
        await requireAdmin(request);
        const url = new URL(request.url);
        const id = url.pathname.split('/').pop();
        if (!id) return NextResponse.json({ error: 'Booking id required' }, { status: 400 });

        const existing = await prisma.booking.findUnique({ where: { id } });
        if (!existing) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });

        if (existing.status !== 'cancelled') {
            return NextResponse.json(
                { error: 'Only cancelled bookings can be deleted. Cancel the booking first.' },
                { status: 400 }
            );
        }

        // Delete associated email logs first (FK constraint)
        await prisma.emailLog.deleteMany({ where: { bookingId: id } });
        await prisma.booking.delete({ where: { id } });

        console.log(`[Delete] Booking ${id} permanently deleted by admin`);
        return NextResponse.json({ success: true, id });
    } catch (err: any) {
        console.error(err);
        return adminErrorResponse(err, 'Failed to delete booking');
    }
}
