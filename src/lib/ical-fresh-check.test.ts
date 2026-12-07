import { beforeEach, describe, expect, it, vi } from 'vitest';

const findMany = vi.fn();
vi.mock('./prisma', () => ({
    prisma: {
        iCalFeed: {
            findMany: (args: unknown) => findMany(args),
            updateMany: async () => ({ count: 0 }),
        },
    },
}));
vi.mock('./ical-parser', () => ({ parseIcalFeed: vi.fn() }));

const { refreshFeedsNow } = await import('./ical-sync');

beforeEach(() => {
    findMany.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('refreshFeedsNow', () => {
    it('reports refreshed when the sync finishes', async () => {
        findMany.mockResolvedValue([]);
        await expect(refreshFeedsNow(1_000)).resolves.toBe('refreshed');
    });

    it('only re-reads feeds older than one minute', async () => {
        findMany.mockResolvedValue([]);
        const before = Date.now();
        await refreshFeedsNow(1_000);
        const where = findMany.mock.calls[0][0].where;
        const cutoff = where.OR[1].lastSync.lt.getTime();
        expect(before - cutoff).toBeGreaterThanOrEqual(59_000);
        expect(before - cutoff).toBeLessThanOrEqual(61_000);
    });

    it('gives up after the timeout instead of holding the guest', async () => {
        findMany.mockReturnValue(new Promise(() => {}));
        await expect(refreshFeedsNow(20)).resolves.toBe('timed-out');
    });

    it('does not throw when the database or feed fails', async () => {
        findMany.mockRejectedValue(new Error('db down'));
        await expect(refreshFeedsNow(1_000)).resolves.toBe('failed');
    });
});
