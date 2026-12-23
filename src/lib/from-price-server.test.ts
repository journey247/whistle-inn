import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
    rooms: [] as { slug: string; weekdayPrice: number; weekendPrice: number }[],
    settings: {} as Record<string, string>,
    fail: false,
    failSettings: false,
}));

vi.mock('./prisma', () => ({
    prisma: {
        room: { findMany: async () => { if (db.fail) throw new Error('db down'); return db.rooms; } },
        contentBlock: {
            findMany: async () => [],
            findUnique: async ({ where }: { where: { key: string } }) => {
                if (db.failSettings) throw new Error('db down');
                return where.key in db.settings ? { key: where.key, value: db.settings[where.key] } : null;
            },
        },
    },
}));
vi.mock('./property', () => ({
    getBookableRoomBySlug: async () => null,
    getProperty: async () => ({ rooms: [
        { slug: 'tree', bookable: true },
        { slug: 'conductors', bookable: true },
        { slug: 'living-room', bookable: false },
    ] }),
}));

import { getFromPrices, getWholeHousePrices } from './from-price-server';

beforeEach(() => {
    db.fail = false;
    db.failSettings = false;
    db.rooms = [
        { slug: 'conductors', weekdayPrice: 180, weekendPrice: 180 },
        { slug: 'tree', weekdayPrice: 110, weekendPrice: 110 },
    ];
    db.settings = {
        base_weekday_price: '600', base_weekend_price: '650', cleaning_fee: '300',
        room_cleaning_fee: '0', minimum_nights: '1', room_minimum_nights: '1',
    };
});

describe('getFromPrices', () => {
    it('reads the owner\'s live prices and fees', async () => {
        expect(await getFromPrices()).toEqual({
            room: { amount: 110, terms: 'a night, before tax' },
            house: { amount: 900, terms: 'for 1 night Mon–Thu, cleaning included, before tax' },
        });
    });

    it('never advertises a room guests cannot book', async () => {
        db.rooms.push({ slug: 'living-room', weekdayPrice: 20, weekendPrice: 20 }, { slug: 'removed', weekdayPrice: 10, weekendPrice: 10 });
        expect((await getFromPrices()).room?.amount).toBe(110);
    });

    it('can price one room', async () => {
        expect((await getFromPrices('conductors')).room?.amount).toBe(180);
    });

    it('charges rooms the house fee until a room fee is set, as checkout does', async () => {
        delete db.settings.room_cleaning_fee;
        expect((await getFromPrices()).room?.amount).toBe(410);
    });

    it('shows no price, not the built-in defaults, when only the settings fail to load', async () => {
        db.failSettings = true;
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(await getFromPrices()).toEqual({ room: null, house: null });
    });

    it('shows no price at all when the database is down', async () => {
        db.fail = true;
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(await getFromPrices()).toEqual({ room: null, house: null });
    });
});

describe('getWholeHousePrices', () => {
    it('prices the house for the booking window from the same settings', async () => {
        expect((await getWholeHousePrices()).map(p => p.amount)).toEqual([900, 950]);
    });

    it('gives no price, not the built-in defaults, when the settings fail to load', async () => {
        db.failSettings = true;
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(await getWholeHousePrices()).toEqual([]);
    });
});
