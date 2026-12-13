import { describe, it, expect } from 'vitest';
import { cheapestRoomPrice, stayPrice, stayPrices } from './from-price';

const house = { weekday: 600, weekend: 650, cleaningFee: 300, minNights: 1 };

describe('stayPrice', () => {
    it('gives a plain nightly price when there is no required fee', () => {
        expect(stayPrice({ weekday: 110, weekend: 110, cleaningFee: 0, minNights: 1 }))
            .toEqual({ amount: 110, terms: 'a night, before tax' });
    });

    it('puts the required cleaning fee inside the price, never beside it', () => {
        expect(stayPrice(house)).toEqual({ amount: 900, terms: 'for 1 night Mon–Thu, cleaning included, before tax' });
    });

    it('prices the shortest stay a guest may book', () => {
        expect(stayPrice({ ...house, minNights: 2 }))
            .toEqual({ amount: 1500, terms: 'for 2 nights Mon–Thu, cleaning included, before tax' });
    });

    it('states a minimum stay even without a fee', () => {
        expect(stayPrice({ weekday: 110, weekend: 110, cleaningFee: 0, minNights: 2 }))
            .toEqual({ amount: 220, terms: 'for 2 nights, before tax' });
    });

    it('says which nights when the cheaper ones are the weekend', () => {
        expect(stayPrice({ weekday: 200, weekend: 150, cleaningFee: 0, minNights: 1 }))
            .toEqual({ amount: 150, terms: 'a night Fri–Sun, before tax' });
    });

    it('shows nothing when the shortest stay cannot fit in the cheaper nights', () => {
        expect(stayPrice({ ...house, minNights: 5 })).toBeNull();
        expect(stayPrice({ weekday: 200, weekend: 150, cleaningFee: 0, minNights: 4 })).toBeNull();
    });

    it('shows nothing for a missing or zero rate', () => {
        expect(stayPrice({ ...house, weekday: 0 })).toBeNull();
        expect(stayPrice({ ...house, weekend: NaN })).toBeNull();
    });
});

describe('stayPrices', () => {
    it('prices a weekday and a weekend stay, each with the cleaning fee inside', () => {
        expect(stayPrices(house)).toEqual([
            { amount: 900, terms: 'for 1 night Mon–Thu, cleaning included, before tax' },
            { amount: 950, terms: 'for 1 night Fri–Sun, cleaning included, before tax' },
        ]);
    });

    it('gives one price when every night costs the same', () => {
        expect(stayPrices({ ...house, weekend: 600 }))
            .toEqual([{ amount: 900, terms: 'for 1 night, cleaning included, before tax' }]);
    });

    it('leaves out nights the shortest stay cannot fit in', () => {
        expect(stayPrices({ ...house, minNights: 4 }).map(p => p.amount)).toEqual([2700]);
        expect(stayPrices({ ...house, minNights: 5 })).toEqual([]);
    });

    it('shows nothing for a missing rate', () => {
        expect(stayPrices({ ...house, weekend: 0 })).toEqual([]);
    });
});

describe('cheapestRoomPrice', () => {
    it('picks the cheapest room', () => {
        const rooms = [{ weekdayPrice: 180, weekendPrice: 180 }, { weekdayPrice: 110, weekendPrice: 110 }];
        expect(cheapestRoomPrice(rooms, { cleaningFee: 0, minNights: 1 })?.amount).toBe(110);
    });

    it('skips a room with no usable price', () => {
        const rooms = [{ weekdayPrice: 0, weekendPrice: 0 }, { weekdayPrice: 130, weekendPrice: 130 }];
        expect(cheapestRoomPrice(rooms, { cleaningFee: 0, minNights: 1 })?.amount).toBe(130);
    });

    it('is null when no room is for sale', () => {
        expect(cheapestRoomPrice([], { cleaningFee: 0, minNights: 1 })).toBeNull();
    });
});
