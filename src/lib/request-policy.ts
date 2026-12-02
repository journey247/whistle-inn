/**
 * Which API writes the middleware lets through, by content type.
 *
 * JSON-only writes are part of the CSRF defence: a cross-site HTML form can
 * only send form encodings, never application/json. The exceptions are exact
 * paths, not substrings, so a new route never inherits one by accident:
 *
 *   - the Stripe webhook, whose body Stripe sends and signs;
 *   - the admin photo upload, which is multipart by nature. It still requires
 *     the admin session cookie, which is SameSite=Strict and so never sent on
 *     a cross-site request.
 *
 * The upload exception was missing, which answered every photo upload with
 * "400 Invalid Content-Type" before the route ran.
 */
const RAW_BODY_PATHS = new Set(['/api/stripe/webhook']);
const MULTIPART_PATHS = new Set(['/api/admin/upload']);

export function isAllowedApiContentType(pathname: string, method: string, contentType: string | null): boolean {
    if (!['POST', 'PUT', 'PATCH'].includes(method.toUpperCase())) return true;
    const path = pathname.replace(/\/+$/, '');
    if (RAW_BODY_PATHS.has(path)) return true;

    const type = (contentType ?? '').split(';')[0].trim().toLowerCase();
    if (type === 'application/json') return true;
    if (type === 'multipart/form-data' && MULTIPART_PATHS.has(path)) return true;
    return false;
}
