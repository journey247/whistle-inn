import { describe, it, expect, vi, beforeEach } from 'vitest';

// Owner settings and a coupon whose discount lands on half a cent.
const blocks = new Map<string, string>();
vi.mock('./prisma', () => ({
    prisma: {
        specialRate: { findMany: async () => [] },
        coupon: {
            findMany: async () => [{
                id: 'c1', code: 'EIGHTH', isActive: true, discountType: 'PERCENT', value: 12.5,
                validFrom: null, validUntil: null, maxUses: null, usedCount: 0,
            }],
        },
        room: {
            findMany: async () => [{
                id: 'room-1', slug: 'tree-house-room', name: 'Tree House Room',
                isActive: true, weekdayPrice: 155, weekendPrice: 155, maxGuests: 2,
            }],
        },
        contentBlock: {
            findUnique: async ({ where: { key } }: any) => (blocks.has(key) ? { key, value: blocks.get(key) } : null),
            findMany: async ({ where }: any) => {
                const keys: string[] = where?.key?.in ?? [...blocks.keys()];
                return keys.filter(k => blocks.has(k)).map(k => ({ key: k, value: blocks.get(k)! }));
            },
        },
    },
}));
vi.mock('./property', () => ({
    getBookableRoomBySlug: async (slug: string) =>
        slug === 'tree-house-room' ? { slug, title: 'Tree House Room', seedRate: null } : null,
}));

import { calculateQuote } from './pricing-server';
import { parseStayDate } from './stay-dates';
import { TAX_SETTING_KEYS } from './tax';

beforeEach(() => {
    blocks.clear();
    blocks.set('room_cleaning_fee', '75');
    blocks.set(TAX_SETTING_KEYS.enabled, 'true');
    blocks.set(TAX_SETTING_KEYS.totRate, '8');
});

/** The line items checkout_sessions sends to Stripe, in cents. */
function stripeLines(q: Awaited<ReturnType<typeof calculateQuote>>): number[] {
    return [
        Math.round(Math.max(0, q.accommodationTotal - q.discountAmount) * 100),
        Math.round(q.cleaningFee * 100),
        Math.round(q.poolHeatFee * 100),
        Math.round(q.tax.totAmount * 100),
        Math.round(q.tax.assessmentAmount * 100),
    ];
}

describe('quote total vs what Stripe charges', () => {
    it('stores exactly the sum of the charged lines when a coupon leaves half a cent', async () => {
        // Mon–Thu, 3 nights × $155 = $465; 12.5% off = $58.125.
        const q = await calculateQuote(parseStayDate('2027-02-01')!, parseStayDate('2027-02-04')!, {
            roomSlug: 'tree-house-room', couponCode: 'EIGHTH',
        });
        const charged = stripeLines(q).reduce((a, b) => a + b, 0);
        expect(Math.round(q.total * 100)).toBe(charged);
        expect(Number.isInteger(q.discountAmount * 100)).toBe(true);
    });
});
