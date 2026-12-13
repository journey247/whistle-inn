/**
 * House facts that the owner edits in admin but that also appear inside
 * hand-written copy (guides, FAQ). The copy holds a token; the live value is
 * filled in when the page renders, so a change in admin can't leave a guide
 * quoting an old time. (2026-12-12: guides said 4 pm check-in and quiet hours
 * to 10 am after admin had moved to 3 pm and 7 am.)
 */
import type { Property } from '@/lib/property-schema';
import { freeCancellationWindow } from '@/lib/cancellationPolicy';

type HouseFacts = Pick<Property, 'checkinTime' | 'checkoutTime' | 'houseRules' | 'cancellation'>;

/** "15:00" → "3 pm", "09:30" → "9:30 am" */
export function shortTime(hhmm: string): string {
    const [h, m] = hhmm.split(':').map(Number);
    const hour = h % 12 || 12;
    return `${hour}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}

const TIME = String.raw`(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b\.?`;
const QUIET_RE = new RegExp(String.raw`quiet hours\b[^\n\d]*${TIME}\s*(?:to|until|[-–—])\s*${TIME}`, 'i');

/**
 * Finishes the sentence "Quiet hours are …" from the owner's house rules.
 * Points at the rules when they don't state the hours in a form we can read.
 */
export function quietHours(houseRules: string): string {
    const m = QUIET_RE.exec(houseRules);
    if (!m) return 'set out in the house rules';
    const time = (h: string, min: string | undefined, half: string) =>
        `${Number(h)}${min && min !== '00' ? `:${min}` : ''} ${half.toLowerCase()}m`;
    return `${time(m[1], m[2], m[3])} to ${time(m[4], m[5], m[6])}`;
}

/** Replace {checkin}, {checkout}, {quietHours} and {freeCancellation} in every string of a piece of copy. */
export function fillHouseFacts<T>(copy: T, p: HouseFacts): T {
    const values: Record<string, string> = {
        checkin: shortTime(p.checkinTime),
        checkout: shortTime(p.checkoutTime),
        quietHours: quietHours(p.houseRules),
        freeCancellation: freeCancellationWindow(p.cancellation),
    };
    const fill = (v: unknown): unknown => {
        if (typeof v === 'string') return v.replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all);
        if (Array.isArray(v)) return v.map(fill);
        if (v && typeof v === 'object') {
            return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]));
        }
        return v;
    };
    return fill(copy) as T;
}
