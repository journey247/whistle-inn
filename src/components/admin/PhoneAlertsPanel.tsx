"use client";

import { useEffect, useState } from "react";
import { BellRing, Loader2 } from "lucide-react";
import { authHeaders, jsonAuthHeaders } from "@/lib/adminToken";

type AddToast = (message: string, type?: "success" | "error" | "info") => void;

export function PhoneAlertsPanel({ addToast }: { addToast: AddToast }) {
    const [ready, setReady] = useState<boolean | null>(null);
    const [sending, setSending] = useState(false);

    useEffect(() => {
        fetch("/api/admin/notifications/test-alert", { headers: authHeaders() })
            .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
            .then(d => setReady(d.ready === true))
            .catch(() => addToast("Could not check phone alerts", "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const sendTest = async () => {
        setSending(true);
        try {
            const res = await fetch("/api/admin/notifications/test-alert", { method: "POST", headers: jsonAuthHeaders(), body: "{}" });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "The test alert did not go out.");
            addToast("Test sent. Look at your phone.", "success");
        } catch (err) {
            addToast(err instanceof Error ? err.message : "The test alert did not go out.", "error");
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-4">
            <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                <BellRing className="w-5 h-5 text-brand-gold-dark" /> Phone alerts
            </h3>
            <p className="text-sm text-gray-700">Your phone makes a sound when a guest pays or cancels.</p>
            {ready === false && (
                <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    Not set up yet. You still get an email for every booking.
                </p>
            )}
            <button
                onClick={sendTest}
                disabled={!ready || sending}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-brand-gold text-slate-900 rounded-xl text-base font-semibold hover:bg-yellow-500 transition disabled:opacity-50"
            >
                {sending && <Loader2 className="w-4 h-4 animate-spin" />}
                {sending ? "Sending…" : "Send a test alert"}
            </button>
        </div>
    );
}
