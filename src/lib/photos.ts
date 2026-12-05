/**
 * Built-in photos that have a WebP copy next to the AVIF original.
 *
 * Vercel's image optimizer serves AVIF sources at full size instead of resizing
 * them, so phones downloaded the whole file. Saved profiles and content blocks
 * still name the .avif, so the swap happens when they are read.
 */
export const RESIZABLE_PHOTOS: Record<string, string> = {
    '/Exterior.avif': '/Exterior.webp',
    '/Bedroom2.avif': '/Bedroom2.webp',
    '/Bedroom3.avif': '/Bedroom3.webp',
    '/fullkitchen.avif': '/fullkitchen.webp',
    '/halfbath.avif': '/halfbath.webp',
};

export function photoSrc(src: string): string {
    return RESIZABLE_PHOTOS[src] ?? src;
}

/**
 * Tall photos shown in the home page's wide Adventures tiles. The tile crops
 * them to its middle anyway, so a centre-square copy shows the same picture
 * with a quarter fewer pixels to download (about 35% fewer bytes on phones).
 */
export const TILE_CROPS: Record<string, string> = {
    '/1665.jpg': '/1665-square.webp',
    '/1667.jpg': '/1667-square.webp',
};

export function tileSrc(src: string): string {
    return TILE_CROPS[src] ?? src;
}
