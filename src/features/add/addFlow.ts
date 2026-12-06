import { createContext, use, useSyncExternalStore } from 'react';

import { setPendingAddQuery } from './pendingAddQuery';
import { setPendingBook } from './pendingBook';

/**
 * Adding a book happens in a dialog on top of whatever page you are on (a
 * centred dialog on wide windows, a bottom sheet on phones), not on a page of
 * its own: manual entry → details. There is no catalogue search — books are
 * typed in by hand.
 * The two screens of that flow (add/manual and add/configure) are ordinary
 * screens; inside the dialog they find this context and, instead of pushing
 * routes, ask the dialog to switch step or close.
 */
export type AddStep = 'manual' | 'configure';

/** What the form starts with ("not found — add it", or "Sotib oldim" on the wishlist). */
export type AddParams = {
  title?: string;
  /** Comma-separated, as typed in the form. */
  authors?: string;
  /** The book came from the wishlist: skip the "this is on your wishlist" question. */
  fromWishlist?: boolean;
};

export type AddFlow = {
  /** Switch to another step; a title, if given, replaces the one the form starts with. */
  go: (step: AddStep, params?: AddParams) => void;
  close: () => void;
  params: AddParams;
};

export const AddFlowContext = createContext<AddFlow | null>(null);

/** The dialog's controls, or null when a screen is shown as an ordinary page (phones). */
export function useAddFlow(): AddFlow | null {
  return use(AddFlowContext);
}

let open = false;
let pendingExtra: Omit<AddParams, 'title'> | null = null;

/** The extra form values set by the latest openAddBook() — read once by the dialog. */
export function takePendingAddExtra(): Omit<AddParams, 'title'> {
  const extra = pendingExtra ?? {};
  pendingExtra = null;
  return extra;
}
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getOpen() {
  return open;
}

export function useAddBookDialogOpen(): boolean {
  return useSyncExternalStore(subscribe, getOpen, getOpen);
}

/**
 * Starts adding a book: opens the dialog, with the title already filled in
 * if one is given (the "not found — add it" buttons on Library and Reading).
 */
export function openAddBook(query?: string, extra?: Omit<AddParams, 'title'>) {
  pendingExtra = extra ?? null;
  if (query) setPendingAddQuery(query);
  setPendingBook(null);
  open = true;
  emit();
}

export function closeAddBook() {
  if (!open) return;
  open = false;
  setPendingBook(null);
  emit();
}
