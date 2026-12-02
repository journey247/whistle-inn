import { describe, it, expect } from 'vitest';
import { isAllowedApiContentType } from './request-policy';

describe('isAllowedApiContentType', () => {
    it('lets reads through whatever the content type', () => {
        expect(isAllowedApiContentType('/api/rooms', 'GET', null)).toBe(true);
    });

    it('accepts JSON writes, with or without a charset', () => {
        expect(isAllowedApiContentType('/api/checkout_sessions', 'POST', 'application/json')).toBe(true);
        expect(isAllowedApiContentType('/api/checkout_sessions', 'POST', 'application/json; charset=utf-8')).toBe(true);
    });

    it('rejects form posts and missing types elsewhere (CSRF defence)', () => {
        expect(isAllowedApiContentType('/api/admin/users', 'POST', 'application/x-www-form-urlencoded')).toBe(false);
        expect(isAllowedApiContentType('/api/admin/users', 'POST', 'multipart/form-data; boundary=x')).toBe(false);
        expect(isAllowedApiContentType('/api/admin/users', 'PUT', null)).toBe(false);
    });

    it('accepts multipart on the photo upload route — the bug that blocked uploads', () => {
        expect(isAllowedApiContentType('/api/admin/upload', 'POST', 'multipart/form-data; boundary=----abc')).toBe(true);
    });

    it('does not extend the upload exception to other upload-like paths', () => {
        expect(isAllowedApiContentType('/api/admin/upload/blob', 'POST', 'multipart/form-data; boundary=x')).toBe(false);
        expect(isAllowedApiContentType('/api/admin/upload-evil', 'POST', 'multipart/form-data; boundary=x')).toBe(false);
    });

    it('lets the Stripe webhook through but no path that merely contains "webhook"', () => {
        expect(isAllowedApiContentType('/api/stripe/webhook', 'POST', 'application/json; charset=utf-8')).toBe(true);
        expect(isAllowedApiContentType('/api/stripe/webhook', 'POST', null)).toBe(true);
        expect(isAllowedApiContentType('/api/admin/webhook-settings', 'POST', 'text/plain')).toBe(false);
    });
});
