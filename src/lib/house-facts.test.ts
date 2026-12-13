import { describe, expect, it } from 'vitest';
import { GUIDES } from '@/content/guides';
import { fillHouseFacts, quietHours, shortTime } from './house-facts';

const live = {
    checkinTime: '15:00',
    checkoutTime: '11:00',
    cancellation: { tier: 'flexible' as const },
    houseRules: '## The basics\n- No pets.\n- Quiet hours are 10:00 pm to 07:00 am.\n- Pool: no lifeguard.',
};

describe('house facts in copy', () => {
    it('formats times the way guests read them', () => {
        expect(shortTime('15:00')).toBe('3 pm');
        expect(shortTime('09:30')).toBe('9:30 am');
        expect(shortTime('00:00')).toBe('12 am');
    });

    it('reads quiet hours from the house rules', () => {
        expect(quietHours(live.houseRules)).toBe('10 pm to 7 am');
        expect(quietHours('Quiet hours: 10:30 PM - 8 AM')).toBe('10:30 pm to 8 am');
        expect(quietHours('- Quiet hours from 10 p.m. until 7 a.m.')).toBe('10 pm to 7 am');
    });

    it('points at the rules rather than guessing when the hours are missing', () => {
        expect(quietHours('')).toBe('set out in the house rules');
        expect(quietHours('- Respect quiet hours.\n- Pool closes 9 pm to 8 am.')).toBe('set out in the house rules');
    });

    it('fills every guide, leaving no token behind', () => {
        const text = JSON.stringify(fillHouseFacts(GUIDES, live));
        expect(text).not.toMatch(/\{\w+\}/);
        expect(text).toContain('Check-in is from 3 pm and check-out is by 11 am');
        expect(text).toContain('Check-in 3 pm, check-out 11 am');
        expect(text).toContain('quiet hours are 10 pm to 7 am');
    });

    it('never hard-codes a time of day in a guide', () => {
        expect(JSON.stringify(GUIDES)).not.toMatch(/\b\d{1,2}(:\d{2})? ?[ap]m\b/i);
    });
});
