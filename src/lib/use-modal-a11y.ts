"use client";

import { useEffect, useRef } from "react";

const FOCUSABLE = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type=hidden])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
].join(",");

/**
 * Keyboard and screen-reader behaviour for a pop-up window (WCAG 2.1.2, 2.4.3):
 * - focus moves into the window when it opens, and back to whatever opened it
 *   when it closes;
 * - Tab and Shift+Tab stay inside the window instead of wandering the page
 *   behind it;
 * - Escape closes it.
 *
 * Put the returned ref on the element that has role="dialog" (give it
 * tabIndex={-1} so it can take focus when it holds no buttons). An element
 * inside marked data-autofocus gets the first focus; otherwise the first
 * button or field does.
 */
export function useModalA11y<T extends HTMLElement = HTMLDivElement>(open: boolean, onClose: () => void) {
    const ref = useRef<T>(null);
    const onCloseRef = useRef(onClose);
    useEffect(() => { onCloseRef.current = onClose; });

    useEffect(() => {
        if (!open) return;
        const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

        const focusables = () => {
            const node = ref.current;
            if (!node) return [];
            return [...node.querySelectorAll<HTMLElement>(FOCUSABLE)]
                .filter(el => el.getClientRects().length > 0);
        };

        // After the opening animation has put the window in the page.
        const frame = requestAnimationFrame(() => {
            const node = ref.current;
            if (!node || node.contains(document.activeElement)) return;
            (node.querySelector<HTMLElement>("[data-autofocus]") ?? focusables()[0] ?? node).focus();
        });

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.stopPropagation();
                onCloseRef.current();
                return;
            }
            if (e.key !== "Tab") return;
            const node = ref.current;
            const items = focusables();
            if (!node || items.length === 0) return;
            const first = items[0];
            const last = items[items.length - 1];
            const inside = node.contains(document.activeElement);
            if (e.shiftKey && (!inside || document.activeElement === first || document.activeElement === node)) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
                e.preventDefault();
                first.focus();
            }
        };

        document.addEventListener("keydown", onKeyDown);
        return () => {
            cancelAnimationFrame(frame);
            document.removeEventListener("keydown", onKeyDown);
            // Back to the button that opened it, if it is still on the page.
            if (opener?.isConnected) opener.focus();
        };
    }, [open]);

    return ref;
}
