import { describe, it, expect } from 'vitest';
import { publicOrigin, isSerializationFailure, jsonLdString } from './request-helpers';
import { SITE_URL } from '@/config/property';

describe('publicOrigin', () => {
    const req = (url: string, origin?: string) =>
        new Request(url, { headers: origin ? { origin } : {} });

    it('ignores a caller-supplied Origin header', () => {
        expect(publicOrigin(req('https://preview.example.test/api/checkout_sessions', 'https://evil.example'), {} as unknown as NodeJS.ProcessEnv))
            .toBe('https://preview.example.test');
    });

    it('always uses the configured site address in production', () => {
        expect(publicOrigin(req('https://whistle-abc.vercel.app/api/x', 'https://evil.example'), { VERCEL_ENV: 'production' } as unknown as NodeJS.ProcessEnv))
            .toBe(SITE_URL);
    });

    it('uses the address the request arrived on for previews and local dev', () => {
        expect(publicOrigin(req('http://localhost:3000/api/x'), { VERCEL_ENV: 'preview' } as unknown as NodeJS.ProcessEnv))
            .toBe('http://localhost:3000');
    });
});

describe('isSerializationFailure', () => {
    it('recognises Prisma and Postgres serialization failures', () => {
        expect(isSerializationFailure({ code: 'P2034', message: 'Transaction failed due to a write conflict or a deadlock' })).toBe(true);
        expect(isSerializationFailure({ code: '40001' })).toBe(true);
        expect(isSerializationFailure({ meta: { code: '40001' } })).toBe(true);
        expect(isSerializationFailure(new Error('could not serialize access due to read/write dependencies'))).toBe(true);
    });

    it('does not treat other errors as a clash', () => {
        expect(isSerializationFailure(new Error('connect ECONNREFUSED'))).toBe(false);
        expect(isSerializationFailure({ code: 'P2002' })).toBe(false);
        expect(isSerializationFailure(null)).toBe(false);
    });
});

describe('jsonLdString', () => {
    it('cannot close the script block', () => {
        const out = jsonLdString({ name: 'Inn </script><script>alert(1)</script>' });
        expect(out).not.toMatch(/<\/script/i);
        expect(out).not.toContain('<');
    });

    it('still parses back to the same data', () => {
        const data = { name: 'A & B <Inn>', note: `line${String.fromCharCode(0x2028)}sep` };
        const out = jsonLdString(data);
        expect(out).not.toContain(String.fromCharCode(0x2028));
        expect(JSON.parse(out)).toEqual(data);
    });
});
