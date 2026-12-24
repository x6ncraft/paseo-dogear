import type { ReactNode } from "react";

// Paseo mounts the navigation row and the replacement view in separate slots.
// Keep the native row in place and let the view supply just its two buttons.
// When navigation is hidden (including a folded phone section), render locally.
export function createHeaderSlot() {
  type Target = (buttons: ReactNode) => void;
  let current: Target | null = null;
  const listeners = new Set<() => void>();
  function set(target: Target | null) {
    current = target;
    for (const notify of listeners) notify();
  }
  return {
    get: () => current,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
    mount(target: Target) {
      set(target);
      return () => {
        if (current === target) set(null);
      };
    },
  };
}
export type HeaderSlot = ReturnType<typeof createHeaderSlot>;
