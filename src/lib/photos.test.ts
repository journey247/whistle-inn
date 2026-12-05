import { existsSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { PROPERTY_DEFAULTS } from '@/config/property';
import { photoSrc, RESIZABLE_PHOTOS, tileSrc, TILE_CROPS } from './photos';
import { buildProperty, profileFromConfig } from './property-schema';

describe('photoSrc', () => {
    it('swaps a built-in AVIF photo for its WebP copy', () => {
        expect(photoSrc('/Exterior.avif')).toBe('/Exterior.webp');
    });

    it('leaves every other photo alone', () => {
        for (const src of ['/pool.webp', '/1650.jpg', 'https://x.public.blob.vercel-storage.com/a.avif', '/other.avif']) {
            expect(photoSrc(src)).toBe(src);
        }
    });

    it('only points at files that exist', () => {
        for (const src of Object.values(RESIZABLE_PHOTOS)) {
            expect(existsSync(path.join(process.cwd(), 'public', src)), src).toBe(true);
        }
    });
});

describe('buildProperty photos', () => {
    it('uses the WebP copy for hero, gallery and room photos saved as AVIF', () => {
        const profile = profileFromConfig(PROPERTY_DEFAULTS);
        const property = buildProperty(PROPERTY_DEFAULTS, {
            ...profile,
            heroImages: [{ ...profile.heroImages[0], src: '/Exterior.avif' }],
            galleryImages: [{ ...profile.galleryImages[0], src: '/halfbath.avif' }],
            rooms: [{ ...profile.rooms[0], image: '/Bedroom2.avif' }],
        });
        expect(property.heroImages[0].src).toBe('/Exterior.webp');
        expect(property.galleryImages[0].src).toBe('/halfbath.webp');
        expect(property.rooms[0].image).toBe('/Bedroom2.webp');
    });
});

describe('tileSrc', () => {
    it('uses the square copy for tall Adventures photos and leaves others alone', () => {
        expect(tileSrc('/1665.jpg')).toBe('/1665-square.webp');
        expect(tileSrc('/1650.jpg')).toBe('/1650.jpg');
    });

    it('only points at files that exist', () => {
        for (const src of Object.values(TILE_CROPS)) {
            expect(existsSync(path.join(process.cwd(), 'public', src)), src).toBe(true);
        }
    });
});
