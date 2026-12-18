import { expect, it, vi } from 'vitest';

// The price Stripe charges, the booking we store and the email we send must
// all match the "stay 7, pay for 5" price the guest was shown.

const settings: Record<string, string> = {
    base_weekday_price: '600', base_weekend_price: '650', cleaning_fee: '300',
    tax_enabled: 'true', tax_tot_rate: '8', free_nights_enabled: 'true',
};
const create = vi.fn(async (_params: any) => ({ id: 'cs_1', url: 'https://stripe.test' }));
let stored: any;
const prisma: any = {
    specialRate: { findMany: async () => [] },
    coupon: { findMany: async () => [{ id: 'c1', code: 'TEN', isActive: true, discountType: 'PERCENT', value: 10 }] },
    room: { findMany: async () => [] },
    contentBlock: {
        findUnique: async ({ where }: any) => (settings[where.key] ? { key: where.key, value: settings[where.key] } : null),
        findMany: async ({ where }: any) => where.key.in.filter((k: string) => settings[k]).map((k: string) => ({ key: k, value: settings[k] })),
    },
    booking: {
        findMany: async () => [],
        create: async ({ data }: any) => (stored = { id: 'b1', ...data }),
        update: async ({ data }: any) => Object.assign(stored, data),
        updateMany: async () => ({ count: 0 }),
    },
    externalBooking: { findMany: async () => [] },
    $transaction: async (fn: any) => fn(prisma),
};

vi.mock('next/server', async orig => ({ ...(await orig<object>()), after: () => {} }));
vi.mock('@/lib/prisma', () => ({ get prisma() { return prisma; } }));
vi.mock('@/lib/rateLimit', () => ({ rateLimit: async () => true }));
vi.mock('@/lib/adminAuth', () => ({ getClientIp: () => '1.1.1.1' }));
vi.mock('@/lib/notifications', () => ({ notifyAdminOfBooking: vi.fn(), NotificationType: {} }));
vi.mock('@/lib/alerts', () => ({ reportFailure: async (_: string, e: unknown) => { throw e; } }));
vi.mock('@/lib/ical-sync', () => ({ refreshFeedsNow: async () => 'refreshed', syncStaleFeeds: async () => {} }));
vi.mock('@/lib/checkout-settings', () => ({ getCheckoutSettings: async () => ({ onlineCheckoutEnabled: true }) }));
vi.mock('@/lib/property', () => ({
    getBookableRoomBySlug: async () => null,
    getProperty: async () => ({ name: 'Inn', maxGuests: 14, houseRules: '' }),
}));
vi.mock('@/lib/stripe', () => ({
    getStripe: () => ({ checkout: { sessions: { create } } }),
    getChargeAccountId: async () => null,
    onAccount: () => undefined,
    adFeePercent: () => 0,
    feeParams: () => ({}),
}));

const { POST: checkout } = await import('@/app/api/checkout_sessions/route');
const { freeNightsEmailHtml } = await import('./free-nights');

it('charges, stores and emails the free-night price, and leaves a smaller coupon unused', async () => {
    const res = await checkout(new Request('http://localhost/api/checkout_sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            startDate: '2027-01-11', endDate: '2027-01-18', guestCount: 8,
            guestName: 'Test Guest', guestEmail: 'guest@example.com', couponCode: 'TEN',
        }),
    }));
    expect(res.status).toBe(200);

    const { line_items, metadata } = create.mock.calls[0][0];
    const charged = line_items.reduce((sum: number, l: any) => sum + l.price_data.unit_amount * l.quantity, 0);
    expect(charged).toBe(361800);
    expect(line_items[0].price_data.product_data.description).toBe('7 nights stay (2 nights free: -$1300)');
    expect(metadata.couponId).toBe('');

    expect(stored).toMatchObject({ totalPrice: 3618, discount: 1300, occupancyTax: 268, taxableAmount: 3350 });
    expect(stored.couponId).toBeUndefined();

    const fromDb = { ...stored, couponId: null };
    expect(freeNightsEmailHtml(fromDb)).toContain('2 nights free (−$1,300.00), already taken off your total');
});
