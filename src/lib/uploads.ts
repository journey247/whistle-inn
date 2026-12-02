/** Photo upload limits, shared by the server routes and the uploader. */

export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

/** Accepted image types and the file extension each is stored with. */
export const UPLOAD_IMAGE_TYPES: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/avif': 'avif',
    'image/gif': 'gif',
};

/** A short, safe file name: never trust the client's name beyond a stem. */
export function safeUploadName(originalName: string, contentType: string, now = Date.now()): string {
    const ext = UPLOAD_IMAGE_TYPES[contentType] ?? 'bin';
    const stem = originalName.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40) || 'photo';
    return `${now}-${stem}.${ext}`;
}
