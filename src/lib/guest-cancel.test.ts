import { describe, it, expect } from 'vitest';
import { guestCancelRefundKey, refundOutcome, cancelMessage, cancelEmailRefundLine } from './guest-cancel';

describe('refundOutcome', () => {
    it('is none when the policy gives nothing back', () => {
        expect(refundOutcome(0, false)).toBe('none');
    });
    it('is sent only when Stripe accepted the refund', () => {
        expect(refundOutcome(120, true)).toBe('sent');
    });
    it('is failed when money is owed but the refund did not go through', () => {
        expect(refundOutcome(120, false)).toBe('failed');
    });
});

describe('what the guest is told', () => {
    it('never claims a refund is on its way when it failed', () => {
        const msg = cancelMessage('failed', 120);
        expect(msg).not.toMatch(/will appear/);
        expect(msg).toMatch(/could not be sent automatically/);
        expect(cancelEmailRefundLine('failed', 120, '50%')).not.toMatch(/has been sent/);
    });
    it('confirms the amount when the refund was sent', () => {
        expect(cancelMessage('sent', 120)).toMatch(/\$120\.00 will appear/);
        expect(cancelEmailRefundLine('sent', 60, '50%')).toMatch(/50% refund of \$60\.00/);
    });
    it('uses the property’s own partial percentage, not a hard-coded 50%', () => {
        expect(cancelEmailRefundLine('sent', 75, '75%')).toMatch(/75% refund/);
    });
});

it('uses one Stripe idempotency key per booking so a double press refunds once', () => {
    expect(guestCancelRefundKey('abc')).toBe(guestCancelRefundKey('abc'));
    expect(guestCancelRefundKey('abc')).not.toBe(guestCancelRefundKey('abd'));
});
