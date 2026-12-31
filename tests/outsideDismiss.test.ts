import { describe, expect, it, vi } from 'vitest';
import {
  ContainsTarget,
  DismissDocumentTarget,
  DismissWindowTarget,
  attachOutsideDismissListeners,
  isEventTargetInside,
} from '../src/hooks/useOutsideDismiss';

interface MockElement extends ContainsTarget {
  children: Set<object>;
}

function createMockElement(children: object[] = []): MockElement {
  const childSet = new Set(children);
  const el: MockElement = {
    children: childSet,
    contains(node: Node | null): boolean {
      if (!node) return false;
      return node === (el as unknown as Node) || childSet.has(node as unknown as object);
    },
  };
  return el;
}

function createMockEnv() {
  const docListeners = new Map<
    string,
    Array<{ listener: Function; capture: boolean }>
  >();
  const winListeners = new Map<string, Array<{ listener: Function }>>();

  const addDoc = vi.fn(
    (type: string, listener: Function, options?: boolean | AddEventListenerOptions) => {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const list = docListeners.get(type) ?? [];
      list.push({ listener, capture });
      docListeners.set(type, list);
    }
  );
  const removeDoc = vi.fn(
    (type: string, listener: Function, options?: boolean | EventListenerOptions) => {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const list = docListeners.get(type) ?? [];
      docListeners.set(
        type,
        list.filter((item) => !(item.listener === listener && item.capture === capture))
      );
    }
  );
  const addWin = vi.fn((type: string, listener: Function) => {
    const list = winListeners.get(type) ?? [];
    list.push({ listener });
    winListeners.set(type, list);
  });
  const removeWin = vi.fn((type: string, listener: Function) => {
    const list = winListeners.get(type) ?? [];
    winListeners.set(
      type,
      list.filter((item) => item.listener !== listener)
    );
  });

  const doc = {
    addEventListener: addDoc,
    removeEventListener: removeDoc,
  } as unknown as DismissDocumentTarget;
  const win = {
    addEventListener: addWin,
    removeEventListener: removeWin,
  } as unknown as DismissWindowTarget;

  return {
    doc,
    win,
    addDoc,
    removeDoc,
    addWin,
    removeWin,
    dispatchPointerDown(target: EventTarget | null) {
      for (const entry of [...(docListeners.get('pointerdown') ?? [])]) {
        entry.listener({ target });
      }
    },
    dispatchKeyDown(key: string) {
      for (const entry of [...(docListeners.get('keydown') ?? [])]) {
        entry.listener({ key });
      }
    },
    dispatchBlur() {
      for (const entry of [...(winListeners.get('blur') ?? [])]) {
        entry.listener();
      }
    },
    listenerCounts() {
      return {
        pointerdown: (docListeners.get('pointerdown') ?? []).length,
        keydown: (docListeners.get('keydown') ?? []).length,
        blur: (winListeners.get('blur') ?? []).length,
      };
    },
  };
}

describe('isEventTargetInside', () => {
  it('returns true for the container itself or its descendants, false otherwise', () => {
    const child = {} as EventTarget;
    const outside = {} as EventTarget;
    const menu = createMockElement([child]);

    expect(isEventTargetInside(menu as unknown as EventTarget, [menu])).toBe(true);
    expect(isEventTargetInside(child, [menu])).toBe(true);
    expect(isEventTargetInside(outside, [menu])).toBe(false);
    expect(isEventTargetInside(null, [menu])).toBe(false);
    expect(isEventTargetInside(child, [])).toBe(false);
    expect(isEventTargetInside(child, [null, undefined])).toBe(false);
  });
});

describe('attachOutsideDismissListeners', () => {
  it('dismisses on pointerdown outside menu and trigger', () => {
    const env = createMockEnv();
    const menu = createMockElement();
    const trigger = createMockElement();
    const blankArea = {} as EventTarget;
    const onDismiss = vi.fn();

    attachOutsideDismissListeners(env.doc, env.win, {
      onDismiss,
      getIgnoredElements: () => [menu, trigger],
    });

    env.dispatchPointerDown(blankArea);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('does not dismiss on pointerdown inside menu or its child item', () => {
    const env = createMockEnv();
    const menuItem = {} as EventTarget;
    const menu = createMockElement([menuItem]);
    const trigger = createMockElement();
    const onDismiss = vi.fn();

    attachOutsideDismissListeners(env.doc, env.win, {
      onDismiss,
      getIgnoredElements: () => [menu, trigger],
    });

    env.dispatchPointerDown(menu as unknown as EventTarget);
    env.dispatchPointerDown(menuItem);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('does not dismiss on pointerdown on active trigger button or its child icon', () => {
    const env = createMockEnv();
    const icon = {} as EventTarget;
    const menu = createMockElement();
    const trigger = createMockElement([icon]);
    const onDismiss = vi.fn();

    attachOutsideDismissListeners(env.doc, env.win, {
      onDismiss,
      getIgnoredElements: () => [menu, trigger],
    });

    env.dispatchPointerDown(trigger as unknown as EventTarget);
    env.dispatchPointerDown(icon);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('dismisses on pointerdown on a different trigger so single-click switching works', () => {
    const env = createMockEnv();
    const menu = createMockElement();
    const activeTrigger = createMockElement();
    const otherTrigger = createMockElement();
    const onDismiss = vi.fn();

    attachOutsideDismissListeners(env.doc, env.win, {
      onDismiss,
      getIgnoredElements: () => [menu, activeTrigger],
    });

    env.dispatchPointerDown(otherTrigger as unknown as EventTarget);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('registers and removes pointerdown listener in capture phase', () => {
    const env = createMockEnv();
    const cleanup = attachOutsideDismissListeners(env.doc, env.win, {
      onDismiss: vi.fn(),
      getIgnoredElements: () => [],
    });

    expect(env.addDoc).toHaveBeenCalledWith('pointerdown', expect.any(Function), true);
    cleanup();
    expect(env.removeDoc).toHaveBeenCalledWith('pointerdown', expect.any(Function), true);
  });

  it('dismisses on Escape keydown and ignores other keys', () => {
    const env = createMockEnv();
    const onDismiss = vi.fn();

    attachOutsideDismissListeners(env.doc, env.win, {
      onDismiss,
      getIgnoredElements: () => [],
    });

    env.dispatchKeyDown('Enter');
    env.dispatchKeyDown('a');
    expect(onDismiss).not.toHaveBeenCalled();

    env.dispatchKeyDown('Escape');
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('dismisses on window blur', () => {
    const env = createMockEnv();
    const onDismiss = vi.fn();

    attachOutsideDismissListeners(env.doc, env.win, {
      onDismiss,
      getIgnoredElements: () => [],
    });

    env.dispatchBlur();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('detaches all listeners on cleanup so future events do not invoke onDismiss', () => {
    const env = createMockEnv();
    const onDismiss = vi.fn();

    const cleanup = attachOutsideDismissListeners(env.doc, env.win, {
      onDismiss,
      getIgnoredElements: () => [],
    });
    expect(env.listenerCounts()).toEqual({ pointerdown: 1, keydown: 1, blur: 1 });

    cleanup();
    expect(env.listenerCounts()).toEqual({ pointerdown: 0, keydown: 0, blur: 0 });

    env.dispatchPointerDown({} as EventTarget);
    env.dispatchKeyDown('Escape');
    env.dispatchBlur();
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
