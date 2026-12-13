/**
 * The "from $X" prices shown before a guest picks dates.
 *
 * Every fee the guest must pay is inside the number. California (Business and
 * Professions Code 17568.6) and the FTC (16 CFR 464) both bar advertising a
 * room rate that leaves out a required fee; only government taxes may be left
 * out. So the whole house is priced as a real stay with its cleaning fee, not
 * as a bare nightly rate.
 */
export type FromPrice = {
    /** What the guest pays before tax, dollars. */
    amount: number;
    /** What that buys, e.g. "a night, before tax". Always show it with the amount. */
    terms: string;
};

export type FromPrices = { room: FromPrice | null; house: FromPrice | null };

type Rates = { weekday: number; weekend: number; cleaningFee: number; minNights: number };

/** Nights in a row at one rate: Mon–Thu, then Fri–Sun (see calculateQuote). */
const RUN = { weekday: 4, weekend: 3 };

/** The cheapest stay a guest may book, or null when it can't be stated in one honest line. */
export function stayPrice({ weekday, weekend, cleaningFee, minNights }: Rates): FromPrice | null {
    if (!(weekday > 0 && weekend > 0 && cleaningFee >= 0)) return null;
    const nights = Math.max(1, Math.ceil(minNights) || 1);

    let days = '';
    if (weekday !== weekend) {
        const cheaper = weekday < weekend ? 'weekday' : 'weekend';
        if (nights > RUN[cheaper]) return null;
        days = cheaper === 'weekday' ? ' Mon–Thu' : ' Fri–Sun';
    }

    const amount = nights * Math.min(weekday, weekend) + cleaningFee;
    const stay = nights === 1 && cleaningFee === 0 ? 'a night' : `for ${nights} night${nights === 1 ? '' : 's'}`;
    return { amount, terms: `${stay}${days}${cleaningFee > 0 ? ', cleaning included' : ''}, before tax` };
}

export function cheapestRoomPrice(
    rooms: { weekdayPrice: number; weekendPrice: number }[],
    rules: Pick<Rates, 'cleaningFee' | 'minNights'>,
): FromPrice | null {
    return rooms
        .map(r => stayPrice({ weekday: r.weekdayPrice, weekend: r.weekendPrice, ...rules }))
        .filter((p): p is FromPrice => p !== null)
        .sort((a, b) => a.amount - b.amount)[0] ?? null;
}

/** "$1,500", or "$112.50" when there are cents. */
export function formatDollars(amount: number): string {
    const digits = Number.isInteger(amount) ? 0 : 2;
    return `$${amount.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
