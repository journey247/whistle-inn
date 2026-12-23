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

/**
 * The shortest stay a guest may book, priced once for weekdays and once for
 * weekends (or once, when every night costs the same). Nights the shortest
 * stay cannot fit in are left out: they can't be stated in one honest line.
 */
export function stayPrices({ weekday, weekend, cleaningFee, minNights }: Rates): FromPrice[] {
    if (!(weekday > 0 && weekend > 0 && cleaningFee >= 0)) return [];
    const nights = Math.max(1, Math.ceil(minNights) || 1);

    const price = (rate: number, days: string): FromPrice => {
        const stay = nights === 1 && cleaningFee === 0 ? 'a night' : `for ${nights} night${nights === 1 ? '' : 's'}`;
        return {
            amount: nights * rate + cleaningFee,
            terms: `${stay}${days}${cleaningFee > 0 ? ', cleaning included' : ''}, before tax`,
        };
    };

    if (weekday === weekend) return [price(weekday, '')];
    return [
        ...(nights <= RUN.weekday ? [price(weekday, ' Mon–Thu')] : []),
        ...(nights <= RUN.weekend ? [price(weekend, ' Fri–Sun')] : []),
    ];
}

/** The cheapest stay a guest may book, or null when it can't be stated in one honest line. */
export function stayPrice(rates: Rates): FromPrice | null {
    const cheapest = Math.min(rates.weekday, rates.weekend);
    const nights = Math.max(1, Math.ceil(rates.minNights) || 1);
    return stayPrices(rates).find(p => p.amount === nights * cheapest + rates.cleaningFee) ?? null;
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
