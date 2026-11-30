import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildIcs, manualBlocks } from './ical-export';
import { parseIcalFeed } from './ical-parser';

afterEach(() => vi.unstubAllGlobals());

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const created = new Date('2026-11-01T12:00:00Z');

const external = [
    { id: 'a1', source: 'Airbnb', startDate: day('2026-12-24'), endDate: day('2026-12-27'), createdAt: created },
    { id: 'm1', source: 'Blocked', startDate: day('2027-01-10'), endDate: day('2027-01-12'), createdAt: created },
    { id: 'm2', source: 'Phone', startDate: day('2027-03-01'), endDate: day('2027-03-04'), createdAt: created },
];

describe('manualBlocks', () => {
    it('keeps owner blocks and drops rows that came from an imported feed', () => {
        expect(manualBlocks(external, ['Airbnb']).map(b => b.id)).toEqual(['m1', 'm2']);
    });

    it('matches feed sources case- and space-insensitively', () => {
        expect(manualBlocks(external, [' airbnb ']).map(b => b.id)).toEqual(['m1', 'm2']);
    });

    it('drops every source that has a feed', () => {
        expect(manualBlocks(external, ['Airbnb', 'Phone']).map(b => b.id)).toEqual(['m1']);
    });
});

describe('buildIcs', () => {
    const ics = buildIcs({
        propertyName: 'Whistle Inn',
        now: new Date('2026-11-29T18:00:00Z'),
        bookings: [{
            id: 'b1', startDate: day('2027-02-02'), endDate: day('2027-02-05'),
            createdAt: created, updatedAt: created, room: null,
        }],
        blocks: manualBlocks(external, ['Airbnb']),
    });

    it('exports paid bookings and manual blocks, not imported Airbnb rows', () => {
        expect(ics).toContain('UID:b1@whistleinn.com');
        expect(ics).toContain('UID:block-m1@whistleinn.com');
        expect(ics).toContain('UID:block-m2@whistleinn.com');
        expect(ics).not.toContain('a1');
        expect(ics).toContain('DTSTART;VALUE=DATE:20270110');
        expect(ics).toContain('DTEND;VALUE=DATE:20270112');
    });

    it('leaks no guest names or notes for blocks', () => {
        expect(ics).toContain('SUMMARY:Not available (Whistle Inn)');
        expect(ics).not.toMatch(/Phone|Blocked using/);
    });

    it('uses CRLF line endings and UTC stamps', () => {
        expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
        expect(ics.endsWith('\r\nEND:VCALENDAR')).toBe(true);
        expect(ics).toContain('DTSTAMP:20261129T180000Z');
    });

    it('round-trips through our own iCal parser as the same nights', async () => {
        vi.stubGlobal('fetch', async () => new Response(ics));
        const parsed = await parseIcalFeed('https://example.test/feed.ics', 'Website');
        expect(parsed.map(p => [p.startDate, p.endDate])).toEqual([
            ['2027-02-02', '2027-02-05'],
            ['2027-01-10', '2027-01-12'],
            ['2027-03-01', '2027-03-04'],
        ]);
    });

    it('keeps the calendar day in any server time zone', () => {
        const original = process.env.TZ;
        try {
            process.env.TZ = 'America/Los_Angeles';
            const la = buildIcs({ propertyName: 'X', bookings: [], blocks: [external[1]] });
            expect(la).toContain('DTSTART;VALUE=DATE:20270110');
        } finally {
            if (original === undefined) delete process.env.TZ;
            else process.env.TZ = original;
        }
    });
});
