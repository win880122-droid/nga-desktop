import { useEffect, useRef } from 'react';

export interface ContainsTarget {
  contains(node: Node | null): boolean;
}

export interface DismissDocumentTarget {
  addEventListener(
    type: 'pointerdown',
    listener: (e: { target: EventTarget | null }) => void,
    options?: boolean | AddEventListenerOptions
  ): void;
  addEventListener(
    type: 'keydown',
    listener: (e: { key: string }) => void,
    options?: boolean | AddEventListenerOptions
  ): void;
  removeEventListener(
    type: 'pointerdown',
    listener: (e: { target: EventTarget | null }) => void,
    options?: boolean | EventListenerOptions
  ): void;
  removeEventListener(
    type: 'keydown',
    listener: (e: { key: string }) => void,
    options?: boolean | EventListenerOptions
  ): void;
}

export interface DismissWindowTarget {
  addEventListener(
    type: 'blur',
    listener: () => void,
    options?: boolean | AddEventListenerOptions
  ): void;
  removeEventListener(
    type: 'blur',
    listener: () => void,
    options?: boolean | EventListenerOptions
  ): void;
}

export interface OutsideDismissOptions {
  onDismiss: () => void;
  getIgnoredElements: () => ReadonlyArray<ContainsTarget | null | undefined>;
}

export function isEventTargetInside(
  target: EventTarget | null,
  elements: ReadonlyArray<ContainsTarget | null | undefined>
): boolean {
  if (!target) return false;
  if (typeof Node !== 'undefined' && !(target instanceof Node)) return false;
  return elements.some((el) => Boolean(el && el.contains(target as Node)));
}

export function attachOutsideDismissListeners(
  doc: DismissDocumentTarget,
  win: DismissWindowTarget,
  options: OutsideDismissOptions
): () => void {
  const handlePointerDown = (e: { target: EventTarget | null }) => {
    if (!isEventTargetInside(e.target, options.getIgnoredElements())) {
      options.onDismiss();
    }
  };

  const handleKeyDown = (e: { key: string }) => {
    if (e.key === 'Escape') {
      options.onDismiss();
    }
  };

  const handleBlur = () => {
    options.onDismiss();
  };

  doc.addEventListener('pointerdown', handlePointerDown, true);
  doc.addEventListener('keydown', handleKeyDown);
  win.addEventListener('blur', handleBlur);

  return () => {
    doc.removeEventListener('pointerdown', handlePointerDown, true);
    doc.removeEventListener('keydown', handleKeyDown);
    win.removeEventListener('blur', handleBlur);
  };
}

export function useOutsideDismiss(
  open: boolean,
  onDismiss: () => void,
  getIgnoredElements: () => ReadonlyArray<ContainsTarget | null | undefined>
): void {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const getIgnoredRef = useRef(getIgnoredElements);
  getIgnoredRef.current = getIgnoredElements;

  useEffect(() => {
    if (!open) return;
    return attachOutsideDismissListeners(document, window, {
      onDismiss: () => onDismissRef.current(),
      getIgnoredElements: () => getIgnoredRef.current(),
    });
  }, [open]);
}
