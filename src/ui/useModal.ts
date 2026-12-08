import { useEffect, type DependencyList, type RefObject } from 'react';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/**
 * Tastatur für Overlays: Fokus beim Öffnen auf den ersten Knopf, Tab bleibt im Overlay,
 * Ziffern 1–9 wählen Knöpfe mit data-choice. deps: Wenn sich der Inhalt ändert, neu fokussieren.
 */
export function useModal(ref: RefObject<HTMLElement | null>, deps: DependencyList = []) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const items = () => [...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!el.contains(document.activeElement)) {
      (el.querySelector<HTMLElement>('[data-autofocus]:not([disabled])') ?? items()[0])?.focus({ preventScroll: true });
    }
    // deps steuern nur das Neufokussieren
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = ref.current;
      if (!el) return;
      if (e.key === 'Tab') {
        const list = items(el);
        if (list.length === 0) return;
        const i = list.indexOf(document.activeElement as HTMLElement);
        if (i === -1 || (e.shiftKey && i === 0) || (!e.shiftKey && i === list.length - 1)) {
          e.preventDefault();
          list[e.shiftKey ? list.length - 1 : 0].focus();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
      if (/^[1-9]$/.test(e.key)) {
        const b = el.querySelector<HTMLButtonElement>(`[data-choice="${e.key}"]`);
        if (b && !b.disabled) {
          e.preventDefault();
          b.click();
        }
      }
    }
    const items = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ref]);
}
