import { describe, expect, it } from 'vitest';
import { GUIDES, getGuide } from './guides';

describe('landing page guides', () => {
    it('have unique, URL-safe slugs', () => {
        const slugs = GUIDES.map(g => g.slug);
        expect(new Set(slugs).size).toBe(slugs.length);
        for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    });

    it('keep titles and descriptions short enough for Google to show in full', () => {
        for (const g of GUIDES) {
            expect(g.metaTitle.length, g.slug).toBeLessThanOrEqual(70);
            expect(g.metaDescription.length, g.slug).toBeLessThanOrEqual(165);
        }
    });

    it('have a real, non-future updated date for the sitemap', () => {
        const today = new Date().toISOString().slice(0, 10);
        for (const g of GUIDES) {
            expect(g.updated, g.slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            expect(Number.isNaN(Date.parse(g.updated)), g.slug).toBe(false);
            expect(g.updated <= today, g.slug).toBe(true);
        }
    });

    it('cover the searches the owner asked for', () => {
        for (const slug of ['i-80-road-closure-lodging', 'ski-resorts-near-alta-ca', 'train-watching', 'events', 'gold-prospecting', 'large-group-lodging', 'lodging-near-dutch-flat-colfax', 'couples-getaway', 'holiday-stays', 'summer-pool-weekends', 'things-to-do-near-alta-ca', 'train-trip-for-kids']) {
            expect(getGuide(slug), slug).toBeDefined();
        }
        expect(getGuide('nope')).toBeUndefined();
    });
});

describe('guide share images', () => {
    it('has a 1200x630 JPG share image for every guide', async () => {
        const { existsSync } = await import('fs');
        const { default: sharp } = await import('sharp');
        for (const g of GUIDES) {
            const file = `public/og-stay/${g.slug}.jpg`;
            expect(existsSync(file), file).toBe(true);
            const meta = await sharp(file).metadata();
            expect([meta.format, meta.width, meta.height], file).toEqual(['jpeg', 1200, 630]);
        }
    });
});
