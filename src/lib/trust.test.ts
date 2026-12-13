import { describe, expect, it } from 'vitest';
import { readHost, readQuotes, readRating, trustPoints } from './trust';

describe('readRating', () => {
    it('reads a rating and its review count', () => {
        expect(readRating({ google_rating: '5', google_review_count: ' 6 ' }, 'google')).toEqual({ rating: '5.0', count: 6 });
        expect(readRating({ airbnb_rating: '4.87', airbnb_review_count: '31' }, 'airbnb')).toEqual({ rating: '4.87', count: 31 });
    });

    it('shows nothing when a value is blank or unusable', () => {
        const bad: [string, string][] = [['', '6'], ['5', ''], ['5 stars', '6'], ['7', '6'], ['0', '6'], ['5', '0'], ['5', '6.5'], ['5', 'six']];
        for (const [google_rating, google_review_count] of bad) {
            expect(readRating({ google_rating, google_review_count }, 'google')).toBeNull();
        }
        expect(readRating({}, 'google')).toBeNull();
    });
});

describe('readQuotes', () => {
    it('keeps only quotes with both words and a name', () => {
        expect(readQuotes({
            review_1_text: ' “Lovely house” ', review_1_name: 'Ana', review_1_source: 'Google',
            review_2_text: 'No name given', review_2_name: ' ',
            review_3_text: 'Great trains', review_3_name: 'Ben',
        })).toEqual([
            { text: 'Lovely house', name: 'Ana', source: 'Google' },
            { text: 'Great trains', name: 'Ben', source: '' },
        ]);
    });
});

describe('readHost', () => {
    it('needs a bio', () => {
        expect(readHost({ host_photo: '/nora.jpg' })).toBeNull();
    });
    it('drops a photo the site cannot load', () => {
        expect(readHost({ host_bio: 'Hello', host_photo: 'https://example.com/n.jpg' })).toEqual({ bio: 'Hello', photo: null });
        expect(readHost({ host_bio: 'Hello', host_photo: '/nora.jpg' })).toEqual({ bio: 'Hello', photo: '/nora.jpg' });
    });
});

describe('trustPoints', () => {
    const base = { checkoutOnline: true, cancellation: { tier: 'flexible' as const }, permit: '85951' };
    it('lists payment, cancellation and permit', () => {
        expect(trustPoints(base).map(p => p.text)).toEqual([
            'Secure payment by Stripe',
            'Free cancellation until 24 hours before check-in',
            'Short-term rental permit 85951',
        ]);
    });
    it('leaves out what is not true right now', () => {
        expect(trustPoints({ checkoutOnline: false, cancellation: null, permit: '' })).toEqual([]);
    });
});
