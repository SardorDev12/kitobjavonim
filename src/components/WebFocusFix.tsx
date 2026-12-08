import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Web only. After a mouse or touch click on a button, drop its keyboard focus
 * before the click is handled. Otherwise a button that opens another screen
 * keeps focus while the screen it sat on gets `aria-hidden` (React Navigation
 * hides the screen underneath), and the browser warns that focus must not be
 * hidden from assistive technology. Keyboard activation (Enter / Space, which
 * arrives with click `detail` 0) keeps its focus, and text fields are left alone.
 */
export function WebFocusFix() {
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const onClick = (event: MouseEvent) => {
      if (event.detail === 0) return;
      const active = document.activeElement as HTMLElement | null;
      if (!active || active === document.body) return;
      if (active.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return;
      active.blur();
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  return null;
}
