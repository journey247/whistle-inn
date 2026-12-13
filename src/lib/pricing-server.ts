import { prisma } from './prisma';
import { readSettingNumber } from './setting-values';
import { isWithinInterval } from 'date-fns';
import { normalizeStayDate, stayNights } from './stay-dates';
import { getBookableRoomBySlug } from './property';
import { calculateTax, parseTaxSettings, TAX_SETTING_KEYS, DEFAULT_TAX_SETTINGS, type TaxBreakdown, type TaxSettings } from './tax';
import { PROPERTY_DEFAULTS } from '@/config/property';
import {
    ADD_ON_SETTING_KEYS,
    DEFAULT_POOL_HEAT_SETTINGS,
    cleaningFeeFor,
    maxPoolHeatDays,
    parsePoolHeatDays,
    parsePoolHeatSettings,
    poolHeatFee,
    type PoolHeatSettings,
} from './add-ons';
import {
    FREE_NIGHTS_KEYS,
    dealApplies,
    extraFreeNights,
    freeNightCount,
    isFreeNight,
    parseFreeNightsSettings,
    type FreeNightsSettings,
} from './free-nights';

/** Dollars to whole cents, rounded the way the Stripe line items are. */
const toCents = (dollars: number) => Math.round(dollars * 100);

/**
 * A quote problem the guest can act on (unknown room, bad coupon, pool
 * heating not offered). Its message is safe to show; any other error from
 * calculateQuote is internal and must not reach the browser.
 */
export class QuoteError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'QuoteError';
    }
}

/**
 * Rates, coupons and rooms, read fresh for every quote. A per-instance cache
 * here let serverless instances keep quoting a deleted coupon or an old room
 * price for minutes after the owner changed it; three small indexed reads
 * cost far less than a wrong price.
 */
async function getPricingData() {
    // Fetch fresh data from database
    const [specialRates, coupons, rooms] = await Promise.all([
        prisma.specialRate.findMany({
            orderBy: { createdAt: 'desc' }
        }),
        prisma.coupon.findMany({
            where: { isActive: true },
            orderBy: { createdAt: 'desc' }
        }),
        prisma.room.findMany({
            orderBy: { sortOrder: 'asc' }
        })
    ]);

    return { specialRates, coupons, rooms };
}

/** Occupancy-tax settings. Fails closed: if they can't be read, no tax is added. */
export async function getTaxSettings(): Promise<TaxSettings> {
    try {
        const blocks = await prisma.contentBlock.findMany({
            where: { key: { in: Object.values(TAX_SETTING_KEYS) } },
            select: { key: true, value: true },
        });
        return parseTaxSettings(Object.fromEntries(blocks.map(b => [b.key, b.value])));
    } catch (error) {
        console.error('Failed to load tax settings — quoting without tax:', error);
        return DEFAULT_TAX_SETTINGS;
    }
}

// Get base pricing from content management system
async function getBasePricing() {
    try {
        const weekdayBlock = await prisma.contentBlock.findUnique({
            where: { key: 'base_weekday_price' }
        });
        const weekendBlock = await prisma.contentBlock.findUnique({
            where: { key: 'base_weekend_price' }
        });
        const cleaningBlock = await prisma.contentBlock.findUnique({
            where: { key: 'cleaning_fee' }
        });
        const minNightsBlock = await prisma.contentBlock.findUnique({
            where: { key: 'minimum_nights' }
        });
        const roomMinNightsBlock = await prisma.contentBlock.findUnique({
            where: { key: 'room_minimum_nights' }
        });
        const roomCleaningBlock = await prisma.contentBlock.findUnique({
            where: { key: ADD_ON_SETTING_KEYS.roomCleaningFee }
        });
        const cleaningFee = readSettingNumber('cleaning_fee', cleaningBlock?.value, PRICING.CLEANING_FEE);

        return {
            WEEKDAY_NIGHT: readSettingNumber('base_weekday_price', weekdayBlock?.value, PRICING.WEEKDAY_NIGHT),
            WEEKEND_NIGHT: readSettingNumber('base_weekend_price', weekendBlock?.value, PRICING.WEEKEND_NIGHT),
            CLEANING_FEE: cleaningFee,
            // Until the owner sets a single-room fee, rooms keep paying the
            // one cleaning fee every booking paid before the two were split.
            ROOM_CLEANING_FEE: readSettingNumber(ADD_ON_SETTING_KEYS.roomCleaningFee, roomCleaningBlock?.value, cleaningFee),
            MINIMUM_NIGHTS: readSettingNumber('minimum_nights', minNightsBlock?.value, PRICING.MINIMUM_NIGHTS),
            ROOM_MINIMUM_NIGHTS: readSettingNumber('room_minimum_nights', roomMinNightsBlock?.value, PRICING.ROOM_MINIMUM_NIGHTS),
        };
    } catch (error) {
        // Fall back to the property's defaults if content blocks don't exist
        return { ...PRICING };
    }
}

/** The cleaning fee a room or whole-house booking pays at today's settings. */
export async function getCleaningFee(isRoomBooking: boolean): Promise<number> {
    const base = await getBasePricing();
    return cleaningFeeFor(isRoomBooking, { wholeHouse: base.CLEANING_FEE, room: base.ROOM_CLEANING_FEE });
}

/** Whole-house nightly rates, for showing guests before they pick dates. */
export async function getWholeHouseRates(): Promise<{ weekday: number; weekend: number }> {
    const base = await getBasePricing();
    return { weekday: base.WEEKDAY_NIGHT, weekend: base.WEEKEND_NIGHT };
}

/** The property's defaults; content blocks edited in the admin panel override them. */
export const PRICING = {
    WEEKDAY_NIGHT: PROPERTY_DEFAULTS.pricingDefaults.weekdayNight, // Mon-Thu
    WEEKEND_NIGHT: PROPERTY_DEFAULTS.pricingDefaults.weekendNight, // Fri-Sun
    CLEANING_FEE: PROPERTY_DEFAULTS.pricingDefaults.cleaningFee,
    ROOM_CLEANING_FEE: PROPERTY_DEFAULTS.pricingDefaults.cleaningFee,
    MINIMUM_NIGHTS: PROPERTY_DEFAULTS.pricingDefaults.minimumNights,
    ROOM_MINIMUM_NIGHTS: PROPERTY_DEFAULTS.pricingDefaults.roomMinimumNights, // single-room stays
};

/** Pool heating settings. Fails closed: if they can't be read, the add-on is not offered. */
export async function getPoolHeatSettings(): Promise<PoolHeatSettings> {
    try {
        const blocks = await prisma.contentBlock.findMany({
            where: { key: { in: [
                ADD_ON_SETTING_KEYS.poolHeatEnabled,
                ADD_ON_SETTING_KEYS.poolHeatFirstDay,
                ADD_ON_SETTING_KEYS.poolHeatExtraDay,
            ] } },
            select: { key: true, value: true },
        });
        return parsePoolHeatSettings(Object.fromEntries(blocks.map(b => [b.key, b.value])));
    } catch (error) {
        console.error('Failed to load pool heating settings — not offering it:', error);
        return { ...DEFAULT_POOL_HEAT_SETTINGS, enabled: false };
    }
}

/** The "stay 7, pay for 5" deal. Fails closed: if it can't be read, stays are full price. */
export async function getFreeNightsSettings(): Promise<FreeNightsSettings> {
    try {
        const blocks = await prisma.contentBlock.findMany({
            where: { key: { in: Object.values(FREE_NIGHTS_KEYS) } },
            select: { key: true, value: true },
        });
        return parseFreeNightsSettings(Object.fromEntries(blocks.map(b => [b.key, b.value])));
    } catch (error) {
        console.error('Failed to load the free nights deal — quoting full price:', error);
        return { enabled: false, blackouts: [] };
    }
}

/** Booking constraints that go with a quote, so callers need not re-read them. */
export interface QuoteConstraints {
    minimumNights: number;
    /** 0 means "no room-specific cap" — the property-wide max_guests applies. */
    maxGuests: number;
}

export interface PriceBreakdown {
    /** Everything the guest pays, occupancy tax included. */
    total: number;
    /** Rent + cleaning + pool heating − discount, before tax. */
    subtotal: number;
    tax: TaxBreakdown;
    accommodationTotal: number;
    cleaningFee: number;
    /** Days of pool heating the guest chose (0 = none). */
    poolHeatDays: number;
    /** What those days cost, dollars. */
    poolHeatFee: number;
    /** What the booking form needs to offer pool heating for this stay. */
    poolHeat: {
        available: boolean;
        maxDays: number;
        firstDayPrice: number;
        extraDayPrice: number;
    };
    nights: number;
    weekdayNights: number;
    weekendNights: number;
    /** What comes off the rent: the free nights or the coupon, never both. */
    discountAmount: number;
    couponId?: string;
    /** Nights this stay gets free (0 = no deal, or a coupon saved more). */
    freeNights: number;
    /** Nights that could be added to the end of this stay at no extra rent. */
    extraFreeNights: number;
    /** The guest's coupon is valid, but the free nights save at least as much. */
    couponBeaten: boolean;
    currency: string;
    /** Null for a whole-property booking. */
    roomId: string | null;
    roomSlug: string | null;
    roomName: string | null;
    constraints: QuoteConstraints;
}

export interface QuoteOptions {
    couponCode?: string;
    /** Omit (or pass null) to quote the whole property, as before. */
    roomSlug?: string | null;
    /** Days of pool heating the guest picked, 0 to the number of nights. */
    poolHeatDays?: number | string | null;
}

/**
 * Resolve a bookable room by slug.
 *
 * The Room row is authoritative for price, capacity and whether the room is on
 * the market. A room still listed in the code config has seed prices, so a
 * database that has not been seeded yet still returns a quote instead of
 * failing the guest at checkout; a room the owner added has none, and cannot
 * be sold until it has a row.
 */
async function resolveRoomPricing(roomSlug: string) {
    const room = await getBookableRoomBySlug(roomSlug);
    if (!room) {
        throw new QuoteError('Unknown room');
    }

    const { rooms } = await getPricingData();
    const dbRoom = rooms.find(r => r.slug === roomSlug);

    if (dbRoom ? !dbRoom.isActive : !room.seedRate) {
        throw new QuoteError('That room is not currently available to book');
    }

    return {
        id: (dbRoom?.id as string | undefined) ?? null,
        slug: roomSlug,
        name: (dbRoom?.name as string | undefined) ?? room.title,
        weekdayPrice: dbRoom ? Number(dbRoom.weekdayPrice) : room.seedRate!.weekdayPrice,
        weekendPrice: dbRoom ? Number(dbRoom.weekendPrice) : room.seedRate!.weekendPrice,
        maxGuests: dbRoom ? Number(dbRoom.maxGuests) : room.seedRate!.maxGuests,
    };
}

export async function calculateQuote(
    rawStartDate: Date,
    rawEndDate: Date,
    options: QuoteOptions | string = {}
): Promise<PriceBreakdown> {
    // Stay dates are calendar days at midnight UTC (see stay-dates.ts). All
    // day math below is UTC so the server's own zone cannot shift a night.
    const startDate = normalizeStayDate(rawStartDate);
    const endDate = normalizeStayDate(rawEndDate);
    // This used to take `couponCode` as a third positional argument.
    const opts: QuoteOptions = typeof options === 'string' ? { couponCode: options } : options;
    const { couponCode, roomSlug, poolHeatDays: rawPoolHeatDays } = opts;

    const days = stayNights(startDate, endDate);
    const nights = days.length;

    // Get cached pricing data and base pricing
    const [pricingData, basePricing, taxSettings, poolHeatSettings, freeNightsSettings] = await Promise.all([
        getPricingData(),
        getBasePricing(),
        getTaxSettings(),
        getPoolHeatSettings(),
        getFreeNightsSettings(),
    ]);

    const heat = parsePoolHeatDays(rawPoolHeatDays, nights, poolHeatSettings);
    if (!heat.ok) {
        throw new QuoteError(heat.error);
    }
    const heatFee = poolHeatFee(heat.days, poolHeatSettings);

    const room = roomSlug ? await resolveRoomPricing(roomSlug) : null;

    const weekdayRate = room ? room.weekdayPrice : basePricing.WEEKDAY_NIGHT;
    const weekendRate = room ? room.weekendPrice : basePricing.WEEKEND_NIGHT;

    // Filter special rates that overlap with the booking, then narrow by scope.
    // A property-wide rate with a fixed pricePerNight is a whole-house price, so
    // it must not be charged for a single room — only its multiplier carries
    // over. A rate attached to this room always wins over a property-wide one.
    const overlapping = pricingData.specialRates.filter(rate =>
        rate.startDate <= endDate && rate.endDate >= startDate
    );
    const propertyRates = overlapping.filter(rate => !rate.roomId);
    const roomRates = room?.id
        ? overlapping.filter(rate => rate.roomId === room.id)
        : [];

    // Whole house only: one booked room closes the house to everyone else.
    const getsFreeNights = !room && dealApplies(days, freeNightsSettings);
    let freeNightsValue = 0;

    let accommodationTotal = 0;
    let weekdayNights = 0;
    let weekendNights = 0;

    for (const [index, day] of days.entries()) {
        const covers = (rate: any) => isWithinInterval(day, { start: rate.startDate, end: rate.endDate });
        const roomRate = roomRates.find(covers);
        const propertyRate = propertyRates.find(covers);

        const dayOfWeek = day.getUTCDay();
        const isWeekend = dayOfWeek === 0 || dayOfWeek >= 5; // Fri, Sat, Sun
        const baseNightly = isWeekend ? weekendRate : weekdayRate;

        let nightlyPrice = baseNightly;

        if (roomRate) {
            if (roomRate.pricePerNight) {
                nightlyPrice = roomRate.pricePerNight;
            } else if (roomRate.multiplier) {
                nightlyPrice = baseNightly * roomRate.multiplier;
            }
        } else if (propertyRate) {
            if (room) {
                // Only the relative part of a property-wide rate reaches a room.
                if (propertyRate.multiplier) {
                    nightlyPrice = baseNightly * propertyRate.multiplier;
                }
            } else if (propertyRate.pricePerNight) {
                nightlyPrice = propertyRate.pricePerNight;
            } else if (propertyRate.multiplier) {
                nightlyPrice = baseNightly * propertyRate.multiplier;
            }
        }

        accommodationTotal += nightlyPrice;
        if (getsFreeNights && isFreeNight(index)) freeNightsValue += nightlyPrice;

        if (isWeekend) weekendNights++;
        else weekdayNights++;
    }

    let discountAmount = 0;
    let validCouponId: string | undefined = undefined;

    if (couponCode) {
        const coupon = pricingData.coupons.find(c => c.code === couponCode);

        if (coupon && coupon.isActive) {
            const now = new Date();
            if (
                (!coupon.validFrom || coupon.validFrom <= now) &&
                (!coupon.validUntil || coupon.validUntil >= now) &&
                (!coupon.maxUses || coupon.usedCount < coupon.maxUses)
            ) {
                if (coupon.discountType === 'PERCENT') {
                    discountAmount = accommodationTotal * (coupon.value / 100);
                } else if (coupon.discountType === 'FIXED') {
                    discountAmount = coupon.value;
                }
                validCouponId = coupon.id;
            } else {
                throw new QuoteError("Invalid or expired coupon");
            }
        } else {
            throw new QuoteError("Invalid or expired coupon");
        }
    }

    // Work in whole cents from here on. Stripe charges each line rounded to the
    // cent, and refunds are computed from the stored total, so the total must be
    // exactly the sum of those rounded lines (a 12.5% coupon is half a cent off).
    accommodationTotal = toCents(accommodationTotal) / 100;
    // Cap discount at accommodation total
    discountAmount = Math.min(toCents(discountAmount), toCents(accommodationTotal)) / 100;

    // One discount per stay, whichever saves more. On a tie the free nights
    // win, so the guest's coupon is not used up for nothing.
    freeNightsValue = toCents(freeNightsValue) / 100;
    const freeNightsWin = freeNightsValue > 0 && freeNightsValue >= discountAmount;
    const couponBeaten = freeNightsWin && validCouponId !== undefined;
    if (freeNightsWin) {
        discountAmount = freeNightsValue;
        validCouponId = undefined;
    }

    // One cleaning fee per booking: the whole-house fee for a buyout, the
    // single-room fee for a room. Coupons discount rent only, never fees.
    const cleaningFee = toCents(cleaningFeeFor(!!room, {
        wholeHouse: basePricing.CLEANING_FEE,
        room: basePricing.ROOM_CLEANING_FEE,
    })) / 100;
    const heatCharge = toCents(heatFee) / 100;
    const subtotalCents = toCents(accommodationTotal - discountAmount) + toCents(cleaningFee) + toCents(heatCharge);
    const subtotal = subtotalCents / 100;
    const tax = calculateTax(
        { accommodationTotal, discountAmount, cleaningFee, poolHeatFee: heatCharge, nights },
        taxSettings
    );
    // Same lines, same rounding, as the Stripe Checkout session.
    const total = (subtotalCents + toCents(tax.totAmount) + toCents(tax.assessmentAmount)) / 100;

    return {
        total,
        subtotal,
        tax,
        accommodationTotal,
        cleaningFee,
        poolHeatDays: heat.days,
        poolHeatFee: heatCharge,
        poolHeat: {
            available: poolHeatSettings.enabled && maxPoolHeatDays(nights, poolHeatSettings) > 0,
            maxDays: maxPoolHeatDays(nights, poolHeatSettings),
            firstDayPrice: poolHeatSettings.firstDayPrice,
            extraDayPrice: poolHeatSettings.extraDayPrice,
        },
        nights,
        weekdayNights,
        weekendNights,
        discountAmount,
        couponId: validCouponId,
        freeNights: freeNightsWin ? freeNightCount(nights) : 0,
        // With a coupon on, the next nights would change which discount wins.
        extraFreeNights: room || validCouponId ? 0 : extraFreeNights(days, freeNightsSettings),
        couponBeaten,
        currency: 'usd',
        roomId: room?.id ?? null,
        roomSlug: room?.slug ?? null,
        roomName: room?.name ?? null,
        constraints: {
            minimumNights: room ? basePricing.ROOM_MINIMUM_NIGHTS : basePricing.MINIMUM_NIGHTS,
            maxGuests: room ? room.maxGuests : 0,
        },
    };
}
