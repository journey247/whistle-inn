
import { NextResponse } from 'next/server';
import { parseStayDate } from '@/lib/stay-dates';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/adminAuth';
import { invalidatePricingCache } from '@/lib/pricing-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        await requireAdmin(request);
    } catch {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const rates = await prisma.specialRate.findMany({
            orderBy: { startDate: 'asc' }
        });
        return NextResponse.json(rates);
    } catch (error) {
        return NextResponse.json({ error: 'Failed to fetch rates' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        await requireAdmin(request);
    } catch {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();

        if (!body.label || !body.startDate || !body.endDate) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        const start = parseStayDate(body.startDate);
        const end = parseStayDate(body.endDate);

        if (!start || !end) {
            return NextResponse.json({ error: 'Invalid date format' }, { status: 400 });
        }

        if (start >= end) {
            return NextResponse.json({ error: 'End date must be after start date' }, { status: 400 });
        }

        const rate = await prisma.specialRate.create({
            data: {
                label: body.label,
                startDate: start,
                endDate: end,
                pricePerNight: body.pricePerNight ? parseFloat(body.pricePerNight) : null,
                multiplier: body.multiplier ? parseFloat(body.multiplier) : null,
            }
        });

        // Invalidate cache to ensure real-time pricing updates
        invalidatePricingCache();

        return NextResponse.json(rate);
    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: 'Failed to create rate' }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    try {
        await requireAdmin(request);
    } catch {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

    try {
        await prisma.specialRate.delete({
            where: { id }
        });

        // Invalidate cache to ensure real-time pricing updates
        invalidatePricingCache();

        return NextResponse.json({ success: true });
    } catch (error) {
        return NextResponse.json({ error: 'Failed to delete rate' }, { status: 500 });
    }
}
