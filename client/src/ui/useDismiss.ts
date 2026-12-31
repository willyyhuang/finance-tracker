import { RefObject, useEffect } from 'react';

export function useDismiss(container: RefObject<Element | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !container.current?.contains(e.target as Node) && close();
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('pointerdown', outside);
    addEventListener('keydown', escape);
    return () => { removeEventListener('pointerdown', outside); removeEventListener('keydown', escape); };
  }, [container, open, close]);
}
