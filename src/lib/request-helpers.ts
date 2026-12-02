import { SITE_URL } from '@/config/property';

/**
 * The address guests are sent back to (Stripe success/cancel links, payment
 * links in emails).
 *
 * It used to come from the request's Origin header, which the caller chooses.
 * Production always uses the configured site address. Previews and local dev
 * use the address the request actually arrived on, so a test checkout returns
 * to the preview rather than to the live site.
 */
export function publicOrigin(request: Request, env: NodeJS.ProcessEnv = process.env): string {
    if (env.VERCEL_ENV === 'production') return SITE_URL;
    try {
        return new URL(request.url).origin;
    } catch {
        return SITE_URL;
    }
}

/**
 * True when Postgres aborted a SERIALIZABLE transaction because another one
 * touched the same rows at the same time (SQLSTATE 40001, Prisma P2034).
 * For a booking this means someone else took the dates a moment earlier.
 */
export function isSerializationFailure(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const e = err as { code?: unknown; message?: unknown; meta?: { code?: unknown } };
    if (e.code === 'P2034' || e.code === '40001' || e.meta?.code === '40001') return true;
    return typeof e.message === 'string' && /could not serialize access|write conflict|deadlock/i.test(e.message);
}

/**
 * JSON for a <script type="application/ld+json"> block. JSON.stringify does
 * not escape "<", so a value containing "</script>" would end the block and
 * let the rest run as HTML.
 */
export function jsonLdString(data: unknown): string {
    return JSON.stringify(data)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .split(String.fromCharCode(0x2028)).join('\\u2028')
        .split(String.fromCharCode(0x2029)).join('\\u2029');
}
