import { createContext, use, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { goToTab } from '@/features/tabs/activeTab';
import { breakpoints } from '@/theme';

import { setPendingAddQuery } from './pendingAddQuery';
import { setPendingBook } from './pendingBook';

/**
 * Adding a book on a wide web window happens in a dialog on top of whatever
 * page you are on, not on a page of its own: search → (manual entry) → details.
 * The three screens of that flow (the Add tab's search, add/manual and
 * add/configure) are the very same components the phone uses; inside the
 * dialog they find this context and, instead of pushing routes, ask the
 * dialog to switch step or close.
 */
export type AddStep = 'search' | 'manual' | 'configure';

export type AddFlow = {
  /** Switch to another step, optionally handing it a title typed so far. */
  go: (step: AddStep, params?: { title?: string }) => void;
  close: () => void;
  params: { title?: string };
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

/** Only wide web windows use the dialog; phones and native tablets keep the Add tab. */
function canUseDialog(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' && window.innerWidth >= breakpoints.lg;
}

/**
 * Starts adding a book. On a wide web window that opens the dialog (with the
 * search box already filled, if a query is given); everywhere else it switches
 * to the Add tab, carrying the query along, exactly as before.
 */
export function openAddBook(query?: string) {
  if (query) setPendingAddQuery(query);

  if (canUseDialog()) {
    setPendingBook(null);
    open = true;
    emit();
    return;
  }

  goToTab('add');
}

export function closeAddBook() {
  if (!open) return;
  open = false;
  setPendingBook(null);
  emit();
}
