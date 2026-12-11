import { describe, expect, it } from 'vitest';
import { isMissingTermsUrlError, termsConsentParams } from './checkout-terms';

describe('termsConsentParams', () => {
    it('requires the checkbox and links both policy pages on this site', () => {
        const p = termsConsentParams('https://thewhistleinn.com');
        expect(p.consent_collection).toEqual({ terms_of_service: 'required' });
        expect(p.terms_of_service_acceptance.message).toBe(
            'I agree to the [cancellation policy](https://thewhistleinn.com/cancellation-policy) and [house rules](https://thewhistleinn.com/house-rules).',
        );
    });
});

describe('isMissingTermsUrlError', () => {
    it('matches Stripe rejecting the consent parameter', () => {
        expect(isMissingTermsUrlError({ type: 'StripeInvalidRequestError', param: 'consent_collection[terms_of_service]', message: 'x' })).toBe(true);
    });
    it('matches a message about the missing terms of service URL', () => {
        expect(isMissingTermsUrlError({ type: 'StripeInvalidRequestError', message: 'You must set a Terms of Service URL in your public business details.' })).toBe(true);
    });
    it('ignores other Stripe errors so they still fail checkout', () => {
        expect(isMissingTermsUrlError({ type: 'StripeInvalidRequestError', param: 'line_items', message: 'bad amount' })).toBe(false);
        expect(isMissingTermsUrlError({ type: 'StripeAuthenticationError', message: 'terms of service' })).toBe(false);
        expect(isMissingTermsUrlError(null)).toBe(false);
    });
});
