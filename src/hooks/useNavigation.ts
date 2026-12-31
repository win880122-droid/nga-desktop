import { useCallback, useMemo, useState } from 'react';
import { PostUser } from '@shared/types';

export interface BoardState {
  page: number;
  recommend: boolean;
  searchKey: string;
  orderByPostDate: boolean;
  scrollTop: number;
}

export type RouteEntry =
  | { view: 'home' }
  | { view: 'history' }
  | {
      view: 'user';
      uid: string;
      username?: string;
      initialUser?: Partial<PostUser>;
    }
  | {
      view: 'board';
      fid?: number;
      stid?: number;
      forumName: string;
      favorOnly?: boolean;
      boardState?: BoardState;
      refreshToken?: number;
    }
  | {
      view: 'thread';
      tid: number;
      fid?: number;
      forumName?: string;
      subject?: string;
      author?: string;
      page?: number;
      pid?: number;
      refreshToken?: number;
    };

export function useNavigation() {
  const [stack, setStack] = useState<RouteEntry[]>([{ view: 'home' }]);

  const current = stack[stack.length - 1];
  const canGoBack = stack.length > 1;

  const push = useCallback((entry: RouteEntry) => {
    setStack((prev) => {
      const top = prev[prev.length - 1];
      if (entry.view === 'history' && top?.view === 'history') {
        return prev;
      }
      if (entry.view === 'user' && top?.view === 'user' && top.uid === entry.uid) {
        return prev;
      }
      return [...prev, entry];
    });
  }, []);

  const goBack = useCallback(() => {
    setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }, []);

  const goHome = useCallback(() => {
    setStack([{ view: 'home' }]);
  }, []);

  const updateCurrent = useCallback((updater: (cur: RouteEntry) => RouteEntry) => {
    setStack((prev) => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      next[next.length - 1] = updater(next[next.length - 1]);
      return next;
    });
  }, []);

  return useMemo(
    () => ({ current, canGoBack, push, goBack, goHome, updateCurrent }),
    [current, canGoBack, push, goBack, goHome, updateCurrent]
  );
}
