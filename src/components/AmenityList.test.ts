import { describe, expect, it } from 'vitest';
import { Check, ChefHat, Mountain, Waves, Wifi } from 'lucide-react';
import { amenityIcon } from './AmenityList';

describe('amenityIcon', () => {
    it('matches common amenity names whatever the spelling', () => {
        expect(amenityIcon('Wifi')).toBe(Wifi);
        expect(amenityIcon('Wi-Fi')).toBe(Wifi);
        expect(amenityIcon('High-speed internet')).toBe(Wifi);
        expect(amenityIcon('Pool')).toBe(Waves);
        expect(amenityIcon('Full kitchen')).toBe(ChefHat);
        expect(amenityIcon('Balcony')).toBe(Mountain);
    });

    it('falls back to a check mark for anything else', () => {
        expect(amenityIcon('Board games')).toBe(Check);
    });
});
