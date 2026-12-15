/**
 * Page copy cut to a search-result description: whole sentences when they
 * fill a good part of the space, otherwise whole words and an ellipsis.
 */
export function metaDescription(copy: string, max = 155): string {
    const text = copy.replace(/\s+/g, ' ').trim();
    if (text.length <= max) return text;

    const head = text.slice(0, max + 1);
    const sentenceEnd = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '));
    if (sentenceEnd >= max / 2) return head.slice(0, sentenceEnd + 1);

    const cut = text.slice(0, max);
    return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:–—-]+$/, '')}…`;
}
