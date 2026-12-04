/* eslint-disable react-refresh/only-export-components -- intentional: store + imperative helper co-located with the viewport component. */
import { create } from 'zustand';
import { cn } from '@/lib/cn';

export type ToastKind = 'info' | 'success' | 'warning' | 'danger';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  kind: ToastKind;
  duration: number;
}

interface ToastStore {
  toasts: ToastItem[];
  push: (t: Omit<ToastItem, 'id' | 'duration'> & { duration?: number }) => string;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (t) => {
    const id = crypto.randomUUID();
    const item: ToastItem = { id, duration: 4000, ...t };
    set((s) => ({ toasts: [...s.toasts, item] }));
    if (item.duration > 0) {
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
      }, item.duration);
    }
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

/** Imperative helper usable outside React components. */
export const toast = {
  info: (title: string, description?: string) =>
    useToastStore.getState().push({ title, description, kind: 'info' }),
  success: (title: string, description?: string) =>
    useToastStore.getState().push({ title, description, kind: 'success' }),
  warning: (title: string, description?: string) =>
    useToastStore.getState().push({ title, description, kind: 'warning' }),
  danger: (title: string, description?: string) =>
    useToastStore.getState().push({ title, description, kind: 'danger', duration: 6000 } as never),
};

const kindStyles: Record<ToastKind, string> = {
  info: 'border-l-info',
  success: 'border-l-success',
  warning: 'border-l-warning',
  danger: 'border-l-danger',
};

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-80 flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cn(
            'pointer-events-auto rounded-md border border-border border-l-4 bg-surface-2 px-4 py-3 shadow-md animate-slide-up',
            kindStyles[t.kind],
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-fg">{t.title}</p>
            <button
              onClick={() => dismiss(t.id)}
              className="text-fg-subtle hover:text-fg"
              aria-label="Cerrar notificación"
            >
              ×
            </button>
          </div>
          {t.description && <p className="mt-0.5 text-xs text-fg-muted">{t.description}</p>}
        </div>
      ))}
    </div>
  );
}
