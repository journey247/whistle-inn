import { describe, expect, it } from 'vitest';
import { buildFaq, formatTime } from './faq';
import type { Property } from '@/lib/property-schema';

const base = {
    checkinTime: '16:00', checkoutTime: '11:00', maxGuests: 14, hostName: 'Nora',
    phone: '(530) 448-6242', email: 'host@example.com',
    houseRules: '- No pets.\n- Quiet hours are 10:00 pm to 10:00 am.',
    cancellation: { tier: 'flexible48' },
} as unknown as Property;

describe('guest FAQ', () => {
    it('formats times', () => {
        expect(formatTime('16:00')).toBe('4:00 pm');
        expect(formatTime('11:00')).toBe('11:00 am');
        expect(formatTime('00:30')).toBe('12:30 am');
    });

    it('builds answers from the live profile', () => {
        const faq = buildFaq(base);
        const byQ = Object.fromEntries(faq.map(f => [f.q, f.a]));
        expect(byQ['What are check-in and check-out times?']).toContain('4:00 pm');
        expect(byQ['Can I book a single room, or only the whole house?']).toContain('14');
        expect(byQ['Are pets allowed?']).toMatch(/^No/);
        expect(byQ['What is the cancellation policy?']).toMatch(/^Free cancellation until 48 hours before check-in/);
    });

    it('stops saying no pets if the house rules change', () => {
        const faq = buildFaq({ ...base, houseRules: '- Quiet hours.' } as Property);
        expect(faq.find(f => f.q === 'Are pets allowed?')!.a).toMatch(/^Ask Nora/);
    });
});
