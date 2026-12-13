import { prisma } from './prisma';
import { getProperty } from './property';
import { bookableRooms } from './property-schema';
import { readBasePricing } from './pricing-server';
import { cheapestRoomPrice, stayPrice, type FromPrices } from './from-price';

/**
 * Today's "from" prices: the cheapest room (or just `roomSlug`) and the whole
 * house. Nulls if they can't be read: no price beats a wrong one.
 */
export async function getFromPrices(roomSlug?: string): Promise<FromPrices> {
    try {
        const [rows, property, base] = await Promise.all([
            prisma.room.findMany({ where: { isActive: true } }),
            getProperty(),
            readBasePricing(),
        ]);
        // Same rule as /api/rooms: in the profile, bookable, and with an active row.
        const bookable = new Set(bookableRooms(property).map(r => r.slug));
        return {
            room: cheapestRoomPrice(rows.filter(r => bookable.has(r.slug) && (!roomSlug || r.slug === roomSlug)), {
                cleaningFee: base.ROOM_CLEANING_FEE,
                minNights: base.ROOM_MINIMUM_NIGHTS,
            }),
            house: stayPrice({
                weekday: base.WEEKDAY_NIGHT,
                weekend: base.WEEKEND_NIGHT,
                cleaningFee: base.CLEANING_FEE,
                minNights: base.MINIMUM_NIGHTS,
            }),
        };
    } catch (error) {
        console.error('Failed to load from-prices:', error);
        return { room: null, house: null };
    }
}
