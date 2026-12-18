/**
 * "Stay 7 nights, pay for 5": whole-house stays get nights 6 and 7 of each of
 * the first two weeks free.
 *
 * Free nights go by position, not by a discount on the total, so adding a
 * night never makes a stay cheaper than the shorter one.
 *
 * Kept free of Prisma so the quote, the emails, the admin panel and the pages
 * share one rule.
 */
import { toStayDayUTC } from './stay-dates';

export const FREE_NIGHTS_KEYS = {
    enabled: 'free_nights_enabled',
    blackouts: 'free_nights_blackouts',
} as const;

export const FREE_NIGHTS_HEADLINE = 'Stay 7 nights, pay for 5';
export const FREE_NIGHTS_DETAIL =
    'Book the whole house and nights 6 and 7 are free. Stay two weeks and get 4 free nights. Some dates are excluded.';

/** Line added to the guest's emails; empty when the booking didn't get the deal. */
export function freeNightsEmailHtml(booking: Parameters<typeof freeNightsSummary>[0]): string {
    const summary = freeNightsSummary(booking);
    return summary && `<p><strong>Your deal:</strong> ${summary}, already taken off your total.</p>`;
}

const DAYS_PER_WEEK = 7;
const PAID_PER_WEEK = 5;
const MAX_WEEKS = 2;

/** Nights that get no deal, as `yyyy-MM-dd`, first and last both included. */
export type Blackout = { start: string; end: string };
export type FreeNightsSettings = { enabled: boolean; blackouts: Blackout[] };

/** Whether the night at `index` (0 = check-in night) is a free one. */
export function isFreeNight(index: number): boolean {
    return index < DAYS_PER_WEEK * MAX_WEEKS && index % DAYS_PER_WEEK >= PAID_PER_WEEK;
}

/** Free nights in a stay of this length: 6 → 1, 7 → 2, 14 or more → 4. */
export function freeNightCount(nights: number): number {
    let free = 0;
    for (let i = 0; i < nights; i++) if (isFreeNight(i)) free++;
    return free;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (v: unknown): v is string =>
    typeof v === 'string' && DAY.test(v)
    && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

/** The saved blackout dates, or null when the text is not a valid list. */
export function parseBlackouts(raw: unknown): Blackout[] | null {
    if (typeof raw !== 'string') return null;
    if (raw.trim() === '') return [];
    try {
        const list: unknown = JSON.parse(raw);
        if (!Array.isArray(list)) return null;
        const ok = list.every(b => b && isDay(b.start) && isDay(b.end) && b.start <= b.end);
        return ok ? list.map(b => ({ start: b.start, end: b.end })) : null;
    } catch {
        return null;
    }
}

/**
 * Off unless switched on. Unreadable blackout dates also turn it off: giving
 * away a holiday night is worse than not offering the deal.
 */
export function parseFreeNightsSettings(byKey: Record<string, string | undefined>): FreeNightsSettings {
    const blackouts = parseBlackouts(byKey[FREE_NIGHTS_KEYS.blackouts] ?? '');
    return {
        enabled: byKey[FREE_NIGHTS_KEYS.enabled]?.trim() === 'true' && blackouts !== null,
        blackouts: blackouts ?? [],
    };
}

const isBlackedOut = (night: Date, blackouts: Blackout[]) => {
    const day = toStayDayUTC(night);
    return blackouts.some(b => day >= b.start && day <= b.end);
};

/** Whether a whole-house stay over these nights gets the deal. */
export function dealApplies(nights: Date[], settings: FreeNightsSettings): boolean {
    return settings.enabled && !nights.some(n => isBlackedOut(n, settings.blackouts));
}

/** How many nights could be added right after this stay at no extra rent. */
export function extraFreeNights(nights: Date[], settings: FreeNightsSettings): number {
    if (nights.length === 0 || !dealApplies(nights, settings)) return 0;
    const last = nights[nights.length - 1].getTime();
    let extra = 0;
    while (
        isFreeNight(nights.length + extra)
        && !isBlackedOut(new Date(last + (extra + 1) * 86_400_000), settings.blackouts)
    ) extra++;
    return extra;
}

/** "2 nights free" */
export function freeNightsLabel(count: number): string {
    return `${count} night${count === 1 ? '' : 's'} free`;
}

/** "2 nights free (−$1,300.00)" for a stored booking that got the deal; empty for any other. */
export function freeNightsSummary(booking: {
    startDate: Date; endDate: Date; roomId: string | null; couponId: string | null; discount: number;
}): string {
    if (booking.roomId || booking.couponId || !(booking.discount > 0)) return '';
    const count = freeNightCount(Math.round((booking.endDate.getTime() - booking.startDate.getTime()) / 86_400_000));
    if (count === 0) return '';
    const amount = booking.discount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${freeNightsLabel(count)} (−$${amount})`;
}
