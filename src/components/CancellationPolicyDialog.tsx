"use client";

import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { GRACE_SENTENCE, policyTimeline, type CheckIn } from '@/lib/cancellationPolicy';
import type { CancellationPolicy } from '@/lib/property-schema';

/**
 * "Cancellation policy" link that opens the refund deadlines for the chosen
 * dates, laid out like Airbnb's checkout pop-up. A native <dialog> so it sits
 * above the booking window and the browser handles focus and Escape.
 */
export function CancellationPolicyDialog({ policy, checkIn }: { policy: CancellationPolicy; checkIn: CheckIn }) {
    const ref = useRef<HTMLDialogElement>(null);
    const titleId = useId();

    // The booking window behind listens for Escape and Tab on the document;
    // keep those keys in here so Escape closes only this pop-up.
    useEffect(() => {
        const node = ref.current;
        if (!node) return;
        const stop = (e: KeyboardEvent) => e.stopPropagation();
        node.addEventListener('keydown', stop);
        return () => node.removeEventListener('keydown', stop);
    }, []);

    const close = () => ref.current?.close();

    return (
        <>
            <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => ref.current?.showModal()}
                className="mt-2 py-1 text-sm font-semibold underline text-slate-900"
            >
                See cancellation policy
            </button>
            <dialog
                ref={ref}
                aria-labelledby={titleId}
                // A click on the dialog element itself is a click on the backdrop.
                onClick={e => { if (e.target === e.currentTarget) close(); }}
                className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-3xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/50"
            >
                <div className="relative border-b border-slate-200 px-14 py-5 text-center">
                    <h2 id={titleId} className="text-base font-bold">Cancellation policy</h2>
                    <button
                        type="button"
                        onClick={close}
                        aria-label="Close cancellation policy"
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-2.5 hover:bg-slate-100"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
                <div className="px-6 pb-6">
                    <dl>
                        {policyTimeline(policy, checkIn).map(step => {
                            // "Before Dec 19, 3:00 PM" → Before / Dec 19 / 3:00 PM
                            const [, day, time] = /^Before (.+), (.+)$/.exec(step.when) ?? [];
                            return (
                                <div key={step.when} className="grid grid-cols-[6.5rem_1fr] gap-4 border-b border-slate-200 py-6 sm:grid-cols-[9rem_1fr]">
                                    <dt>
                                        <span className="block font-semibold">{day ? 'Before' : step.when}</span>
                                        {day && <> <span className="block">{day}</span> <span className="block">{time}</span></>}
                                    </dt>
                                    <dd>
                                        <span className="block font-semibold">{step.title}</span> {step.detail}
                                    </dd>
                                </div>
                            );
                        })}
                    </dl>
                    <div className="space-y-3 pt-5 text-sm text-slate-600">
                        <p>{GRACE_SENTENCE}</p>
                        <p>Times are local to the property.</p>
                        <a href="/cancellation-policy" target="_blank" rel="noopener" className="inline-block font-semibold text-slate-900 underline">
                            Read the full cancellation policy
                        </a>
                    </div>
                </div>
            </dialog>
        </>
    );
}
