import { describe, expect, it } from 'vitest';
import { Check, ChefHat, Fence, Martini, Mountain, ShowerHead, TrainFront, Waves, Wifi } from 'lucide-react';
import { amenityIcon } from './AmenityList';

describe('amenityIcon', () => {
    it('matches common amenity names whatever the spelling', () => {
        expect(amenityIcon('Wifi')).toBe(Wifi);
        expect(amenityIcon('Wi-Fi')).toBe(Wifi);
        expect(amenityIcon('High-speed internet')).toBe(Wifi);
        expect(amenityIcon('Pool')).toBe(Waves);
        expect(amenityIcon('Full kitchen')).toBe(ChefHat);
        expect(amenityIcon('Balcony')).toBe(Mountain);
        expect(amenityIcon('Saltwater pool')).toBe(Waves);
        expect(amenityIcon('Outdoor bar')).toBe(Martini);
        expect(amenityIcon('Outdoor shower & restroom')).toBe(ShowerHead);
        expect(amenityIcon('Fenced private backyard')).toBe(Fence);
        expect(amenityIcon('Trackside train views')).toBe(TrainFront);
    });

    it('falls back to a check mark for anything else', () => {
        expect(amenityIcon('Board games')).toBe(Check);
    });
});
