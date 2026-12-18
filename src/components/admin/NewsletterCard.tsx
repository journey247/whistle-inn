"use client";
import React, { useState, useEffect, useCallback } from "react";
import { getAdminToken } from "@/lib/adminToken";
import { Newspaper, RefreshCw, ExternalLink } from "lucide-react";

type AddToast = (msg: string, type?: "success" | "error" | "info") => void;
type Row = { id: string; email: string; createdAt: string; unsubscribed: boolean };

/** Newsletter sign-ups from the homepage box, and how to send to them. */
export function NewsletterCard({ addToast }: { addToast: AddToast }) {
    const [rows, setRows] = useState<Row[]>([]);
    const [connected, setConnected] = useState(true);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [showAll, setShowAll] = useState(false);

    const h = useCallback(() => ({ Authorization: `Bearer ${getAdminToken() ?? ""}` }), []);

    const load = useCallback(() => {
        setLoading(true);
        fetch("/api/admin/subscribers", { headers: h() })
            .then(r => (r.ok ? r.json() : Promise.reject()))
            .then(d => { setRows(d.subscribers ?? []); setConnected(!!d.resendConnected); })
            .catch(() => addToast("Failed to load newsletter list", "error"))
            .finally(() => setLoading(false));
    }, [h, addToast]);

    useEffect(load, [load]);

    const sync = async () => {
        setSyncing(true);
        try {
            const r = await fetch("/api/admin/subscribers", { method: "POST", headers: h() });
            const d = await r.json();
            if (!r.ok) throw new Error(d.error);
            if (d.failed) addToast(`Copied to Resend, but ${d.failed} failed. Try again later.`, "error");
            else addToast("Everyone is in Resend", "success");
            load();
        } catch (e) {
            addToast(e instanceof Error && e.message ? e.message : "Sync failed", "error");
        } finally {
            setSyncing(false);
        }
    };

    const active = rows.filter(r => !r.unsubscribed).length;
    const shown = showAll ? rows : rows.slice(0, 5);

    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-4">
            <div className="flex items-center gap-2">
                <Newspaper className="w-4 h-4 text-gray-500" />
                <h3 className="font-semibold text-sm text-gray-900">Newsletter</h3>
            </div>

            {loading ? (
                <div className="flex justify-center py-4"><RefreshCw className="w-5 h-5 animate-spin text-gray-400" /></div>
            ) : (
                <>
                    <p className="text-2xl font-bold text-gray-900">
                        {active} <span className="text-sm font-normal text-gray-500">{active === 1 ? "subscriber" : "subscribers"}</span>
                    </p>
                    {!connected && (
                        <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
                            Couldn’t reach Resend, so unsubscribes aren’t shown right now.
                        </p>
                    )}

                    {rows.length === 0 ? (
                        <p className="text-sm text-gray-400">No sign-ups yet. They come from the box at the bottom of the home page.</p>
                    ) : (
                        <ul className="divide-y divide-gray-100 text-sm">
                            {shown.map(r => (
                                <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                                    <span className={`truncate ${r.unsubscribed ? "text-gray-400 line-through" : "text-gray-800"}`}>{r.email}</span>
                                    <span className="text-xs text-gray-400 shrink-0">
                                        {r.unsubscribed ? "Unsubscribed" : new Date(r.createdAt).toLocaleDateString()}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                    {rows.length > 5 && (
                        <button onClick={() => setShowAll(s => !s)} className="text-xs font-medium text-brand-gold hover:underline">
                            {showAll ? "Show fewer" : `Show all ${rows.length}`}
                        </button>
                    )}
                </>
            )}

            <div className="text-xs text-gray-600 bg-gray-50 rounded-xl p-3 space-y-1">
                <p className="font-semibold text-gray-800">To send a newsletter</p>
                <p>1. Open Resend and go to Broadcasts.</p>
                <p>2. Click Create, pick the Newsletter list, write your email.</p>
                <p>3. Send a test to yourself, then Send. Resend adds the unsubscribe link.</p>
                <a href="https://resend.com/broadcasts" target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-brand-gold hover:underline pt-1">
                    Open Resend Broadcasts <ExternalLink className="w-3 h-3" />
                </a>
            </div>

            <button onClick={sync} disabled={syncing}
                className="w-full flex items-center justify-center gap-2 border border-gray-200 text-gray-700 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50 transition disabled:opacity-50">
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Copying to Resend…" : "Copy everyone to Resend"}
            </button>
        </div>
    );
}
