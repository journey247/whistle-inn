import { describe, it, expect, vi, beforeEach } from 'vitest';

// Routes that take stay dates from the browser must store midnight UTC of the
// picked day, whatever zone the browser was in.

const calculateQuote = vi.fn(async (start: Date, end: Date) => ({ start, end }));
const createExternal = vi.fn(async ({ data }: { data: unknown }) => data);
const deleteExternal = vi.fn(async (_args: { where: unknown }) => ({ count: 1 }));

vi.mock('@/lib/pricing-server', () => ({ calculateQuote: (...a: [Date, Date]) => calculateQuote(...a) }));
vi.mock('@/lib/property', () => ({ getBookableRoomBySlug: async () => null }));
vi.mock('@/lib/adminAuth', () => ({ requireAdmin: async () => ({ id: 'admin' }) }));
vi.mock('@/lib/prisma', () => ({
    prisma: {
        externalBooking: {
            create: (...a: [{ data: unknown }]) => createExternal(...a),
            deleteMany: (...a: [{ where: unknown }]) => deleteExternal(...a),
        },
    },
}));

import { POST as quote } from '@/app/api/quote/route';
import { DELETE as removeBlock, POST as blockDates } from '@/app/api/admin/external-bookings/route';

const post = (body: unknown) =>
    new Request('http://test/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// A year out so the "not in the past" check passes whenever this runs.
const year = new Date().getUTCFullYear() + 1;
const START = `${year}-02-02`;
const END = `${year}-02-05`;
const iso = (d: Date) => d.toISOString();

// What an old browser tab sends: JSON-serialized local midnight.
const PACIFIC = { startDate: `${year}-02-02T08:00:00.000Z`, endDate: `${year}-02-05T08:00:00.000Z` };
const BERLIN = { startDate: `${year}-02-01T23:00:00.000Z`, endDate: `${year}-02-04T23:00:00.000Z` };

beforeEach(() => {
    calculateQuote.mockClear();
    createExternal.mockClear();
    deleteExternal.mockClear();
});

describe('/api/quote', () => {
    it.each([
        ['yyyy-MM-dd', { startDate: START, endDate: END }],
        ['legacy Pacific', PACIFIC],
        ['legacy Berlin', BERLIN],
    ])('quotes the picked days for %s input', async (_label, dates) => {
        const res = await quote(post(dates));
        expect(res.status).toBe(200);
        const [start, end] = calculateQuote.mock.calls[0];
        expect([iso(start), iso(end)]).toEqual([`${START}T00:00:00.000Z`, `${END}T00:00:00.000Z`]);
    });

    it('rejects an impossible day', async () => {
        const res = await quote(post({ startDate: `${year}-02-30`, endDate: `${year}-03-02` }));
        expect(res.status).toBe(400);
        expect(calculateQuote).not.toHaveBeenCalled();
    });
});

describe('/api/admin/external-bookings (block dates)', () => {
    it.each([
        ['yyyy-MM-dd', { startDate: START, endDate: END }],
        ['legacy Berlin', BERLIN],
    ])('stores midnight UTC for %s input', async (_label, dates) => {
        const res = await blockDates(post({ source: 'Blocked', guestName: 'Manual Block', ...dates }));
        expect(res.status).toBe(200);
        const { data } = createExternal.mock.calls[0][0] as { data: { startDate: Date; endDate: Date } };
        expect([iso(data.startDate), iso(data.endDate)]).toEqual([`${START}T00:00:00.000Z`, `${END}T00:00:00.000Z`]);
    });
});

describe('/api/admin/external-bookings (remove a block)', () => {
    const remove = (query: string) => removeBlock(new Request(`http://test/api${query}`, { method: 'DELETE' }));

    it('only ever removes dates blocked by hand, never an Airbnb or VRBO stay', async () => {
        const res = await remove('?id=b1');
        expect(res.status).toBe(200);
        expect(deleteExternal).toHaveBeenCalledWith({ where: { id: 'b1', source: 'Blocked' } });
    });

    it('says so when there is no such block', async () => {
        deleteExternal.mockResolvedValueOnce({ count: 0 });
        expect((await remove('?id=airbnb-row')).status).toBe(404);
    });

    it('needs an id', async () => {
        expect((await remove('')).status).toBe(400);
        expect(deleteExternal).not.toHaveBeenCalled();
    });
});
