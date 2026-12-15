import { describe, expect, it } from 'vitest';
import { metaDescription } from './seo';

describe('metaDescription', () => {
    it('leaves short copy alone', () => {
        expect(metaDescription('A  quiet\nroom.')).toBe('A quiet room.');
    });

    it('ends on a whole sentence when one fits', () => {
        const first = `${'word '.repeat(20)}end.`;
        expect(metaDescription(`${first} ${'more '.repeat(30)}`)).toBe(first);
    });

    it('never cuts a word in half', () => {
        const out = metaDescription('start of something, '.repeat(20));
        expect(out.length).toBeLessThanOrEqual(155);
        expect(out).toMatch(/(start|of|something)…$/);
    });
});
