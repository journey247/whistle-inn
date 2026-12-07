/**
 * One-off: move stored stay dates to midnight UTC of the day they meant.
 *
 * Before the stay-date fix the browser sent its own local midnight, so a
 * Pacific guest's Feb 2 was stored as 2027-02-02T08:00Z (07:00Z in summer).
 * New bookings and channel blocks are stored at 00:00Z, and the overlap checks
 * compare instants — so an old 08:00Z checkout "overlaps" a new 00:00Z check-in
 * on the same day, blocking a valid turnover and raising a false double-booking
 * alert. Snapping the old rows fixes both.
 *
 * Safe to re-run: rows already at midnight UTC are skipped. Dry run by default.
 *
 *   npx tsx --env-file=<path to .env.local> scripts/normalize-stay-dates.ts
 *   npx tsx --env-file=<path to .env.local> scripts/normalize-stay-dates.ts --apply
 */
import { createPrismaClient } from '../src/lib/prisma';
import { normalizeStayDate } from '../src/lib/stay-dates';

const apply = process.argv.includes('--apply');

function dbHost(): string {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set — pass --env-file');
    return new URL(url).hostname;
}

type Row = { id: string; startDate: Date; endDate: Date };
type Table = {
    name: string;
    rows: () => Promise<Row[]>;
    update: (id: string, startDate: Date, endDate: Date) => Promise<unknown>;
};

async function main() {
    console.log(`Database host: ${dbHost()}`);
    console.log(apply ? 'Mode: APPLY (writing changes)' : 'Mode: dry run (no changes; add --apply to write)');

    const prisma = createPrismaClient();
    const select = { id: true, startDate: true, endDate: true } as const;
    const tables: Table[] = [
        {
            name: 'Booking',
            rows: () => prisma.booking.findMany({ select }),
            update: (id, startDate, endDate) => prisma.booking.update({ where: { id }, data: { startDate, endDate } }),
        },
        {
            name: 'ExternalBooking',
            rows: () => prisma.externalBooking.findMany({ select }),
            update: (id, startDate, endDate) => prisma.externalBooking.update({ where: { id }, data: { startDate, endDate } }),
        },
        {
            name: 'SpecialRate',
            rows: () => prisma.specialRate.findMany({ select }),
            update: (id, startDate, endDate) => prisma.specialRate.update({ where: { id }, data: { startDate, endDate } }),
        },
    ];

    try {
        for (const table of tables) {
            const rows = await table.rows();
            let changed = 0;
            for (const row of rows) {
                const start = normalizeStayDate(row.startDate);
                const end = normalizeStayDate(row.endDate);
                if (start.getTime() === row.startDate.getTime() && end.getTime() === row.endDate.getTime()) continue;
                changed++;
                console.log(
                    `  ${table.name} ${row.id}: ${row.startDate.toISOString()} → ${start.toISOString()}, ` +
                    `${row.endDate.toISOString()} → ${end.toISOString()}`
                );
                if (apply) await table.update(row.id, start, end);
            }
            console.log(`${table.name}: ${rows.length} rows, ${changed} ${apply ? 'updated' : 'to update'}`);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
