import { createContext, use, useSyncExternalStore } from 'react';

import { setPendingAddQuery } from './pendingAddQuery';
import { setPendingBook } from './pendingBook';

/**
 * Adding a book happens in a dialog on top of whatever page you are on (a
 * centred dialog on wide windows, a bottom sheet on phones), not on a page of
 * its own: search → (manual entry) → details.
 * The three screens of that flow (the Add tab's search, add/manual and
 * add/configure) are ordinary screens; inside the dialog they find this
 * context and, instead of pushing routes, ask the dialog to switch step or
 * close.
 */
export type AddStep = 'search' | 'manual' | 'configure';

export type AddFlow = {
  /** Switch to another step, optionally handing it a title typed so far. */
  go: (step: AddStep, params?: { title?: string }) => void;
  close: () => void;
  params: { title?: string };
  /**
   * Whether the search results list is scrolled to its top. The phone sheet can
   * be dragged down to close only while it is — otherwise the same gesture
   * would be scrolling the list.
   */
  listAtTop: { current: boolean };
};

export const AddFlowContext = createContext<AddFlow | null>(null);

/** The dialog's controls, or null when a screen is shown as an ordinary page (phones). */
export function useAddFlow(): AddFlow | null {
  return use(AddFlowContext);
}

let open = false;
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
 * Starts adding a book: opens the dialog, with the search box already filled
 * if a query is given (the "not found — add it" buttons on Library and Reading).
 */
export function openAddBook(query?: string) {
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
