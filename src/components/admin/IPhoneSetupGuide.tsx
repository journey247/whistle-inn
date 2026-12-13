"use client";

import { useState } from "react";
import { PROPERTY_DEFAULTS } from "@/config/property";

/**
 * How to turn on alerts on an iPhone. The owner can watch this on a computer
 * and copy it on her phone.
 *
 * Safari's menu button differs by iOS version and few people know theirs, so
 * she picks by what she sees. The videos show the Whistle Inn's name and icon;
 * other owners' sites get the same steps in words.
 */
const PHONES = [
    { id: "dots", sign: "•••", label: "3 dots, at the bottom right" },
    { id: "lines", sign: "≡", label: "3 lines, next to the web address" },
] as const;

export function IPhoneSetupGuide({ onThisPhone }: {
    /** She is reading this on the iPhone itself, with this page already open. */
    onThisPhone: boolean;
}) {
    const [phone, setPhone] = useState<(typeof PHONES)[number]["id"] | null>(null);

    if (PROPERTY_DEFAULTS.id !== "whistle-inn") {
        return (
            <ol className="list-decimal pl-5 space-y-2 text-base text-gray-900">
                <li>On your iPhone, open <strong>{window.location.host}/admin</strong> in <strong>Safari</strong>.</li>
                <li>At the bottom, tap <strong>•••</strong> or <strong>≡</strong>. Then tap <strong>Share</strong>.</li>
                <li>Tap <strong>More</strong> or <strong>View More</strong>, at the bottom right.</li>
                <li>Tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
                <li>Open the new icon and sign in.</li>
                <li>Tap <strong>Turn on alerts</strong>, then <strong>Allow</strong>.</li>
            </ol>
        );
    }

    return (
        <div className="space-y-3">
            {onThisPhone ? (
                <p className="text-base text-gray-900">Use <strong>Safari</strong>. Look at the bottom of your screen.</p>
            ) : (
                <>
                    <p className="text-base font-semibold text-gray-900">Have an iPhone? Watch here and copy it on your phone.</p>
                    <p className="text-base text-gray-900">On your iPhone, open <strong>{window.location.host}/admin</strong> in <strong>Safari</strong>. Look at the bottom of the screen.</p>
                </>
            )}
            <p id="iphone-choice" className="text-base font-semibold text-gray-900">Which one do you see?</p>
            <div role="group" aria-labelledby="iphone-choice" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PHONES.map(p => (
                    <button
                        key={p.id}
                        type="button"
                        aria-pressed={phone === p.id}
                        onClick={() => setPhone(p.id)}
                        className={`min-h-[64px] flex items-center gap-3 rounded-xl border-2 px-4 py-2 text-left text-base text-gray-900 transition ${phone === p.id ? "border-brand-gold bg-amber-50 font-semibold" : "border-gray-300 hover:bg-gray-50"}`}
                    >
                        <span aria-hidden="true" className="text-2xl font-bold w-9 text-center shrink-0">{p.sign}</span>
                        {p.label}
                    </button>
                ))}
            </div>
            {!phone && <p className="text-sm text-gray-700">See neither? Tap the square with an arrow, then scroll down to Add to Home Screen.</p>}
            {phone && (
                <>
                    <video
                        key={phone}
                        controls
                        playsInline
                        preload="metadata"
                        poster={`/help/iphone-${phone}-poster.jpg`}
                        src={`/help/iphone-${phone}.mp4`}
                        aria-label="How to turn on alerts on an iPhone, 11 steps, no sound"
                        className="block mx-auto w-[min(100%,360px,42vh)] aspect-[9/16] rounded-2xl bg-slate-900"
                    />
                    <p className="text-base text-gray-900 text-center">
                        Too fast? Press pause, or{" "}
                        <a href={`/help/iphone-${phone}-pictures.jpg`} target="_blank" rel="noopener noreferrer" className="font-semibold underline">see the steps as pictures</a>.
                    </p>
                </>
            )}
        </div>
    );
}
