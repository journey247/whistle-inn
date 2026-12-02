import { NextResponse } from 'next/server';
import { parseStayDate, stayNightCount } from '@/lib/stay-dates';
import { calculateQuote, QuoteError } from '@/lib/pricing-server';
import { getBookableRoomBySlug } from '@/lib/property';

export const dynamic = 'force-dynamic';

const MAX_COUPON_LENGTH = 50;
const MAX_STAY_DAYS = 365;
// Only accept dates within the next 3 years
const MAX_FUTURE_MS = 3 * 365 * 24 * 60 * 60 * 1000;

export async function POST(request: Request) {
    try {
        let body: any;
        try {
            body = await request.json();
        } catch {
            return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
        }

        const { startDate, endDate, couponCode, roomSlug, poolHeatDays } = body;

        if (!startDate || !endDate) {
            return NextResponse.json({ error: 'Missing dates' }, { status: 400 });
        }

        // Calendar days → midnight UTC, whatever zone the browser is in.
        const start = parseStayDate(startDate);
        const end = parseStayDate(endDate);

        if (!start || !end) {
            return NextResponse.json({ error: 'Invalid date format' }, { status: 400 });
        }

        if (start >= end) {
            return NextResponse.json({ error: 'Invalid date range' }, { status: 400 });
        }

        // Reject past check-ins. Today's date is stored as midnight UTC, which
        // for a guest far west of UTC late in their evening is already more
        // than a day ago — hence two days of slack, not one.
        const now = Date.now();
        if (start.getTime() < now - 2 * 24 * 60 * 60 * 1000) {
            return NextResponse.json({ error: 'Check-in date cannot be in the past' }, { status: 400 });
        }
        if (start.getTime() > now + MAX_FUTURE_MS) {
            return NextResponse.json({ error: 'Check-in date too far in the future' }, { status: 400 });
        }

        // Reject unrealistically long stays
        const nights = stayNightCount(start, end);
        if (nights > MAX_STAY_DAYS) {
            return NextResponse.json({ error: `Maximum stay is ${MAX_STAY_DAYS} nights` }, { status: 400 });
        }

        // Validate the room. An unknown slug is rejected rather than quietly
        // quoting the whole house, which would badly under- or over-charge.
        if (roomSlug !== undefined && roomSlug !== null && roomSlug !== '') {
            if (typeof roomSlug !== 'string' || !(await getBookableRoomBySlug(roomSlug))) {
                return NextResponse.json({ error: 'Unknown room' }, { status: 400 });
            }
        }

        // Sanitize coupon code: strip, limit length, alphanumeric+dash only
        let sanitizedCoupon: string | undefined;
        if (couponCode !== undefined && couponCode !== null && couponCode !== '') {
            if (typeof couponCode !== 'string') {
                return NextResponse.json({ error: 'Invalid coupon code' }, { status: 400 });
            }
            sanitizedCoupon = couponCode.trim().slice(0, MAX_COUPON_LENGTH);
            if (!/^[A-Za-z0-9_-]+$/.test(sanitizedCoupon)) {
                return NextResponse.json({ error: 'Invalid coupon code format' }, { status: 400 });
            }
        }

        try {
            const quote = await calculateQuote(start, end, {
                couponCode: sanitizedCoupon,
                roomSlug: roomSlug || null,
                poolHeatDays,
            });
            return NextResponse.json(quote);
        } catch (error) {
            if (error instanceof QuoteError) {
                return NextResponse.json({ error: error.message }, { status: 400 });
            }
            console.error('Quote error:', error);
            return NextResponse.json({ error: 'Could not calculate a price right now. Please try again.' }, { status: 500 });
        }
    } catch (error) {
        return NextResponse.json({ error: 'Server error' }, { status: 500 });
    }
}
