import { prisma } from './prisma';
import { parseIcalFeed, type ParsedBooking } from './ical-parser';
import { isReservation } from './conflicts';
import { stayNights, toStayDayUTC } from './stay-dates';

/**
 * Importing the Airbnb/VRBO iCal feeds.
 *
 * This is the only place a feed is applied to the database. The cron job, the
 * admin "sync now" button, the in-process scheduler and the traffic-triggered
 * refresh all come through here, so the safety checks below cannot be bypassed
 * by whichever entry point happens to run.
 */

/**
 * How old a feed may get before a guest visit triggers a refresh.
 *
 * Vercel's Hobby plan caps cron at once per day, so the scheduled job alone
 * leaves a long window where a channel booking is invisible to this site.
 */
export const DEFAULT_MAX_AGE_MINUTES = (() => {
    const parsed = parseInt(process.env.ICAL_SYNC_MAX_AGE_MINUTES ?? '', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 15;
})();

export type FeedSyncResult = {
    feed: string;
    source: string;
    synced: number;
    /** Set when the sync deliberately did nothing. */
    skipped?: 'empty-feed' | 'claimed-elsewhere';
    error?: string;
};

/**
 * Raised when a feed parses to zero events while we still hold future blocks
 * for it — see the guard in `applyFeed`.
 */
class EmptyFeedError extends Error {
    constructor(source: string, held: number) {
        super(`Feed "${source}" returned no events while ${held} future block(s) are held — refusing to clear`);
        this.name = 'EmptyFeedError';
    }
}

/**
 * Replace this feed's blocks with what the feed currently says.
 *
 * The replace is a delete + recreate inside one transaction, so the dates are
 * never momentarily free to a concurrent checkout.
 *
 * The guard matters more than it looks: `parseIcalFeed` returns `[]` rather
 * than throwing when it cannot make sense of the response, so an Airbnb format
 * change or an error page served with a 200 would otherwise delete every block
 * for that source and quietly put those dates back on sale. Refusing an empty
 * result while future blocks are held keeps the stale (safe) data instead.
 *
 * A feed that is genuinely empty because every stay is in the past still
 * clears, since only future-dated blocks count toward the guard.
 */
/**
 * The rows a feed owns: those it imported (feedId), plus rows imported before
 * feedId existed, recognised by the note the sync has always written. Manual
 * blocks and other feeds' blocks are never touched, even with the same source.
 */
export function feedRows(feed: { id: string; name: string; source: string }) {
    return {
        OR: [
            { feedId: feed.id },
            { feedId: null, source: feed.source, notes: importNote(feed.name) },
        ],
    };
}

/**
 * Drop the nights a channel closed only because we told it to.
 *
 * Airbnb imports this site's calendar, closes those nights, and can export them
 * back as "Not available". Imported blocks are whole-property, so one room sold
 * here would come back and close every other room. The booking itself already
 * holds its dates, so nights it covers are cut out of such blocks; any other
 * nights in the block stay closed, because a channel may merge neighbours.
 *
 * Real reservations are never touched: those are double bookings. A block the
 * owner made by hand on the channel over the same nights looks identical to the
 * echo and is dropped too; to close the remaining rooms, she blocks them here.
 */
function withoutOwnEcho(
    events: ParsedBooking[],
    ownStays: { startDate: Date; endDate: Date }[]
): ParsedBooking[] {
    const ownNights = new Set(ownStays.flatMap((s) => stayNights(s.startDate, s.endDate).map(toStayDayUTC)));

    return events.flatMap((event) => {
        if (isReservation(event.guestName)) return [event];
        const nights = stayNights(event.startDate, event.endDate).map(toStayDayUTC);
        if (!nights.some((night) => ownNights.has(night))) return [event];

        const kept: ParsedBooking[] = [];
        let startDate: string | null = null;
        for (const day of [...nights, event.endDate]) {
            const closed = day !== event.endDate && !ownNights.has(day);
            if (closed) {
                startDate ??= day;
            } else if (startDate) {
                kept.push({ ...event, startDate, endDate: day });
                startDate = null;
            }
        }
        return kept;
    });
}

const importNote = (feedName: string) => `Imported from ${feedName} iCal feed`;

async function applyFeed(feed: { id: string; name: string; url: string; source: string }): Promise<number> {
    const events = await parseIcalFeed(feed.url);
    const owned = feedRows(feed);

    return prisma.$transaction(async (tx) => {
        // Judged on the raw feed: one holding nothing but our own echo is not empty.
        if (events.length === 0) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const heldFutureBlocks = await tx.externalBooking.count({
                where: { AND: [owned, { endDate: { gte: today } }] },
            });

            if (heldFutureBlocks > 0) {
                throw new EmptyFeedError(feed.source, heldFutureBlocks);
            }
        }

        const ownStays = await tx.booking.findMany({
            where: { status: 'paid' },
            select: { startDate: true, endDate: true },
        });
        const bookings = withoutOwnEcho(events, ownStays);

        await tx.externalBooking.deleteMany({ where: owned });

        if (bookings.length > 0) {
            await tx.externalBooking.createMany({
                data: bookings.map((booking) => ({
                    source: feed.source,
                    feedId: feed.id,
                    guestName: booking.guestName,
                    startDate: new Date(booking.startDate),
                    endDate: new Date(booking.endDate),
                    notes: importNote(feed.name),
                })),
            });
        }

        await tx.iCalFeed.update({
            where: { id: feed.id },
            data: { lastSync: new Date() },
        });

        return bookings.length;
    });
}

function toResult(feed: { name: string; source: string }, error: unknown): FeedSyncResult {
    if (error instanceof EmptyFeedError) {
        console.warn(`[iCal] ${error.message}`);
        return { feed: feed.name, source: feed.source, synced: 0, skipped: 'empty-feed' };
    }

    const message = error instanceof Error ? error.message : String(error);
    console.error(`[iCal] Failed to sync feed "${feed.name}":`, message);
    return { feed: feed.name, source: feed.source, synced: 0, error: message };
}

/** Sync every configured feed, regardless of how recently it last ran. */
export async function syncAllFeeds(): Promise<FeedSyncResult[]> {
    const feeds = await prisma.iCalFeed.findMany();
    const results: FeedSyncResult[] = [];

    for (const feed of feeds) {
        try {
            const synced = await applyFeed(feed);
            results.push({ feed: feed.name, source: feed.source, synced });
            console.log(`[iCal] Synced ${synced} booking(s) from "${feed.name}"`);
        } catch (error) {
            // One bad feed must not stop the others.
            results.push(toResult(feed, error));
        }
    }

    return results;
}

/**
 * Sync only the feeds that have gone stale.
 *
 * Safe to call from concurrent requests. Each feed is claimed with a
 * conditional update, so of two instances racing on the same feed only one
 * wins and the other skips rather than both fetching and rewriting the same
 * rows. A failed sync restores the previous `lastSync`, so the claim cannot
 * leave a broken feed looking fresh until the next interval.
 */
export async function syncStaleFeeds(
    maxAgeMinutes: number = DEFAULT_MAX_AGE_MINUTES
): Promise<FeedSyncResult[]> {
    const staleBefore = new Date(Date.now() - maxAgeMinutes * 60 * 1000);
    const isStale = { OR: [{ lastSync: null }, { lastSync: { lt: staleBefore } }] };

    const candidates = await prisma.iCalFeed.findMany({ where: isStale });
    if (candidates.length === 0) return [];

    const results: FeedSyncResult[] = [];

    for (const feed of candidates) {
        const previousSync = feed.lastSync;

        const claim = await prisma.iCalFeed.updateMany({
            where: { id: feed.id, ...isStale },
            data: { lastSync: new Date() },
        });

        if (claim.count === 0) {
            // Another instance got there first between the read and the claim.
            results.push({ feed: feed.name, source: feed.source, synced: 0, skipped: 'claimed-elsewhere' });
            continue;
        }

        try {
            const synced = await applyFeed(feed);
            results.push({ feed: feed.name, source: feed.source, synced });
            console.log(`[iCal] Refreshed ${synced} booking(s) from "${feed.name}" (stale > ${maxAgeMinutes}m)`);
        } catch (error) {
            await prisma.iCalFeed
                .updateMany({ where: { id: feed.id }, data: { lastSync: previousSync } })
                .catch(() => { /* best effort: the next run retries anyway */ });
            results.push(toResult(feed, error));
        }
    }

    return results;
}

/** Cancel pending bookings whose checkout window has expired. */
export async function cancelExpiredPendingBookings(): Promise<number> {
    try {
        const expired = await prisma.booking.updateMany({
            where: { status: 'pending', expiresAt: { lt: new Date() } },
            data: { status: 'cancelled' },
        });
        if (expired.count > 0) {
            console.log(`[iCal] Cancelled ${expired.count} expired pending booking(s)`);
        }
        return expired.count;
    } catch (error) {
        console.error('[iCal] Expired-pending cleanup failed:', error);
        return 0;
    }
}

export type FreshCheck = 'refreshed' | 'timed-out' | 'failed';

/**
 * Re-read the Airbnb/VRBO feeds right before dates are sold or confirmed, so
 * a channel booking made minutes ago is in the database for the conflict
 * check. Feeds synced in the last minute are skipped (another request just
 * did it). Never throws: if a feed is slow or down, the caller carries on with
 * what it already has rather than turning every guest away.
 */
export async function refreshFeedsNow(timeoutMs = 8_000): Promise<FreshCheck> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const timedOut = new Promise<'timed-out'>((resolve) => { timer = setTimeout(() => resolve('timed-out'), timeoutMs); });
        const result = await Promise.race([syncStaleFeeds(1).then(() => 'refreshed' as const), timedOut]);
        if (result === 'timed-out') console.warn(`[iCal] Fresh check took over ${timeoutMs} ms; using the last sync`);
        return result;
    } catch (error) {
        console.error('[iCal] Fresh check before booking failed; using the last sync:', error);
        return 'failed';
    } finally {
        if (timer) clearTimeout(timer);
    }
}
