import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppSettings,
  AuthState,
  BrowseHistoryInput,
  BrowseHistoryItem,
  ForumCategory,
  ForumItem,
  NotificationsResponse,
  PostUser,
  TopicItem,
} from '@shared/types';
import { isNavigableUid } from '@shared/userProfile';
import { parseIpcError } from '@/utils/error';
import { useNavigation } from '@/hooks/useNavigation';
import { TitleBar } from '@/components/TitleBar';
import { SubHeader } from '@/components/SubHeader';
import { LoginModal } from '@/components/LoginModal';
import { UserDrawer } from '@/components/UserDrawer';
import { MenuDrawer } from '@/components/MenuDrawer';
import { ComposerContext, ComposerModal } from '@/components/ComposerModal';
import { ImageLightbox } from '@/components/ImageLightbox';
import { FidJumpModal } from '@/components/Dialogs';
import { HomeView } from '@/views/HomeView';
import { BoardView } from '@/views/BoardView';
import { ThreadView } from '@/views/ThreadView';
import { HistoryView } from '@/views/HistoryView';
import { UserView } from '@/views/UserView';

interface ToastItem {
  id: number;
  message: string;
  isError?: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'sage',
  fontSize: 15,
  baseUrl: 'https://bbs.nga.cn',
  autoCheckIn: false,
  showSignatures: false,
  showImages: true,
};

const DEFAULT_AUTH: AuthState = {
  uid: '',
  cid: '',
  loggedIn: false,
};

export const App: React.FC = () => {
  const { current, canGoBack, push, goBack, goHome, updateCurrent } = useNavigation();
  const [platform, setPlatform] = useState<NodeJS.Platform>('darwin');
  const [auth, setAuth] = useState<AuthState>(DEFAULT_AUTH);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [favoriteForums, setFavoriteForums] = useState<ForumItem[]>([]);
  const [browseHistory, setBrowseHistory] = useState<BrowseHistoryItem[]>([]);
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationsResponse>({
    unreadCount: 0,
    items: [],
  });
  const [refreshSignal, setRefreshSignal] = useState(0);

  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [userDrawerOpen, setUserDrawerOpen] = useState(false);
  const [menuDrawerOpen, setMenuDrawerOpen] = useState(false);
  const [fidJumpOpen, setFidJumpOpen] = useState(false);
  const [composerCtx, setComposerCtx] = useState<ComposerContext | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback((message: string, isError = false) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => {
      if (prev.some((t) => t.message === message)) return prev;
      return [...prev.slice(-2), { id, message, isError }];
    });
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const refreshId = useRef(0);
  const accountId = useRef(0);
  const refreshCategoriesAndFavs = useCallback(async () => {
    const id = ++refreshId.current;
    setCategoriesLoading(true);
    try {
      const [cats, favs] = await Promise.allSettled([
        window.nga.getCategories(),
        window.nga.syncFavoriteForums(),
      ]);
      if (id !== refreshId.current) return;
      if (cats.status === 'fulfilled') setCategories(cats.value);
      else addToast(parseIpcError(cats.reason).message, true);
      if (favs.status === 'fulfilled') setFavoriteForums(favs.value);
      else addToast(parseIpcError(favs.reason).message, true);
    } finally {
      if (id === refreshId.current) setCategoriesLoading(false);
    }
  }, [addToast]);

  const refreshNotifications = useCallback(async () => {
    try {
      const id = accountId.current;
      const res = await window.nga.getNotifications();
      if (id !== accountId.current) return;
      setNotifications(res);
    } catch {
      // ignore background notification errors
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    window.nga
      .getBootstrap()
      .then((boot) => {
        if (!mounted) return;
        setPlatform(boot.platform);
        setAuth(boot.auth);
        setSettings(boot.settings);
        setFavoriteForums(boot.favoriteForums);
        setBrowseHistory(boot.browseHistory || []);
        void refreshCategoriesAndFavs();
        if (boot.auth.loggedIn) {
          void refreshNotifications();
          if (boot.settings.autoCheckIn) {
            void window.nga.doCheckIn().catch(() => undefined);
          }
        }
      })
      .catch(() => {
        if (mounted) addToast('读取本地配置失败，请检查配置文件及访问权限', true);
      });

    return () => {
      mounted = false;
    };
  }, [addToast, refreshCategoriesAndFavs, refreshNotifications]);

  const handleOpenHistory = useCallback(() => {
    push({ view: 'history' });
  }, [push]);

  const handleRecordHistory = useCallback((input: BrowseHistoryInput) => {
    window.nga
      .addBrowseHistory(input)
      .then((next) => setBrowseHistory(next))
      .catch(() => undefined);
  }, []);

  const handleRemoveHistory = useCallback(
    async (tid: number) => {
      try {
        const next = await window.nga.removeBrowseHistory(tid);
        setBrowseHistory(next);
      } catch (err) {
        addToast(err instanceof Error ? err.message : '删除历史记录失败', true);
      }
    },
    [addToast]
  );

  const handleClearHistory = useCallback(async () => {
    try {
      const next = await window.nga.clearBrowseHistory();
      setBrowseHistory(next);
      addToast('已清空浏览历史');
    } catch (err) {
      addToast(err instanceof Error ? err.message : '清空浏览历史失败', true);
    }
  }, [addToast]);

  useEffect(() => {
    const offAuth = window.nga.onAuthChanged((nextAuth) => {
      accountId.current++;
      setAuth(nextAuth);
      setFavoriteForums([]);
      setNotifications({ unreadCount: 0, items: [] });
      void refreshCategoriesAndFavs();
      setRefreshSignal((s) => s + 1);
      setLoginModalOpen(false);
      if (nextAuth.loggedIn) {
        addToast(`欢迎回来，${nextAuth.username || `UID ${nextAuth.uid}`}`);
        void refreshNotifications();
      } else {
        setComposerCtx(null);
        goHome();
      }
    });

    const offMenu = window.nga.onMenuAction((action) => {
      if (action === 'back') goBack();
      else if (action === 'home') goHome();
      else if (action === 'history') handleOpenHistory();
      else if (action === 'refresh') {
        if (current.view === 'home') void refreshCategoriesAndFavs();
        else setRefreshSignal((s) => s + 1);
      } else if (action === 'settings') setMenuDrawerOpen(true);
    });

    return () => {
      offAuth();
      offMenu();
    };
  }, [current.view, addToast, goBack, goHome, handleOpenHistory, refreshCategoriesAndFavs, refreshNotifications]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.style.setProperty('--content-font-size', `${settings.fontSize}px`);
  }, [settings.theme, settings.fontSize]);

  const handleUpdateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = await window.nga.updateSettings(patch);
    setSettings(next);
  }, []);

  const handleCycleFontSize = useCallback(() => {
    const sizes = [14, 15, 16, 18];
    const idx = sizes.indexOf(settings.fontSize);
    const next = sizes[(idx + 1) % sizes.length];
    void handleUpdateSettings({ fontSize: next });
    addToast(`正文字号已调整为 ${next}px`);
  }, [settings.fontSize, handleUpdateSettings, addToast]);

  const handleToggleFavoriteForum = useCallback(
    async (forum: ForumItem) => {
      const id = accountId.current;
      try {
        const res = await window.nga.toggleFavoriteForum(forum);
        if (id !== accountId.current) return;
        setFavoriteForums(res.favorites);
        addToast(res.added ? `已收藏版块「${forum.name}」` : `已取消收藏「${forum.name}」`);
      } catch (err) {
        addToast(parseIpcError(err).message, true);
      }
    },
    [addToast]
  );

  const handleSelectForum = useCallback(
    (forum: ForumItem) => {
      push({
        view: 'board',
        fid: forum.fid,
        stid: forum.stid,
        forumName: forum.name,
      });
    },
    [push]
  );

  const handleSelectTopic = useCallback(
    (topic: TopicItem) => {
      const boardName =
        topic.parentForumName ||
        (current.view === 'board' ? current.forumName : '');
      push({
        view: 'thread',
        tid: topic.tid,
        fid: topic.fid,
        forumName: boardName,
        subject: topic.subject,
        author: topic.author,
        page: 1,
      });
    },
    [current, push]
  );

  const handleNavigateThread = useCallback((tid: number, pid?: number, page?: number) => {
    push({ view: 'thread', tid, pid, page });
  }, [push]);

  const handleOpenFavorTopics = useCallback(() => {
    if (!auth.loggedIn) {
      setLoginModalOpen(true);
      return;
    }
    push({
      view: 'board',
      forumName: '我的收藏主题',
      favorOnly: true,
    });
  }, [auth.loggedIn, push]);

  const handleUpdateBoardTitle = useCallback(
    (name: string) => {
      updateCurrent((cur) =>
        cur.view === 'board' && cur.forumName !== name ? { ...cur, forumName: name } : cur
      );
    },
    [updateCurrent]
  );

  const handleUpdateThreadHeader = useCallback(
    (subject: string, forumName: string) => {
      updateCurrent((cur) =>
        cur.view === 'thread' &&
        (cur.subject !== subject || (forumName && cur.forumName !== forumName))
          ? { ...cur, subject, forumName: forumName || cur.forumName }
          : cur
      );
    },
    [updateCurrent]
  );

  const handleOpenUser = useCallback(
    (uid: string, initialUser?: Partial<PostUser>) => {
      const cleanUid = String(uid ?? '').trim();
      if (!isNavigableUid(cleanUid, initialUser?.isAnonymous)) return;
      push({
        view: 'user',
        uid: cleanUid,
        username: initialUser?.username,
        initialUser,
      });
    },
    [push]
  );

  const handleUpdateUserHeader = useCallback(
    (username: string) => {
      updateCurrent((cur) =>
        cur.view === 'user' && username && cur.username !== username
          ? { ...cur, username }
          : cur
      );
    },
    [updateCurrent]
  );

  const headerMeta = (() => {
    if (current.view === 'home') {
      return { title: '论坛', subtitle: 'NGA玩家社区' };
    }
    if (current.view === 'history') {
      return { title: '浏览历史', subtitle: 'NGA玩家社区' };
    }
    if (current.view === 'user') {
      return {
        title: current.username || `UID ${current.uid}`,
        subtitle: `UID ${current.uid} · 用户详情`,
      };
    }
    if (current.view === 'board') {
      return { title: current.forumName, subtitle: 'NGA玩家社区' };
    }
    return {
      title: current.subject || `主题 #${current.tid}`,
      subtitle: current.forumName || 'NGA玩家社区',
    };
  })();

  const activeBoardKey =
    current.view === 'board' ? String(current.stid ?? current.fid ?? '') : '';
  const isActiveBoardStarred = Boolean(
    activeBoardKey && favoriteForums.some((f) => String(f.stid ?? f.fid) === activeBoardKey)
  );

  return (
    <div className="app-shell">
      <TitleBar
        isMac={platform === 'darwin'}
        canGoBack={canGoBack}
        onBack={goBack}
        title="NGA玩家社区"
      />

      <SubHeader
        title={headerMeta.title}
        subtitle={headerMeta.subtitle}
        auth={auth}
        unreadCount={notifications.unreadCount}
        onOpenUser={() => setUserDrawerOpen(true)}
        onOpenMenu={() => setMenuDrawerOpen(true)}
      />

      {current.view === 'home' && (
        <HomeView
          categories={categories}
          favoriteForums={favoriteForums}
          loading={categoriesLoading}
          onRefresh={() => void refreshCategoriesAndFavs()}
          onSelectForum={handleSelectForum}
          onToggleFavorite={(f) => void handleToggleFavoriteForum(f)}
          onOpenMenu={() => setMenuDrawerOpen(true)}
          onJumpFid={() => setFidJumpOpen(true)}
          onOpenFavorTopics={handleOpenFavorTopics}
          onOpenHistory={handleOpenHistory}
        />
      )}

      {current.view === 'history' && (
        <HistoryView
          items={browseHistory}
          onOpenThread={(item) =>
            push({
              view: 'thread',
              tid: item.tid,
              fid: item.fid,
              forumName: item.forumName,
              subject: item.subject,
              author: item.author,
              page: item.lastPage || 1,
            })
          }
          onRemoveItem={(tid) => void handleRemoveHistory(tid)}
          onClearAll={() => void handleClearHistory()}
          onGoHome={goHome}
        />
      )}

      {current.view === 'user' && (
        <UserView
          key={current.uid}
          uid={current.uid}
          initialUser={current.initialUser}
          currentUid={auth.uid}
          baseUrl={settings.baseUrl}
          showImages={settings.showImages}
          refreshSignal={refreshSignal}
          onUpdateHeader={handleUpdateUserHeader}
          onOpenThread={handleSelectTopic}
          onOpenReplyTarget={(tid, page, pid, subject, forumName) =>
            push({ view: 'thread', tid, page, pid, subject, forumName })
          }
          onNavigateThread={handleNavigateThread}
          onNavigateBoard={(fid) =>
            push({ view: 'board', fid, forumName: `版块 ${fid}` })
          }
          onNavigateUser={handleOpenUser}
          onImageClick={(src) => setLightboxSrc(src)}
          onOpenLogin={() => setLoginModalOpen(true)}
          onToast={addToast}
        />
      )}

      {current.view === 'board' && (
        <BoardView
          key={[auth.uid, current.fid, current.stid, current.favorOnly].join(':')}
          initialState={current.boardState}
          onSaveState={(boardState) => updateCurrent((entry) =>
            entry.view === 'board' ? { ...entry, boardState } : entry
          )}
          fid={current.fid}
          stid={current.stid}
          forumName={current.forumName}
          favorOnly={current.favorOnly}
          refreshSignal={refreshSignal}
          isStarred={isActiveBoardStarred}
          baseUrl={settings.baseUrl}
          fontSize={settings.fontSize}
          onUpdateTitle={handleUpdateBoardTitle}
          onOpenThread={handleSelectTopic}
          onOpenSubForum={handleSelectForum}
          onToggleFavoriteForum={(f) => void handleToggleFavoriteForum(f)}
          onOpenComposer={(ctx) => {
            if (!auth.loggedIn) setLoginModalOpen(true);
            else setComposerCtx(ctx);
          }}
          onCycleFontSize={handleCycleFontSize}
          onOpenLogin={() => setLoginModalOpen(true)}
          onOpenFavorTopics={handleOpenFavorTopics}
          onJumpBoard={(fid) =>
            push({ view: 'board', fid, forumName: `版块 ${fid}` })
          }
          onJumpThread={(tid) =>
            push({ view: 'thread', tid, page: 1 })
          }
          onToast={addToast}
        />
      )}

      {current.view === 'thread' && (
        <ThreadView
          key={[auth.uid, current.tid, current.pid, current.page].join(':')}
          tid={current.tid}
          initialFid={current.fid}
          initialPage={current.page}
          targetPid={current.pid}
          initialSubject={current.subject}
          initialForumName={current.forumName}
          initialAuthor={current.author}
          refreshSignal={refreshSignal}
          currentUid={auth.uid}
          baseUrl={settings.baseUrl}
          showImages={settings.showImages}
          showSignatures={settings.showSignatures}
          onUpdateHeader={handleUpdateThreadHeader}
          onRecordHistory={handleRecordHistory}
          onNavigateThread={handleNavigateThread}
          onNavigateBoard={(fid) =>
            push({ view: 'board', fid, forumName: `版块 ${fid}` })
          }
          onNavigateUser={handleOpenUser}
          onOpenComposer={(ctx) => {
            if (!auth.loggedIn) setLoginModalOpen(true);
            else setComposerCtx(ctx);
          }}
          onImageClick={(src) => setLightboxSrc(src)}
          onCycleFontSize={handleCycleFontSize}
          onOpenLogin={() => setLoginModalOpen(true)}
          onToast={addToast}
        />
      )}

      <UserDrawer
        key={`user-drawer:${auth.uid}`}
        open={userDrawerOpen}
        onClose={() => setUserDrawerOpen(false)}
        auth={auth}
        notifications={notifications}
        onRefreshNotifications={refreshNotifications}
        onMarkAllRead={async () => {
          await window.nga.markNotificationsRead();
          setNotifications((prev) => ({ ...prev, unreadCount: 0 }));
          addToast('已标记消息提醒为已读');
        }}
        onOpenThread={(tid, page, pid, subject) =>
          push({ view: 'thread', tid, page, pid, subject })
        }
        onOpenUser={handleOpenUser}
        onOpenLogin={() => setLoginModalOpen(true)}
        onLogout={async () => {
          const cleared = await window.nga.logout();
          setAuth(cleared);
          addToast('已退出登录');
        }}
        onToast={addToast}
      />

      <MenuDrawer
        open={menuDrawerOpen}
        onClose={() => setMenuDrawerOpen(false)}
        settings={settings}
        historyCount={browseHistory.length}
        onUpdateSettings={handleUpdateSettings}
        onGoHome={goHome}
        onOpenFavorTopics={handleOpenFavorTopics}
        onOpenHistory={handleOpenHistory}
        onOpenUserDrawer={() => setUserDrawerOpen(true)}
        onJumpFid={() => setFidJumpOpen(true)}
      />

      <ComposerModal
        key={`composer:${auth.uid}`}
        context={composerCtx}
        onClose={() => setComposerCtx(null)}
        onSuccess={() => setRefreshSignal((s) => s + 1)}
        onAuthRequired={() => setLoginModalOpen(true)}
        onToast={addToast}
      />

      {loginModalOpen && (
        <LoginModal
          open
          onClose={() => setLoginModalOpen(false)}
          onOpenOfficialWindow={() => window.nga.openLoginWindow()}
          onManualLogin={async (uid, cid) => {
            await window.nga.setManualAuth(uid, cid);
          }}
        />
      )}

      <FidJumpModal
        open={fidJumpOpen}
        onClose={() => setFidJumpOpen(false)}
        onGoBoard={(fid) => push({ view: 'board', fid, forumName: `版块 ${fid}` })}
        onGoThread={(tid) => push({ view: 'thread', tid, page: 1 })}
      />

      <ImageLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />

      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-item ${t.isError ? 'error' : ''}`}>
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
};
