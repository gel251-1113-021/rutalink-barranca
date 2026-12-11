'use client';

import { create } from 'zustand';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
}

interface ToastStore {
  toasts: ToastMessage[];
  pushToast: (tone: ToastTone, title: string, description?: string, durationMs?: number) => void;
  dismissToast: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  pushToast: (tone, title, description, durationMs = 4200) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, tone, title, description }] }));
    if (durationMs > 0) {
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, durationMs);
    }
  },
  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const toast = {
  success: (title: string, description?: string) =>
    useToastStore.getState().pushToast('success', title, description),
  error: (title: string, description?: string) =>
    useToastStore.getState().pushToast('error', title, description, 5500),
  info: (title: string, description?: string) =>
    useToastStore.getState().pushToast('info', title, description),
  warning: (title: string, description?: string) =>
    useToastStore.getState().pushToast('warning', title, description, 5000),
};
