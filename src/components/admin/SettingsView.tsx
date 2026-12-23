"use client";
import React, { useState, useEffect, useCallback } from "react";
import { getAdminToken } from "@/lib/adminToken";
import { DollarSign, Tag, Globe, Plus, Trash2, Save, RefreshCw, Check, FileText, Link2, Loader2, Clock, BellRing, Mail, Inbox, Shield, BedDouble, Home } from "lucide-react";
import { WebsiteEditor } from "./WebsiteEditor";
import { PhoneAlertsPanel } from "./PhoneAlertsPanel";
import { UserManagement } from "./UserManagement";
import { EmailPanel } from "./EmailPanel";
import { EmailLogsPanel } from "./EmailLogsPanel";
import { TaxSettingsCard } from "./TaxSettings";
import { ADD_ON_SETTING_KEYS, DEFAULT_POOL_HEAT_SETTINGS } from "@/lib/add-ons";
import { StripeConnectCard } from "./StripeConnectCard";
import { FreeNightsCard } from "./FreeNightsCard";
import { GuestFollowupsCard } from "./GuestFollowupsCard";
import { ArrivalEmailCard } from "./ArrivalEmailCard";
import { NewsletterCard } from "./NewsletterCard";
import { SecurityPanel } from "./SecurityPanel";
import { PropertySetup } from "./PropertySetup";
import { settingValueError } from "@/lib/setting-values";

type AddToast = (msg: string, type?: "success" | "error" | "info") => void;
export type SettingsTab = "property" | "pricing" | "rooms" | "coupons" | "content" | "channels" | "alerts" | "email" | "emaillog" | "users" | "security";

type SpecialRate = {
    id: string;
    startDate: string;
    endDate: string;
    pricePerNight?: number;
    label?: string;
};

type Coupon = {
    id: string;
    code: string;
    discountType: "PERCENT" | "FIXED";
    value: number;
    usedCount: number;
    isActive: boolean;
    validUntil?: string;
    maxUses?: number;
};

function fmt(d: string) {
    return new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── Pricing sub-tab ──────────────────────────────────────────────────────────
function PricingTab({ addToast }: { addToast: AddToast }) {
    const [rates, setRates]     = useState<SpecialRate[]>([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving]   = useState(false);
    const [base, setBase]       = useState({ weekday: "", weekend: "", cleaning: "", roomCleaning: "", minNights: "" });
    const [heat, setHeat]       = useState({
        enabled: DEFAULT_POOL_HEAT_SETTINGS.enabled,
        firstDay: String(DEFAULT_POOL_HEAT_SETTINGS.firstDayPrice),
        extraDay: String(DEFAULT_POOL_HEAT_SETTINGS.extraDayPrice),
    });
    const [savingHeat, setSavingHeat] = useState(false);
    const [newRate, setNewRate] = useState({ start: "", end: "", price: "", label: "" });
    const [adding, setAdding]   = useState(false);
    const [showForm, setShowForm] = useState(false);

    const token = () => getAdminToken() ?? "";
    const h = useCallback(() => ({ "Content-Type": "application/json", Authorization: `Bearer ${token()}` }), []);

    useEffect(() => {
        setLoading(true);
        Promise.all([
            fetch("/api/admin/pricing", { headers: h() }).then(r => r.json()),
            fetch("/api/admin/content", { headers: h() }).then(r => r.json()),
        ]).then(([rates, content]) => {
            if (Array.isArray(rates)) setRates(rates);
            if (Array.isArray(content)) {
                const get = (key: string) => content.find((c: any) => c.key === key)?.value ?? "";
                const has = (key: string) => content.some((c: any) => c.key === key);
                setBase({
                    weekday:   get("base_weekday_price"),
                    weekend:   get("base_weekend_price"),
                    cleaning:  get("cleaning_fee"),
                    // Until a room fee is saved, rooms pay the one fee all bookings used to pay.
                    roomCleaning: has(ADD_ON_SETTING_KEYS.roomCleaningFee) ? get(ADD_ON_SETTING_KEYS.roomCleaningFee) : get("cleaning_fee"),
                    minNights: get("minimum_nights"),
                });
                setHeat({
                    enabled:  has(ADD_ON_SETTING_KEYS.poolHeatEnabled) ? get(ADD_ON_SETTING_KEYS.poolHeatEnabled) !== "false" : DEFAULT_POOL_HEAT_SETTINGS.enabled,
                    firstDay: has(ADD_ON_SETTING_KEYS.poolHeatFirstDay) ? get(ADD_ON_SETTING_KEYS.poolHeatFirstDay) : String(DEFAULT_POOL_HEAT_SETTINGS.firstDayPrice),
                    extraDay: has(ADD_ON_SETTING_KEYS.poolHeatExtraDay) ? get(ADD_ON_SETTING_KEYS.poolHeatExtraDay) : String(DEFAULT_POOL_HEAT_SETTINGS.extraDayPrice),
                });
            }
        }).catch(() => addToast("Failed to load pricing", "error"))
          .finally(() => setLoading(false));
    }, [h, addToast]);

    const saveBase = async () => {
        setSaving(true);
        try {
            const fields = [
                { key: "base_weekday_price", value: base.weekday,   label: "Weekday Rate",    type: "text", section: "pricing", category: "base" },
                { key: "base_weekend_price", value: base.weekend,   label: "Weekend Rate",    type: "text", section: "pricing", category: "base" },
                { key: "cleaning_fee",       value: base.cleaning,  label: "Cleaning Fee (whole house)", type: "text", section: "pricing", category: "base" },
                { key: ADD_ON_SETTING_KEYS.roomCleaningFee, value: base.roomCleaning, label: "Cleaning Fee (one room)", type: "text", section: "pricing", category: "base" },
                { key: "minimum_nights",     value: base.minNights, label: "Minimum Nights",  type: "text", section: "pricing", category: "base" },
            ];
            // Check every field first so a bad one doesn't leave the rest half-saved.
            const problem = fields.map(f => settingValueError(f.key, f.value)).find(Boolean);
            if (problem) { addToast(problem, "error"); return; }
            const results = await Promise.all(fields.map(f =>
                fetch("/api/admin/content", { method: "PUT", headers: h(), body: JSON.stringify(f) })
            ));
            const failed = results.find(r => !r.ok);
            if (failed) {
                const body = await failed.json().catch(() => null);
                throw new Error(body?.error ?? "Failed to save rates");
            }
            addToast("Base rates saved", "success");
        } catch (e) {
            addToast(e instanceof Error ? e.message : "Failed to save rates", "error");
        } finally {
            setSaving(false);
        }
    };

    const saveHeat = async () => {
        const first = Number(heat.firstDay), extra = Number(heat.extraDay);
        if (heat.firstDay.trim() === "" || heat.extraDay.trim() === "" || !(first >= 0) || !(extra >= 0)) {
            addToast("Enter both pool heating prices (use 0 for free)", "error");
            return;
        }
        setSavingHeat(true);
        try {
            const fields = [
                { key: ADD_ON_SETTING_KEYS.poolHeatEnabled,  value: String(heat.enabled), label: "Offer pool heating" },
                { key: ADD_ON_SETTING_KEYS.poolHeatFirstDay, value: heat.firstDay,        label: "Pool heating - first day" },
                { key: ADD_ON_SETTING_KEYS.poolHeatExtraDay, value: heat.extraDay,        label: "Pool heating - each extra day" },
            ];
            const results = await Promise.all(fields.map(f =>
                fetch("/api/admin/content", {
                    method: "PUT", headers: h(),
                    body: JSON.stringify({ ...f, type: "text", section: "pricing", category: "add-ons" }),
                })
            ));
            if (results.some(r => !r.ok)) throw new Error("save failed");
            addToast(heat.enabled ? "Pool heating saved. Guests can add it when booking." : "Pool heating saved. Guests can't add it right now.", "success");
        } catch {
            addToast("Failed to save pool heating", "error");
        } finally {
            setSavingHeat(false);
        }
    };

    const addRate = async () => {
        if (!newRate.start || !newRate.end || !newRate.price) return;
        setAdding(true);
        try {
            const res = await fetch("/api/admin/pricing", {
                method: "POST", headers: h(),
                body: JSON.stringify({ startDate: newRate.start, endDate: newRate.end, price: Number(newRate.price), label: newRate.label, minStay: 1 }),
            });
            if (res.ok) {
                const r = await res.json();
                setRates(prev => [...prev, r]);
                setNewRate({ start: "", end: "", price: "", label: "" });
                setShowForm(false);
                addToast("Special rate added", "success");
            } else {
                addToast("Failed to add rate", "error");
            }
        } catch { addToast("Error adding rate", "error"); }
        setAdding(false);
    };

    const deleteRate = async (id: string) => {
        if (!window.confirm("Remove this special rate? This cannot be undone.")) return;
        await fetch(`/api/admin/pricing?id=${id}`, { method: "DELETE", headers: h() });
        setRates(prev => prev.filter(r => r.id !== id));
        addToast("Rate removed", "success");
    };

    if (loading) return <div className="flex justify-center py-8"><RefreshCw className="w-5 h-5 animate-spin text-gray-400" /></div>;

    return (
        <div className="space-y-5">
            {/* Base rates */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-4">
                <h3 className="font-semibold text-sm text-gray-900">Base Rates</h3>
                <div className="grid grid-cols-2 gap-3">
                    {[
                        { label: "Weekday / night", key: "weekday" as const },
                        { label: "Weekend / night", key: "weekend" as const },
                        { label: "Cleaning fee, whole house", key: "cleaning" as const },
                        { label: "Cleaning fee, one room",    key: "roomCleaning" as const },
                        { label: "Min. nights",     key: "minNights" as const },
                    ].map(({ label, key }) => (
                        <div key={key}>
                            <label className="block text-xs text-gray-500 mb-1">{label}</label>
                            <div className="relative">
                                {key !== "minNights" && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>}
                                <input
                                    type="number" min={key === "minNights" ? 1 : 0} step={key === "minNights" ? 1 : "any"}
                                    value={base[key]} onChange={e => setBase(p => ({ ...p, [key]: e.target.value }))}
                                    className={`w-full ${key !== "minNights" ? "pl-7" : "pl-3"} pr-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold`}
                                    placeholder="0"
                                />
                            </div>
                        </div>
                    ))}
                </div>
                <button onClick={saveBase} disabled={saving}
                    className="w-full flex items-center justify-center gap-2 bg-brand-gold text-slate-900 py-2.5 rounded-xl text-sm font-semibold hover:bg-yellow-500 transition disabled:opacity-50">
                    {saving ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Saving…</> : <><Save className="w-3.5 h-3.5" /> Save Base Rates</>}
                </button>
            </div>

            <FreeNightsCard addToast={addToast} />

            {/* Pool heating add-on */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-4">
                <h3 className="font-semibold text-sm text-gray-900">Pool Heating</h3>
                <p className="text-xs text-gray-500">
                    Guests can pay to have the pool heated to 100°F. They pick how many days when they book.
                    Turn it off when you can&apos;t offer it (for example in summer). Your prices are kept.
                </p>
                <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" checked={heat.enabled}
                        onChange={e => setHeat(p => ({ ...p, enabled: e.target.checked }))}
                        className="w-4 h-4 accent-brand-gold" />
                    <span className="text-sm font-medium text-gray-800">Offer pool heating to guests</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                    {[
                        { label: "First day",       key: "firstDay" as const, id: "heat-first" },
                        { label: "Each extra day",  key: "extraDay" as const, id: "heat-extra" },
                    ].map(({ label, key, id }) => (
                        <div key={key}>
                            <label htmlFor={id} className="block text-xs text-gray-500 mb-1">{label}</label>
                            <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                                <input id={id} type="number" min="0" value={heat[key]}
                                    onChange={e => setHeat(p => ({ ...p, [key]: e.target.value }))}
                                    className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold"
                                    placeholder="0" />
                            </div>
                        </div>
                    ))}
                </div>
                <p className="text-xs text-gray-500">
                    Example: 3 days = ${(Number(heat.firstDay) || 0) + 2 * (Number(heat.extraDay) || 0)}.
                    Whether it is taxed is set under Occupancy Tax below.
                </p>
                <button onClick={saveHeat} disabled={savingHeat}
                    className="w-full flex items-center justify-center gap-2 bg-brand-gold text-slate-900 py-2.5 rounded-xl text-sm font-semibold hover:bg-yellow-500 transition disabled:opacity-50">
                    {savingHeat ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Saving…</> : <><Save className="w-3.5 h-3.5" /> Save Pool Heating</>}
                </button>
            </div>

            {/* Special rates */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
                <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-sm text-gray-900">Special Rates</h3>
                    <button onClick={() => setShowForm(v => !v)}
                        className="flex items-center gap-1 text-xs text-brand-gold-dark font-semibold hover:text-yellow-800">
                        <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                </div>
                {showForm && (
                    <div className="space-y-2 border border-dashed border-gray-200 rounded-xl p-3">
                        <input value={newRate.label} onChange={e => setNewRate(p => ({ ...p, label: e.target.value }))}
                            placeholder="Label (e.g. Holidays)"
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold" />
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="block text-xs text-gray-500 mb-1">From</label>
                                <input type="date" value={newRate.start} onChange={e => setNewRate(p => ({ ...p, start: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold" />
                            </div>
                            <div>
                                <label className="block text-xs text-gray-500 mb-1">To</label>
                                <input type="date" value={newRate.end} onChange={e => setNewRate(p => ({ ...p, end: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold" />
                            </div>
                        </div>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                            <input type="number" value={newRate.price} onChange={e => setNewRate(p => ({ ...p, price: e.target.value }))}
                                placeholder="Price per night"
                                className="w-full pl-7 pr-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold" />
                        </div>
                        <div className="flex gap-2">
                            <button onClick={addRate} disabled={adding}
                                className="flex-1 bg-brand-gold text-slate-900 py-2 rounded-xl text-xs font-semibold hover:bg-yellow-500 disabled:opacity-50 transition">
                                {adding ? "Adding…" : "Add Rate"}
                            </button>
                            <button onClick={() => setShowForm(false)}
                                className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-50 transition">
                                Cancel
                            </button>
                        </div>
                    </div>
                )}
                {rates.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-3">No special rates set</p>
                ) : (
                    <div className="space-y-2">
                        {rates.map(r => (
                            <div key={r.id} className="flex items-center gap-3 bg-gray-50 rounded-xl px-3 py-2">
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-gray-800">{r.label || "Special Rate"}</p>
                                    <p className="text-xs text-gray-400">{fmt(r.startDate)} → {fmt(r.endDate)}</p>
                                </div>
                                <p className="text-sm font-bold text-gray-900 shrink-0">${r.pricePerNight}/night</p>
                                <button onClick={() => deleteRate(r.id)} className="p-1 hover:bg-red-50 rounded-lg text-gray-400 hover:text-red-500 transition">
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <StripeConnectCard addToast={addToast} />

            <TaxSettingsCard addToast={addToast} />

            <GuestFollowupsCard addToast={addToast} />

            <NewsletterCard addToast={addToast} />
        </div>
    );
}

type RoomRow = {
    slug: string;
    bookable: boolean;
    title: string;
    summary: string;
    /** Blank when no long description is written yet. */
    description: string;
    image: string;
    name: string;
    weekdayPrice: number;
    weekendPrice: number;
    maxGuests: number;
    isActive: boolean;
    /** False means the room has no database row yet and cannot be booked online. */
    configured: boolean;
};

// ── Rooms sub-tab ────────────────────────────────────────────────────────────
function RoomsTab({ addToast }: { addToast: AddToast }) {
    const [rooms, setRooms]   = useState<RoomRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [savingSlug, setSavingSlug] = useState<string | null>(null);
    const [seeding, setSeeding] = useState(false);

    const token = () => getAdminToken() ?? "";
    const h = useCallback(() => ({ "Content-Type": "application/json", Authorization: `Bearer ${token()}` }), []);

    const load = useCallback(async () => {
        try {
            const res = await fetch("/api/admin/rooms", { headers: h() });
            if (res.ok) setRooms(await res.json());
        } catch {
            addToast("Could not load rooms", "error");
        } finally {
            setLoading(false);
        }
    }, [h, addToast]);

    useEffect(() => { load(); }, [load]);

    const patch = (slug: string, changes: Partial<RoomRow>) =>
        setRooms(prev => prev.map(r => (r.slug === slug ? { ...r, ...changes } : r)));

    const setUpRooms = async () => {
        setSeeding(true);
        try {
            const res = await fetch("/api/admin/rooms", { method: "POST", headers: h() });
            if (!res.ok) throw new Error();
            const { created } = await res.json();
            addToast(created > 0 ? `${created} room${created === 1 ? "" : "s"} set up` : "Rooms already set up", "success");
            await load();
        } catch {
            addToast("Could not set up rooms", "error");
        } finally {
            setSeeding(false);
        }
    };

    const save = async (room: RoomRow) => {
        setSavingSlug(room.slug);
        try {
            const res = await fetch("/api/admin/rooms", {
                method: "PUT",
                headers: h(),
                body: JSON.stringify({
                    slug: room.slug,
                    title: room.title,
                    summary: room.summary,
                    description: room.description,
                    ...(room.bookable ? {
                        weekdayPrice: Number(room.weekdayPrice),
                        weekendPrice: Number(room.weekendPrice),
                        maxGuests: Number(room.maxGuests),
                        isActive: room.isActive,
                    } : {}),
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Save failed");
            if (room.bookable) patch(room.slug, { configured: true });
            addToast(`${room.title || room.name} saved`, "success");
        } catch (err: any) {
            addToast(err?.message || "Could not save room", "error");
        } finally {
            setSavingSlug(null);
        }
    };

    if (loading) return <div className="flex justify-center py-8"><RefreshCw className="w-5 h-5 animate-spin text-gray-400" /></div>;

    const unconfigured = rooms.filter(r => r.bookable && !r.configured).length;

    return (
        <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-2">
                <h3 className="font-semibold text-sm text-gray-900">Your rooms</h3>
                <p className="text-xs text-gray-500">
                    Edit what guests read about each room and what it costs. Changes appear on the
                    site within a minute. Photos and adding or removing a room are in Property setup.
                </p>
                {unconfigured > 0 && (
                    <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
                        <p className="flex-1 text-xs text-amber-800">
                            {unconfigured} room{unconfigured === 1 ? " is" : "s are"} not set up yet and
                            cannot be booked online. Prices shown are the defaults.
                        </p>
                        <button onClick={setUpRooms} disabled={seeding}
                            className="shrink-0 bg-brand-gold text-slate-900 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-yellow-500 disabled:opacity-50 transition">
                            {seeding ? "Setting up…" : "Set up rooms"}
                        </button>
                    </div>
                )}
            </div>

            {rooms.map(room => (
                <div key={room.slug} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <h4 className="font-semibold text-sm text-gray-900 truncate">{room.title || room.name}</h4>
                            <p className="text-xs text-gray-400 truncate">/rooms/{room.slug}</p>
                        </div>
                        {room.bookable && <label className="flex items-center gap-2 text-xs text-gray-600 shrink-0">
                            <input type="checkbox" checked={room.isActive}
                                onChange={e => patch(room.slug, { isActive: e.target.checked })}
                                className="rounded border-gray-300 text-brand-gold-dark focus:ring-brand-gold" />
                            Bookable
                        </label>}
                    </div>

                    <div>
                        <label className="block text-xs text-gray-500 mb-1">Room name</label>
                        <input type="text" value={room.title} maxLength={80}
                            onChange={e => patch(room.slug, { title: e.target.value })}
                            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold" />
                    </div>

                    <div>
                        <label className="block text-xs text-gray-500 mb-1">
                            Short line <span className="text-gray-400">— shown on cards and in Google results</span>
                        </label>
                        <textarea rows={2} value={room.summary} maxLength={400}
                            onChange={e => patch(room.slug, { summary: e.target.value })}
                            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold" />
                    </div>

                    <div>
                        <label className="block text-xs text-gray-500 mb-1">
                            Description <span className="text-gray-400">— the room&rsquo;s own page</span>
                        </label>
                        <textarea rows={7} value={room.description} maxLength={5000}
                            onChange={e => patch(room.slug, { description: e.target.value })}
                            placeholder="Tell guests about this room. Leave a blank line between paragraphs."
                            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold" />
                        <div className="flex justify-between items-center mt-1">
                            <a href={`/rooms/${room.slug}`} target="_blank" rel="noopener noreferrer"
                                className="text-xs text-brand-gold-dark hover:underline">View this page &rarr;</a>
                            <span className="text-[11px] text-gray-400">
                                {room.description ? `${room.description.length}/5000` : "Using the short line until you write one"}
                            </span>
                        </div>
                    </div>

                    {room.bookable && <div className="grid grid-cols-3 gap-3 pt-1 border-t border-gray-100">
                        {[
                            { label: "Weekday / night", key: "weekdayPrice" as const, money: true },
                            { label: "Weekend / night", key: "weekendPrice" as const, money: true },
                            { label: "Sleeps",          key: "maxGuests" as const,    money: false },
                        ].map(({ label, key, money }) => (
                            <div key={key}>
                                <label className="block text-xs text-gray-500 mb-1">{label}</label>
                                <div className="relative">
                                    {money && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>}
                                    <input type="number" min={0} value={room[key]}
                                        onChange={e => patch(room.slug, { [key]: e.target.value } as Partial<RoomRow>)}
                                        className={`w-full ${money ? "pl-7" : "pl-3"} pr-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold`} />
                                </div>
                            </div>
                        ))}
                    </div>}

                    <button onClick={() => save(room)} disabled={savingSlug === room.slug}
                        className="w-full flex items-center justify-center gap-2 bg-brand-gold text-slate-900 py-2.5 rounded-xl text-sm font-semibold hover:bg-yellow-500 transition disabled:opacity-50">
                        {savingSlug === room.slug
                            ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Saving…</>
                            : <><Save className="w-3.5 h-3.5" /> Save {room.title || room.name}</>}
                    </button>
                </div>
            ))}

            {rooms.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-6">No rooms found</p>
            )}
        </div>
    );
}

// ── Coupons sub-tab ──────────────────────────────────────────────────────────
function CouponsTab({ addToast }: { addToast: AddToast }) {
    const [coupons, setCoupons] = useState<Coupon[]>([]);
    const [loading, setLoading] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState({ code: "", type: "PERCENT" as "PERCENT" | "FIXED", value: "", maxUses: "", expiry: "" });
    const [adding, setAdding] = useState(false);

    const token = () => getAdminToken() ?? "";
    const h = useCallback(() => ({ "Content-Type": "application/json", Authorization: `Bearer ${token()}` }), []);

    useEffect(() => {
        setLoading(true);
        fetch("/api/admin/coupons", { headers: h() })
            .then(r => r.json()).then(d => { if (Array.isArray(d)) setCoupons(d); })
            .catch(() => addToast("Failed to load coupons", "error"))
            .finally(() => setLoading(false));
    }, [h, addToast]);

    const addCoupon = async () => {
        if (!form.code || !form.value) return;
        setAdding(true);
        try {
            const res = await fetch("/api/admin/coupons", {
                method: "POST", headers: h(),
                body: JSON.stringify({
                    code: form.code.toUpperCase(), discountType: form.type,
                    discountValue: Number(form.value), active: true,
                    maxUses: form.maxUses ? Number(form.maxUses) : undefined,
                    expiresAt: form.expiry || undefined,
                }),
            });
            if (res.ok) {
                const newCoupon = await res.json();
                setCoupons(p => [...p, newCoupon]);
                setForm({ code: "", type: "PERCENT", value: "", maxUses: "", expiry: "" });
                setShowForm(false);
                addToast("Coupon created", "success");
            } else addToast("Failed to create coupon", "error");
        } catch { addToast("Error creating coupon", "error"); }
        setAdding(false);
    };

    const deleteCoupon = async (id: string) => {
        if (!window.confirm("Delete this coupon? This cannot be undone.")) return;
        await fetch(`/api/admin/coupons?id=${id}`, { method: "DELETE", headers: h() });
        setCoupons(p => p.filter(c => c.id !== id));
        addToast("Coupon deleted", "success");
    };

    if (loading) return <div className="flex justify-center py-8"><RefreshCw className="w-5 h-5 animate-spin text-gray-400" /></div>;

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <p className="text-xs text-gray-500">{coupons.length} coupon{coupons.length !== 1 ? "s" : ""}</p>
                <button onClick={() => setShowForm(v => !v)}
                    className="flex items-center gap-1 text-xs text-brand-gold-dark font-semibold hover:text-yellow-800">
                    <Plus className="w-3.5 h-3.5" /> New Coupon
                </button>
            </div>

            {showForm && (
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
                    <h3 className="font-semibold text-sm text-gray-900">New Coupon</h3>
                    <input value={form.code} onChange={e => setForm(p => ({ ...p, code: e.target.value.toUpperCase() }))}
                        placeholder="CODE (e.g. SUMMER20)"
                        className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-mono outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold uppercase" />
                    <div className="grid grid-cols-2 gap-2">
                        <select value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value as any }))}
                            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none bg-white">
                            <option value="PERCENT">% Off</option>
                            <option value="FIXED">$ Off</option>
                        </select>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">
                                {form.type === "PERCENT" ? "%" : "$"}
                            </span>
                            <input type="number" value={form.value} onChange={e => setForm(p => ({ ...p, value: e.target.value }))}
                                placeholder={form.type === "PERCENT" ? "10" : "50"}
                                className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold" />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-xs text-gray-500 mb-1">Max uses (optional)</label>
                            <input type="number" value={form.maxUses} onChange={e => setForm(p => ({ ...p, maxUses: e.target.value }))}
                                placeholder="Unlimited"
                                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold" />
                        </div>
                        <div>
                            <label className="block text-xs text-gray-500 mb-1">Expires (optional)</label>
                            <input type="date" value={form.expiry} onChange={e => setForm(p => ({ ...p, expiry: e.target.value }))}
                                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold" />
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={addCoupon} disabled={adding}
                            className="flex-1 bg-brand-gold text-slate-900 py-2.5 rounded-xl text-sm font-semibold hover:bg-yellow-500 disabled:opacity-50 transition">
                            {adding ? "Creating…" : "Create Coupon"}
                        </button>
                        <button onClick={() => setShowForm(false)}
                            className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition">
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {coupons.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
                    <Tag className="w-8 h-8 text-gray-200 mx-auto mb-2" />
                    <p className="text-sm text-gray-400">No coupons yet</p>
                </div>
            ) : (
                <div className="space-y-2">
                    {coupons.map(c => (
                        <div key={c.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3 flex items-center gap-3">
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono text-sm font-bold text-gray-900">{c.code}</span>
                                    <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${c.isActive ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                                        {c.isActive ? "Active" : "Inactive"}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-400 mt-0.5">
                                    {c.discountType === "PERCENT" ? `${c.value}% off` : `$${c.value} off`}
                                    {" · "}Used {c.usedCount} time{c.usedCount !== 1 ? "s" : ""}
                                    {c.maxUses ? ` of ${c.maxUses}` : ""}
                                    {c.validUntil ? ` · Expires ${fmt(c.validUntil)}` : ""}
                                </p>
                            </div>
                            <button onClick={() => deleteCoupon(c.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-gray-400 hover:text-red-500 transition shrink-0">
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ── Content sub-tab ──────────────────────────────────────────────────────────
function ContentTab({ addToast }: { addToast: AddToast }) {
    const [blocks, setBlocks]   = useState<{ key: string; value: string; label: string; type: string; section: string }[]>([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving]   = useState<string | null>(null);
    const [edits, setEdits]     = useState<Record<string, string>>({});

    const token = () => getAdminToken() ?? "";
    const h = useCallback(() => ({ "Content-Type": "application/json", Authorization: `Bearer ${token()}` }), []);

    useEffect(() => {
        setLoading(true);
        fetch("/api/admin/content", { headers: h() })
            .then(r => r.json()).then(d => { if (Array.isArray(d)) setBlocks(d); })
            .catch(() => addToast("Failed to load content", "error"))
            .finally(() => setLoading(false));
    }, [h, addToast]);

    const save = async (block: typeof blocks[0]) => {
        const value = edits[block.key] ?? block.value;
        setSaving(block.key);
        try {
            await fetch("/api/admin/content", {
                method: "PUT", headers: h(),
                body: JSON.stringify({ key: block.key, value, label: block.label, type: block.type, section: block.section }),
            });
            setBlocks(prev => prev.map(b => b.key === block.key ? { ...b, value } : b));
            addToast("Saved", "success");
        } catch { addToast("Failed to save", "error"); }
        setSaving(null);
    };

    if (loading) return <div className="flex justify-center py-8"><RefreshCw className="w-5 h-5 animate-spin text-gray-400" /></div>;

    // Group by section
    const sections = [...new Set(blocks.map(b => b.section))].filter(Boolean);

    return (
        <div className="space-y-4">
            {sections.map(section => {
                const sectionBlocks = blocks.filter(b => b.section === section && b.type !== "image_url");
                if (sectionBlocks.length === 0) return null;
                return (
                    <div key={section} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-4">
                        <h3 className="font-semibold text-sm text-gray-900 capitalize">{section.replace(/_/g, " ")}</h3>
                        {sectionBlocks.map(block => {
                            const val = edits[block.key] ?? block.value;
                            const changed = val !== block.value;
                            return (
                                <div key={block.key} className="space-y-1.5">
                                    <label className="block text-xs font-medium text-gray-600">{block.label}</label>
                                    {block.type === "textarea" || block.type === "markdown" ? (
                                        <textarea
                                            value={val}
                                            onChange={e => setEdits(p => ({ ...p, [block.key]: e.target.value }))}
                                            rows={3}
                                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold resize-none"
                                        />
                                    ) : (
                                        <input
                                            value={val}
                                            onChange={e => setEdits(p => ({ ...p, [block.key]: e.target.value }))}
                                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold"
                                        />
                                    )}
                                    {changed && (
                                        <button onClick={() => save(block)} disabled={saving === block.key}
                                            className="flex items-center gap-1.5 text-xs font-semibold text-brand-gold-dark hover:text-yellow-800 transition">
                                            {saving === block.key
                                                ? <><RefreshCw className="w-3 h-3 animate-spin" /> Saving…</>
                                                : <><Check className="w-3 h-3" /> Save change</>}
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                );
            })}
            {sections.length === 0 && (
                <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
                    <FileText className="w-8 h-8 text-gray-200 mx-auto mb-2" />
                    <p className="text-sm text-gray-400">No content blocks found</p>
                </div>
            )}
        </div>
    );
}

// ── Channels (iCal Feeds) sub-tab ────────────────────────────────────────────
type ICalFeed = {
    id: string;
    name: string;
    url: string;
    source: string;
    lastSync?: string | null;
    createdAt: string;
};

const SOURCE_COLORS: Record<string, string> = {
    "Airbnb":       "bg-rose-100 text-rose-700",
    "VRBO":         "bg-blue-100 text-blue-700",
    "Booking.com":  "bg-indigo-100 text-indigo-700",
    "Hipcamp":      "bg-green-100 text-green-700",
};

function sourceBadge(source: string) {
    const cls = SOURCE_COLORS[source] ?? "bg-gray-100 text-gray-600";
    return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${cls}`}>{source}</span>;
}

function timeAgo(dateStr: string | null | undefined): string {
    if (!dateStr) return "Never synced";
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
}

function ChannelsTab({ addToast }: { addToast: AddToast }) {
    const [feeds, setFeeds]     = useState<ICalFeed[]>([]);
    const [loading, setLoading] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [adding, setAdding]   = useState(false);
    const [form, setForm]       = useState({ name: "", source: "Airbnb", url: "" });
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const token = () => getAdminToken() ?? "";
    const h = useCallback(() => ({
        "Content-Type": "application/json",
        Authorization: `Bearer ${token()}`,
    }), []);

    const loadFeeds = useCallback(() => {
        setLoading(true);
        fetch("/api/admin/ical-feeds", { headers: h() })
            .then(r => r.json())
            .then(d => { if (Array.isArray(d)) setFeeds(d); })
            .catch(() => addToast("Failed to load channels", "error"))
            .finally(() => setLoading(false));
    }, [h, addToast]);

    useEffect(() => { loadFeeds(); }, [loadFeeds]);

    const syncAll = async () => {
        setSyncing(true);
        try {
            const res = await fetch("/api/admin/ical-feeds/sync", { method: "POST", headers: h() });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            const total = (data.results as { synced: number }[]).reduce((s, r) => s + r.synced, 0);
            const failed = (data.results as { error?: string }[]).filter(r => r.error).length;
            addToast(
                failed > 0
                    ? `Synced ${total} bookings (${failed} feed${failed > 1 ? "s" : ""} failed)`
                    : `✓ Synced ${total} booking${total !== 1 ? "s" : ""} across ${feeds.length} channel${feeds.length !== 1 ? "s" : ""}`,
                failed > 0 ? "error" : "success"
            );
            loadFeeds(); // refresh lastSync times
        } catch {
            addToast("Sync failed", "error");
        } finally {
            setSyncing(false);
        }
    };

    const addFeed = async () => {
        if (!form.name.trim() || !form.url.trim() || !form.source) return;
        // Basic URL validation
        try { new URL(form.url); } catch {
            addToast("Please enter a valid URL (starting with https://)", "error");
            return;
        }
        setAdding(true);
        try {
            const res = await fetch("/api/admin/ical-feeds", {
                method: "POST",
                headers: h(),
                body: JSON.stringify({ name: form.name.trim(), url: form.url.trim(), source: form.source }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setFeeds(prev => [data, ...prev]);
            setForm({ name: "", source: "Airbnb", url: "" });
            setShowForm(false);
            addToast(`✓ ${form.source} channel added — click Sync to import bookings`, "success");
        } catch (err: unknown) {
            addToast(err instanceof Error ? err.message : "Failed to add channel", "error");
        } finally {
            setAdding(false);
        }
    };

    const deleteFeed = async (feed: ICalFeed) => {
        if (!window.confirm(`Remove "${feed.name}"? This will also delete its synced bookings from the calendar.`)) return;
        setDeletingId(feed.id);
        try {
            await fetch(`/api/admin/ical-feeds?id=${feed.id}`, { method: "DELETE", headers: h() });
            setFeeds(prev => prev.filter(f => f.id !== feed.id));
            addToast("Channel removed", "success");
        } catch {
            addToast("Failed to remove channel", "error");
        } finally {
            setDeletingId(null);
        }
    };

    if (loading) return (
        <div className="flex justify-center py-8">
            <RefreshCw className="w-5 h-5 animate-spin text-gray-400" />
        </div>
    );

    return (
        <div className="space-y-4">
            {/* Header row */}
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-xs text-gray-500">{feeds.length} channel{feeds.length !== 1 ? "s" : ""} connected</p>
                </div>
                <div className="flex items-center gap-2">
                    {feeds.length > 0 && (
                        <button
                            onClick={syncAll}
                            disabled={syncing}
                            className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900 transition px-3 py-1.5 rounded-xl border border-gray-200 hover:border-gray-300 disabled:opacity-50"
                        >
                            {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                            {syncing ? "Syncing…" : "Sync All"}
                        </button>
                    )}
                    <button
                        onClick={() => setShowForm(v => !v)}
                        className="flex items-center gap-1 text-xs text-brand-gold-dark font-semibold hover:text-yellow-800"
                    >
                        <Plus className="w-3.5 h-3.5" /> Add Channel
                    </button>
                </div>
            </div>

            {/* Add form */}
            {showForm && (
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
                    <h3 className="font-semibold text-sm text-gray-900">Connect iCal Channel</h3>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-xs text-gray-500 mb-1">Name</label>
                            <input
                                value={form.name}
                                onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                                placeholder="e.g. Airbnb Listing"
                                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold"
                            />
                        </div>
                        <div>
                            <label className="block text-xs text-gray-500 mb-1">Platform</label>
                            <select
                                value={form.source}
                                onChange={e => setForm(p => ({ ...p, source: e.target.value }))}
                                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold"
                            >
                                <option value="Airbnb">Airbnb</option>
                                <option value="VRBO">VRBO</option>
                                <option value="Booking.com">Booking.com</option>
                                <option value="Hipcamp">Hipcamp</option>
                                <option value="Other">Other</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs text-gray-500 mb-1">iCal URL</label>
                        <input
                            value={form.url}
                            onChange={e => setForm(p => ({ ...p, url: e.target.value }))}
                            placeholder="https://www.airbnb.com/calendar/ical/..."
                            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-mono outline-none focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold"
                        />
                        <p className="text-xs text-gray-400 mt-1">Find this in your Airbnb calendar settings → Export Calendar</p>
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={addFeed}
                            disabled={adding || !form.name.trim() || !form.url.trim()}
                            className="flex-1 bg-brand-gold text-slate-900 py-2.5 rounded-xl text-sm font-semibold hover:bg-yellow-500 disabled:opacity-50 transition"
                        >
                            {adding ? "Adding…" : "Add Channel"}
                        </button>
                        <button
                            onClick={() => setShowForm(false)}
                            className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {/* Feed list */}
            {feeds.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-10 text-center space-y-3">
                    <div className="w-12 h-12 bg-gray-50 rounded-2xl flex items-center justify-center mx-auto">
                        <Link2 className="w-6 h-6 text-gray-300" />
                    </div>
                    <div>
                        <p className="text-sm font-medium text-gray-700">No channels connected</p>
                        <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
                            Add your Airbnb or VRBO iCal URL to automatically sync bookings to the calendar.
                        </p>
                    </div>
                    <button
                        onClick={() => setShowForm(true)}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-gold-dark hover:text-yellow-800 transition"
                    >
                        <Plus className="w-4 h-4" /> Connect Airbnb or VRBO
                    </button>
                </div>
            ) : (
                <div className="space-y-2">
                    {feeds.map(feed => (
                        <div
                            key={feed.id}
                            className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3 flex items-center gap-3"
                        >
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    {sourceBadge(feed.source)}
                                    <span className="font-medium text-sm text-gray-900 truncate">{feed.name}</span>
                                </div>
                                <div className="flex items-center gap-1.5 mt-1 text-xs text-gray-400">
                                    <Clock className="w-3 h-3 shrink-0" />
                                    <span>{timeAgo(feed.lastSync)}</span>
                                </div>
                            </div>
                            <button
                                onClick={() => deleteFeed(feed)}
                                disabled={deletingId === feed.id}
                                className="p-1.5 hover:bg-red-50 rounded-lg text-gray-400 hover:text-red-500 transition shrink-0 disabled:opacity-50"
                                title="Remove channel"
                            >
                                {deletingId === feed.id
                                    ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    : <Trash2 className="w-3.5 h-3.5" />
                                }
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* Help callout */}
            {feeds.length > 0 && (
                <div className="bg-sky-50 border border-sky-100 rounded-xl px-4 py-3 text-xs text-sky-700 space-y-1">
                    <p className="font-semibold">Bookings sync automatically every 15 minutes. You'll get an email if one overlaps a website booking.</p>
                    <p className="text-sky-600">Use <span className="font-medium">Sync All</span> to pull in the latest reservations right now. They'll appear as sky-blue blocks on the Calendar tab.</p>
                </div>
            )}
        </div>
    );
}

// ── Main SettingsView ────────────────────────────────────────────────────────
export function SettingsView({ addToast, initialTab = "pricing" }: { addToast: AddToast; initialTab?: SettingsTab }) {
    const [tab, setTab] = useState<SettingsTab>(initialTab);

    const TABS: { id: SettingsTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
        { id: "property", label: "Property",  Icon: Home },
        { id: "pricing",  label: "Pricing",   Icon: DollarSign },
        { id: "rooms",    label: "Rooms",     Icon: BedDouble },
        { id: "coupons",  label: "Coupons",   Icon: Tag },
        { id: "channels", label: "Channels",  Icon: Link2 },
        { id: "content",  label: "Website",   Icon: Globe },
        { id: "alerts",   label: "Phone alerts", Icon: BellRing },
        { id: "email",    label: "Email",     Icon: Mail },
        { id: "emaillog", label: "Email log", Icon: Inbox },
        { id: "users",    label: "Users",     Icon: Shield },
        { id: "security", label: "Security",  Icon: Shield },
    ];

    return (
        <div className="space-y-4">
            <h1 className="text-xl font-bold text-gray-900">Settings</h1>

            {/* Sub-tabs */}
            <div className="flex flex-wrap gap-1.5">
                {TABS.map(({ id, label, Icon }) => (
                    <button key={id} onClick={() => setTab(id)}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                            tab === id ? "bg-brand-gold text-slate-900 shadow-sm" : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"
                        }`}>
                        <Icon className="w-3.5 h-3.5" />{label}
                    </button>
                ))}
            </div>

            {tab === "property" && <PropertySetup addToast={addToast} />}
            {tab === "pricing"  && <PricingTab  addToast={addToast} />}
            {tab === "rooms"    && <RoomsTab    addToast={addToast} />}
            {tab === "coupons"  && <CouponsTab  addToast={addToast} />}
            {tab === "channels" && <ChannelsTab addToast={addToast} />}
            {tab === "content"  && <WebsiteEditor addToast={addToast} />}
            {tab === "alerts"   && <PhoneAlertsPanel addToast={addToast} />}
            {tab === "email"    && <><ArrivalEmailCard addToast={addToast} /><EmailPanel /></>}
            {tab === "emaillog" && <EmailLogsPanel />}
            {tab === "users"    && <UserManagement />}
            {tab === "security" && <SecurityPanel addToast={addToast} />}
        </div>
    );
}
