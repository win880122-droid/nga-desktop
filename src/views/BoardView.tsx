import { FontSizeControl } from '@/components/FontSizeControl';
import { BackButton } from '@/components/BackButton';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { plainDisplayText } from '@shared/bbcode';
import {
  ArrowLeft,
  ArrowLeftToLine,
  ArrowRight,
  ArrowRightToLine,
  Clock,
  Globe,
  Info,
  ListTree,
  MessageSquare,
  MoreHorizontal,
  Plus,
  RotateCw,
  Search,
  Star,
  ThumbsUp,
  UserSquare2,
  X,
} from 'lucide-react';
import { ForumItem, NgaApiError, TopicItem, TopicListResponse } from '@shared/types';
import { formatNgaDate } from '@shared/ngaUtils';
import { parseIpcError } from '@/utils/error';
import { useOutsideDismiss } from '@/hooks/useOutsideDismiss';
import { FidJumpModal, PageJumpModal, SearchModal, SubForumsDrawer } from '@/components/Dialogs';
import { ComposerContext } from '@/components/ComposerModal';
import type { BoardState } from '@/hooks/useNavigation';

interface BoardViewProps {
  onBack: () => void;
  initialState?: BoardState;
  onSaveState: (state: BoardState) => void;
  fid?: number;
  stid?: number;
  forumName: string;
  favorOnly?: boolean;
  refreshSignal: number;
  isStarred: boolean;
  baseUrl: string;
  onUpdateTitle: (name: string) => void;
  onOpenThread: (topic: TopicItem) => void;
  onOpenSubForum: (forum: ForumItem) => void;
  onToggleFavoriteForum: (forum: ForumItem) => void;
  onOpenComposer: (ctx: ComposerContext) => void;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
  onOpenLogin: () => void;
  onOpenFavorTopics: () => void;
  onJumpBoard: (fid: number) => void;
  onJumpThread: (tid: number) => void;
  onToast: (msg: string, isError?: boolean) => void;
}

export const BoardView: React.FC<BoardViewProps> = ({
  onBack,
  initialState,
  onSaveState,
  fid,
  stid,
  forumName,
  favorOnly,
  refreshSignal,
  isStarred,
  baseUrl,
  onUpdateTitle,
  onOpenThread,
  onOpenSubForum,
  onToggleFavoriteForum,
  onOpenComposer,
  fontSize,
  onFontSizeChange,
  onOpenLogin,
  onOpenFavorTopics,
  onJumpBoard,
  onJumpThread,
  onToast,
}) => {
  const [page, setPage] = useState(initialState?.page ?? 1);
  const [recommend, setRecommend] = useState(initialState?.recommend ?? false);
  const [searchKey, setSearchKey] = useState(initialState?.searchKey ?? '');
  const [orderByPostDate, setOrderByPostDate] = useState(initialState?.orderByPostDate ?? false);
  const [data, setData] = useState<TopicListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<NgaApiError | null>(null);
  const [pageModalOpen, setPageModalOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [subDrawerOpen, setSubDrawerOpen] = useState(false);
  const [fidJumpOpen, setFidJumpOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const onUpdateTitleRef = useRef(onUpdateTitle);
  onUpdateTitleRef.current = onUpdateTitle;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;

  useOutsideDismiss(
    moreOpen,
    () => setMoreOpen(false),
    () => [moreMenuRef.current, moreBtnRef.current]
  );

  const requestId = useRef(0);
  const restoreScroll = useRef(initialState?.scrollTop);
  useLayoutEffect(() => {
    if (!data || !scrollRef.current) return;
    scrollRef.current.scrollTop = restoreScroll.current ?? 0;
    restoreScroll.current = undefined;
  }, [data]);
  useEffect(() => {
    setMoreOpen(false);
  }, [page]);

  const loadTopics = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await window.nga.getTopicList({
        fid,
        stid,
        page,
        recommend,
        key: searchKey || undefined,
        orderByPostDate,
        favorOnly,
      });
      if (id !== requestId.current) return;
      setData(res);
      if (res.forumName) {
        onUpdateTitleRef.current(res.forumName);
      }
    } catch (err) {
      if (id !== requestId.current) return;
      const parsed = parseIpcError(err);
      setError(parsed);
      if (parsed.code !== 'AUTH_REQUIRED') {
        onToastRef.current(parsed.message, true);
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [fid, stid, page, recommend, searchKey, orderByPostDate, favorOnly]);

  useLayoutEffect(() => {
    void loadTopics();
    return () => { requestId.current++; };
  }, [loadTopics, refreshSignal]);

  const hasFilters = Boolean(recommend || searchKey || orderByPostDate);
  const totalPages = data?.totalPages || 1;
  const currentFid = data?.fid ?? fid ?? 0;
  const currentStid = data?.stid ?? stid;

  const getTitleColor = (color?: string): string | undefined => {
    if (!color) return undefined;
    return `var(--topic-${color})`;
  };

  const renderTopicSubject = (topic: TopicItem) => {
    const hasParent =
      topic.parentForumName && !topic.subject.includes(topic.parentForumName);
    return (
      <div
        className="topic-subject-row"
        style={{
          color: getTitleColor(topic.titleStyle.color),
          fontWeight: topic.titleStyle.bold ? 700 : 400,
          fontStyle: topic.titleStyle.italic ? 'italic' : 'normal',
          textDecoration: topic.titleStyle.underline ? 'underline' : 'none',
        }}
      >
        <span>
          {plainDisplayText(topic.subject)}
          {hasParent ? ` 【${plainDisplayText(topic.parentForumName ?? '')}】` : ''}
        </span>
        {topic.isDigest && <span className="topic-badge digest">精</span>}
        {topic.isLocked && <span className="topic-badge locked">锁</span>}
      </div>
    );
  };

  return (
    <>
      <div ref={scrollRef} className="page-body">
        {data && (
          <div className="stats-strip">
            <button
              type="button"
              className="stats-clickable"
              onClick={() => setPageModalOpen(true)}
              title="点击跳转到指定页"
            >
              共{data.totalRows}条，每页{data.perPage}条，第{data.page}页，共{data.totalPages}页
            </button>

            {hasFilters && (
              <div className="filter-chips">
                {recommend && (
                  <span className="filter-chip">
                    精华区
                    <button type="button" onClick={() => { setRecommend(false); setPage(1); }}>
                      <X size={12} />
                    </button>
                  </span>
                )}
                {searchKey && (
                  <span className="filter-chip">
                    搜索: {searchKey}
                    <button type="button" onClick={() => { setSearchKey(''); setPage(1); }}>
                      <X size={12} />
                    </button>
                  </span>
                )}
                {orderByPostDate && (
                  <span className="filter-chip">
                    按发帖时间
                    <button type="button" onClick={() => { setOrderByPostDate(false); setPage(1); }}>
                      <X size={12} />
                    </button>
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {error?.code === 'AUTH_REQUIRED' ? (
          <div className="empty-state">
            <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)' }}>
              {error.message || '当前版块需要登录 NGA 账号后查看'}
            </div>
            <button type="button" className="btn primary" onClick={onOpenLogin}>
              登录 NGA 账号
            </button>
          </div>
        ) : error ? (
          <div className="empty-state">
            <div>加载失败：{error.message}</div>
            <button type="button" className="btn" onClick={() => void loadTopics()}>
              重试
            </button>
          </div>
        ) : loading && !data ? (
          <div className="empty-state">正在加载主题列表...</div>
        ) : (
          <div className="topic-list">
            {data?.topics.length === 0 ? (
              <div className="empty-state">当前条件下没有找到主题</div>
            ) : (
              data?.topics.map((topic, idx) => (
                <div
                  key={`${topic.tid}-${idx}`}
                  className={`topic-card ${idx % 2 === 0 ? 'even' : 'odd'}`}
                  onClick={() => {
                    onSaveState({ page, recommend, searchKey, orderByPostDate, scrollTop: scrollRef.current?.scrollTop ?? 0 });
                    onOpenThread(topic);
                  }}
                >
                  {renderTopicSubject(topic)}
                  <div className="topic-meta-grid">
                    <div className="topic-meta-col">
                      <div className="meta-line">
                        <UserSquare2 size={12} color="#7c7c9a" />
                        <span>{topic.author}</span>
                      </div>
                      <div className="meta-line">
                        <UserSquare2 size={12} color="#7c7c9a" />
                        <span>{topic.lastPoster}</span>
                      </div>
                    </div>
                    <div className="topic-meta-col right">
                      <div className="meta-line">
                        <Clock size={12} color="#4e6fb8" />
                        <span>{formatNgaDate(topic.postDate)}</span>
                      </div>
                      <div className="meta-line">
                        <Clock size={12} color="#4e6fb8" />
                        <span>{formatNgaDate(topic.lastPost)}</span>
                        <span className="meta-reply-count">
                          <MessageSquare size={12} color="#7c8582" />
                          <span>{topic.replies}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <footer className="commandbar">
        <BackButton onBack={onBack} />
        <button type="button" className="cmd-btn" title="刷新" onClick={() => void loadTopics()}>
          <RotateCw size={17} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="第一页"
          disabled={page <= 1}
          onClick={() => setPage(1)}
        >
          <ArrowLeftToLine size={17} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="上一页"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          <ArrowLeft size={17} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="下一页"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
        >
          <ArrowRight size={17} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="跳页"
          onClick={() => setPageModalOpen(true)}
        >
          <ArrowRightToLine size={17} />
        </button>
        {!favorOnly && (
          <button
            type="button"
            className="cmd-btn"
            title="发新帖"
            onClick={() =>
              onOpenComposer({
                action: 'new',
                title: `在 ${data?.forumName || forumName} 发表新主题`,
                fid: currentFid,
                stid: currentStid,
              })
            }
          >
            <Plus size={18} />
          </button>
        )}
        <button
          type="button"
          className={`cmd-btn ${recommend ? 'active' : ''}`}
          title="精华区"
          disabled={Boolean(favorOnly)}
          onClick={() => {
            setRecommend((r) => !r);
            setPage(1);
          }}
        >
          <ThumbsUp size={16} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title={`子版块 (${data?.subForums.length || 0})`}
          disabled={!data?.subForums.length}
          onClick={() => setSubDrawerOpen(true)}
        >
          <ListTree size={17} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="查看版头公告"
          disabled={!data?.toppedTid}
          onClick={() => {
            if (data?.toppedTid) {
              onJumpThread(data.toppedTid);
            }
          }}
        >
          <Info size={17} />
        </button>
        {!favorOnly && (
          <button
            type="button"
            className={`cmd-btn ${isStarred ? 'active' : ''}`}
            title={isStarred ? '取消收藏版块' : '收藏当前版块'}
            onClick={() =>
              onToggleFavoriteForum({
                fid: currentFid,
                stid: currentStid,
                id: String(currentStid ?? currentFid),
                name: data?.forumName || forumName,
                iconUrl: `https://img4.nga.cn/ngabbs/nga_classic/f/app/${currentStid ?? currentFid}.png`,
              })
            }
          >
            <Star size={17} fill={isStarred ? 'currentColor' : 'none'} />
          </button>
        )}
        <FontSizeControl fontSize={fontSize} onFontSizeChange={onFontSizeChange} />
        <button
          type="button"
          className={`cmd-btn ${searchKey ? 'active' : ''}`}
          title="版内搜索"
          disabled={Boolean(favorOnly)}
          onClick={() => setSearchModalOpen(true)}
        >
          <Search size={16} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="清除筛选"
          disabled={!hasFilters}
          onClick={() => {
            setRecommend(false);
            setSearchKey('');
            setOrderByPostDate(false);
            setPage(1);
          }}
        >
          <X size={17} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="在系统浏览器中打开"
          onClick={() => {
            const url = favorOnly
              ? `${baseUrl}/thread.php?favor=1`
              : currentStid
              ? `${baseUrl}/thread.php?stid=${currentStid}`
              : `${baseUrl}/thread.php?fid=${currentFid}`;
            void window.nga.openExternal(url);
          }}
        >
          <Globe size={16} />
        </button>
        <button
          ref={moreBtnRef}
          type="button"
          className="cmd-btn"
          title="更多"
          aria-expanded={moreOpen}
          aria-haspopup="menu"
          onClick={() => setMoreOpen((v) => !v)}
        >
          <MoreHorizontal size={17} />
        </button>

        {moreOpen && (
          <div ref={moreMenuRef} className="popover-menu" role="menu" style={{ bottom: 44, right: 16 }}>
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setMoreOpen(false);
                setOrderByPostDate((v) => !v);
                setPage(1);
              }}
            >
              {orderByPostDate ? '✓ 按发帖时间排序' : '按发帖时间排序'}
            </button>
            {!favorOnly && (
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
            )}
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setMoreOpen(false);
                setFidJumpOpen(true);
              }}
            >
              直达 FID / TID
            </button>
          </div>
        )}
      </footer>

      <PageJumpModal
        open={pageModalOpen}
        currentPage={data?.page ?? page}
        totalPages={totalPages}
        onClose={() => setPageModalOpen(false)}
        onConfirm={(p) => setPage(p)}
      />
      <SearchModal
        open={searchModalOpen}
        title="版内搜索"
        placeholder="输入主题关键词..."
        initialValue={searchKey}
        onClose={() => setSearchModalOpen(false)}
        onConfirm={(kw) => {
          setSearchKey(kw);
          setPage(1);
        }}
      />
      <SubForumsDrawer
        open={subDrawerOpen}
        subForums={data?.subForums || []}
        onClose={() => setSubDrawerOpen(false)}
        onSelectForum={onOpenSubForum}
      />
      <FidJumpModal
        open={fidJumpOpen}
        onClose={() => setFidJumpOpen(false)}
        onGoBoard={onJumpBoard}
        onGoThread={onJumpThread}
      />
    </>
  );
};
