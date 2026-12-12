import { describe, expect, it } from 'vitest';
import { bookedNightsInStay, describeNights, firstBookedNightAfter, pickStayDay } from './stay-picker';

// Picker dates are local midnights.
const dec = (d: number) => new Date(2026, 11, d);
const booked = [dec(12)];

describe('pickStayDay', () => {
    it('refuses a stay over a booked night and says which night (Tree House, Dec 11–13)', () => {
        const pick = pickStayDay({ from: dec(11), to: undefined }, dec(13), booked);
        expect(pick.blockedNights).toEqual([dec(12)]);
        // No check-out is set, so nothing can be priced or paid.
        expect(pick.range).toEqual({ from: dec(11), to: undefined });
    });

    it('lists every booked night inside a longer stay', () => {
        const pick = pickStayDay({ from: dec(10), to: undefined }, dec(17), [dec(12), dec(13), dec(20)]);
        expect(pick.blockedNights).toEqual([dec(12), dec(13)]);
    });

    it('lets a guest check out on the morning of a booked night', () => {
        expect(pickStayDay({ from: dec(11), to: undefined }, dec(12), booked)).toEqual({
            range: { from: dec(11), to: dec(12) }, blockedNights: [],
        });
    });

    it('lets a guest check in the day a booking leaves', () => {
        expect(pickStayDay({ from: dec(13), to: undefined }, dec(15), booked).range).toEqual({ from: dec(13), to: dec(15) });
    });

    it('never starts a stay on a booked night', () => {
        expect(pickStayDay(undefined, dec(12), booked).range).toBeUndefined();
    });

    it('starts over after a finished stay, or when an earlier day is clicked', () => {
        expect(pickStayDay({ from: dec(14), to: dec(16) }, dec(18), booked).range).toEqual({ from: dec(18), to: undefined });
        expect(pickStayDay({ from: dec(14), to: undefined }, dec(10), booked).range).toEqual({ from: dec(10), to: undefined });
    });
});

describe('bookedNightsInStay', () => {
    it('finds a clash after switching to a room with other bookings', () => {
        expect(bookedNightsInStay({ from: dec(11), to: dec(13) }, booked)).toEqual([dec(12)]);
        expect(bookedNightsInStay({ from: dec(11), to: dec(12) }, booked)).toEqual([]);
        expect(bookedNightsInStay({ from: dec(11), to: undefined }, booked)).toEqual([]);
    });
});

it('finds the first booked night after check-in', () => {
    expect(firstBookedNightAfter(dec(11), [dec(20), dec(12)])).toEqual(dec(12));
    expect(firstBookedNightAfter(dec(21), [dec(20), dec(12)])).toBeUndefined();
});

describe('describeNights', () => {
    it('names the nights in plain words', () => {
        expect(describeNights([dec(12)])).toBe('the night of Sat, Dec 12');
        expect(describeNights([dec(13), dec(12)])).toBe('the nights of Sat, Dec 12 and Sun, Dec 13');
        expect(describeNights([dec(12), dec(13), dec(14)])).toBe('the nights of Sat, Dec 12, Sun, Dec 13 and Mon, Dec 14');
        expect(describeNights([12, 13, 14, 15, 16].map(dec))).toBe('5 nights, starting Sat, Dec 12');
    });
});
