/**
 * How long a direct checkout holds its dates, and how long Stripe's payment
 * page stays open.
 *
 * Stripe keeps a Checkout Session open for 24 hours unless told otherwise,
 * while the booking only held its dates for 30 minutes. A guest who paid after
 * that could take dates another guest had booked in between. Now the page
 * closes first (Stripe's minimum is 30 minutes after creation) and the hold
 * outlasts it, so a guest who pays on time always pays inside the hold.
 *
 * The webhook still re-checks a payment that lands after the hold lapsed
 * (see holdHadLapsed), because a webhook can be delayed.
 */

/** Stripe's payment page closes 31 minutes after creation (minimum is 30). */
export const CHECKOUT_PAGE_MS = 31 * 60 * 1000;

/** The dates stay held 5 minutes longer than the page is open. */
export const CHECKOUT_HOLD_MS = CHECKOUT_PAGE_MS + 5 * 60 * 1000;

/** Stripe's `expires_at` for a session created at `now`, in epoch seconds. */
export function checkoutPageExpiresAt(now: Date): number {
    return Math.floor((now.getTime() + CHECKOUT_PAGE_MS) / 1000);
}

/**
 * Whether a booking had stopped holding its dates when its payment landed.
 *
 * Such a payment cannot be confirmed blindly: the dates may have been sold
 * since. The webhook re-checks availability and refunds if they were.
 */
export function holdHadLapsed(
    booking: { status: string; expiresAt: Date | null },
    paidAt: Date,
): boolean {
    if (booking.status === 'pending') {
        return !!booking.expiresAt && booking.expiresAt.getTime() <= paidAt.getTime();
    }
    // cancelled (expired and swept by the cron, or released) or never held.
    return booking.status !== 'paid';
}

/** One refund per booking however often Stripe redelivers the event. */
export function lapsedRefundIdempotencyKey(bookingId: string): string {
    return `lapsed-hold-refund-${bookingId}`;
}
