import React, { useMemo, useRef, useState } from 'react';
import { plainDisplayText } from '@shared/bbcode';
import { MoreHorizontal, RotateCw, Star } from 'lucide-react';
import { ForumCategory, ForumItem } from '@shared/types';
import { useOutsideDismiss } from '@/hooks/useOutsideDismiss';
import { ForumIcon } from '@/components/ForumIcon';

interface HomeViewProps {
  categories: ForumCategory[];
  favoriteForums: ForumItem[];
  loading: boolean;
  onRefresh: () => void;
  onSelectForum: (forum: ForumItem) => void;
  onToggleFavorite: (forum: ForumItem) => void;
  onOpenMenu: () => void;
  onJumpFid: () => void;
  onOpenFavorTopics: () => void;
  onOpenHistory: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  categories,
  favoriteForums,
  loading,
  onRefresh,
  onSelectForum,
  onToggleFavorite,
  onOpenMenu,
  onJumpFid,
  onOpenFavorTopics,
  onOpenHistory,
}) => {
  const [activeTabId, setActiveTabId] = useState<string>('favorites');
  const [moreOpen, setMoreOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);

  useOutsideDismiss(
    moreOpen,
    () => setMoreOpen(false),
    () => [moreMenuRef.current, moreBtnRef.current]
  );

  const favIdSet = useMemo(
    () => new Set(favoriteForums.map((f) => String(f.stid ?? f.fid))),
    [favoriteForums]
  );

  const tabs = useMemo(
    () => [{ id: 'favorites', name: '我的收藏' }, ...categories.map((c) => ({ id: c.id, name: c.name }))],
    [categories]
  );

  const activeGroups = useMemo(() => {
    if (activeTabId === 'favorites') {
      return [
        {
          id: 'fav-list',
          name: '收藏的版块列表',
          forums: favoriteForums,
        },
      ];
    }
    const found = categories.find((c) => c.id === activeTabId);
    return found?.groups || [];
  }, [activeTabId, categories, favoriteForums]);

  return (
    <>
      <div className="page-body">
        <nav className="pivot-bar" aria-label="版块分类">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`pivot-tab ${activeTabId === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTabId(tab.id)}
            >
              {plainDisplayText(tab.name)}
            </button>
          ))}
        </nav>

        <div className="home-content">
          {loading && categories.length === 0 && activeTabId !== 'favorites' ? (
            <div className="empty-state">正在加载版块分类...</div>
          ) : (
            activeGroups.map((group) => (
              <section key={group.id} className="forum-group">
                <div className="forum-group-header">
                  <span className="forum-group-dot" />
                  <span className="forum-group-name">{plainDisplayText(group.name)}</span>
                </div>

                {group.forums.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '12px 0' }}>
                    暂无收藏版块，可在其他分类中点击版块右上角星标加入收藏。
                  </div>
                ) : (
                  <div className="forum-grid">
                    {group.forums.map((forum) => {
                      const key = String(forum.stid ?? forum.fid);
                      const name = plainDisplayText(forum.name);
                      const isStarred = favIdSet.has(key);
                      return (
                        <div
                          key={`${group.id}-${key}`}
                          className="forum-tile"
                          role="button"
                          tabIndex={0}
                          title={forum.info ? `${name} · ${plainDisplayText(forum.info)}` : name}
                          onClick={() => onSelectForum(forum)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectForum(forum);
                            }
                          }}
                        >
                          <button
                            type="button"
                            className={`forum-star-badge ${isStarred ? 'starred' : ''}`}
                            title={isStarred ? '取消收藏版块' : '收藏版块'}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(forum);
                            }}
                          >
                            <Star size={12} fill={isStarred ? 'currentColor' : 'none'} />
                          </button>
                          <ForumIcon fid={forum.fid} stid={forum.stid} iconUrl={forum.iconUrl} name={name} />
                          <span className="forum-tile-name">{name}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            ))
          )}
        </div>
      </div>

      <footer className="commandbar align-end" style={{ position: 'relative' }}>
        <button type="button" className="cmd-btn" title="刷新版块与云端收藏" onClick={onRefresh}>
          <RotateCw size={17} />
        </button>
        <button
          ref={moreBtnRef}
          type="button"
          className="cmd-btn"
          title="更多操作"
          aria-expanded={moreOpen}
          aria-haspopup="menu"
          onClick={() => setMoreOpen((v) => !v)}
        >
          <MoreHorizontal size={17} />
        </button>

        {moreOpen && (
          <div ref={moreMenuRef} className="popover-menu" role="menu" style={{ bottom: 44, right: 12 }}>
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setMoreOpen(false);
                onJumpFid();
              }}
            >
              直达指定版块 / 帖子
            </button>
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setMoreOpen(false);
                onOpenFavorTopics();
              }}
            >
              查看我的收藏主题
            </button>
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setMoreOpen(false);
                onOpenHistory();
              }}
            >
              查看浏览历史
            </button>
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setMoreOpen(false);
                onOpenMenu();
              }}
            >
              主题与偏好设置
            </button>
          </div>
        )}
      </footer>
    </>
  );
};
