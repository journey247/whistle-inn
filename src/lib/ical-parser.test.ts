import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseIcalFeed } from './ical-parser';

const feed = (...events: string[]) => [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//EN',
    ...events,
    'END:VCALENDAR',
].join('\r\n');

const event = (lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');

function serve(body: string) {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(body, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('parseIcalFeed', () => {
    it('reads all-day (DATE) events, as Airbnb sends them', async () => {
        serve(feed(event(['DTSTART;VALUE=DATE:20991210', 'DTEND;VALUE=DATE:20991214', 'SUMMARY:Reserved'])));
        expect(await parseIcalFeed('https://example.test/a.ics')).toEqual([
            { guestName: 'Reserved', startDate: '2099-12-10', endDate: '2099-12-14' },
        ]);
    });

    it('reads DATE-TIME events in UTC and with a TZID instead of dropping them', async () => {
        serve(feed(
            event(['DTSTART:20991215T230000Z', 'DTEND:20991218T190000Z', 'SUMMARY:VRBO guest']),
            event(['DTSTART;TZID=America/Los_Angeles:20991220T150000', 'DTEND;TZID=America/Los_Angeles:20991222T110000', 'SUMMARY:Booking.com']),
        ));
        expect(await parseIcalFeed('https://example.test/b.ics')).toEqual([
            { guestName: 'VRBO guest', startDate: '2099-12-15', endDate: '2099-12-18' },
            { guestName: 'Booking.com', startDate: '2099-12-20', endDate: '2099-12-22' },
        ]);
    });

    it('reads folded lines and skips cancelled and finished events', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2099-06-01T12:00:00Z'));
        serve(feed(
            event(['DTSTART;VALUE=DATE:20990610', 'DTEND;VALUE=DATE:20990612', 'SUMMARY:A long name that', ' continues here']),
            event(['DTSTART;VALUE=DATE:20990620', 'DTEND;VALUE=DATE:20990622', 'STATUS:CANCELLED']),
            event(['DTSTART;VALUE=DATE:20990520', 'DTEND;VALUE=DATE:20990601', 'SUMMARY:Checked out today']),
        ));
        expect(await parseIcalFeed('https://example.test/c.ics')).toEqual([
            { guestName: 'A long name thatcontinues here', startDate: '2099-06-10', endDate: '2099-06-12' },
        ]);
    });

    it('gives up on a feed that does not answer within the time limit', async () => {
        const fetchMock = serve(feed());
        await parseIcalFeed('https://example.test/d.ics');
        expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    });
});
