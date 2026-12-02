/**
 * Guest self-cancellation: what the guest is told, and the refund key.
 *
 * The guest used to be told "a refund has been initiated" even when Stripe
 * refused it. Now the wording follows what actually happened.
 */

/** sent: Stripe accepted the refund. failed: it must be done by hand. none: policy gives nothing back. */
export type RefundOutcome = 'sent' | 'failed' | 'none';

/** One refund per booking, however many times the cancel button is pressed. */
export function guestCancelRefundKey(bookingId: string): string {
    return `guest-cancel-refund-${bookingId}`;
}

export function refundOutcome(refundAmount: number, refunded: boolean): RefundOutcome {
    if (refundAmount <= 0) return 'none';
    return refunded ? 'sent' : 'failed';
}

/** The sentence shown on the page after cancelling. */
export function cancelMessage(outcome: RefundOutcome, refundAmount: number): string {
    const amount = `$${refundAmount.toFixed(2)}`;
    switch (outcome) {
        case 'none':
            return 'Your booking has been cancelled. No refund applies per our cancellation policy.';
        case 'sent':
            return `Your booking has been cancelled. A refund of ${amount} will appear within 5–10 business days.`;
        case 'failed':
            return `Your booking has been cancelled. Your refund of ${amount} could not be sent automatically, ` +
                'so the host has been notified and will send it personally. Please contact us if you do not see it within a few days.';
    }
}

/** The refund paragraph of the guest's cancellation email (HTML, no guest input). */
export function cancelEmailRefundLine(outcome: RefundOutcome, refundAmount: number, percentLabel: string): string {
    const amount = `$${refundAmount.toFixed(2)}`;
    switch (outcome) {
        case 'none':
            return '<p>Based on our cancellation policy, no refund applies to this cancellation.</p>';
        case 'sent':
            return `<p>A <strong>${percentLabel} refund of ${amount}</strong> has been sent and should appear within 5–10 business days.</p>`;
        case 'failed':
            return `<p>You are owed a <strong>${percentLabel} refund of ${amount}</strong>. It could not be sent automatically, ` +
                'so the host has been notified and will send it personally.</p>';
    }
}
