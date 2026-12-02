import { NextResponse } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { requireAdmin, AdminAuthError } from '@/lib/adminAuth';
import { UPLOAD_IMAGE_TYPES, UPLOAD_MAX_BYTES } from '@/lib/uploads';

export const dynamic = 'force-dynamic';

/**
 * Photo uploads straight from the browser to Vercel Blob.
 *
 * A file sent through a Vercel function is capped by the platform's request
 * body limit (about 4.5 MB), well under the 10 MB the uploader allows — a
 * phone photo could fail for no visible reason. Here the function only signs a
 * short-lived upload token for a signed-in admin; the photo itself goes from
 * the browser to Blob.
 *
 * GET  → { enabled } so the uploader knows whether to use this path, or fall
 *        back to POST /api/admin/upload (local development without Blob).
 * POST → the token exchange driven by `upload()` from @vercel/blob/client.
 */
export async function GET(request: Request) {
    try {
        await requireAdmin(request);
    } catch (err) {
        if (err instanceof AdminAuthError) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        throw err;
    }
    return NextResponse.json({ enabled: !!process.env.BLOB_READ_WRITE_TOKEN });
}

export async function POST(request: Request) {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
        return NextResponse.json({ error: 'Photo uploads need Vercel Blob. Connect a Blob store to this project, then try again.' }, { status: 503 });
    }

    let body: HandleUploadBody;
    try {
        body = (await request.json()) as HandleUploadBody;
    } catch {
        return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    try {
        const result = await handleUpload({
            body,
            request,
            // Runs only for token requests, which come from the admin's browser
            // and carry the session cookie. No onUploadCompleted: no callback
            // from Blob is requested, so nothing unauthenticated reaches here.
            onBeforeGenerateToken: async (pathname) => {
                await requireAdmin(request);
                if (!pathname.startsWith('uploads/')) {
                    throw new AdminAuthError('Uploads must go under uploads/');
                }
                return {
                    allowedContentTypes: Object.keys(UPLOAD_IMAGE_TYPES),
                    maximumSizeInBytes: UPLOAD_MAX_BYTES,
                    addRandomSuffix: true,
                };
            },
        });
        return NextResponse.json(result);
    } catch (err) {
        if (err instanceof AdminAuthError) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        console.error('Blob upload token error:', err);
        return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
    }
}
