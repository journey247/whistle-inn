import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = { id: string; source: string; feedId: string | null; notes: string | null; startDate: Date; endDate: Date; guestName: string };

// A tiny in-memory ExternalBooking table that understands the where-clauses the sync uses.
let rows: Row[] = [];
const matches = (row: Row, where: Record<string, unknown>): boolean =>
    Object.entries(where).every(([key, cond]) => {
        if (key === 'OR') return (cond as Record<string, unknown>[]).some((w) => matches(row, w));
        if (key === 'AND') return (cond as Record<string, unknown>[]).every((w) => matches(row, w));
        const value = row[key as keyof Row];
        if (cond && typeof cond === 'object' && 'gte' in cond) return (value as Date) >= (cond as { gte: Date }).gte;
        return value === cond;
    });

// This site's own bookings, as the sync reads them.
type Stay = { status: string; startDate: Date; endDate: Date };
let stays: Stay[] = [];

const tx = {
    booking: {
        findMany: async ({ where }: { where: { status: string } }) => stays.filter((s) => s.status === where.status),
    },
    externalBooking: {
        count: async ({ where }: { where: Record<string, unknown> }) => rows.filter((r) => matches(r, where)).length,
        deleteMany: async ({ where }: { where: Record<string, unknown> }) => { rows = rows.filter((r) => !matches(r, where)); },
        createMany: async ({ data }: { data: Omit<Row, 'id'>[] }) => {
            data.forEach((d, i) => rows.push({ id: `new-${rows.length}-${i}`, ...d }));
        },
    },
    iCalFeed: { update: async () => ({}) },
};

const feeds = [
    { id: 'feedA', name: 'Airbnb Main', url: 'https://a.test/a.ics', source: 'Airbnb', lastSync: null },
    { id: 'feedB', name: 'Airbnb Annex', url: 'https://a.test/b.ics', source: 'Airbnb', lastSync: null },
];

vi.mock('./prisma', () => ({
    prisma: {
        $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
        iCalFeed: { findMany: async () => feeds },
    },
}));

const parseIcalFeed = vi.fn();
vi.mock('./ical-parser', () => ({ parseIcalFeed: (url: string) => parseIcalFeed(url) }));

const { syncAllFeeds } = await import('./ical-sync');

const day = (s: string) => new Date(`${s}T00:00:00Z`);

beforeEach(() => {
    rows = [];
    stays = [];
    parseIcalFeed.mockReset();
});

describe('syncAllFeeds', () => {
    it('keeps each feed\'s blocks when two feeds share the same source', async () => {
        parseIcalFeed.mockImplementation(async (url: string) =>
            url.endsWith('a.ics')
                ? [{ guestName: 'A', startDate: '2099-01-01', endDate: '2099-01-03' }]
                : [{ guestName: 'B', startDate: '2099-02-01', endDate: '2099-02-03' }]);

        await syncAllFeeds();
        await syncAllFeeds();

        expect(rows.map((r) => [r.feedId, r.guestName]).sort()).toEqual([['feedA', 'A'], ['feedB', 'B']]);
    });

    it('replaces rows imported before feedId existed, and leaves hand-added blocks alone', async () => {
        rows = [
            { id: 'old', source: 'Airbnb', feedId: null, notes: 'Imported from Airbnb Main iCal feed', guestName: 'Old', startDate: day('2099-03-01'), endDate: day('2099-03-02') },
            { id: 'manual', source: 'Airbnb', feedId: null, notes: 'Owner hold', guestName: 'Nora', startDate: day('2099-04-01'), endDate: day('2099-04-02') },
        ];
        parseIcalFeed.mockResolvedValue([{ guestName: 'New', startDate: '2099-05-01', endDate: '2099-05-02' }]);

        await syncAllFeeds();

        const names = rows.map((r) => r.guestName).sort();
        expect(names).toEqual(['New', 'New', 'Nora']);
    });
});

/**
 * Airbnb imports this site's calendar, closes those nights, and can export them
 * back as "Not available". Imported blocks are whole-property, so one room sold
 * here would close the other four.
 */
describe('nights Airbnb closed because of our own bookings', () => {
    const paid = (start: string, end: string): Stay => ({ status: 'paid', startDate: day(start), endDate: day(end) });
    const block = (startDate: string, endDate: string) => ({ guestName: 'Airbnb (Not available)', startDate, endDate });
    const blocksOf = (feedId: string) => rows
        .filter((r) => r.feedId === feedId)
        .map((r) => [r.startDate.toISOString().slice(0, 10), r.endDate.toISOString().slice(0, 10)]);

    it('does not import the echo of a paid booking', async () => {
        stays = [paid('2099-06-10', '2099-06-12')];
        parseIcalFeed.mockResolvedValue([block('2099-06-10', '2099-06-12')]);

        await syncAllFeeds();

        expect(blocksOf('feedA')).toEqual([]);
    });

    it('keeps the rest of a longer block that swallowed the echo', async () => {
        stays = [paid('2099-06-10', '2099-06-12')];
        parseIcalFeed.mockResolvedValue([block('2099-06-08', '2099-06-15')]);

        await syncAllFeeds();

        expect(blocksOf('feedA')).toEqual([['2099-06-08', '2099-06-10'], ['2099-06-12', '2099-06-15']]);
    });

    it('still imports a real Airbnb reservation over the same nights', async () => {
        stays = [paid('2099-06-10', '2099-06-12')];
        parseIcalFeed.mockResolvedValue([{ guestName: 'Reserved', startDate: '2099-06-10', endDate: '2099-06-12' }]);

        await syncAllFeeds();

        expect(blocksOf('feedA')).toEqual([['2099-06-10', '2099-06-12']]);
    });

    it('still imports a block over a booking that is not paid', async () => {
        stays = [{ ...paid('2099-06-10', '2099-06-12'), status: 'cancelled' }];
        parseIcalFeed.mockResolvedValue([block('2099-06-10', '2099-06-12')]);

        await syncAllFeeds();

        expect(blocksOf('feedA')).toEqual([['2099-06-10', '2099-06-12']]);
    });

    it('clears an echo imported earlier instead of treating the feed as empty', async () => {
        stays = [paid('2099-06-10', '2099-06-12')];
        rows = [{ id: 'echo', source: 'Airbnb', feedId: 'feedA', notes: null, guestName: 'Airbnb (Not available)', startDate: day('2099-06-10'), endDate: day('2099-06-12') }];
        parseIcalFeed.mockResolvedValue([block('2099-06-10', '2099-06-12')]);

        const results = await syncAllFeeds();

        expect(blocksOf('feedA')).toEqual([]);
        expect(results[0].skipped).toBeUndefined();
    });
});
