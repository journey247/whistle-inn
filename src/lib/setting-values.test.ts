import { describe, expect, it } from 'vitest';
import { readSettingNumber, settingValueError } from './setting-values';

describe('settingValueError', () => {
    it('refuses blank, negative, and non-numeric prices', () => {
        for (const bad of ['', '  ', '-5', 'abc', '12abc', '1e3', 'NaN', null, undefined]) {
            expect(settingValueError('cleaning_fee', bad), String(bad)).not.toBeNull();
        }
        expect(settingValueError('base_weekday_price', '0')).not.toBeNull();
    });

    it('accepts normal prices and leaves other settings alone', () => {
        expect(settingValueError('base_weekday_price', '155')).toBeNull();
        expect(settingValueError('cleaning_fee', '0')).toBeNull();
        expect(settingValueError('room_cleaning_fee', '42.50')).toBeNull();
        expect(settingValueError('hero_title', '')).toBeNull();
    });

    it('wants a whole number of at least 1 for minimum nights', () => {
        expect(settingValueError('minimum_nights', '2')).toBeNull();
        expect(settingValueError('minimum_nights', '0')).not.toBeNull();
        expect(settingValueError('minimum_nights', '1.5')).not.toBeNull();
    });
});

describe('readSettingNumber', () => {
    it('falls back to the default instead of returning NaN', () => {
        expect(readSettingNumber('base_weekday_price', '', 150)).toBe(150);
        expect(readSettingNumber('base_weekday_price', '-1', 150)).toBe(150);
        expect(readSettingNumber('base_weekday_price', '175', 150)).toBe(175);
        expect(readSettingNumber('minimum_nights', undefined, 2)).toBe(2);
    });
});
