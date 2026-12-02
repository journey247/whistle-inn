import { describe, expect, it } from 'vitest';
import { checkRulesAgreement, houseRulesBlocks, HOUSE_RULES_MAX } from './house-rules';
import { profileSchema } from './property-schema';

describe('houseRulesBlocks', () => {
    it('turns headings, bullets and paragraphs into blocks', () => {
        const text = '## The basics\n- No smoking inside.\n* Quiet hours 10 pm to 7 am.\n\nPlease be kind to the neighbours.';
        expect(houseRulesBlocks(text)).toEqual([
            { type: 'heading', text: 'The basics' },
            { type: 'list', items: ['No smoking inside.', 'Quiet hours 10 pm to 7 am.'] },
            { type: 'paragraph', text: 'Please be kind to the neighbours.' },
        ]);
    });

    it('keeps numbered rules as a list and joins wrapped paragraph lines', () => {
        expect(houseRulesBlocks('1. No pets.\n2. No parties.\nLine one\nline two')).toEqual([
            { type: 'list', items: ['No pets.', 'No parties.'] },
            { type: 'paragraph', text: 'Line one line two' },
        ]);
    });

    it('joins an indented line onto the rule above it', () => {
        expect(houseRulesBlocks('- Extra cleaning may be charged\n  as above.\n- Lock the doors.')).toEqual([
            { type: 'list', items: ['Extra cleaning may be charged as above.', 'Lock the doors.'] },
        ]);
    });

    it('returns nothing for empty rules', () => {
        expect(houseRulesBlocks('  \n ')).toEqual([]);
    });

    it('treats HTML as plain text, never markup', () => {
        expect(houseRulesBlocks('<script>alert(1)</script>')).toEqual([
            { type: 'paragraph', text: '<script>alert(1)</script>' },
        ]);
    });
});

describe('checkRulesAgreement', () => {
    it('requires the guest to agree when rules are written', () => {
        expect(checkRulesAgreement('No smoking.', undefined)).toEqual({ ok: false, error: expect.stringMatching(/house rules/i) });
        expect(checkRulesAgreement('No smoking.', 'true')).toMatchObject({ ok: false });
        expect(checkRulesAgreement('No smoking.', true)).toEqual({ ok: true, acceptedText: 'No smoking.' });
    });

    it('asks nothing when no rules are written yet', () => {
        expect(checkRulesAgreement('   ', undefined)).toEqual({ ok: true, acceptedText: null });
    });
});

describe('profile houseRules field', () => {
    it('is optional and limited in length', () => {
        const base = profileSchema.shape.houseRules;
        expect(base.parse(undefined)).toBe('');
        expect(base.safeParse('x'.repeat(HOUSE_RULES_MAX + 1)).success).toBe(false);
    });
});
