import { NextResponse } from "next/server";
import { parseStayDate } from '@/lib/stay-dates';
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        await requireAdmin(request);
    } catch {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const externalBookings = await prisma.externalBooking.findMany({ orderBy: { createdAt: "desc" } });
        return NextResponse.json(externalBookings);
    } catch (error) {
        console.error('Database error:', error);
        return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        await requireAdmin(request);
    } catch {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const { source, guestName, startDate, endDate, notes } = await request.json();

        if (!source || !guestName || !startDate || !endDate) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        // Calendar days → midnight UTC, whatever zone the browser is in.
        const start = parseStayDate(startDate);
        const end = parseStayDate(endDate);

        if (!start || !end) {
            return NextResponse.json({ error: 'Invalid date format' }, { status: 400 });
        }

        if (start >= end) {
            return NextResponse.json({ error: 'End date must be after start date' }, { status: 400 });
        }

        const externalBooking = await prisma.externalBooking.create({
            data: { source, guestName, startDate: start, endDate: end, notes },
        });
        return NextResponse.json(externalBooking);
    } catch (error) {
        console.error('Database error:', error);
        return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    try {
        await requireAdmin(request);
    } catch {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');

        if (!id) {
            return NextResponse.json({ error: 'Missing ID' }, { status: 400 });
        }

        // Only dates blocked by hand. Airbnb and VRBO stays are cancelled there;
        // deleting one here would reopen nights a guest has booked.
        const { count } = await prisma.externalBooking.deleteMany({ where: { id, source: 'Blocked' } });
        if (count === 0) {
            return NextResponse.json({ error: 'Block not found' }, { status: 404 });
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Database error:', error);
        return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }
}
