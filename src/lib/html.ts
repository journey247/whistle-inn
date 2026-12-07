/**
 * Escape text for HTML (email bodies). Anything a guest types — their name,
 * email, notes — must go through this before it is placed in an email's HTML,
 * or a guest could put their own links and markup in front of the owner.
 */
export function escapeHtml(text: unknown): string {
    return String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

/** A subject line: one line, no control characters. */
export function plainSubject(text: string): string {
    // eslint-disable-next-line no-control-regex
    return text.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
}

/**
 * Fill {{ name }} placeholders. In `html` mode every value is escaped: the
 * values are always plain text (names, dates, URLs), never markup.
 */
export function renderTemplate(
    text: string,
    vars: Record<string, string | number | undefined>,
    mode: 'html' | 'subject',
): string {
    return text.replace(/{{\s*([a-zA-Z0-9_]+)\s*}}/g, (match, key: string) => {
        if (!Object.prototype.hasOwnProperty.call(vars, key)) return match;
        const value = String(vars[key] ?? '');
        return mode === 'html' ? escapeHtml(value) : plainSubject(value);
    });
}

/**
 * Put a block of HTML at the end of an email's content: just before
 * </body> when the email is a full document, otherwise after it. Used for
 * text every copy of an email must carry, whatever the owner's template says.
 */
export function appendToEmail(html: string, block: string): string {
    if (!block) return html;
    const at = html.search(/<\/body>/i);
    return at === -1 ? `${html}\n${block}` : `${html.slice(0, at)}${block}\n${html.slice(at)}`;
}
