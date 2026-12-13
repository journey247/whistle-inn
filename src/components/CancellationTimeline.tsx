import { GRACE_SENTENCE, policyTimeline, type CheckIn } from '@/lib/cancellationPolicy';
import type { CancellationPolicy } from '@/lib/property-schema';

/**
 * Airbnb-style cancellation timeline: "Before Dec 10 — Full refund",
 * "Before Dec 11 — Partial refund". With no check-in date it speaks in days
 * before check-in. Plain markup so it renders on the server or the client.
 */
export function CancellationTimeline({
    policy,
    checkIn,
}: {
    policy: CancellationPolicy;
    checkIn?: CheckIn;
}) {
    const steps = policyTimeline(policy, checkIn);
    return (
        <ol className="relative space-y-3 border-l-2 border-stone-200 pl-4 text-sm">
            {steps.map((step, i) => (
                <li key={step.when} className="relative">
                    <span
                        aria-hidden="true"
                        className={`absolute -left-[1.4rem] top-1 h-3 w-3 rounded-full border-2 border-white ${
                            i === 0 ? 'bg-emerald-600' : i === steps.length - 1 && steps.length > 2 ? 'bg-stone-400' : 'bg-amber-500'
                        }`}
                    />
                    <p className="font-semibold text-stone-900">{step.when}</p>
                    <p className="text-stone-700">
                        <span className="font-medium">{step.title}.</span> {step.detail}
                    </p>
                </li>
            ))}
            <li className="text-stone-600">{GRACE_SENTENCE}</li>
        </ol>
    );
}

