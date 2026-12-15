"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Loader2 } from "lucide-react";
import { authHeaders, jsonAuthHeaders } from "@/lib/adminToken";
import { phoneAlertState, type PhoneAlertState } from "@/lib/phone-alert-state";
import { IPhoneSetupGuide } from "./IPhoneSetupGuide";

type AddToast = (message: string, type?: "success" | "error" | "info") => void;

const API = "/api/admin/notifications/phone";
const BUTTON = "w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl text-base font-semibold transition disabled:opacity-50";
const OUTLINE = `${BUTTON} border border-gray-300 text-gray-700 hover:bg-gray-50`;
const GOLD = `${BUTTON} bg-brand-gold text-slate-900 hover:bg-yellow-500`;

function isIos() {
    // An iPad calls itself a Mac, but no Mac has a touch screen.
    return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

function isComputer() {
    return !isIos() && !/Android|Mobile/.test(navigator.userAgent);
}

function isStandalone() {
    return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

async function call(path: string, method: string, body: unknown) {
    const res = await fetch(path, { method, headers: jsonAuthHeaders(), body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong. Try again.");
}

function usePhoneAlerts() {
    const [state, setState] = useState<PhoneAlertState | "loading" | "error">("loading");
    const publicKey = useRef("");

    const refresh = useCallback(async () => {
        try {
            const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
            const permission = "Notification" in window ? Notification.permission : "default";
            let subscription: PushSubscription | null = null;
            if (supported) {
                const worker = await navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin" });
                // Loaded before she taps: an iPhone shows its question only straight after a tap.
                const res = await fetch(API, { headers: authHeaders() });
                if (!res.ok) throw new Error(String(res.status));
                publicKey.current = (await res.json()).publicKey;
                subscription = await worker.pushManager.getSubscription();
                // Saved again on every visit, in case the server lost this phone.
                if (subscription && permission === "granted") await call(API, "POST", subscription);
            }
            setState(phoneAlertState({ isIos: isIos(), standalone: isStandalone(), supported, permission, subscribed: !!subscription }));
        } catch (err) {
            console.error("Phone alerts:", err);
            setState("error");
        }
    }, []);

    useEffect(() => { void refresh(); }, [refresh]);

    const turnOn = async () => {
        const allowed = await Notification.requestPermission() === "granted";
        if (allowed) {
            const worker = await navigator.serviceWorker.ready;
            const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey.current });
            await call(API, "POST", subscription);
        }
        await refresh();
        return allowed;
    };

    const current = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();

    const turnOff = async () => {
        const subscription = await current();
        if (subscription) {
            await call(API, "DELETE", { endpoint: subscription.endpoint });
            await subscription.unsubscribe();
        }
        await refresh();
    };

    const sendTest = async () => {
        const subscription = await current();
        await call("/api/admin/notifications/test-alert", "POST", { endpoint: subscription?.endpoint });
    };

    return { state, refresh, turnOn, turnOff, sendTest };
}

export function PhoneAlertsPanel({ addToast, promptOnly = false }: {
    addToast: AddToast;
    /** Show only the "turn on" step, and only in the Home Screen app. */
    promptOnly?: boolean;
}) {
    const { state, refresh, turnOn, turnOff, sendTest } = usePhoneAlerts();
    const [busy, setBusy] = useState(false);

    const run = (action: () => Promise<void>, done?: string) => async () => {
        setBusy(true);
        try {
            await action();
            if (done) addToast(done, "success");
        } catch (err) {
            addToast(err instanceof Error ? err.message : "Something went wrong. Try again.", "error");
        } finally {
            setBusy(false);
        }
    };

    if (promptOnly && (state !== "off" || !isStandalone())) return null;

    return (
        <div className={`bg-white rounded-2xl border border-gray-100 p-5 space-y-4 ${promptOnly ? "mb-4" : ""}`}>
            <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                <BellRing className="w-5 h-5 text-brand-gold-dark" /> Phone alerts
            </h3>
            <p className="text-base text-gray-700">Get a message on your phone when a guest pays or cancels.</p>

            {!promptOnly && isComputer() && (
                <div className="border-b border-gray-200 pb-5"><IPhoneSetupGuide onThisPhone={false} /></div>
            )}

            {state === "loading" && <Loader2 className="w-5 h-5 animate-spin text-brand-gold-dark" aria-label="Loading" />}
            {state === "needs-home-screen" && <IPhoneSetupGuide onThisPhone />}
            {state === "unsupported" && (
                <p className="text-base text-gray-900">This phone or browser can’t show alerts. On an iPhone, update it first: Settings → General → Software Update.</p>
            )}
            {state === "blocked" && (
                <p className="text-base text-gray-900">Alerts are blocked. Open your phone’s Settings → Notifications, choose this app, and turn on Allow Notifications.</p>
            )}
            {state === "error" && (
                <>
                    <p className="text-base text-gray-900">Phone alerts didn’t load. You still get an email for every booking.</p>
                    <button onClick={run(refresh)} disabled={busy} className={GOLD}>Try again</button>
                </>
            )}
            {state === "off" && (
                <button onClick={run(async () => { if (await turnOn()) addToast("Alerts are on", "success"); })} disabled={busy} className={isComputer() ? OUTLINE : GOLD}>
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />} {isComputer() ? "Turn on alerts on this computer" : "Turn on alerts"}
                </button>
            )}
            {state === "on" && (
                <>
                    <p className="text-base font-semibold text-green-800">✅ Alerts are on{isComputer() && " for this computer"}</p>
                    <button onClick={run(sendTest, "Lock your phone now. The test comes in 10 seconds.")} disabled={busy} className={GOLD}>
                        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Send a test alert
                    </button>
                    <p className="text-sm text-gray-700">Tap it, then lock your phone. The test comes in 10 seconds.</p>
                    <button onClick={run(turnOff)} disabled={busy} className={`${BUTTON} border border-gray-200 text-gray-700 hover:bg-gray-50`}>
                        {isComputer() ? "Turn off on this computer" : "Turn off on this phone"}
                    </button>
                </>
            )}
        </div>
    );
}
