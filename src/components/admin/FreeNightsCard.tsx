"use client";
import { useState, useEffect, useCallback } from "react";
import { getAdminToken } from "@/lib/adminToken";
import { Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { FREE_NIGHTS_KEYS, parseBlackouts, type Blackout } from "@/lib/free-nights";
import { settingValueError } from "@/lib/setting-values";

type AddToast = (msg: string, type?: "success" | "error" | "info") => void;

const inputCls = "w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold";

/** The "stay 7 nights, pay for 5" switch and the dates it skips. */
export function FreeNightsCard({ addToast }: { addToast: AddToast }) {
    const [enabled, setEnabled] = useState(false);
    const [blackouts, setBlackouts] = useState<Blackout[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [saving, setSaving] = useState(false);

    const h = useCallback(() => ({ "Content-Type": "application/json", Authorization: `Bearer ${getAdminToken() ?? ""}` }), []);

    useEffect(() => {
        fetch("/api/admin/content", { headers: h() })
            .then(r => r.json())
            .then(content => {
                if (!Array.isArray(content)) throw new Error("not a list");
                const get = (key: string) => content.find((c: any) => c.key === key)?.value ?? "";
                setEnabled(get(FREE_NIGHTS_KEYS.enabled) === "true");
                setBlackouts(parseBlackouts(get(FREE_NIGHTS_KEYS.blackouts)) ?? []);
                // Only now can it be saved: saving before loading would wipe the dates.
                setLoaded(true);
            })
            .catch(() => addToast("Failed to load the free nights deal", "error"));
    }, [h, addToast]);

    const setDay = (i: number, change: Partial<Blackout>) =>
        setBlackouts(prev => prev.map((b, j) => (j === i ? { ...b, ...change } : b)));

    const save = async () => {
        const list = JSON.stringify(blackouts);
        const problem = settingValueError(FREE_NIGHTS_KEYS.blackouts, list);
        if (problem) { addToast(problem, "error"); return; }
        setSaving(true);
        try {
            // Dates first, so the deal is never on without them.
            for (const f of [
                { key: FREE_NIGHTS_KEYS.blackouts, value: list, label: "Free nights - dates with no deal" },
                { key: FREE_NIGHTS_KEYS.enabled, value: String(enabled), label: "Free nights deal on" },
            ]) {
                const res = await fetch("/api/admin/content", {
                    method: "PUT", headers: h(),
                    body: JSON.stringify({ ...f, type: "text", section: "pricing", category: "deals" }),
                });
                if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Failed to save the deal");
            }
            addToast(enabled ? "Saved. The deal is ON." : "Saved. The deal is OFF.", "success");
        } catch (e) {
            addToast(e instanceof Error ? e.message : "Failed to save the deal", "error");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-4">
            <h3 className="font-semibold text-sm text-gray-900">Stay 7 nights, pay for 5</h3>
            <p className="text-xs text-gray-500">
                Whole house only. 7 nights: 2 are free. 14 nights: 4 are free. Guests don&apos;t need a code.
            </p>
            <label className="flex items-center gap-3 cursor-pointer min-h-[44px]">
                <input type="checkbox" checked={enabled} disabled={!loaded}
                    onChange={e => setEnabled(e.target.checked)}
                    className="w-5 h-5 accent-brand-gold" />
                <span className="text-sm font-medium text-gray-800">Offer this deal</span>
            </label>

            <div className="space-y-3">
                <div>
                    <h4 className="text-sm font-medium text-gray-800">Dates with no deal</h4>
                    <p className="text-xs text-gray-500">For example, holidays. A stay that includes any of these nights pays full price.</p>
                </div>
                {blackouts.map((b, i) => (
                    <div key={i} className="flex items-end gap-2">
                        <div className="flex-1 min-w-0">
                            <label htmlFor={`fn-start-${i}`} className="block text-xs text-gray-500 mb-1">First night</label>
                            <input id={`fn-start-${i}`} type="date" value={b.start} onChange={e => setDay(i, { start: e.target.value })} className={inputCls} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <label htmlFor={`fn-end-${i}`} className="block text-xs text-gray-500 mb-1">Last night</label>
                            <input id={`fn-end-${i}`} type="date" value={b.end} min={b.start} onChange={e => setDay(i, { end: e.target.value })} className={inputCls} />
                        </div>
                        <button type="button" aria-label={`Remove dates ${i + 1}`}
                            onClick={() => setBlackouts(prev => prev.filter((_, j) => j !== i))}
                            className="h-11 w-11 shrink-0 flex items-center justify-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600">
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </div>
                ))}
                <button type="button" disabled={!loaded} onClick={() => setBlackouts(prev => [...prev, { start: "", end: "" }])}
                    className="min-h-[44px] flex items-center gap-1 text-sm text-brand-gold-dark font-semibold hover:text-yellow-800 disabled:opacity-50">
                    <Plus className="w-4 h-4" /> Add dates
                </button>
            </div>

            <button onClick={save} disabled={saving || !loaded}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 bg-brand-gold text-slate-900 py-2.5 rounded-xl text-sm font-semibold hover:bg-yellow-500 transition disabled:opacity-50">
                {saving ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Saving…</> : <><Save className="w-3.5 h-3.5" /> Save Deal</>}
            </button>
        </div>
    );
}
