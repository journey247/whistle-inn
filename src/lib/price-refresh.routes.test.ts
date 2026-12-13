import { beforeEach, describe, expect, it, vi } from 'vitest';

// Cached pages advertise prices, so saving a price must refresh them right
// away; the guides otherwise keep the old price for up to an hour.

const revalidatePath = vi.hoisted(() => vi.fn());

vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('@/lib/adminAuth', () => ({ requireAdmin: async () => ({ email: 'owner@example.test' }), AdminAuthError: class extends Error {} }));
vi.mock('@/lib/stripe-products', () => ({ updatePricingAndStripe: async () => true }));
vi.mock('@/lib/notifications', () => ({ notifyAdminOfChange: async () => {}, NotificationType: {} }));
vi.mock('@/lib/checkout-settings', () => ({ getLaunchGate: async () => ({ ready: true, items: [] }) }));
vi.mock('@/lib/property', () => ({
    getRoomBySlug: async () => ({ slug: 'tree' }),
    getBookableRoomBySlug: async () => ({ slug: 'tree', title: 'Tree House Room' }),
    getProperty: async () => ({ rooms: [{ slug: 'tree' }] }),
    updateRoomContent: async () => {},
    PropertySaveError: class extends Error {},
}));
vi.mock('@/lib/prisma', () => ({
    prisma: {
        contentBlock: {
            upsert: async ({ create }: { create: unknown }) => create,
            findUnique: async () => null,
        },
        room: { upsert: async ({ create }: { create: unknown }) => create },
    },
}));

import { PUT as saveContent } from '@/app/api/admin/content/route';
import { PUT as saveRoom } from '@/app/api/admin/rooms/route';

const put = (body: unknown) =>
    new Request('http://test/api', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

beforeEach(() => revalidatePath.mockClear());

describe('saving a price refreshes the public pages', () => {
    it.each([
        'base_weekday_price', 'base_weekend_price', 'cleaning_fee',
        'room_cleaning_fee', 'minimum_nights', 'room_minimum_nights',
    ])('%s', async key => {
        expect((await saveContent(put({ key, value: '2' }))).status).toBe(200);
        expect(revalidatePath).toHaveBeenCalledWith('/', 'layout');
    });

    it('a room price', async () => {
        expect((await saveRoom(put({ slug: 'tree', weekdayPrice: 120 }))).status).toBe(200);
        expect(revalidatePath).toHaveBeenCalledWith('/', 'layout');
    });

    it('but not a setting that no price depends on', async () => {
        expect((await saveContent(put({ key: 'hero_desc', value: 'Hello' }))).status).toBe(200);
        expect(revalidatePath).not.toHaveBeenCalled();
    });
});
