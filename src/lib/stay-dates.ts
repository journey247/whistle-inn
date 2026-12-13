/**
 * Formatting for booking (stay) dates.
 *
 * Booking start/end dates are calendar days, stored as midnight UTC. Formatting
 * them in the viewer's or server's local zone (Pacific) shifts them a day early,
 * so every guest- or owner-facing stay date goes through here and is rendered
 * in UTC — the same stored date reads the same on every page and email.
 */

export type StayDateStyle = 'short' | 'medium' | 'long' | 'full';

const STYLES: Record<StayDateStyle, Intl.DateTimeFormatOptions> = {
    /** Feb 2 */
    short: { month: 'short', day: 'numeric' },
    /** Feb 2, 2027 */
    medium: { month: 'short', day: 'numeric', year: 'numeric' },
    /** February 2, 2027 */
    long: { month: 'long', day: 'numeric', year: 'numeric' },
    /** Tuesday, February 2, 2027 */
    full: { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
};

export function formatStayDate(date: Date | string, style: StayDateStyle = 'medium'): string {
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleDateString('en-US', { ...STYLES[style], timeZone: 'UTC' });
}

// ---------------------------------------------------------------------------
// Storage and calendar math.
//
// A stay date is a calendar day, not an instant. It is stored as midnight UTC
// of that day, and all day arithmetic is done in UTC, so neither the guest's
// time zone nor the server's can move it.
//
// The browser's date picker works in local time: it hands back local midnight
// of the clicked day. Sending that as an instant made a Pacific guest store
// 08:00Z and a guest east of UTC store the previous day. So the browser sends
// the day as `yyyy-MM-dd` (`toStayDay`), the server parses it (`parseStayDate`),
// and stored days are turned back into local picker dates (`stayDayToPickerDate`).
// ---------------------------------------------------------------------------

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const STAY_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Browser side: the local calendar day of a picker date, as `yyyy-MM-dd`. */
export function toStayDay(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/**
 * Browser side: whether two picker dates make a stay of at least one night.
 * The calendar's first click sets both ends to the same day, which is not one.
 */
export function isStay(from: Date | undefined, to: Date | undefined): boolean {
    return !!from && !!to && toStayDay(from) < toStayDay(to);
}

/** Server side: a stored stay date as `yyyy-MM-dd` (its UTC calendar day). */
export function toStayDayUTC(date: Date): string {
    return normalizeStayDate(date).toISOString().slice(0, 10);
}

/**
 * Snap an instant to the UTC midnight of the calendar day it most likely meant.
 *
 * A guest's local midnight on day D is D 00:00Z minus their UTC offset. Offsets
 * span 26 hours (−12 to +14), more than one day, so no single rule recovers D
 * for every zone. Rounding with a one-hour bias covers offsets from −10:59 to
 * +13:00 — all of the Americas through Hawaii, Europe, Asia and New Zealand in
 * summer. Only −11/−12 (American Samoa) and +14 (Kiribati) lose a day. A value
 * already at midnight UTC is unchanged.
 */
export function normalizeStayDate(date: Date): Date {
    return new Date(Math.round((date.getTime() + HOUR_MS) / DAY_MS) * DAY_MS);
}

/**
 * Server side: a stay date from a request body, as midnight UTC, or null.
 *
 * Accepts `yyyy-MM-dd` (what the site sends) and, for a browser tab opened
 * before this change, a full ISO timestamp of the guest's local midnight.
 */
export function parseStayDate(input: unknown): Date | null {
    if (typeof input !== 'string' || input === '') return null;

    const day = STAY_DAY.exec(input);
    if (day) {
        const [y, m, d] = [Number(day[1]), Number(day[2]), Number(day[3])];
        const date = new Date(Date.UTC(y, m - 1, d));
        // Date.UTC rolls 2027-02-30 over to March 2; refuse it instead.
        if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
        return date;
    }

    if (!/^\d{4}-\d{2}-\d{2}T/.test(input)) return null;
    const instant = new Date(input);
    return isNaN(instant.getTime()) ? null : normalizeStayDate(instant);
}

/** The inn's clock. Check-in times and cancellation deadlines are local to the property. */
export const PROPERTY_TIME_ZONE = 'America/Los_Angeles';

/** The instant a wall-clock time ("15:00") falls on a stored stay day at the property. */
export function propertyInstant(day: Date, hhmm: string, timeZone = PROPERTY_TIME_ZONE): Date {
    const [h, m] = hhmm.split(':').map(Number);
    const wall = normalizeStayDate(day).getTime() + h * HOUR_MS + m * 60_000;
    // What the property's clock reads at `t`, written as if it were UTC.
    const clockAt = (t: number) => {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
            hour: 'numeric', minute: 'numeric', second: 'numeric',
        }).formatToParts(new Date(t));
        const v = (type: string) => Number(parts.find(p => p.type === type)!.value);
        return Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute'), v('second'));
    };
    // The second pass settles times close to a daylight-saving change.
    let t = wall - (clockAt(wall) - wall);
    t -= clockAt(t) - wall;
    return new Date(t);
}

/** Each night of a stay, as midnight UTC: check-in day up to, not including, check-out day. */
export function stayNights(startDate: Date | string, endDate: Date | string): Date[] {
    const start = normalizeStayDate(new Date(startDate)).getTime();
    const end = normalizeStayDate(new Date(endDate)).getTime();
    const nights: Date[] = [];
    for (let t = start; t < end; t += DAY_MS) nights.push(new Date(t));
    return nights;
}

/** Number of nights between two stay dates, independent of any time zone. */
export function stayNightCount(startDate: Date | string, endDate: Date | string): number {
    return Math.round((normalizeStayDate(new Date(endDate)).getTime() - normalizeStayDate(new Date(startDate)).getTime()) / DAY_MS);
}

/**
 * Browser side: a stored stay date as local midnight of the same calendar day,
 * which is what react-day-picker compares against.
 */
export function stayDayToPickerDate(date: Date | string): Date {
    const d = normalizeStayDate(new Date(date));
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}
