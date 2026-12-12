"use client";

import React, { useEffect, useState, useCallback } from "react";
import dynamic from "next/dynamic";
import { ToastProvider, useToast } from "@/components/ui/toast-context";
import { logout as endSession, clearLegacyTokens } from "@/lib/adminToken";
import { useProperty } from '@/components/PropertyProvider';
import {
    LayoutDashboard, CalendarDays, DollarSign, Settings, List,
    LogOut, RefreshCw, Home
} from "lucide-react";
import type { SettingsTab } from '@/components/admin/SettingsView';

// ─── View components (lazy-loaded) ───────────────────────────────────────────
const TodayView       = dynamic(() => import('@/components/admin/TodayView').then(m => m.TodayView), { ssr: false });
const ReservationsView = dynamic(() => import('@/components/admin/ReservationsView').then(m => m.ReservationsView), { ssr: false });
const CalendarView    = dynamic(() => import('@/components/admin/CalendarView').then(m => m.CalendarView), { ssr: false });
const EarningsView    = dynamic(() => import('@/components/admin/EarningsView').then(m => m.EarningsView), { ssr: false });
const SettingsView    = dynamic(() => import('@/components/admin/SettingsView').then(m => m.SettingsView), { ssr: false });
const TwoFactorCard   = dynamic(() => import('@/components/admin/SecurityPanel').then(m => m.TwoFactorCard), { ssr: false });
const PhoneAlertsPanel = dynamic(() => import('@/components/admin/PhoneAlertsPanel').then(m => m.PhoneAlertsPanel), { ssr: false });
const NotificationsPanel = dynamic(() => import('@/components/admin/NotificationsPanel').then(m => m.NotificationsPanel), { ssr: false });

// ─── Shared types (exported for sub-components) ───────────────────────────────
export type Booking = {
    id: string;
    startDate: string;
    endDate: string;
    guestName: string;
    email: string;
    totalPrice: number;
    /** Included in totalPrice. Absent on bookings made before tax was added. */
    occupancyTax?: number;
    assessmentTax?: number;
    source?: string;
    status: string;
    createdAt?: string;
    notes?: string;
    guestCount?: number;
    discount?: number;
    /** Pool heating add-on; included in totalPrice. 0 = not added. */
    poolHeatDays?: number;
    poolHeatFee?: number;
    /** null when the guest booked the whole property. */
    room?: { slug: string; name: string } | null;
    stripeSessionId?: string;
    /** When a pending booking stops holding its dates. */
    expiresAt?: string | null;
    stripePaymentIntentId?: string;
};

export type Analytics = {
    totalBookings: number;
    totalRevenue: number;
    occupancyRate: number;
    monthlyRevenue?: { month: string; revenue: number }[];
    /** Paid bookings grouped by where the guest came from. */
    bySource?: { source: string; label: string; paid: boolean; bookings: number; revenue: number; platformFees: number }[];
};

export type SharedProps = {
    bookings: Booking[];
    analytics: Analytics | null;
    refreshData: () => Promise<void>;
    dataLoading: boolean;
    addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
};

// ─── Nav tabs ────────────────────────────────────────────────────────────────
type TabId = "today" | "reservations" | "calendar" | "earnings" | "settings";

const TABS: { id: TabId; label: string; icon: React.ElementType }[] = [
    { id: "today",        label: "Today",        icon: Home },
    { id: "reservations", label: "Reservations",  icon: List },
    { id: "calendar",     label: "Calendar",      icon: CalendarDays },
    { id: "earnings",     label: "Earnings",      icon: DollarSign },
    { id: "settings",     label: "Settings",      icon: Settings },
];

// ─── Root ─────────────────────────────────────────────────────────────────────
export default function AdminPanel() {
    return (
        <ToastProvider>
            <AdminPanelContent />
        </ToastProvider>
    );
}

// ─── Login screen ─────────────────────────────────────────────────────────────
function LoginScreen({ onLogin }: { onLogin: () => void }) {
    const property = useProperty();
    const { addToast } = useToast();
    const [email, setEmail]       = useState("");
    const [password, setPassword] = useState("");
    const [code, setCode]         = useState("");
    // Set once the password checks out on an account with 2FA on.
    const [needsCode, setNeedsCode] = useState(false);
    const [loading, setLoading]   = useState(false);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setLoading(true);
        try {
            const res = await fetch("/api/admin/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(needsCode ? { email, password, code } : { email, password }),
            });
            const data = await res.json();
            if (data.mfaRequired) {
                // First pass: the password was right, now ask for the code.
                // A wrong code lands here too, with its own message.
                if (needsCode) addToast(data.error || "That code did not work", "error");
                setNeedsCode(true);
                setCode("");
                return;
            }
            if (!res.ok) throw new Error(data.error || "Login failed");
            // The session is an httpOnly cookie set by the response — there is
            // no token for this page to hold on to.
            onLogin();
        } catch (err: unknown) {
            addToast(err instanceof Error ? err.message : "Login failed", "error");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-4">
            <div className="w-full max-w-sm">
                <div className="text-center mb-8">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-brand-gold mb-4">
                        <Home className="w-8 h-8 text-white" />
                    </div>
                    <h1 className="text-2xl font-bold text-white">{property.name}</h1>
                    <p className="text-slate-400 mt-1 text-sm">Host Dashboard</p>
                </div>

                <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-2xl p-6 space-y-4">
                    <div>
                        <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                        <input
                            id="login-email"
                            type="email"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            required
                            autoComplete="email"
                            placeholder="admin@example.com"
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold"
                        />
                    </div>
                    <div>
                        <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1">Password</label>
                        <input
                            id="login-password"
                            type="password"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            required
                            autoComplete="current-password"
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold"
                        />
                    </div>
                    {needsCode && (
                        <div>
                            <label htmlFor="login-code" className="block text-sm font-medium text-slate-700 mb-1">Authenticator code</label>
                            <input
                                id="login-code"
                                type="text"
                                value={code}
                                onChange={e => setCode(e.target.value.trim())}
                                required
                                autoFocus
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                placeholder="123456"
                                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-slate-900 tracking-widest focus:outline-none focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold"
                            />
                            <p className="text-xs text-slate-500 mt-1">Lost your phone? Enter one of your recovery codes instead.</p>
                        </div>
                    )}
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 rounded-xl bg-brand-gold text-slate-900 font-semibold hover:bg-yellow-600 transition disabled:opacity-50"
                    >
                        {loading ? "Signing in…" : "Sign In"}
                    </button>
                    <div className="text-center">
                        <a href="/admin/reset-password" className="text-xs text-slate-500 hover:text-brand-gold-dark transition">
                            Forgot password?
                        </a>
                    </div>
                </form>
            </div>
        </main>
    );
}

// ─── Main dashboard ───────────────────────────────────────────────────────────
function AdminPanelContent() {
    const property = useProperty();
    const { addToast } = useToast();
    const [signedIn, setSignedIn]         = useState(false);
    const [authChecked, setAuthChecked]   = useState(false);
    const [activeTab, setActiveTab]       = useState<TabId>("today");
    // Which Settings sub-tab opens; bumping the key re-mounts it there.
    const [settingsEntry, setSettingsEntry] = useState<{ tab: SettingsTab; key: number }>({ tab: "pricing", key: 0 });
    // /admin?booking=<id>: where the owner's phone alerts and emails point.
    const [openBookingId, setOpenBookingId] = useState<string | null>(null);
    const [bookings, setBookings]         = useState<Booking[]>([]);
    const [analytics, setAnalytics]       = useState<Analytics | null>(null);
    const [dataLoading, setDataLoading]   = useState(false);
    // ADMIN_REQUIRE_2FA is on and this account has not set it up yet.
    const [setupRequired, setSetupRequired] = useState(false);

    // The session cookie is httpOnly, so only the server can say whether it is
    // valid. Ask it on mount rather than trusting anything held client-side.
    useEffect(() => {
        const linked = new URLSearchParams(window.location.search).get("booking");
        if (linked) {
            setOpenBookingId(linked);
            setActiveTab("reservations");
        }
        clearLegacyTokens(); // drop tokens left behind by the old localStorage scheme
        fetch("/api/admin/auth/me")
            .then(async res => {
                // Read the body before setting either flag. Setting signedIn
                // first rendered one pass as "signed in, no setup owed", which
                // loaded bookings, got 401 "Two-factor setup required" and
                // signed the account straight back out — so an account
                // without 2FA could never reach the setup screen.
                const setup = res.ok ? Boolean((await res.json()).twoFactorSetupRequired) : false;
                setSetupRequired(setup);
                setSignedIn(res.ok);
            })
            .catch(() => setSignedIn(false))
            .finally(() => setAuthChecked(true));
    }, []);

    const refreshData = useCallback(async () => {
        if (!signedIn || setupRequired) return;
        setDataLoading(true);
        try {
            const [bookingsRes, analyticsRes] = await Promise.all([
                fetch("/api/admin/bookings"),
                fetch("/api/admin/analytics"),
            ]);
            if (bookingsRes.status === 401 || analyticsRes.status === 401) {
                setSignedIn(false);
                return;
            }
            setBookings(await bookingsRes.json());
            setAnalytics(await analyticsRes.json());
        } catch {
            addToast("Failed to load data", "error");
        } finally {
            setDataLoading(false);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [signedIn, setupRequired]);

    useEffect(() => {
        if (signedIn) refreshData();
    }, [signedIn, refreshData]);

    async function handleLogout() {
        // The cookie is httpOnly, so only the server can clear it.
        await endSession();
        setSignedIn(false);
        setBookings([]);
        setAnalytics(null);
    }

    // Show nothing while verifying token to prevent login screen flash
    if (!authChecked) return null;
    // Reload after login so the session check above also learns whether 2FA
    // setup is still owed.
    if (!signedIn) return <LoginScreen onLogin={() => window.location.reload()} />;
    if (setupRequired) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
                <div className="w-full max-w-md space-y-3">
                    <h1 className="text-lg font-bold text-gray-900">Set up two-factor login to continue</h1>
                    <p className="text-sm text-gray-500">This dashboard requires a code from an authenticator app at every sign-in.</p>
                    <TwoFactorCard addToast={addToast} onEnabled={() => setSetupRequired(false)} />
                    <button onClick={handleLogout} className="text-xs text-gray-500 hover:text-gray-800">Sign out</button>
                </div>
            </div>
        );
    }

    const sharedProps: SharedProps = { bookings, analytics, refreshData, dataLoading, addToast };

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
            {/* Top bar */}
            <header className="bg-white border-b border-gray-100 px-4 py-3 flex items-center justify-between sticky top-0 z-40">
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-brand-gold flex items-center justify-center">
                        <Home className="w-4 h-4 text-white" />
                    </div>
                    <span className="font-bold text-gray-900 text-sm">{property.name}</span>
                </div>
                <div className="flex items-center gap-2">
                    {dataLoading && (
                        <RefreshCw className="w-4 h-4 text-brand-gold-dark animate-spin" />
                    )}
                    <NotificationsPanel />
                    <button
                        onClick={handleLogout}
                        className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition"
                        title="Sign out"
                    >
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </header>

            {/* Content */}
            <main className="flex-1 overflow-y-auto pb-24 md:pb-6 md:flex">
                {/* Desktop sidebar */}
                <nav className="hidden md:flex md:flex-col md:w-56 md:shrink-0 md:border-r md:border-gray-100 md:bg-white md:sticky md:top-[57px] md:h-[calc(100vh-57px)] p-3 gap-1">
                    {TABS.map(tab => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition w-full text-left ${
                                    active
                                        ? "bg-brand-gold text-slate-900"
                                        : "text-gray-600 hover:bg-gray-100"
                                }`}
                            >
                                <Icon className="w-4 h-4 shrink-0" />
                                {tab.label}
                            </button>
                        );
                    })}
                </nav>

                {/* Tab content */}
                <div className="flex-1 p-4 md:p-6 max-w-3xl mx-auto w-full">
                    {!property.onboardingCompletedAt && !(activeTab === "settings" && settingsEntry.tab === "property") && (
                        <div className="mb-4 flex flex-wrap items-center gap-3 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
                            <p className="flex-1 min-w-[12rem] text-sm text-amber-900">
                                <strong>Finish setting up your property.</strong> Add your details, rooms, photos and permits so the site is yours.
                            </p>
                            <button
                                onClick={() => { setSettingsEntry(e => ({ tab: "property", key: e.key + 1 })); setActiveTab("settings"); }}
                                className="shrink-0 bg-brand-gold text-slate-900 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-yellow-500 transition"
                            >
                                Continue setup
                            </button>
                        </div>
                    )}
                    {activeTab !== "settings" && <PhoneAlertsPanel addToast={addToast} promptOnly />}
                    {activeTab === "today" && (
                        <TodayView {...sharedProps} setTab={setActiveTab} />
                    )}
                    {activeTab === "reservations" && (
                        <ReservationsView {...sharedProps} openBookingId={openBookingId} onOpened={() => setOpenBookingId(null)} />
                    )}
                    {activeTab === "calendar" && (
                        <CalendarView />
                    )}
                    {activeTab === "earnings" && (
                        <EarningsView {...sharedProps} />
                    )}
                    {activeTab === "settings" && (
                        <SettingsView key={settingsEntry.key} addToast={addToast} initialTab={settingsEntry.tab} />
                    )}
                </div>
            </main>

            {/* Mobile bottom tab bar */}
            <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-gray-100 z-40 flex pb-[env(safe-area-inset-bottom)]">
                {TABS.map(tab => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex-1 flex flex-col items-center gap-1 py-2 text-xs font-medium transition ${
                                active ? "text-brand-gold-dark" : "text-gray-400"
                            }`}
                        >
                            <Icon className={`w-5 h-5 ${active ? "text-brand-gold-dark" : "text-gray-400"}`} />
                            <span className="leading-none">{tab.label}</span>
                        </button>
                    );
                })}
            </nav>
        </div>
    );
}
