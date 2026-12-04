import { describe, it, expect } from 'vitest';
import {
    ADD_ON_SETTING_KEYS,
    DEFAULT_POOL_HEAT_SETTINGS as D,
    maxPoolHeatDays,
    parsePoolHeatDays,
    parsePoolHeatSettings,
    poolHeatFee,
    poolHeatSummary,
    cleaningFeeFor,
    chargeIncludesText,
} from './add-ons';
import { calculateTax, DEFAULT_TAX_SETTINGS, parseTaxSettings, TAX_SETTING_KEYS } from './tax';

describe('poolHeatFee', () => {
    it('is $300 for the first day and $150 for each extra day', () => {
        expect(poolHeatFee(0, D)).toBe(0);
        expect(poolHeatFee(1, D)).toBe(300);
        expect(poolHeatFee(2, D)).toBe(450);
        expect(poolHeatFee(3, D)).toBe(600);
        expect(poolHeatFee(7, D)).toBe(1200);
    });

    it('uses the owner\'s prices', () => {
        expect(poolHeatFee(3, { enabled: true, firstDayPrice: 250, extraDayPrice: 99.5 })).toBe(449);
    });
});

describe('parsePoolHeatDays', () => {
    it('treats missing or zero as no heating', () => {
        for (const raw of [undefined, null, '', 0, '0']) {
            expect(parsePoolHeatDays(raw, 3, D)).toEqual({ ok: true, days: 0 });
        }
    });

    it('accepts 1 up to the number of nights', () => {
        expect(parsePoolHeatDays(1, 3, D)).toEqual({ ok: true, days: 1 });
        expect(parsePoolHeatDays('3', 3, D)).toEqual({ ok: true, days: 3 });
    });

    it('rejects more days than nights', () => {
        expect(parsePoolHeatDays(4, 3, D).ok).toBe(false);
    });

    it('rejects fractions, negatives and junk rather than rounding them', () => {
        for (const raw of [1.5, -1, 'two', {}, true]) {
            expect(parsePoolHeatDays(raw, 5, D).ok).toBe(false);
        }
    });

    it('rejects any days when the owner has switched it off', () => {
        const off = { ...D, enabled: false };
        expect(parsePoolHeatDays(1, 3, off).ok).toBe(false);
        expect(parsePoolHeatDays(0, 3, off)).toEqual({ ok: true, days: 0 });
        expect(maxPoolHeatDays(3, off)).toBe(0);
    });
});

describe('parsePoolHeatSettings', () => {
    it('defaults to offered at $300 / $150', () => {
        expect(parsePoolHeatSettings({})).toEqual({ enabled: true, firstDayPrice: 300, extraDayPrice: 150 });
    });

    it('reads the owner\'s values and ignores typos', () => {
        expect(parsePoolHeatSettings({
            [ADD_ON_SETTING_KEYS.poolHeatEnabled]: 'false',
            [ADD_ON_SETTING_KEYS.poolHeatFirstDay]: '275',
            [ADD_ON_SETTING_KEYS.poolHeatExtraDay]: '-5',
        })).toEqual({ enabled: false, firstDayPrice: 275, extraDayPrice: 150 });
    });
});

describe('cleaningFeeFor', () => {
    it('charges the whole-house fee for a buyout and the room fee for a room', () => {
        const fees = { wholeHouse: 300, room: 150 };
        expect(cleaningFeeFor(false, fees)).toBe(300);
        expect(cleaningFeeFor(true, fees)).toBe(150);
    });
});

describe('poolHeatSummary', () => {
    it('describes the add-on, or nothing when not added', () => {
        expect(poolHeatSummary(0, 0)).toBe('');
        expect(poolHeatSummary(1, 300)).toBe('Pool heating to 100°F — 1 day ($300.00)');
        expect(poolHeatSummary(2, 450)).toBe('Pool heating to 100°F — 2 days ($450.00)');
    });
});

describe('calculateTax with pool heating', () => {
    const on = { ...DEFAULT_TAX_SETTINGS, enabled: true, totRate: 8 };

    it('taxes pool heating by default', () => {
        const t = calculateTax({ accommodationTotal: 1000, discountAmount: 0, cleaningFee: 300, poolHeatFee: 450, nights: 3 }, on);
        expect(t.taxableAmount).toBe(1750);
        expect(t.totAmount).toBe(140);
    });

    it('leaves it out when the owner marks it not taxable', () => {
        const t = calculateTax(
            { accommodationTotal: 1000, discountAmount: 0, cleaningFee: 300, poolHeatFee: 450, nights: 3 },
            { ...on, poolHeatTaxable: false }
        );
        expect(t.taxableAmount).toBe(1300);
        expect(t.totAmount).toBe(104);
    });

    it('reads the setting, defaulting to taxable', () => {
        expect(parseTaxSettings({}).poolHeatTaxable).toBe(true);
        expect(parseTaxSettings({ [TAX_SETTING_KEYS.poolHeatTaxable]: 'false' }).poolHeatTaxable).toBe(false);
    });
});

describe('chargeIncludesText', () => {
    it('leaves out the cleaning fee when the booking pays none', () => {
        expect(chargeIncludesText({ cleaningFee: 0, poolHeatDays: 0, taxTotal: 17.6 })).toBe('includes occupancy tax');
    });
    it('lists every fee the booking pays', () => {
        expect(chargeIncludesText({ cleaningFee: 300, poolHeatDays: 2, taxTotal: 192 }))
            .toBe('includes cleaning fee, pool heating (2 days), occupancy tax');
        expect(chargeIncludesText({ cleaningFee: 50, poolHeatDays: 1, taxTotal: 0 }))
            .toBe('includes cleaning fee, pool heating (1 day)');
    });
    it('is empty when nothing extra is included', () => {
        expect(chargeIncludesText({ cleaningFee: 0, poolHeatDays: 0, taxTotal: 0 })).toBe('');
    });
});
