import { expect, it, vi } from 'vitest';

// thewhistleinn.com/review must land guests on Google's review box: the link
// Nora set, or the inn's place ID if that is blank or the DB is down.

const getFollowupSettings = vi.fn();
vi.mock('@/lib/followups', () => ({ getFollowupSettings: () => getFollowupSettings() }));

const PLACE = 'https://search.google.com/local/writereview?placeid=ChIJ_-pZiWafm4ARgOHFeW4xjqM';

async function visit() {
    const { GET } = await import('./route');
    return GET();
}

it('redirects to the review link from settings', async () => {
    getFollowupSettings.mockImplementation(async () => ({ reviewUrl: 'https://g.page/r/abc/review' }));
    const res = await visit();
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://g.page/r/abc/review');
});

it('falls back to the place ID when the setting is blank', async () => {
    getFollowupSettings.mockImplementation(async () => ({ reviewUrl: '' }));
    expect((await visit()).headers.get('location')).toBe(PLACE);
});

it('still redirects when the database fails', async () => {
    getFollowupSettings.mockImplementation(async () => { throw new Error('db down'); });
    const res = await visit();
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(PLACE);
});
