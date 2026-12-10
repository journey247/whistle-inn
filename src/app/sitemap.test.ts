import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/property', () => ({ getRooms: async () => [{ slug: 'train-room' }] }));
vi.mock('@/lib/prisma', () => ({ prisma: {
  propertyProfile: { findFirst: async () => ({ updatedAt: new Date('2026-12-07T10:00:00Z') }) },
  contentBlock: { findFirst: async () => ({ updatedAt: new Date('2026-12-08T09:00:00Z') }) },
}}));
import sitemap from '@/app/sitemap';
import { getGuide } from '@/content/guides';
describe('sitemap lastModified', () => { it('uses real content dates and leaves the gallery undated', async () => {
  const s = await sitemap(); const by = Object.fromEntries(s.map(e => [e.url.replace('https://thewhistleinn.com',''), e.lastModified]));
  expect(by['']).toEqual(new Date('2026-12-08T09:00:00Z'));
  expect(by['/rooms/train-room']).toEqual(new Date('2026-12-07T10:00:00Z'));
  expect(by['/gallery']).toBeUndefined();
  expect(by['/stay/holiday-stays']).toBe(getGuide('holiday-stays')!.updated);
});});
