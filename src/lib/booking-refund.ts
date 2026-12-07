import { getCleaningFee } from '@/lib/pricing-server';
import { nightsBetween, type PaidBreakdown } from '@/lib/cancellationPolicy';

interface RefundableBooking {
    totalPrice: number;
    startDate: Date;
    endDate: Date;
    roomId: string | null;
    cleaningFee: number | null;
    poolHeatFee: number;
    occupancyTax: number;
    assessmentTax: number;
    taxableAmount: number;
}

/**
 * What a booking paid, split for the cancellation policy. Bookings made
 * before the cleaning fee was stored (2026-12-07) use today's fee for their
 * booking type.
 */
export async function paidBreakdown(booking: RefundableBooking): Promise<PaidBreakdown> {
    const cleaningFee = booking.cleaningFee ?? (await getCleaningFee(booking.roomId !== null));
    return {
        total: booking.totalPrice,
        nights: nightsBetween(booking.startDate, booking.endDate),
        cleaningFee,
        poolHeatFee: booking.poolHeatFee,
        tax: booking.occupancyTax + booking.assessmentTax,
        taxableAmount: booking.taxableAmount,
    };
}
