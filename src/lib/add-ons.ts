/**
 * Optional extras a guest can add to a booking, and the cleaning fee split
 * between whole-house and single-room stays.
 *
 * Kept free of Prisma so the math can be unit-tested and shared by the quote,
 * the checkout and the booking modal without drifting apart.
 */

/** ContentBlock keys the owner edits in Admin → Settings → Pricing. */
export const ADD_ON_SETTING_KEYS = {
    poolHeatEnabled: 'pool_heat_enabled',
    poolHeatFirstDay: 'pool_heat_first_day_price',
    poolHeatExtraDay: 'pool_heat_extra_day_price',
    roomCleaningFee: 'room_cleaning_fee',
} as const;

export type PoolHeatSettings = {
    /** Owner can switch the offer off (e.g. in summer) without losing the prices. */
    enabled: boolean;
    /** Price of the first heated day, dollars. */
    firstDayPrice: number;
    /** Price of each heated day after the first, dollars. */
    extraDayPrice: number;
};

export const DEFAULT_POOL_HEAT_SETTINGS: PoolHeatSettings = {
    enabled: true,
    firstDayPrice: 300,
    extraDayPrice: 150,
};

function parseMoney(raw: string | undefined, fallback: number): number {
    if (raw === undefined || raw.trim() === '') return fallback;
    const n = parseFloat(raw);
    // A negative or non-numeric price is a typo; fall back rather than charge it.
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function parsePoolHeatSettings(byKey: Record<string, string | undefined>): PoolHeatSettings {
    const d = DEFAULT_POOL_HEAT_SETTINGS;
    return {
        enabled: (byKey[ADD_ON_SETTING_KEYS.poolHeatEnabled]?.trim() ?? String(d.enabled)) !== 'false',
        firstDayPrice: parseMoney(byKey[ADD_ON_SETTING_KEYS.poolHeatFirstDay], d.firstDayPrice),
        extraDayPrice: parseMoney(byKey[ADD_ON_SETTING_KEYS.poolHeatExtraDay], d.extraDayPrice),
    };
}

/**
 * The most heated days a guest can buy: one per night of the stay.
 * Returns 0 when the offer is switched off.
 */
export function maxPoolHeatDays(nights: number, settings: PoolHeatSettings): number {
    if (!settings.enabled) return 0;
    return Math.max(0, Math.floor(nights));
}

/**
 * Validate the guest's choice. Anything that is not a whole number from 0 to
 * the number of nights is rejected rather than rounded, so the guest is never
 * charged for days they did not pick.
 */
export function parsePoolHeatDays(
    raw: unknown,
    nights: number,
    settings: PoolHeatSettings
): { ok: true; days: number } | { ok: false; error: string } {
    if (raw === undefined || raw === null || raw === '' || raw === 0 || raw === '0') {
        return { ok: true, days: 0 };
    }
    const days = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
    if (!Number.isInteger(days) || days < 0) {
        return { ok: false, error: 'Pool heating days must be a whole number' };
    }
    if (!settings.enabled) {
        return { ok: false, error: 'Pool heating is not available right now' };
    }
    const max = maxPoolHeatDays(nights, settings);
    if (days > max) {
        return { ok: false, error: `Pool heating can be added for up to ${max} day${max === 1 ? '' : 's'} on this stay` };
    }
    return { ok: true, days };
}

/** First day at the first-day price, every day after at the extra-day price. */
export function poolHeatFee(days: number, settings: PoolHeatSettings): number {
    if (days <= 0) return 0;
    const fee = settings.firstDayPrice + settings.extraDayPrice * (days - 1);
    return Math.round(fee * 100) / 100;
}

/** Whole house and single rooms each have their own cleaning fee. */
export function cleaningFeeFor(
    isRoomBooking: boolean,
    fees: { wholeHouse: number; room: number }
): number {
    return isRoomBooking ? fees.room : fees.wholeHouse;
}

/** One line for emails, e.g. "Pool heating to 100°F — 2 days ($450.00)". Empty when not added. */
export function poolHeatSummary(days: number, fee: number): string {
    if (!days || days <= 0) return '';
    return `Pool heating to 100°F — ${days} day${days === 1 ? '' : 's'} ($${fee.toFixed(2)})`;
}

/**
 * What the one-line Stripe charge already covers, e.g. "includes cleaning fee,
 * occupancy tax". Lists only fees this booking actually pays; empty when none.
 */
export function chargeIncludesText(parts: { cleaningFee: number; poolHeatDays: number; taxTotal: number }): string {
    const included: string[] = [];
    if (parts.cleaningFee > 0) included.push('cleaning fee');
    if (parts.poolHeatDays > 0) included.push(`pool heating (${parts.poolHeatDays} day${parts.poolHeatDays !== 1 ? 's' : ''})`);
    if (parts.taxTotal > 0) included.push('occupancy tax');
    return included.length > 0 ? `includes ${included.join(', ')}` : '';
}
