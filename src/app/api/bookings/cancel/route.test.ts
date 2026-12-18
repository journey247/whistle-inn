import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { booking: { findUnique } } }));
vi.mock('@/lib/property', () => ({
    getProperty: async () => ({ cancellation: { tier: 'flexible' }, checkinTime: '15:00' }),
}));
vi.mock('@/lib/booking-refund', () => ({
    paidBreakdown: async () => ({ total: 1045, nights: 4, cleaningFee: 150, poolHeatFee: 0, tax: 95, taxableAmount: 950 }),
}));

import { GET } from './route';

const token = 'a'.repeat(64);
const previewAt = async (iso: string) => {
    vi.setSystemTime(new Date(iso));
    const res = await GET(new Request(`https://example.test/api/bookings/cancel?token=${token}`));
    expect(res.status).toBe(200);
    return (await res.json()).refund;
};

describe('GET /api/bookings/cancel: the refund a guest is shown', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        findUnique.mockResolvedValue({
            id: 'b1', guestName: 'Guest', status: 'paid', totalPrice: 1045,
            startDate: new Date('2026-12-20T00:00:00Z'), endDate: new Date('2026-12-24T00:00:00Z'),
            createdAt: new Date('2026-11-01T00:00:00Z'),
        });
    });
    afterEach(() => { vi.useRealTimers(); });

    it('counts from 3 pm check-in in California, not midnight UTC', async () => {
        expect(await previewAt('2026-12-19T22:30:00Z')).toMatchObject({ tier: 'full', refundAmount: 1045 }); // Dec 19, 2:30 pm
        expect(await previewAt('2026-12-19T23:30:00Z')).toMatchObject({ tier: 'half', refundAmount: 825 }); // Dec 19, 3:30 pm
        const morning = await previewAt('2026-12-20T17:00:00Z'); // arrival day, 9 am
        expect(morning.refundAmount).toBe(825);
        expect(morning.reason).toMatch(/before check-in/);
    });
});
