import { describe, expect, it, vi } from 'vitest';

const settings: Record<string, string> = {
    base_weekday_price: '600', base_weekend_price: '650', cleaning_fee: '300', minimum_nights: '1',
};

vi.mock('@/lib/prisma', () => ({
    prisma: {
        contentBlock: {
            findMany: async () => Object.entries(settings).map(([key, value]) => ({ key, value })),
            findUnique: async ({ where }: { where: { key: string } }) =>
                where.key in settings ? { key: where.key, value: settings[where.key] } : null,
        },
    },
}));
vi.mock('@/lib/property', () => ({ getProperty: async () => ({ maxGuests: 14 }), getBookableRoomBySlug: async () => null }));
vi.mock('@/lib/checkout-settings', () => ({ getCheckoutSettings: async () => ({ onlineCheckoutEnabled: true }) }));

import { GET } from './route';

describe('GET /api/settings/public', () => {
    it('gives the booking window whole-house prices with the cleaning fee inside, and no bare nightly rate', async () => {
        const body = await (await GET()).json();
        expect(body.wholeHousePrices).toEqual([
            { amount: 900, terms: 'for 1 night Mon–Thu, cleaning included, before tax' },
            { amount: 950, terms: 'for 1 night Fri–Sun, cleaning included, before tax' },
        ]);
        expect(body).not.toHaveProperty('wholeHouseRates');
    });
});
