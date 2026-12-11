/**
 * Guest agreement to the cancellation policy and house rules, collected on
 * Stripe's payment page as a required checkbox. Stripe stores the result on
 * the Checkout Session (consent.terms_of_service = 'accepted'), which is the
 * evidence Nora needs if a guest later disputes a cancellation or damage charge.
 *
 * Stripe refuses consent_collection.terms_of_service = 'required' unless the
 * account has a Terms of service URL in Dashboard → Settings → Public details.
 * isMissingTermsUrlError lets checkout retry without the checkbox in that case,
 * so a missing dashboard setting can never stop guests from paying.
 */

export function termsConsentParams(origin: string) {
    return {
        consent_collection: { terms_of_service: 'required' as const },
        terms_of_service_acceptance: {
            message: `I agree to the [cancellation policy](${origin}/cancellation-policy) and [house rules](${origin}/house-rules).`,
        },
    };
}

export function isMissingTermsUrlError(err: unknown): boolean {
    const e = err as { type?: string; param?: string; message?: string } | null;
    if (!e || e.type !== 'StripeInvalidRequestError') return false;
    return (e.param ?? '').includes('consent_collection')
        || /terms of service/i.test(e.message ?? '');
}
