import { describe, it, expect, vi, beforeEach } from 'vitest';

const blocks = new Map<string, string>();
let coupons: any[] = [];
let specialRates: any[] = [];
vi.mock('./prisma', () => ({
    prisma: {
        specialRate: { findMany: async () => specialRates },
        coupon: { findMany: async () => coupons },
        room: {
            findMany: async () => [{
                id: 'room-1', slug: 'tree-house-room', name: 'Tree House Room',
                isActive: true, weekdayPrice: 110, weekendPrice: 110, maxGuests: 2,
            }],
        },
        contentBlock: {
            findUnique: async ({ where: { key } }: any) => (blocks.has(key) ? { key, value: blocks.get(key) } : null),
            findMany: async ({ where }: any) =>
                (where.key.in as string[]).filter(k => blocks.has(k)).map(k => ({ key: k, value: blocks.get(k)! })),
        },
    },
}));
vi.mock('./property', () => ({
    getBookableRoomBySlug: async (slug: string) => ({ slug, title: 'Tree House Room', seedRate: null }),
}));

import { calculateQuote } from './pricing-server';
import { parseStayDate } from './stay-dates';
import { settingValueError } from './setting-values';
import { freeNightCount, freeNightsSummary, parseFreeNightsSettings, FREE_NIGHTS_KEYS as K } from './free-nights';

const DAY = 86_400_000;
const monday = parseStayDate('2027-01-11')!;
const after = (nights: number, from = monday) => new Date(from.getTime() + nights * DAY);
const quote = (nights: number, opts = {}, from = monday) => calculateQuote(from, after(nights, from), opts);
const coupon = (discountType: string, value: number) => ({
    id: 'c1', code: 'SAVE', isActive: true, discountType, value,
    validFrom: null, validUntil: null, maxUses: null, usedCount: 0,
});

beforeEach(() => {
    blocks.clear();
    coupons = [];
    specialRates = [];
    blocks.set('base_weekday_price', '600');
    blocks.set('base_weekend_price', '650');
    blocks.set('cleaning_fee', '300');
    blocks.set('tax_enabled', 'true');
    blocks.set('tax_tot_rate', '8');
    blocks.set(K.enabled, 'true');
});

describe('free nights by stay length', () => {
    it.each([[1, 0], [5, 0], [6, 1], [7, 2], [10, 2], [12, 2], [13, 3], [14, 4], [21, 4], [30, 4]])(
        '%i nights → %i free', (nights, free) => expect(freeNightCount(nights)).toBe(free));
});

describe('quote with the deal on', () => {
    it('charges the prices promised to the owner', async () => {
        const week = await quote(7);
        expect(week).toMatchObject({ accommodationTotal: 4350, discountAmount: 1300, freeNights: 2, total: 3618 });
        const two = await quote(14);
        expect(two).toMatchObject({ accommodationTotal: 8700, discountAmount: 2600, freeNights: 4, total: 6912 });
    });

    it('never makes a longer stay cheaper, from any weekday', async () => {
        for (let d = 0; d < 7; d++) {
            let previous = 0;
            for (let n = 1; n <= 29; n++) {
                const { total } = await quote(n, {}, after(d));
                expect(total).toBeGreaterThanOrEqual(previous);
                previous = total;
            }
        }
    });

    it("takes off the free night's own special rate", async () => {
        specialRates = [{ roomId: null, pricePerNight: 900, startDate: after(6), endDate: after(6) }];
        expect((await quote(7)).discountAmount).toBe(650 + 900);
    });

    it('never applies to a single room', async () => {
        expect(await quote(7, { roomSlug: 'tree-house-room' })).toMatchObject({ discountAmount: 0, freeNights: 0, extraFreeNights: 0 });
    });

    it('is off until switched on', async () => {
        blocks.delete(K.enabled);
        expect(await quote(7)).toMatchObject({ discountAmount: 0, freeNights: 0 });
        expect((await quote(5)).extraFreeNights).toBe(0);
    });
});

describe('blackout dates', () => {
    const black = (start: string, end: string) => blocks.set(K.blackouts, JSON.stringify([{ start, end }]));

    it('charge the whole stay at full price, first and last day included', async () => {
        for (const day of ['2027-01-11', '2027-01-14', '2027-01-17']) {
            black(day, day);
            expect((await quote(7)).freeNights).toBe(0);
        }
    });

    it('do not touch a stay that checks out that day', async () => {
        black('2027-01-18', '2027-01-20');
        expect((await quote(7)).freeNights).toBe(2);
    });

    it('turn the deal off when unreadable', () => {
        expect(parseFreeNightsSettings({ [K.enabled]: 'true', [K.blackouts]: '{oops' }).enabled).toBe(false);
    });

    it('are checked when saved', () => {
        expect(settingValueError(K.blackouts, '[{"start":"2027-12-20","end":"2028-01-02"}]')).toBeNull();
        expect(settingValueError(K.blackouts, '[]')).toBeNull();
        expect(settingValueError(K.blackouts, '[{"start":"2027-12-20","end":"2027-12-01"}]')).toMatch(/dates with no deal/i);
        expect(settingValueError(K.blackouts, '[{"start":"2027-02-30","end":"2027-03-01"}]')).toMatch(/dates with no deal/i);
        expect(settingValueError(K.blackouts, 'nope')).toMatch(/dates with no deal/i);
    });
});

describe('nights that could be added free', () => {
    it.each([[4, 0], [5, 2], [6, 1], [7, 0], [12, 2], [13, 1], [14, 0], [19, 0]])('%i nights → %i', async (n, extra) => {
        expect((await quote(n)).extraFreeNights).toBe(extra);
    });

    it('really cost nothing', async () => {
        expect((await quote(7)).total).toBe((await quote(5)).total);
    });

    it('stop at a blackout date', async () => {
        blocks.set(K.blackouts, '[{"start":"2027-01-17","end":"2027-01-17"}]');
        expect((await quote(5)).extraFreeNights).toBe(1);
    });
});

describe('coupons do not stack', () => {
    it('keeps the free nights when they save more, and leaves the coupon unused', async () => {
        coupons = [coupon('PERCENT', 10)];
        expect(await quote(7, { couponCode: 'SAVE' })).toMatchObject({ discountAmount: 1300, freeNights: 2, couponId: undefined, couponBeaten: true });
    });

    it('uses the coupon when it saves more', async () => {
        coupons = [coupon('FIXED', 2000)];
        expect(await quote(7, { couponCode: 'SAVE' })).toMatchObject({ discountAmount: 2000, freeNights: 0, couponId: 'c1', couponBeaten: false });
    });

    it('still uses a coupon on a short stay', async () => {
        coupons = [coupon('PERCENT', 10)];
        expect(await quote(5, { couponCode: 'SAVE' })).toMatchObject({ discountAmount: 305, freeNights: 0, couponId: 'c1', extraFreeNights: 0 });
    });
});

describe('wording for a stored booking', () => {
    const booking = { startDate: monday, endDate: after(7), roomId: null, couponId: null, discount: 1300 };
    it('names the deal only when the booking got it', () => {
        expect(freeNightsSummary(booking)).toBe('2 nights free (−$1,300.00)');
        expect(freeNightsSummary({ ...booking, couponId: 'c1' })).toBe('');
        expect(freeNightsSummary({ ...booking, roomId: 'r1' })).toBe('');
        expect(freeNightsSummary({ ...booking, discount: 0 })).toBe('');
    });
});
