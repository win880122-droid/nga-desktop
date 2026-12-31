import { FontSizeControl } from '@/components/FontSizeControl';
import { BackButton } from '@/components/BackButton';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftToLine,
  ArrowRight,
  ArrowRightToLine,
  Bookmark,
  Globe,
  MessageSquarePlus,
  Monitor,
  MoreHorizontal,
  Plus,
  Repeat,
  RotateCw,
  Search,
  Smartphone,
  ThumbsDown,
  ThumbsUp,
  User,
  X,
} from 'lucide-react';
import { BrowseHistoryInput, NgaApiError, PostItem, PostUser, ThreadDetailResponse } from '@shared/types';
import { formatCurrency, formatNgaDate, formatReputation } from '@shared/ngaUtils';
import { isNavigableUid } from '@shared/userProfile';
import { collectPlainText, parseBBCode, plainDisplayText } from '@shared/bbcode';
import { parseIpcError } from '@/utils/error';
import { useOutsideDismiss } from '@/hooks/useOutsideDismiss';
import { BBCodeRenderer } from '@/components/BBCodeRenderer';
import { ComposerContext } from '@/components/ComposerModal';
import { PageJumpModal, SearchModal } from '@/components/Dialogs';

interface ThreadViewProps {
  onBack: () => void;
  tid: number;
  initialFid?: number;
  initialPage?: number;
  targetPid?: number;
  initialSubject?: string;
  initialForumName?: string;
  initialAuthor?: string;
  refreshSignal: number;
  currentUid: string;
  baseUrl: string;
  showImages: boolean;
  showSignatures: boolean;
  onUpdateHeader: (subject: string, forumName: string) => void;
  onRecordHistory: (input: BrowseHistoryInput) => void;
  onNavigateThread: (tid: number, pid?: number, page?: number) => void;
  onNavigateBoard: (fid: number) => void;
  onNavigateUser: (uid: string, initialUser?: Partial<PostUser>) => void;
  onOpenComposer: (ctx: ComposerContext) => void;
  onImageClick: (src: string) => void;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
  onOpenLogin: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}

const DeviceIcon: React.FC<{ device: PostItem['device'] }> = ({ device }) => {
  if (device === 'android') {
    return (
      <span title="Android 客户端" style={{ display: 'inline-flex', alignItems: 'center' }}>
        <Smartphone size={14} color="#53635E" />
      </span>
    );
  }
  if (device === 'ios') {
    return (
      <span title="iOS 客户端" style={{ display: 'inline-flex', alignItems: 'center' }}>
        <svg width="13" height="14" viewBox="0 0 16 18" fill="#53635E" aria-label="iOS 客户端">
          <path d="M13.3 9.5c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.7-1.3-.1-2.5.8-3.1.8-.6 0-1.6-.8-2.7-.7-1.4 0-2.7.8-3.4 2.1-1.5 2.6-.4 6.4 1 8.5.7 1 1.5 2.1 2.6 2.1 1 0 1.4-.7 2.7-.7s1.6.7 2.7.7c1.1 0 1.9-1 2.6-2 .8-1.2 1.1-2.3 1.2-2.4-.1 0-2.4-.9-2.4-3.5zM11.2 3.1c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 2-.5 2.5-1.2z" />
        </svg>
      </span>
    );
  }
  return (
    <span title="网页 / 桌面端" style={{ display: 'inline-flex', alignItems: 'center' }}>
      <Monitor size={14} color="#53635E" />
    </span>
  );
};

const PostAvatar: React.FC<{ avatar: string; username: string }> = ({ avatar, username }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [avatar]);

  if (!avatar || failed) {
    return (
      <div className="post-avatar-placeholder">
        <User size={22} />
      </div>
    );
  }
  return (
    <img
      src={avatar}
      alt={username}
      className="post-avatar"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
};

export const ThreadView: React.FC<ThreadViewProps> = ({
  onBack,
  tid,
  initialFid,
  initialPage,
  targetPid,
  initialSubject,
  initialForumName,
  initialAuthor,
  refreshSignal,
  currentUid,
  baseUrl,
  showImages,
  showSignatures,
  onUpdateHeader,
  onRecordHistory,
  onNavigateThread,
  onNavigateBoard,
  onNavigateUser,
  onOpenComposer,
  onImageClick,
  fontSize,
  onFontSizeChange,
  onOpenLogin,
  onToast,
}) => {
  const [page, setPage] = useState(initialPage ?? 1);
  const [authorOnlyUid, setAuthorOnlyUid] = useState<string>('');
  const [localFilter, setLocalFilter] = useState('');
  const [data, setData] = useState<ThreadDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<NgaApiError | null>(null);
  const [savingFavor, setSavingFavor] = useState(false);
  const [favorited, setFavorited] = useState(false);
  const [openMenuPid, setOpenMenuPid] = useState<number | null>(null);
  const [pageModalOpen, setPageModalOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const postMenuRef = useRef<HTMLDivElement | null>(null);
  const activePostTriggerRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const onUpdateHeaderRef = useRef(onUpdateHeader);
  onUpdateHeaderRef.current = onUpdateHeader;
  const onRecordHistoryRef = useRef(onRecordHistory);
  onRecordHistoryRef.current = onRecordHistory;
  const initialMetaRef = useRef({
    fid: initialFid,
    subject: initialSubject,
    forumName: initialForumName,
    author: initialAuthor,
  });
  initialMetaRef.current = {
    fid: initialFid,
    subject: initialSubject,
    forumName: initialForumName,
    author: initialAuthor,
  };
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;

  useOutsideDismiss(
    openMenuPid !== null,
    () => setOpenMenuPid(null),
    () => [postMenuRef.current, activePostTriggerRef.current]
  );

  useOutsideDismiss(
    moreOpen,
    () => setMoreOpen(false),
    () => [moreMenuRef.current, moreBtnRef.current]
  );

  const requestId = useRef(0);
  const pendingPid = useRef(targetPid);
  const locate = useRef(Boolean(targetPid && !initialPage));
  const loaded = useRef<ThreadDetailResponse | null>(null);
  useLayoutEffect(() => {
    if (!data || loaded.current !== data) return;
    loaded.current = null;
    const el = pendingPid.current && document.getElementById('post-' + pendingPid.current);
    if (el) el.scrollIntoView({ block: 'center' });
    else if (scrollRef.current) scrollRef.current.scrollTop = 0;
    pendingPid.current = undefined;
  }, [data]);
  useEffect(() => {
    setOpenMenuPid(null);
    setMoreOpen(false);
  }, [page]);

  const loadThread = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      if (locate.current && targetPid) {
        const located = await window.nga.locatePost(targetPid).catch(() => ({ tid, page: 1 }));
        if (id !== requestId.current) return;
        locate.current = false;
        if ((!located.tid || located.tid === tid) && located.page > 1) {
          setPage(located.page);
          return;
        }
      }
      const res = await window.nga.getThreadDetail({
        tid,
        page,
        authorId: authorOnlyUid || undefined,
      });
      if (id !== requestId.current) return;
      loaded.current = res;
      setData(res);
      setFavorited(Boolean(res.favorited));
      onUpdateHeaderRef.current(res.subject, res.forumName);
      const meta = initialMetaRef.current;
      onRecordHistoryRef.current({
        tid: res.tid || tid,
        fid: res.fid || meta.fid,
        subject: res.subject || meta.subject || `主题 #${tid}`,
        forumName: res.forumName || meta.forumName,
        author: res.authorName || meta.author,
        authorId: res.authorId,
        lastPage: authorOnlyUid ? undefined : res.page,
        totalPages: authorOnlyUid ? undefined : res.totalPages,
      });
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
  }, [tid, page, authorOnlyUid, targetPid]);

  useLayoutEffect(() => {
    void loadThread();
    return () => { requestId.current++; };
  }, [loadThread, refreshSignal]);

  const filteredPosts = useMemo(() => {
    if (!data) return [];
    const kw = localFilter.trim().toLowerCase();
    if (!kw) return data.posts;
    return data.posts.filter(
      (p) =>
        p.content.toLowerCase().includes(kw) ||
        p.user.username.toLowerCase().includes(kw) ||
        plainDisplayText(p.subject || '').toLowerCase().includes(kw)
    );
  }, [data, localFilter]);

  const handleVote = async (post: PostItem, value: 1 | -1) => {
    try {
      const res = await window.nga.votePost(tid, post.pid, value);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          posts: prev.posts.map((p) =>
            p.pid === post.pid
              ? { ...p, score: Math.max(0, p.score + res.delta), voteState: res.state }
              : p
          ),
        };
      });
      if (res.delta === 0) {
        onToast('操作已取消或已投票');
      }
    } catch (err) {
      const parsed = parseIpcError(err);
      if (parsed.code === 'AUTH_REQUIRED') onOpenLogin();
      else onToast(parsed.message, true);
    }
  };

  const handleToggleTopicFavor = async () => {
    if (!currentUid) return onOpenLogin();
    if (savingFavor) return;
    setSavingFavor(true);
    try {
      const next = await window.nga.toggleTopicFavor(tid, favorited ? 'del' : 'add');
      setFavorited(next);
      onToast(next ? '已收藏本帖' : '已取消收藏本帖');
    } catch (err) {
      const parsed = parseIpcError(err);
      if (parsed.code === 'AUTH_REQUIRED') onOpenLogin();
      else onToast(parsed.message, true);
    } finally {
      setSavingFavor(false);
    }
  };

  const buildQuoteSnippet = (post: PostItem): string => {
    const plain = collectPlainText(parseBBCode(post.content))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    return `[quote][pid=${post.pid},${tid},${page}]Reply[/pid] [b]Post by [uid=${post.authorId}]${post.user.username}[/uid] (${formatNgaDate(post.postDate)}):[/b]\n\n${plain}[/quote]\n`;
  };

  const renderPostCard = (post: PostItem, idx: number, threadAuthorId: string) => {
    const { gold, silver, copper } = formatCurrency(post.user.money);
    const rep = formatReputation(post.user.rvrc);
    const isLz = Boolean(threadAuthorId && post.authorId === threadAuthorId);
    const authorUid = (post.authorId || post.user.uid || '').trim();
    const canOpenAuthor = isNavigableUid(authorUid, post.user.isAnonymous);
    const handleNavigateBbUser = (targetUid: string, username?: string) => {
      onNavigateUser(targetUid, username ? { uid: targetUid, username } : { uid: targetUid });
    };
    const extraAttachments = post.attachments.filter((att) => {
      if (post.content.includes(att.url)) return false;
      const relMatch = att.url.match(/mon_\d+\/[^/]+\/[^/?#]+/i);
      if (relMatch && post.content.includes(relMatch[0])) return false;
      if (att.name && post.content.includes(att.name)) return false;
      return true;
    });

    return (
      <article
        key={`${post.pid}-${idx}`}
        id={`post-${post.pid}`}
        className={`post-card ${idx % 2 === 0 ? 'even' : 'odd'}`}
      >
        <div className="post-author-row">
          <div className="post-author-left">
            {canOpenAuthor ? (
              <button
                type="button"
                className="post-avatar-btn"
                title={`查看 ${post.user.username} 的主页`}
                aria-label={`查看 ${post.user.username} 的用户详情`}
                onClick={() => onNavigateUser(authorUid, post.user)}
              >
                <PostAvatar avatar={post.user.avatar} username={post.user.username} />
              </button>
            ) : (
              <PostAvatar avatar={post.user.avatar} username={post.user.username} />
            )}
            <div className="post-author-info">
              <div className="post-username">
                {canOpenAuthor ? (
                  <button
                    type="button"
                    className="post-username-btn"
                    title={`查看 ${post.user.username} 的主页`}
                    onClick={() => onNavigateUser(authorUid, post.user)}
                  >
                    {post.user.username}
                  </button>
                ) : (
                  <span>{post.user.username}</span>
                )}
                {post.user.isAnonymous && <span className="topic-badge">匿名</span>}
              </div>
              <div className="post-regdate">
                {post.user.regDate > 0 ? `注册时间: ${formatNgaDate(post.user.regDate)}` : '匿名访客'}
              </div>
            </div>
          </div>

          <div className="post-author-right">
            <div>发帖数: {post.user.postNum}</div>
            <div className="currency-row">
              {gold > 0 && (
                <span>
                  {gold} <span className="coin gold" title="金币" />
                </span>
              )}
              {(silver > 0 || gold > 0) && (
                <span>
                  {silver} <span className="coin silver" title="银币" />
                </span>
              )}
              <span>
                {copper} <span className="coin copper" title="铜币" />
              </span>
            </div>
            <div>
              {post.user.groupName} (威望 {rep} )
            </div>
          </div>
        </div>

        <div className="post-meta-bar">
          <DeviceIcon device={post.device} />
          <div className="post-meta-right">
            <span>{formatNgaDate(post.postDate)}</span>
            <span>{post.floor === 0 ? '主楼' : `${post.floor}楼`}</span>
            {isLz && <span className="lz-badge">楼主</span>}
          </div>
        </div>

        {post.subject && <div className="post-subject">{plainDisplayText(post.subject)}</div>}

        <BBCodeRenderer
          content={post.content}
          showImages={showImages}
          onImageClick={onImageClick}
          onNavigateThread={onNavigateThread}
          onNavigateBoard={onNavigateBoard}
          onNavigateUser={handleNavigateBbUser}
        />

        {extraAttachments.length > 0 && (
          <div className="post-attachments">
            {extraAttachments.map((att, aIdx) =>
              showImages && /(?:^|\.)(png|jpe?g|gif|webp|bmp)$/i.test(att.ext || att.url.split(/[?#]/)[0]) ? (
                <img
                  key={`${att.url}-${aIdx}`}
                  src={att.thumbUrl || att.url}
                  alt={att.name}
                  className="post-attachment-thumb"
                  loading="lazy"
                  onClick={() => onImageClick(att.url)}
                />
              ) : (
                <button
                  key={`${att.url}-${aIdx}`}
                  type="button"
                  className="btn"
                  onClick={() => void window.nga.openExternal(att.url)}
                >
                  附件: {att.name}
                </button>
              )
            )}
          </div>
        )}

        {post.comments.length > 0 && (
          <div className="post-comments-box">
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
              贴条评论 ({post.comments.length})
            </div>
            {post.comments.map((cm, cIdx) => {
              const cmUid = (cm.authorId || cm.user.uid || '').trim();
              const canOpenCm = isNavigableUid(cmUid, cm.user.isAnonymous);
              return (
                <div key={`${cm.pid}-${cIdx}`} className="post-comment-item">
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 2 }}>
                    {canOpenCm ? (
                      <button
                        type="button"
                        className="post-comment-author-btn"
                        title={`查看 ${cm.user.username} 的主页`}
                        onClick={() => onNavigateUser(cmUid, cm.user)}
                      >
                        {cm.user.username}
                      </button>
                    ) : (
                      <strong>{cm.user.username}</strong>
                    )}{' '}
                    · {formatNgaDate(cm.postDate)}
                  </div>
                  <BBCodeRenderer
                    content={cm.content}
                    showImages={showImages}
                    onImageClick={onImageClick}
                    onNavigateThread={onNavigateThread}
                    onNavigateBoard={onNavigateBoard}
                    onNavigateUser={handleNavigateBbUser}
                  />
                </div>
              );
            })}
          </div>
        )}

        {showSignatures && post.user.signature && (
          <div
            style={{
              marginTop: 10,
              paddingTop: 8,
              borderTop: '1px dashed var(--border-inner)',
              fontSize: 12,
              color: 'var(--text-muted)',
            }}
          >
            <BBCodeRenderer
              content={post.user.signature}
              showImages={showImages}
              onImageClick={onImageClick}
              onNavigateThread={onNavigateThread}
              onNavigateBoard={onNavigateBoard}
              onNavigateUser={handleNavigateBbUser}
            />
          </div>
        )}

        {post.alterInfo && <div className="post-alter">{plainDisplayText(post.alterInfo)}</div>}

        <div className="post-actions-bar">
          <div className="post-btn-group">
            <button
              type="button"
              className={`post-action-btn ${post.voteState === 'up' ? 'active-up' : ''}`}
              title="赞"
              onClick={() => void handleVote(post, 1)}
            >
              <ThumbsUp size={13} />
              <span>{post.score}</span>
            </button>
            <button
              type="button"
              className={`post-action-btn ${post.voteState === 'down' ? 'active-down' : ''}`}
              title="踩"
              onClick={() => void handleVote(post, -1)}
            >
              <ThumbsDown size={13} />
            </button>
          </div>

          <div className="post-btn-group">
            <button
              type="button"
              className="post-action-btn"
              onClick={() =>
                onOpenComposer({
                  action: 'reply',
                  title: `回复 ${post.floor === 0 ? '主楼' : `${post.floor}楼`}`,
                  tid,
                  pid: post.pid,
                })
              }
            >
              回复
            </button>
            <button
              type="button"
              className="post-action-btn"
              onClick={() =>
                onOpenComposer({
                  action: 'quote',
                  title: `引用 ${post.floor === 0 ? '主楼' : `${post.floor}楼`}`,
                  tid,
                  pid: post.pid,
                  initialContent: buildQuoteSnippet(post),
                })
              }
            >
              引用
            </button>
            <button
              ref={openMenuPid === post.pid ? activePostTriggerRef : undefined}
              type="button"
              className="post-action-btn"
              title="更多楼层操作"
              aria-expanded={openMenuPid === post.pid}
              aria-haspopup="menu"
              onClick={() => setOpenMenuPid((cur) => (cur === post.pid ? null : post.pid))}
            >
              <Plus size={14} />
            </button>
          </div>

          {openMenuPid === post.pid && (
            <div ref={postMenuRef} className="popover-menu" role="menu">
              {canOpenAuthor && (
                <button
                  type="button"
                  className="popover-item"
                  onClick={() => {
                    setOpenMenuPid(null);
                    onNavigateUser(authorUid, post.user);
                  }}
                >
                  查看 TA 的主页
                </button>
              )}
              <button
                type="button"
                className="popover-item"
                onClick={() => {
                  setOpenMenuPid(null);
                  setAuthorOnlyUid((cur) => (cur === post.authorId ? '' : post.authorId));
                  setPage(1);
                }}
              >
                {authorOnlyUid === post.authorId ? '取消只看此人' : '只看此人'}
              </button>
              <button
                type="button"
                className="popover-item"
                onClick={() => {
                  setOpenMenuPid(null);
                  onOpenComposer({
                    action: 'reply',
                    title: `贴条回复 ${post.floor === 0 ? '主楼' : `${post.floor}楼`}`,
                    tid,
                    pid: post.pid,
                    comment: true,
                  });
                }}
              >
                贴条评论
              </button>
              {currentUid && currentUid === post.authorId && (
                <button
                  type="button"
                  className="popover-item"
                  onClick={() => {
                    setOpenMenuPid(null);
                    onOpenComposer({
                      action: 'modify',
                      title: `编辑 ${post.floor === 0 ? '主楼' : `${post.floor}楼`}`,
                      tid,
                      pid: post.pid,
                      initialSubject: post.subject,
                      initialContent: post.content,
                    });
                  }}
                >
                  编辑此楼
                </button>
              )}
              <button
                type="button"
                className="popover-item"
                onClick={() => {
                  setOpenMenuPid(null);
                  const plain = collectPlainText(parseBBCode(post.content));
                  void navigator.clipboard.writeText(plain);
                  onToast('已复制楼层内容');
                }}
              >
                复制内容
              </button>
              <button
                type="button"
                className="popover-item"
                onClick={() => {
                  setOpenMenuPid(null);
                  void window.nga.openExternal(`${baseUrl}/read.php?tid=${tid}&pid=${post.pid}`);
                }}
              >
                浏览器打开此楼
              </button>
            </div>
          )}
        </div>
      </article>
    );
  };

  const totalPages = data?.totalPages || 1;
  const mainPost = filteredPosts[0];
  const restPosts = filteredPosts.slice(1);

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
              共{data.totalRows}楼，每页{data.perPage}楼，第{data.page}页，共{data.totalPages}页
            </button>

            <div className="filter-chips">
              {authorOnlyUid && (
                <span className="filter-chip">
                  只看作者 {authorOnlyUid === data.authorId ? '(楼主)' : ''}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthorOnlyUid('');
                      setPage(1);
                    }}
                  >
                    <X size={12} />
                  </button>
                </span>
              )}
              {localFilter && (
                <span className="filter-chip">
                  页内筛选: {localFilter}
                  <button type="button" onClick={() => setLocalFilter('')}>
                    <X size={12} />
                  </button>
                </span>
              )}
            </div>
          </div>
        )}

        {error?.code === 'AUTH_REQUIRED' ? (
          <div className="empty-state">
            <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)' }}>
              {error.message || '此帖子需要登录 NGA 账号后查看'}
            </div>
            <button type="button" className="btn primary" onClick={onOpenLogin}>
              登录 NGA 账号
            </button>
          </div>
        ) : error ? (
          <div className="empty-state">
            <div>加载失败：{error.message}</div>
            <button type="button" className="btn" onClick={() => void loadThread()}>
              重试
            </button>
          </div>
        ) : loading && !data ? (
          <div className="empty-state">正在加载帖子详情...</div>
        ) : (
          <div className="thread-list">
            {mainPost && renderPostCard(mainPost, 0, data?.authorId || '')}
            {restPosts.length > 0 && (
              <>
                <div className="comments-divider">全部评论</div>
                {restPosts.map((p, idx) => renderPostCard(p, idx + 1, data?.authorId || ''))}
              </>
            )}
            {filteredPosts.length === 0 && (
              <div className="empty-state">当前条件下没有匹配的楼层</div>
            )}
          </div>
        )}
      </div>

      <footer className="commandbar">
        <BackButton onBack={onBack} />
        <button type="button" className="cmd-btn" title="刷新" onClick={() => void loadThread()}>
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
        <button
          type="button"
          className="cmd-btn"
          title="回复主楼"
          onClick={() =>
            onOpenComposer({
              action: 'reply',
              title: `回复主题：${data?.subject || tid}`,
              tid,
            })
          }
        >
          <MessageSquarePlus size={17} />
        </button>
        <button
          type="button"
          className={`cmd-btn ${authorOnlyUid && authorOnlyUid === data?.authorId ? 'active' : ''}`}
          title="只看楼主"
          onClick={() => {
            if (!data?.authorId) return;
            setAuthorOnlyUid((cur) => (cur === data.authorId ? '' : data.authorId));
            setPage(1);
          }}
        >
          <Repeat size={16} />
        </button>
        <button
          type="button"
          className={`cmd-btn ${localFilter ? 'active' : ''}`}
          title="页内搜索"
          onClick={() => setSearchModalOpen(true)}
        >
          <Search size={16} />
        </button>
        <button
          type="button"
          className={`cmd-btn ${favorited ? 'active' : ''}`}
          disabled={!data || savingFavor || loading}
          title={favorited ? '取消收藏主题' : '收藏主题'}
          onClick={() => void handleToggleTopicFavor()}
        >
          <Bookmark size={16} fill={favorited ? 'currentColor' : 'none'} />
        </button>
        <FontSizeControl fontSize={fontSize} onFontSizeChange={onFontSizeChange} />
        <button
          type="button"
          className="cmd-btn"
          title="在系统浏览器中打开"
          onClick={() => void window.nga.openExternal(`${baseUrl}/read.php?tid=${tid}&page=${page}`)}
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
                void navigator.clipboard.writeText(`${baseUrl}/read.php?tid=${tid}`);
                onToast('已复制帖子链接');
              }}
            >
              复制帖子链接
            </button>
            {data?.fid ? (
              <button
                type="button"
                className="popover-item"
                onClick={() => {
                  setMoreOpen(false);
                  onNavigateBoard(data.fid);
                }}
              >
                前往所属版块
              </button>
            ) : null}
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
        title="页内过滤楼层"
        placeholder="输入当前页楼层关键词或用户名..."
        initialValue={localFilter}
        onClose={() => setSearchModalOpen(false)}
        onConfirm={(kw) => setLocalFilter(kw)}
      />
    </>
  );
};
