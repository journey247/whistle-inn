import { describe, it, expect, vi, beforeEach } from 'vitest';

// No DB: every content block falls back to the property defaults, no special rates.
vi.mock('./prisma', () => ({
    prisma: {
        specialRate: { findMany: async () => [] },
        coupon: { findMany: async () => [] },
        room: { findMany: async () => [] },
        contentBlock: { findMany: async () => [], findUnique: async () => null },
    },
}));
vi.mock('./property', () => ({ getBookableRoomBySlug: async () => null }));

import { calculateQuote, invalidatePricingCache, QuoteError } from './pricing-server';
import { parseStayDate } from './stay-dates';

function inZone<T>(tz: string, fn: () => Promise<T>): Promise<T> {
    const original = process.env.TZ;
    process.env.TZ = tz;
    return fn().finally(() => {
        if (original === undefined) delete process.env.TZ;
        else process.env.TZ = original;
    });
}

const ZONES = ['America/Los_Angeles', 'UTC', 'Europe/Berlin', 'Asia/Tokyo'];

describe('calculateQuote nights and weekend split', () => {
    beforeEach(() => invalidatePricingCache());

    // Thu Feb 4 → Mon Feb 8 2027: Thu (weekday), Fri, Sat, Sun (weekend).
    it.each(ZONES)('prices Thu–Mon as 1 weekday + 3 weekend nights on a server in %s', async (tz) => {
        const q = await inZone(tz, () => calculateQuote(parseStayDate('2027-02-04')!, parseStayDate('2027-02-08')!));
        expect(q.nights).toBe(4);
        expect(q.weekdayNights).toBe(1);
        expect(q.weekendNights).toBe(3);
    });

    it('agrees with a legacy local-midnight booking stored as 08:00Z', async () => {
        const q = await calculateQuote(new Date('2027-02-04T08:00:00Z'), new Date('2027-02-08T08:00:00Z'));
        expect([q.nights, q.weekdayNights, q.weekendNights]).toEqual([4, 1, 3]);
    });

    it('counts nights across the spring DST change', async () => {
        const q = await inZone('America/Los_Angeles', () =>
            calculateQuote(parseStayDate('2027-03-12')!, parseStayDate('2027-03-16')!));
        expect(q.nights).toBe(4);
    });
});

describe('guest-facing quote errors', () => {
    beforeEach(() => invalidatePricingCache());

    it('throws QuoteError (shown to the guest) for an unknown room', async () => {
        await expect(calculateQuote(parseStayDate('2027-02-04')!, parseStayDate('2027-02-08')!, { roomSlug: 'no-such-room' }))
            .rejects.toBeInstanceOf(QuoteError);
    });

    it('throws QuoteError for a coupon that does not exist', async () => {
        await expect(calculateQuote(parseStayDate('2027-02-04')!, parseStayDate('2027-02-08')!, { couponCode: 'NOPE' }))
            .rejects.toBeInstanceOf(QuoteError);
    });
});
