/**
 * The calendar feed other channels (Airbnb, VRBO) import to learn which nights
 * are taken here. Served at /api/calendar/ical.
 *
 * It carries two kinds of events:
 *  - paid direct bookings, and
 *  - nights the owner blocked by hand (admin calendar "Block dates", or a stay
 *    she typed in herself).
 *
 * Blocks that came IN from another channel's feed are left out. Sending
 * Airbnb's own events back to Airbnb would make it block those nights on its
 * own calendar, and that echo would linger after the real booking is
 * cancelled.
 */
import { toStayDayUTC } from '@/lib/stay-dates';

export type ExportBooking = {
    id: string;
    startDate: Date;
    endDate: Date;
    createdAt: Date;
    updatedAt: Date;
    room: { name: string } | null;
};

export type ExportBlock = {
    id: string;
    source: string;
    startDate: Date;
    endDate: Date;
    createdAt: Date;
};

/** Manual blocks are external rows whose source is not fed by any imported calendar. */
export function manualBlocks<T extends { source: string }>(blocks: T[], feedSources: string[]): T[] {
    const imported = new Set(feedSources.map(s => s.trim().toLowerCase()));
    return blocks.filter(b => !imported.has(b.source.trim().toLowerCase()));
}

/** `yyyyMMdd` of a stored stay date — its UTC calendar day, whatever the server zone. */
function icsDay(date: Date): string {
    return toStayDayUTC(date).replace(/-/g, '');
}

/** `yyyyMMddTHHmmssZ` in UTC. */
function icsStamp(date: Date): string {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function event(lines: string[]): string {
    return ['BEGIN:VEVENT', ...lines, 'STATUS:CONFIRMED', 'END:VEVENT'].join('\r\n');
}

export function buildIcs(opts: {
    propertyName: string;
    bookings: ExportBooking[];
    blocks: ExportBlock[];
    now?: Date;
}): string {
    const { propertyName, bookings, blocks } = opts;
    const now = icsStamp(opts.now ?? new Date());

    const events: string[] = [];

    for (const b of bookings) {
        // Single-room bookings are exported too, and deliberately: the OTA
        // listings are for the entire house, so one room being sold here does
        // make those listings unsellable for those nights. The room name is
        // included so the block is explicable on the other side.
        const summary = b.room ? `Reserved — ${b.room.name} (${propertyName})` : `Reserved (${propertyName})`;
        events.push(event([
            `UID:${b.id}@whistleinn.com`,
            `DTSTAMP:${now}`,
            `DTSTART;VALUE=DATE:${icsDay(b.startDate)}`,
            `DTEND;VALUE=DATE:${icsDay(b.endDate)}`,
            `SUMMARY:${summary}`,
            'DESCRIPTION:Direct booking from website.',
            `CREATED:${icsStamp(b.createdAt)}`,
            `LAST-MODIFIED:${icsStamp(b.updatedAt)}`,
        ]));
    }

    for (const b of blocks) {
        // No guest name or notes: this feed is readable by anyone with the URL.
        events.push(event([
            `UID:block-${b.id}@whistleinn.com`,
            `DTSTAMP:${now}`,
            `DTSTART;VALUE=DATE:${icsDay(b.startDate)}`,
            `DTEND;VALUE=DATE:${icsDay(b.endDate)}`,
            `SUMMARY:Not available (${propertyName})`,
            'DESCRIPTION:Blocked by the owner on the website.',
            `CREATED:${icsStamp(b.createdAt)}`,
        ]));
    }

    return [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        `PRODID:-//${propertyName}//Website Booking System//EN`,
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        ...events,
        'END:VCALENDAR',
    ].join('\r\n');
}
