import { describe, it, expect } from 'vitest';
import {
    CHECKOUT_HOLD_MS, CHECKOUT_PAGE_MS, checkoutPageExpiresAt, holdHadLapsed, lapsedRefundIdempotencyKey,
} from './checkout-hold';

const MIN = 60_000;

describe('checkout timing', () => {
    it('keeps Stripe’s page inside Stripe’s allowed 30 min – 24 h range', () => {
        expect(CHECKOUT_PAGE_MS).toBeGreaterThan(30 * MIN);
        expect(CHECKOUT_PAGE_MS).toBeLessThan(24 * 60 * MIN);
    });

    it('holds the dates longer than the payment page stays open', () => {
        expect(CHECKOUT_HOLD_MS).toBeGreaterThan(CHECKOUT_PAGE_MS);
    });

    it('sets Stripe expires_at in epoch seconds, 31 minutes out', () => {
        const now = new Date('2026-12-01T12:00:00Z');
        expect(checkoutPageExpiresAt(now)).toBe(Math.floor(now.getTime() / 1000) + 31 * 60);
    });
});

describe('holdHadLapsed', () => {
    const paidAt = new Date('2026-12-01T12:00:00Z');

    it('is false for a pending booking still inside its hold', () => {
        expect(holdHadLapsed({ status: 'pending', expiresAt: new Date(paidAt.getTime() + MIN) }, paidAt)).toBe(false);
    });

    it('is true for a pending booking whose hold ran out before payment', () => {
        expect(holdHadLapsed({ status: 'pending', expiresAt: new Date(paidAt.getTime() - MIN) }, paidAt)).toBe(true);
        expect(holdHadLapsed({ status: 'pending', expiresAt: paidAt }, paidAt)).toBe(true);
    });

    it('is true for a booking the cron already cancelled as expired — the double-booking case', () => {
        expect(holdHadLapsed({ status: 'cancelled', expiresAt: null }, paidAt)).toBe(true);
    });

    it('is false for a pending booking with no expiry (holds indefinitely)', () => {
        expect(holdHadLapsed({ status: 'pending', expiresAt: null }, paidAt)).toBe(false);
    });

    it('is true for a request that never held dates', () => {
        expect(holdHadLapsed({ status: 'requested', expiresAt: null }, paidAt)).toBe(true);
    });
});

it('uses one refund key per booking so redeliveries cannot refund twice', () => {
    expect(lapsedRefundIdempotencyKey('b1')).toBe(lapsedRefundIdempotencyKey('b1'));
    expect(lapsedRefundIdempotencyKey('b1')).not.toBe(lapsedRefundIdempotencyKey('b2'));
});
