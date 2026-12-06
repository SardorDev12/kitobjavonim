import { useSyncExternalStore } from 'react';

import type Ionicons from '@/components/Ionicons';

type IconName = keyof typeof Ionicons.glyphMap;

export type DialogAction = {
  key: string;
  label: string;
  /** `danger` is drawn red; `primary` (the default) in the brand colour. */
  tone?: 'primary' | 'danger';
  icon?: IconName;
};

export type DialogOptions = {
  title?: string;
  message?: string;
  /** Shown in a round badge above the title. */
  icon?: IconName;
  /** Colours the badge. */
  tone?: 'primary' | 'danger';
  actions: DialogAction[];
  cancelLabel: string;
};

type Pending = { options: DialogOptions; resolve: (key: string | null) => void };

/**
 * One app-styled dialog at a time (rendered by components/DialogHost.tsx), in
 * place of the system Alert — which looked out of place and does nothing on web.
 * Others asked for while one is open wait their turn.
 */
let current: Pending | null = null;
const queue: Pending[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

/** Resolves with the key of the chosen action, or null if the dialog was dismissed. */
export function showDialog(options: DialogOptions): Promise<string | null> {
  return new Promise((resolve) => {
    const pending: Pending = { options, resolve };
    if (current) queue.push(pending);
    else {
      current = pending;
      emit();
    }
  });
}

export function closeDialog(key: string | null) {
  const done = current;
  if (!done) return;
  current = queue.shift() ?? null;
  emit();
  done.resolve(key);
}

/** A yes/no question: true when the confirm button was pressed. */
export async function confirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'primary',
  icon,
}: {
  title?: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: 'primary' | 'danger';
  icon?: IconName;
}): Promise<boolean> {
  const key = await showDialog({ title, message, icon, tone, cancelLabel, actions: [{ key: 'confirm', label: confirmLabel, tone }] });
  return key === 'confirm';
}

export function useDialog(): DialogOptions | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current?.options ?? null,
    () => null
  );
}
