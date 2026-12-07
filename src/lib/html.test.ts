import { describe, it, expect } from 'vitest';
import { escapeHtml, plainSubject, renderTemplate, appendToEmail } from './html';

describe('escapeHtml', () => {
    it('neutralises markup a guest could type as their name', () => {
        expect(escapeHtml('<a href="https://evil.example">Click to verify</a>'))
            .toBe('&lt;a href=&quot;https://evil.example&quot;&gt;Click to verify&lt;/a&gt;');
    });
    it('keeps ordinary names readable', () => {
        expect(escapeHtml("Mary O'Brien & Sons")).toBe('Mary O&#39;Brien &amp; Sons');
    });
    it('handles numbers and missing values', () => {
        expect(escapeHtml(4)).toBe('4');
        expect(escapeHtml(undefined)).toBe('');
    });
});

describe('renderTemplate', () => {
    it('escapes every value placed in an HTML body', () => {
        const out = renderTemplate('<p>Hi {{ guestName }}, see {{cancelUrl}}</p>', {
            guestName: '<img src=x onerror=alert(1)>',
            cancelUrl: 'https://site.test/cancel/abc?x=1&y=2',
        }, 'html');
        expect(out).toBe('<p>Hi &lt;img src=x onerror=alert(1)&gt;, see https://site.test/cancel/abc?x=1&amp;y=2</p>');
    });

    it('does not escape subjects but keeps them on one line', () => {
        expect(renderTemplate('Booking for {{guestName}}', { guestName: "O'Brien\r\nBcc: x@y.z" }, 'subject'))
            .toBe("Booking for O'Brien Bcc: x@y.z");
    });

    it('leaves unknown placeholders alone and fills missing values with nothing', () => {
        expect(renderTemplate('{{a}}-{{b}}-{{c}}', { a: 'A', b: undefined }, 'html')).toBe('A--{{c}}');
    });

    it('does not let a value inject another placeholder', () => {
        expect(renderTemplate('{{a}} {{b}}', { a: '{{b}}', b: 'B' }, 'html')).toBe('{{b}} B');
    });
});

it('plainSubject strips control characters', () => {
    expect(plainSubject('Hello\nworld\t!')).toBe('Hello world !');
});

describe('appendToEmail', () => {
    it('goes before </body> in a full document', () => {
        expect(appendToEmail('<html><body><p>Hi</p></body></html>', '<p>Policy</p>'))
            .toBe('<html><body><p>Hi</p><p>Policy</p>\n</body></html>');
    });
    it('goes at the end of a fragment', () => {
        expect(appendToEmail('<p>Hi</p>', '<p>Policy</p>')).toBe('<p>Hi</p>\n<p>Policy</p>');
    });
});
