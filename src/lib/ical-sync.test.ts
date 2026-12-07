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

const tx = {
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
