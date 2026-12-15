import { beforeEach, describe, expect, it, vi } from 'vitest';

// A guest who leaves Stripe's page (to change payment method, say) must be able
// to book the same dates again: the hold in the way is their own.

type Row = Record<string, any>;
let bookings: Row[] = [];
const expire = vi.fn();
const retrieve = vi.fn();
const create = vi.fn();
const notifyAdminOfBooking = vi.fn();

/** Enough of Prisma's `where` to run the routes' real filters on `bookings`. */
function matches(row: Row, where: Row): boolean {
    return Object.entries(where).every(([key, cond]) => {
        if (key === 'AND') return cond.every((w: Row) => matches(row, w));
        if (key === 'OR') return cond.some((w: Row) => matches(row, w));
        const value = row[key] ?? null;
        if (cond === null || typeof cond !== 'object') return value === cond;
        // SQL: comparing NULL with anything is never true.
        if (value === null) return false;
        if ('not' in cond) return value !== cond.not;
        if ('gt' in cond) return value > cond.gt;
        if ('lt' in cond) return value < cond.lt;
        throw new Error(`unsupported filter on ${key}`);
    });
}

const booking = {
    findMany: async ({ where }: Row) => bookings.filter(b => matches(b, where)),
    findUnique: async ({ where }: Row) => bookings.find(b => matches(b, where)) ?? null,
    create: async ({ data }: Row) => {
        const row = { id: `b${bookings.length + 1}`, stripeSessionId: null, ...data };
        bookings.push(row);
        return row;
    },
    update: async ({ where, data }: Row) => Object.assign(bookings.find(b => matches(b, where))!, data),
    updateMany: async ({ where, data }: Row) => {
        const hit = bookings.filter(b => matches(b, where));
        hit.forEach(b => Object.assign(b, data));
        return { count: hit.length };
    },
};
const prisma = {
    booking,
    externalBooking: { findMany: async () => [] },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(prisma),
};

vi.mock('next/server', async orig => ({ ...(await orig<object>()), after: () => {} }));
vi.mock('@/lib/prisma', () => ({ get prisma() { return prisma; } }));
vi.mock('@/lib/rateLimit', () => ({ rateLimit: async () => true }));
vi.mock('@/lib/adminAuth', () => ({ getClientIp: () => '1.1.1.1' }));
vi.mock('@/lib/notifications', () => ({ notifyAdminOfBooking: (...a: unknown[]) => notifyAdminOfBooking(...a), NotificationType: {} }));
vi.mock('@/lib/alerts', () => ({ reportFailure: async (_: string, e: unknown) => { throw e; } }));
vi.mock('@/lib/ical-sync', () => ({ refreshFeedsNow: async () => 'refreshed', syncStaleFeeds: async () => {} }));
vi.mock('@/lib/checkout-settings', () => ({ getCheckoutSettings: async () => ({ onlineCheckoutEnabled: true }) }));
vi.mock('@/lib/property', () => ({
    getBookableRoomBySlug: async () => null,
    getProperty: async () => ({ name: 'Inn', maxGuests: 14, houseRules: '' }),
}));
vi.mock('@/lib/pricing-server', () => ({
    QuoteError: class extends Error {},
    calculateQuote: async () => ({
        nights: 2, accommodationTotal: 1200, cleaningFee: 0, poolHeatDays: 0, poolHeatFee: 0, total: 1200, subtotal: 1200,
        discountAmount: 0, couponId: null, roomId: null, roomSlug: null, roomName: null,
        tax: { taxableAmount: 0, totAmount: 0, totRate: 0, assessmentAmount: 0, assessmentRate: 0, exempt: false },
        constraints: { minimumNights: 1, maxGuests: 14 },
    }),
}));
vi.mock('@/lib/stripe', () => ({
    getStripe: () => ({ checkout: { sessions: { create, expire, retrieve } } }),
    getChargeAccountId: async () => null,
    onAccount: () => undefined,
    adFeePercent: () => 0,
    feeParams: () => ({}),
}));

const { POST: checkout } = await import('@/app/api/checkout_sessions/route');
const { GET: availability } = await import('@/app/api/availability/route');

const year = new Date().getUTCFullYear() + 1;
const book = (cookie = '') => checkout(new Request('http://localhost/api/checkout_sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify({
        startDate: `${year}-02-02`, endDate: `${year}-02-04`, guestCount: 2, guestName: 'Test Guest', guestEmail: 'guest@example.com',
    }),
}));
const blocked = async (cookie = '') =>
    (await availability(new Request('http://localhost/api/availability', { headers: { cookie } }))).json();
const cookieFrom = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0];

beforeEach(() => {
    bookings = [];
    let n = 0;
    create.mockReset().mockImplementation(async () => ({ id: `cs_${++n}`, url: 'https://stripe.test' }));
    expire.mockReset().mockResolvedValue({ status: 'expired' });
    retrieve.mockReset();
});

describe('a guest coming back from an unfinished checkout', () => {
    it('can check out the same dates again', async () => {
        const first = await book();
        expect(first.status).toBe(200);

        const second = await book(cookieFrom(first));
        expect(second.status).toBe(200);
        // The old payment page is closed, so it cannot be paid as well.
        expect(expire.mock.calls[0][0]).toBe('cs_1');
        expect(bookings.map(b => b.status)).toEqual(['cancelled', 'pending']);
    });

    it('sees their own held dates as open; everyone else sees them taken', async () => {
        const mine = cookieFrom(await book());
        expect(await blocked(mine)).toHaveLength(0);
        expect(await blocked()).toHaveLength(1);
        expect(await blocked('checkout_hold=cs_other')).toHaveLength(1);
    });

    it('keeps the hold secret from page scripts', async () => {
        expect((await book()).headers.get('set-cookie')).toMatch(/httponly/i);
    });
});

describe('holds that must survive', () => {
    it('still refuses a different guest', async () => {
        await book();
        expect((await book()).status).toBe(409);
        expect((await book('checkout_hold=cs_other')).status).toBe(409);
        expect(expire).not.toHaveBeenCalled();
    });

    it('never releases a booking that was already paid on Stripe', async () => {
        const mine = cookieFrom(await book());
        expire.mockRejectedValue(new Error('session is complete'));
        retrieve.mockResolvedValue({ status: 'complete' });
        expect((await book(mine)).status).toBe(409);
        expect(bookings[0].status).toBe('pending');
    });

    it('never releases a paid booking', async () => {
        const mine = cookieFrom(await book());
        bookings[0].status = 'paid';
        expect((await book(mine)).status).toBe(409);
        expect(await blocked(mine)).toHaveLength(1);
        expect(bookings[0].status).toBe('paid');
    });

    it('keeps the hold when Stripe cannot be reached', async () => {
        const mine = cookieFrom(await book());
        expire.mockRejectedValue(new Error('network'));
        retrieve.mockRejectedValue(new Error('network'));
        expect((await book(mine)).status).toBe(409);
        expect(bookings[0].status).toBe('pending');
    });

    it('releases when the old page had already expired', async () => {
        const mine = cookieFrom(await book());
        expire.mockRejectedValue(new Error('already expired'));
        retrieve.mockResolvedValue({ status: 'expired' });
        expect((await book(mine)).status).toBe(200);
    });
});

it('keeps blocking a held booking whose Stripe page is still being created', async () => {
    const mine = cookieFrom(await book());
    bookings.push({ ...bookings[0], id: 'other', stripeSessionId: null });
    expect(await blocked(mine)).toHaveLength(1);
});

it('does not tell the owner about a booking nobody has paid for', async () => {
    notifyAdminOfBooking.mockClear();
    expect((await book()).status).toBe(200);
    expect(notifyAdminOfBooking).not.toHaveBeenCalled();
});
