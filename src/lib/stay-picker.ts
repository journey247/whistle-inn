import { format } from 'date-fns';

/**
 * Picking check-in and check-out on the booking calendar.
 *
 * All dates are picker dates: local midnight of the calendar day. A booked
 * NIGHT is the night that starts on that day, so a guest may still check out
 * that morning — but no stay may run across it.
 */
export type StayRange = { from: Date | undefined; to?: Date | undefined };

const byDate = (a: Date, b: Date) => a.getTime() - b.getTime();

/** The booked nights a complete stay would run over, earliest first. */
export function bookedNightsInStay(range: StayRange | undefined, bookedNights: Date[]): Date[] {
    const { from, to } = range ?? {};
    if (!from || !to) return [];
    return bookedNights.filter(night => night >= from && night < to).sort(byDate);
}

/** The latest a guest checking in on `checkIn` can check out, if anything is booked after it. */
export function firstBookedNightAfter(checkIn: Date, bookedNights: Date[]): Date | undefined {
    return bookedNights.filter(night => night > checkIn).sort(byDate)[0];
}

/**
 * The stay after clicking `day`.
 *
 * A check-out beyond a booked night is refused: the check-in stays, no
 * check-out is set, and the nights in the way are returned so the page can
 * name them.
 */
export function pickStayDay(
    range: StayRange | undefined,
    day: Date,
    bookedNights: Date[],
): { range: StayRange | undefined; blockedNights: Date[] } {
    const checkIn = range?.from && !range.to ? range.from : undefined;

    if (checkIn && day > checkIn) {
        const blockedNights = bookedNightsInStay({ from: checkIn, to: day }, bookedNights);
        return { range: { from: checkIn, to: blockedNights.length ? undefined : day }, blockedNights };
    }

    const dayIsBooked = bookedNights.some(night => night.getTime() === day.getTime());
    return { range: dayIsBooked ? range : { from: day, to: undefined }, blockedNights: [] };
}

/** "Sat, Dec 12" */
export const shortDay = (date: Date) => format(date, 'EEE, MMM d');

/** "the night of Sat, Dec 12" */
export function describeNights(nights: Date[]): string {
    const days = [...nights].sort(byDate).map(shortDay);
    if (days.length === 1) return `the night of ${days[0]}`;
    if (days.length > 4) return `${days.length} nights, starting ${days[0]}`;
    return `the nights of ${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}`;
}
