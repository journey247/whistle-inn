export interface ParsedBooking {
    guestName: string;
    /** Calendar day, YYYY-MM-DD. */
    startDate: string;
    /** Calendar day, YYYY-MM-DD (checkout day, exclusive). */
    endDate: string;
}

/** A feed that takes longer than this is abandoned; the next sync retries. */
export const FEED_FETCH_TIMEOUT_MS = 15_000;

/**
 * The calendar day of an iCal DTSTART/DTEND value.
 *
 * Handles both forms channels send:
 * - DATE, `20261215` (Airbnb today);
 * - DATE-TIME, `20261215T150000Z` or `20261215T150000` with a TZID parameter.
 *
 * DATE-TIME values used to go through `new Date('20261215T150000')`, which is
 * Invalid Date in JavaScript, so every such event was silently skipped and its
 * dates stayed on sale. Only the day matters for blocking a stay, so the date
 * part is taken as written. (A UTC time late enough to fall on the next UTC day
 * would be off by one, but check-in and check-out times in California are
 * 15:00–23:00Z and 18:00–19:00Z, on the same UTC day.)
 */
export function icalDay(value: string): string | null {
    const m = value.trim().match(/^(\d{4})(\d{2})(\d{2})(?:T\d{4,6}Z?)?$/);
    if (!m) return null;
    const [, y, mo, d] = m;
    const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
    // Reject impossible dates such as 20261340 instead of letting them roll over.
    if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(mo) - 1 || date.getUTCDate() !== Number(d)) {
        return null;
    }
    return `${y}-${mo}-${d}`;
}

/** Undo RFC 5545 line folding: a line break followed by a space or tab continues the line. */
function unfold(text: string): string {
    return text.replace(/\r?\n[ \t]/g, '');
}

function property(event: string, name: string): string | null {
    const m = event.match(new RegExp(`^${name}(?:;[^:\\r\\n]*)?:([^\\r\\n]*)`, 'm'));
    return m ? m[1] : null;
}

/** Parse feed text into bookings that have not ended yet. */
export function parseIcalText(text: string, now: Date = new Date()): ParsedBooking[] {
    const today = now.toISOString().slice(0, 10);
    const bookings: ParsedBooking[] = [];

    for (const block of unfold(text).split('BEGIN:VEVENT').slice(1)) {
        const end = block.indexOf('END:VEVENT');
        if (end === -1) continue;
        const event = block.slice(0, end);

        if (property(event, 'STATUS')?.trim().toUpperCase() === 'CANCELLED') continue;

        const startRaw = property(event, 'DTSTART');
        const endRaw = property(event, 'DTEND');
        if (!startRaw || !endRaw) continue;

        const startDate = icalDay(startRaw);
        const endDate = icalDay(endRaw);
        if (!startDate || !endDate) {
            console.warn(`[iCal] Skipping event with unreadable dates: ${startRaw} – ${endRaw}`);
            continue;
        }
        if (endDate <= today) continue; // already over

        bookings.push({
            guestName: property(event, 'SUMMARY')?.trim() || 'Booked',
            startDate,
            endDate,
        });
    }

    return bookings;
}

export async function parseIcalFeed(url: string): Promise<ParsedBooking[]> {
    let response: Response;
    try {
        response = await fetch(url, {
            headers: { 'User-Agent': 'WhistleInn-BookingSync/1.0' },
            signal: AbortSignal.timeout(FEED_FETCH_TIMEOUT_MS),
        });
    } catch (error) {
        throw new Error(`Failed to fetch iCal feed: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (!response.ok) {
        throw new Error(`Failed to fetch iCal feed: ${response.status}`);
    }
    return parseIcalText(await response.text());
}
