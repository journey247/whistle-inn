"use client";
import React, { useState, useEffect, useCallback } from "react";
import { getAdminToken } from "@/lib/adminToken";
import { DoorOpen, Eye, Save, RefreshCw } from "lucide-react";

type AddToast = (msg: string, type?: "success" | "error" | "info") => void;

const EXAMPLE = `Example:
Park in front of the house.
The front door code is ____.
Wi-Fi name: ____
Wi-Fi password: ____`;

/** The owner's arrival details and the switch for the pre-arrival email. */
export function ArrivalEmailCard({ addToast }: { addToast: AddToast }) {
    const [enabled, setEnabled] = useState(false);
    const [details, setDetails] = useState("");
    const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
    const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
    const [busy, setBusy] = useState(false);

    const call = useCallback(async (method: "GET" | "PUT" | "POST", body?: object) => {
        const res = await fetch("/api/admin/arrival-email", {
            method,
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${getAdminToken() ?? ""}` },
            ...(body && { body: JSON.stringify(body) }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
        return data;
    }, []);

    useEffect(() => {
        // A reply to an earlier load must not overwrite what she has typed since.
        let current = true;
        call("GET")
            .then(s => { if (current) { setEnabled(s.enabled); setDetails(s.details); setStatus("ready"); } })
            .catch(() => { if (current) setStatus("failed"); });
        return () => { current = false; };
    }, [call]);

    const run = async (task: () => Promise<void>) => {
        setBusy(true);
        try {
            await task();
        } catch (err) {
            addToast(err instanceof Error ? err.message : "Something went wrong. Please try again.", "error");
        } finally {
            setBusy(false);
        }
    };

    const save = () => run(async () => {
        await call("PUT", { enabled, details });
        addToast(enabled ? "Saved. Guests will get this email." : "Saved. The email is off.", "success");
    });

    const show = () => run(async () => setPreview(await call("POST", { details })));

    if (status === "loading") return <div className="flex justify-center py-6"><RefreshCw className="w-5 h-5 animate-spin text-gray-500" /></div>;
    // Never show an empty box after a failed load: saving it would erase her text.
    if (status === "failed") return <p role="alert" className="text-sm text-red-700">The arrival email did not load. Please refresh the page.</p>;

    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-4">
            <div className="flex items-center gap-2">
                <DoorOpen className="w-4 h-4 text-gray-500" />
                <h3 className="font-semibold text-sm text-gray-900">Arrival email</h3>
            </div>
            <p className="text-sm text-gray-600">Guests get this 2 days before check-in.</p>

            <div>
                <label htmlFor="arrival-details" className="block text-sm font-medium text-gray-800 mb-1">What do guests need to know?</label>
                <textarea id="arrival-details" rows={7} maxLength={3000} value={details} placeholder={EXAMPLE}
                    onChange={e => { setDetails(e.target.value); setPreview(null); }}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-base outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold" />
                <p className="text-xs text-gray-600 mt-1">We add the dates, address, map and your phone number.</p>
            </div>

            <label className="flex items-center gap-3 cursor-pointer min-h-[44px]">
                <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} className="w-5 h-5 accent-brand-gold" />
                <span className="text-sm font-medium text-gray-800">Send this email to guests</span>
            </label>

            <div className="grid grid-cols-2 gap-3">
                <button type="button" onClick={show} disabled={busy || !details.trim()}
                    className="flex items-center justify-center gap-2 border border-gray-200 text-gray-800 min-h-[44px] rounded-xl text-sm font-semibold hover:bg-gray-50 transition disabled:opacity-50">
                    <Eye className="w-4 h-4" /> See the email
                </button>
                <button type="button" onClick={save} disabled={busy}
                    className="flex items-center justify-center gap-2 bg-brand-gold text-slate-900 min-h-[44px] rounded-xl text-sm font-semibold hover:bg-yellow-500 transition disabled:opacity-50">
                    <Save className="w-4 h-4" /> Save
                </button>
            </div>

            {preview && (
                <div className="border border-gray-200 rounded-xl overflow-hidden">
                    <p className="px-3 py-2 bg-gray-50 text-sm font-medium text-gray-800">{preview.subject}</p>
                    <iframe title="Arrival email preview" sandbox="" srcDoc={preview.html} className="w-full h-96 bg-white" />
                </div>
            )}
        </div>
    );
}
