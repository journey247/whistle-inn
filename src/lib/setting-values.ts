/**
 * Numeric settings the owner edits in the admin panel.
 *
 * A blank, negative or non-numeric price would otherwise reach the quote as
 * NaN and break checkout, so values are checked when saved and again when read.
 */
import { FREE_NIGHTS_KEYS, parseBlackouts } from './free-nights';

type NumberRule = { label: string; min: number; integer?: boolean };

const RULES: Record<string, NumberRule> = {
    base_weekday_price: { label: 'Weekday nightly price', min: 1 },
    base_weekend_price: { label: 'Weekend nightly price', min: 1 },
    cleaning_fee: { label: 'Cleaning fee', min: 0 },
    room_cleaning_fee: { label: 'Room cleaning fee', min: 0 },
    pool_heat_first_day_price: { label: 'Pool heat first-day price', min: 0 },
    pool_heat_extra_day_price: { label: 'Pool heat extra-day price', min: 0 },
    minimum_nights: { label: 'Minimum nights', min: 1, integer: true },
    room_minimum_nights: { label: 'Room minimum nights', min: 1, integer: true },
};

function check(raw: unknown, rule: NumberRule): number | null {
    const text = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : '';
    if (!/^\d+(\.\d+)?$/.test(text)) return null;
    const n = Number(text);
    if (!Number.isFinite(n) || n < rule.min) return null;
    if (rule.integer && !Number.isInteger(n)) return null;
    return n;
}

/** Why `value` cannot be saved under `key`, or null when it is fine (or not a checked setting). */
export function settingValueError(key: string, value: unknown): string | null {
    if (key === FREE_NIGHTS_KEYS.blackouts && parseBlackouts(value) === null) {
        return 'Check the dates with no deal: each needs a first and a last night, in that order.';
    }
    const rule = RULES[key];
    if (!rule) return null;
    if (check(value, rule) !== null) return null;
    const kind = rule.integer ? 'a whole number' : 'a number';
    return `${rule.label} must be ${kind} of at least ${rule.min}.`;
}

/** The stored value of a numeric setting, or `fallback` when it is missing or unusable. */
export function readSettingNumber(key: string, raw: string | undefined | null, fallback: number): number {
    const rule = RULES[key];
    if (raw === undefined || raw === null || !rule) return fallback;
    return check(raw, rule) ?? fallback;
}
