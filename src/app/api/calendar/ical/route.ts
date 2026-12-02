import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getProperty } from '@/lib/property';
import { buildIcs, manualBlocks } from '@/lib/ical-export';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const property = await getProperty();
        const [bookings, external, feeds] = await Promise.all([
            prisma.booking.findMany({
                where: { status: 'paid' },
                select: {
                    id: true,
                    startDate: true,
                    endDate: true,
                    createdAt: true,
                    updatedAt: true,
                    room: { select: { name: true } },
                },
            }),
            prisma.externalBooking.findMany({
                select: { id: true, source: true, startDate: true, endDate: true, createdAt: true },
            }),
            prisma.iCalFeed.findMany({ select: { source: true } }),
        ]);

        const icsContent = buildIcs({
            propertyName: property.name,
            bookings,
            blocks: manualBlocks(external, feeds.map(f => f.source)),
        });

        return new Response(icsContent, {
            status: 200,
            headers: {
                'Content-Type': 'text/calendar; charset=utf-8',
                'Content-Disposition': 'attachment; filename="whistle-inn-bookings.ics"',
                'Cache-Control': 'no-store, max-age=0',
            },
        });
    } catch (error) {
        console.error('Error generating iCal:', error);
        return NextResponse.json({ error: 'Failed to generate calendar' }, { status: 500 });
    }
}
