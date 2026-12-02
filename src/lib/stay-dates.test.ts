import { describe, it, expect } from 'vitest';
import { formatStayDate, isStay, normalizeStayDate, parseStayDate, stayDayToPickerDate, stayNights, toStayDay } from './stay-dates';

// The bug: Jan 12 stored as 2027-01-12T00:00Z rendered as "Jan 11" in Pacific.
describe('formatStayDate', () => {
    const jan12 = new Date('2027-01-12T00:00:00Z');

    it('renders the stored calendar day in every style', () => {
        expect(formatStayDate(jan12)).toBe('Jan 12, 2027');
        expect(formatStayDate(jan12, 'short')).toBe('Jan 12');
        expect(formatStayDate(jan12, 'long')).toBe('January 12, 2027');
        expect(formatStayDate(jan12, 'full')).toBe('Tuesday, January 12, 2027');
    });

    it('accepts ISO strings as serialized by the API', () => {
        expect(formatStayDate('2027-02-02T00:00:00.000Z', 'short')).toBe('Feb 2');
        expect(formatStayDate('2027-02-05', 'short')).toBe('Feb 5');
    });

    it('does not shift across a year boundary', () => {
        expect(formatStayDate('2027-01-01T00:00:00Z')).toBe('Jan 1, 2027');
    });

    it('ignores the process time zone', () => {
        const original = process.env.TZ;
        try {
            process.env.TZ = 'America/Los_Angeles';
            expect(formatStayDate(jan12)).toBe('Jan 12, 2027');
            // Sanity: the old local-zone formatting really was a day early here.
            expect(jan12.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Los_Angeles' })).toBe('Jan 11');
        } finally {
            process.env.TZ = original;
        }
    });
});

// ---------------------------------------------------------------------------
// Storage: every stay date is midnight UTC of the calendar day the guest picked.
// ---------------------------------------------------------------------------

/** Run `fn` with the process in another time zone (Node re-reads TZ on change). */
function inZone<T>(tz: string, fn: () => T): T {
    const original = process.env.TZ;
    process.env.TZ = tz;
    try {
        return fn();
    } finally {
        if (original === undefined) delete process.env.TZ;
        else process.env.TZ = original;
    }
}

const ZONES = ['America/Los_Angeles', 'Pacific/Honolulu', 'UTC', 'Europe/Berlin', 'Asia/Tokyo', 'Pacific/Auckland', 'Pacific/Kiritimati'];

describe('test harness', () => {
    it('really switches zones (otherwise the zone tests prove nothing)', () => {
        expect(inZone('Europe/Berlin', () => new Date(2027, 1, 2).toISOString())).toBe('2027-02-01T23:00:00.000Z');
        expect(inZone('America/Los_Angeles', () => new Date(2027, 1, 2).toISOString())).toBe('2027-02-02T08:00:00.000Z');
    });
});

describe('toStayDay (browser → API)', () => {
    it.each(ZONES)('sends the picked calendar day unchanged in %s', (tz) => {
        inZone(tz, () => {
            // What react-day-picker hands us: local midnight of the clicked day.
            const picked = new Date(2027, 1, 2);
            expect(toStayDay(picked)).toBe('2027-02-02');
        });
    });
});

describe('parseStayDate (API input → stored Date)', () => {
    it('stores a yyyy-MM-dd day as midnight UTC', () => {
        expect(parseStayDate('2027-02-02')?.toISOString()).toBe('2027-02-02T00:00:00.000Z');
    });

    // Kiritimati (+14) is the one listed zone outside what rounding can recover.
    it.each(ZONES.filter(z => z !== 'Pacific/Kiritimati'))('recovers the intended day from a local-midnight ISO string sent from %s', (tz) => {
        // Old clients (a tab opened before deploy) still send JSON-serialized
        // local midnights: 08:00Z from Pacific, the previous day 23:00Z from Berlin.
        const legacy = inZone(tz, () => JSON.parse(JSON.stringify(new Date(2027, 1, 2))) as string);
        expect(parseStayDate(legacy)?.toISOString()).toBe('2027-02-02T00:00:00.000Z');
    });

    it('rejects junk and impossible days', () => {
        expect(parseStayDate(undefined)).toBeNull();
        expect(parseStayDate(null)).toBeNull();
        expect(parseStayDate(42)).toBeNull();
        expect(parseStayDate('')).toBeNull();
        expect(parseStayDate('tomorrow')).toBeNull();
        expect(parseStayDate('2027-02-30')).toBeNull();
        expect(parseStayDate('2027-13-01')).toBeNull();
    });
});

describe('normalizeStayDate', () => {
    it('snaps legacy stored values to the nearest UTC midnight', () => {
        expect(normalizeStayDate(new Date('2027-02-02T08:00:00Z')).toISOString()).toBe('2027-02-02T00:00:00.000Z');
        expect(normalizeStayDate(new Date('2027-02-01T23:00:00Z')).toISOString()).toBe('2027-02-02T00:00:00.000Z');
        expect(normalizeStayDate(new Date('2027-02-02T00:00:00Z')).toISOString()).toBe('2027-02-02T00:00:00.000Z');
        // Hawaii (−10) and New Zealand summer (+13).
        expect(normalizeStayDate(new Date('2027-02-02T10:00:00Z')).toISOString()).toBe('2027-02-02T00:00:00.000Z');
        expect(normalizeStayDate(new Date('2027-02-01T11:00:00Z')).toISOString()).toBe('2027-02-02T00:00:00.000Z');
    });
});

describe('stayNights', () => {
    it('lists each night as a UTC midnight, check-out day excluded', () => {
        const nights = stayNights(new Date('2027-02-05T00:00:00Z'), new Date('2027-02-08T00:00:00Z'));
        expect(nights.map(d => d.toISOString().slice(0, 10))).toEqual(['2027-02-05', '2027-02-06', '2027-02-07']);
    });

    it('is the same in every server zone, across a DST change', () => {
        // US DST starts 2027-03-14.
        const counts = ZONES.map(tz => inZone(tz, () =>
            stayNights(new Date('2027-03-12T00:00:00Z'), new Date('2027-03-16T00:00:00Z')).length));
        expect(new Set(counts)).toEqual(new Set([4]));
    });

    it('treats legacy (non-midnight) stored values as their calendar day', () => {
        expect(stayNights(new Date('2027-02-05T08:00:00Z'), new Date('2027-02-07T08:00:00Z')).length).toBe(2);
    });
});

describe('stayDayToPickerDate (stored → react-day-picker)', () => {
    it.each(ZONES)('lands on the stored calendar day in %s', (tz) => {
        inZone(tz, () => {
            const d = stayDayToPickerDate('2027-02-02T00:00:00.000Z');
            expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2027, 1, 2, 0]);
        });
    });
});

describe('round trip: picked → sent → stored → shown → blocked', () => {
    it.each(ZONES)('keeps Feb 2 – Feb 5 for a guest in %s', (tz) => {
        inZone(tz, () => {
            const from = new Date(2027, 1, 2);
            const to = new Date(2027, 1, 5);
            const start = parseStayDate(toStayDay(from))!;
            const end = parseStayDate(toStayDay(to))!;
            expect(formatStayDate(start, 'short')).toBe('Feb 2');
            expect(formatStayDate(end, 'short')).toBe('Feb 5');
            const blocked = stayNights(start, end).map(n => stayDayToPickerDate(n).getDate());
            expect(blocked).toEqual([2, 3, 4]);
        });
    });
});

describe('isStay', () => {
    it('is false for the calendar’s first click, which sets both ends to the same day', () => {
        const day = new Date(2026, 11, 14);
        expect(isStay(day, day)).toBe(false);
        expect(isStay(new Date(2026, 11, 14, 0), new Date(2026, 11, 14, 12))).toBe(false);
    });

    it('is true once check-out is a later day', () => {
        expect(isStay(new Date(2026, 11, 14), new Date(2026, 11, 15))).toBe(true);
    });

    it('is false while either end is missing or reversed', () => {
        expect(isStay(new Date(2026, 11, 14), undefined)).toBe(false);
        expect(isStay(undefined, undefined)).toBe(false);
        expect(isStay(new Date(2026, 11, 15), new Date(2026, 11, 14))).toBe(false);
    });
});
