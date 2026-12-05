'use client';

import { useSyncExternalStore } from 'react';

// Per-visitor state is fetched from /api/session after the page loads, so every storefront
// page can be served from the static cache/CDN regardless of who is looking at it.

export type ClientSession = {
  user: { name: string; role: string } | null;
  bag: number;
  wishlist: string[];
};

const EMPTY: ClientSession = { user: null, bag: 0, wishlist: [] };
let state: ClientSession | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function refreshSession(): Promise<void> {
  if (inflight) return inflight;
  inflight = fetch('/api/session', { cache: 'no-store', credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : EMPTY))
    .then((s: ClientSession) => {
      state = s;
      emit();
    })
    .catch(() => {
      state = state ?? EMPTY;
      emit();
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function patchSession(patch: Partial<ClientSession>) {
  state = { ...(state ?? EMPTY), ...patch };
  emit();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!state && !inflight) void refreshSession();
  return () => listeners.delete(cb);
}

export function useSession(): ClientSession | null {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => null,
  );
}

// ------------------------------------------------------------------ toasts

export type Toast = { id: number; message: string; href?: string; hrefLabel?: string };
let toasts: Toast[] = [];
const toastListeners = new Set<() => void>();
let nextId = 1;

export function toast(message: string, link?: { href: string; label: string }) {
  const t: Toast = { id: nextId++, message, href: link?.href, hrefLabel: link?.label };
  toasts = [...toasts.slice(-2), t];
  toastListeners.forEach((l) => l());
  setTimeout(() => dismissToast(t.id), 5000);
}

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  toastListeners.forEach((l) => l());
}

export function useToasts(): Toast[] {
  return useSyncExternalStore(
    (cb) => {
      toastListeners.add(cb);
      return () => toastListeners.delete(cb);
    },
    () => toasts,
    () => toasts,
  );
}
