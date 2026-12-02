import { describe, it, expect, vi, beforeEach } from 'vitest';

// Content blocks the owner has saved, keyed like the admin panel saves them.
const blocks = new Map<string, string>();

vi.mock('./prisma', () => ({
    prisma: {
        specialRate: { findMany: async () => [] },
        coupon: { findMany: async () => [] },
        room: {
            findMany: async () => [{
                id: 'room-1', slug: 'tree-house-room', name: 'Tree House Room',
                isActive: true, weekdayPrice: 200, weekendPrice: 250, maxGuests: 2,
            }],
        },
        contentBlock: {
            findUnique: async ({ where: { key } }: any) =>
                blocks.has(key) ? { key, value: blocks.get(key) } : null,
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

import { calculateQuote, invalidatePricingCache } from './pricing-server';
import { parseStayDate } from './stay-dates';

// Mon Feb 1 → Thu Feb 4 2027: three weekday nights.
const start = parseStayDate('2027-02-01')!;
const end = parseStayDate('2027-02-04')!;

beforeEach(() => {
    blocks.clear();
    blocks.set('base_weekday_price', '650');
    blocks.set('base_weekend_price', '700');
    blocks.set('cleaning_fee', '300');
    invalidatePricingCache();
});

describe('cleaning fee: whole house vs one room', () => {
    it('charges the whole-house fee on a buyout', async () => {
        blocks.set('room_cleaning_fee', '120');
        const q = await calculateQuote(start, end);
        expect(q.cleaningFee).toBe(300);
        expect(q.total).toBe(3 * 650 + 300);
    });

    it('charges the room fee on a single room', async () => {
        blocks.set('room_cleaning_fee', '120');
        const q = await calculateQuote(start, end, { roomSlug: 'tree-house-room' });
        expect(q.cleaningFee).toBe(120);
        expect(q.total).toBe(3 * 200 + 120);
    });

    it('rooms keep the old single fee until a room fee is saved', async () => {
        blocks.set('cleaning_fee', '150');
        const q = await calculateQuote(start, end, { roomSlug: 'tree-house-room' });
        expect(q.cleaningFee).toBe(150);
    });
});

describe('pool heating in the quote', () => {
    it('adds nothing unless the guest picks days', async () => {
        const q = await calculateQuote(start, end);
        expect(q.poolHeatDays).toBe(0);
        expect(q.poolHeatFee).toBe(0);
        expect(q.poolHeat).toEqual({ available: true, maxDays: 3, firstDayPrice: 300, extraDayPrice: 150 });
    });

    it('adds $300 + $150 per extra day to the total', async () => {
        const q = await calculateQuote(start, end, { poolHeatDays: 3 });
        expect(q.poolHeatDays).toBe(3);
        expect(q.poolHeatFee).toBe(600);
        expect(q.subtotal).toBe(1950 + 300 + 600);
        expect(q.total).toBe(2850);
    });

    it('is offered on single-room bookings too', async () => {
        const q = await calculateQuote(start, end, { roomSlug: 'tree-house-room', poolHeatDays: 1 });
        expect(q.poolHeatFee).toBe(300);
        expect(q.total).toBe(3 * 200 + 300 + 300);
    });

    it('is taxed with the stay when tax is on', async () => {
        blocks.set('tax_enabled', 'true');
        blocks.set('tax_tot_rate', '8');
        const q = await calculateQuote(start, end, { poolHeatDays: 2 });
        expect(q.tax.taxableAmount).toBe(1950 + 300 + 450);
        expect(q.tax.totAmount).toBe(216);
        expect(q.total).toBe(2700 + 216);
    });

    it('is left out of tax when the owner says so', async () => {
        blocks.set('tax_enabled', 'true');
        blocks.set('tax_tot_rate', '8');
        blocks.set('tax_pool_heat_taxable', 'false');
        const q = await calculateQuote(start, end, { poolHeatDays: 2 });
        expect(q.tax.taxableAmount).toBe(2250);
        expect(q.total).toBe(2700 + 180);
    });

    it('uses the owner\'s prices', async () => {
        blocks.set('pool_heat_first_day_price', '250');
        blocks.set('pool_heat_extra_day_price', '100');
        const q = await calculateQuote(start, end, { poolHeatDays: 3 });
        expect(q.poolHeatFee).toBe(450);
    });

    it('rejects more days than nights', async () => {
        await expect(calculateQuote(start, end, { poolHeatDays: 4 })).rejects.toThrow(/up to 3 days/);
    });

    it('rejects heating when the owner has switched it off', async () => {
        blocks.set('pool_heat_enabled', 'false');
        await expect(calculateQuote(start, end, { poolHeatDays: 1 })).rejects.toThrow(/not available/);
        const q = await calculateQuote(start, end);
        expect(q.poolHeat.available).toBe(false);
    });
});
