/**
 * House rules: written by the owner in Property setup, shown on /house-rules
 * and in the booking form, and agreed to before a booking is made.
 *
 * The text is plain: "## " starts a heading, "- ", "* " or "1. " starts a
 * rule (an indented next line continues it), blank lines separate paragraphs.
 * It is rendered as React text, never as HTML, so nothing typed here can run
 * on the page.
 *
 * Kept free of server-only imports: the booking form uses it too.
 */

export const HOUSE_RULES_MAX = 4000;

export type HouseRulesBlock =
    | { type: 'heading'; text: string }
    | { type: 'list'; items: string[] }
    | { type: 'paragraph'; text: string };

const LIST_RE = /^(?:[-*•]|\d+[.)])\s+/;

export function houseRulesBlocks(text: string): HouseRulesBlock[] {
    const blocks: HouseRulesBlock[] = [];
    let paragraph: string[] = [];
    const flush = () => {
        if (paragraph.length) blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
        paragraph = [];
    };

    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) { flush(); continue; }
        // An indented line right after a rule continues that rule.
        const prev = blocks[blocks.length - 1];
        if (/^\s/.test(raw) &&!paragraph.length && prev?.type === 'list' && !LIST_RE.test(line)) {
            prev.items[prev.items.length - 1] += ` ${line}`;
            continue;
        }
        if (line.startsWith('#')) {
            flush();
            const heading = line.replace(/^#+\s*/, '');
            if (heading) blocks.push({ type: 'heading', text: heading });
            continue;
        }
        if (LIST_RE.test(line)) {
            flush();
            const item = line.replace(LIST_RE, '');
            const last = blocks[blocks.length - 1];
            if (last?.type === 'list') last.items.push(item);
            else blocks.push({ type: 'list', items: [item] });
            continue;
        }
        paragraph.push(line);
    }
    flush();
    return blocks;
}

export type RulesAgreement =
    | { ok: true; /** The rules the guest agreed to, saved on the booking; null when none are written. */ acceptedText: string | null }
    | { ok: false; error: string };

/** Checks the booking form's "I agree" box. Only `true` counts. */
export function checkRulesAgreement(rules: string, agreed: unknown): RulesAgreement {
    const text = rules.trim();
    if (!text) return { ok: true, acceptedText: null };
    if (agreed !== true) return { ok: false, error: 'Please read and agree to the house rules to book.' };
    return { ok: true, acceptedText: text };
}
