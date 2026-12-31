import { BackButton } from '@/components/BackButton';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { plainDisplayText } from '@shared/bbcode';
import {
  ArrowLeft,
  ArrowLeftToLine,
  ArrowRight,
  ArrowRightToLine,
  Award,
  Clock,
  Copy,
  Globe,
  MapPin,
  MessageSquare,
  RotateCw,
  User,
  UserSquare2,
} from 'lucide-react';
import {
  NgaApiError,
  PostUser,
  TopicItem,
  TopicListResponse,
  UserProfile,
  UserReplyItem,
  UserReplyListResponse,
} from '@shared/types';
import { formatCurrency, formatNgaDate, formatReputation } from '@shared/ngaUtils';
import { createInitialUserProfile, mergeUserProfile } from '@shared/userProfile';
import { parseIpcError } from '@/utils/error';
import { BBCodeRenderer } from '@/components/BBCodeRenderer';
import { PageJumpModal } from '@/components/Dialogs';

interface UserViewProps {
  onBack: () => void;
  uid: string;
  initialUser?: Partial<PostUser>;
  currentUid: string;
  baseUrl: string;
  showImages: boolean;
  refreshSignal: number;
  onUpdateHeader: (username: string) => void;
  onOpenThread: (topic: TopicItem) => void;
  onOpenReplyTarget: (
    tid: number,
    page: number,
    pid?: number,
    subject?: string,
    forumName?: string
  ) => void;
  onNavigateThread: (tid: number, pid?: number, page?: number) => void;
  onNavigateBoard: (fid: number) => void;
  onNavigateUser: (uid: string, initialUser?: Partial<PostUser>) => void;
  onImageClick: (src: string) => void;
  onOpenLogin: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}

type UserTab = 'topics' | 'replies';

const ProfileAvatar: React.FC<{
  avatar: string;
  username: string;
  onImageClick: (src: string) => void;
}> = ({ avatar, username, onImageClick }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatar]);

  if (!avatar || failed) {
    return (
      <div className="post-avatar-placeholder user-profile-avatar">
        <User size={30} />
      </div>
    );
  }

  return (
    <button
      type="button"
      className="user-profile-avatar-btn"
      title="点击查看大图"
      aria-label={`查看 ${username} 的头像大图`}
      onClick={() => onImageClick(avatar)}
    >
      <img
        src={avatar}
        alt={username}
        className="user-profile-avatar"
        onError={() => setFailed(true)}
      />
    </button>
  );
};

export const UserView: React.FC<UserViewProps> = ({
  onBack,
  uid,
  initialUser,
  currentUid,
  baseUrl,
  showImages,
  refreshSignal,
  onUpdateHeader,
  onOpenThread,
  onOpenReplyTarget,
  onNavigateThread,
  onNavigateBoard,
  onNavigateUser,
  onImageClick,
  onOpenLogin,
  onToast,
}) => {
  const [profile, setProfile] = useState<UserProfile | null>(() =>
    initialUser ? createInitialUserProfile(uid, initialUser) : null
  );
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<NgaApiError | null>(null);

  const [tab, setTab] = useState<UserTab>('topics');

  const [topicsPage, setTopicsPage] = useState(1);
  const [topicsData, setTopicsData] = useState<TopicListResponse | null>(null);
  const [topicsLoading, setTopicsLoading] = useState(false);
  const [topicsError, setTopicsError] = useState<NgaApiError | null>(null);

  const [repliesPage, setRepliesPage] = useState(1);
  const [repliesData, setRepliesData] = useState<UserReplyListResponse | null>(null);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [repliesError, setRepliesError] = useState<NgaApiError | null>(null);
  const [repliesLoadedOnce, setRepliesLoadedOnce] = useState(false);

  const [pageModalOpen, setPageModalOpen] = useState(false);
  const [locatingPid, setLocatingPid] = useState<number | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const locatingRef = useRef(false);
  const initialUserRef = useRef(initialUser);
  initialUserRef.current = initialUser;
  const onUpdateHeaderRef = useRef(onUpdateHeader);
  onUpdateHeaderRef.current = onUpdateHeader;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;

  const loadProfile = useCallback(async (isCancelled: () => boolean) => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const remote = await window.nga.getUserDetail(uid);
      if (isCancelled()) return;
      const merged = mergeUserProfile(remote, initialUserRef.current);
      setProfile(merged);
      if (merged.username) {
        onUpdateHeaderRef.current(merged.username);
      }
    } catch (err) {
      if (isCancelled()) return;
      const parsed = parseIpcError(err);
      setProfileError(parsed);
      if (parsed.code !== 'AUTH_REQUIRED') {
        onToastRef.current(parsed.message, true);
      }
    } finally {
      if (!isCancelled()) {
        setProfileLoading(false);
      }
    }
  }, [uid]);

  const loadTopics = useCallback(
    async (targetPage: number, isCancelled: () => boolean) => {
      setTopicsLoading(true);
      setTopicsError(null);
      try {
        const res = await window.nga.getUserTopics(uid, targetPage);
        if (isCancelled()) return;
        setTopicsData(res);
      } catch (err) {
        if (isCancelled()) return;
        const parsed = parseIpcError(err);
        setTopicsError(parsed);
      } finally {
        if (!isCancelled()) {
          setTopicsLoading(false);
        }
      }
    },
    [uid]
  );

  const loadReplies = useCallback(
    async (targetPage: number, isCancelled: () => boolean) => {
      setRepliesLoading(true);
      setRepliesError(null);
      try {
        const res = await window.nga.getUserReplies(uid, targetPage);
        if (isCancelled()) return;
        setRepliesData(res);
        setRepliesLoadedOnce(true);
      } catch (err) {
        if (isCancelled()) return;
        const parsed = parseIpcError(err);
        setRepliesError(parsed);
        setRepliesLoadedOnce(true);
      } finally {
        if (!isCancelled()) {
          setRepliesLoading(false);
        }
      }
    },
    [uid]
  );

  useEffect(() => {
    let cancelled = false;
    void loadProfile(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadProfile, refreshSignal]);

  useEffect(() => {
    let cancelled = false;
    void loadTopics(topicsPage, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadTopics, topicsPage, refreshSignal]);

  useEffect(() => {
    if (tab !== 'replies') return;
    let cancelled = false;
    void loadReplies(repliesPage, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [tab, loadReplies, repliesPage, refreshSignal]);

  const handleRefresh = () => {
    const noop = () => false;
    void loadProfile(noop);
    if (tab === 'topics') {
      void loadTopics(topicsPage, noop);
    } else {
      void loadReplies(repliesPage, noop);
    }
  };

  const handleCopyUid = () => {
    void navigator.clipboard.writeText(uid);
    onToast(`已复制 UID: ${uid}`);
  };

  const handleOpenReply = async (item: UserReplyItem) => {
    if (locatingRef.current) return;
    let targetPage = 1;
    if (item.pid > 0) {
      locatingRef.current = true;
      setLocatingPid(item.pid);
      try {
        const located = await window.nga.locatePost(item.pid);
        targetPage = located.page || 1;
      } catch {
        targetPage = 1;
      } finally {
        locatingRef.current = false;
        setLocatingPid(null);
      }
    }
    onOpenReplyTarget(item.tid, targetPage, item.pid || undefined, item.subject, item.parentForumName);
  };

  const getTitleColor = (color?: string): string | undefined => {
    if (!color) return undefined;
    return `var(--topic-${color})`;
  };

  const activePage = tab === 'topics' ? topicsPage : repliesPage;
  const activeTotalPages =
    tab === 'topics'
      ? topicsData?.totalPages || 1
      : repliesData?.totalPages || 1;
  const setActivePage = (nextPage: number) => {
    const clamped = Math.max(1, nextPage);
    if (tab === 'topics') {
      setTopicsPage(clamped);
    } else {
      setRepliesPage(clamped);
    }
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  };

  const nextDisabled =
    tab === 'topics'
      ? topicsPage >= (topicsData?.totalPages || 1)
      : !(repliesData?.hasMore ?? false) && repliesPage >= (repliesData?.totalPages || 1);

  const isMyself = Boolean(currentUid && currentUid === uid);
  const { gold, silver, copper } = formatCurrency(profile?.money ?? 0);
  const rep = formatReputation(profile?.rvrc ?? 0);
  const displayIpLoc =
    profile?.ipLocation && profile.ipLocation !== '尚无记录' ? profile.ipLocation : undefined;

  return (
    <>
      <div ref={scrollRef} className="page-body">
        <div className="user-view-wrap">
          {profileLoading && !profile ? (
            <div className="user-profile-card">
              <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>正在加载用户资料...</div>
            </div>
          ) : profileError && !profile ? (
            <div className="user-profile-card">
              <div className="empty-state" style={{ padding: '20px 10px' }}>
                <div>
                  {profileError.code === 'AUTH_REQUIRED'
                    ? profileError.message || '查看用户资料需要登录 NGA 账号'
                    : `加载用户资料失败：${profileError.message}`}
                </div>
                {profileError.code === 'AUTH_REQUIRED' ? (
                  <button type="button" className="btn primary" onClick={onOpenLogin}>
                    登录 NGA 账号
                  </button>
                ) : (
                  <button type="button" className="btn" onClick={handleRefresh}>
                    重试
                  </button>
                )}
              </div>
            </div>
          ) : profile ? (
            <section className="user-profile-card">
              <div className="user-profile-top">
                <ProfileAvatar
                  avatar={profile.avatar}
                  username={profile.username}
                  onImageClick={onImageClick}
                />

                <div className="user-profile-main">
                  <div className="user-profile-name-row">
                    <span className="user-profile-name">{profile.username}</span>
                    <span className="user-group-badge">{profile.groupName}</span>
                    {isMyself && <span className="lz-badge">我</span>}
                    {profile.isMuted && <span className="topic-badge locked">禁言中</span>}
                    {profile.title && <span className="topic-badge">{profile.title}</span>}
                    {profile.honor && <span className="topic-badge digest">{profile.honor}</span>}
                  </div>

                  <div className="user-profile-meta">
                    <button
                      type="button"
                      className="user-uid-btn"
                      onClick={handleCopyUid}
                      title="点击复制 UID"
                    >
                      <span>UID: {profile.uid}</span>
                      <Copy size={11} />
                    </button>

                    {profile.regDate > 0 && (
                      <span className="meta-line">
                        <Clock size={12} />
                        <span>注册: {formatNgaDate(profile.regDate)}</span>
                      </span>
                    )}

                    {displayIpLoc && (
                      <span className="meta-line">
                        <MapPin size={12} />
                        <span>IP 属地: {displayIpLoc}</span>
                      </span>
                    )}

                    {profile.lastVisit && profile.lastVisit > 0 && (
                      <span className="meta-line">
                        <Clock size={12} />
                        <span>最近访问: {formatNgaDate(profile.lastVisit)}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="user-stats-grid">
                <div className="user-stat-item">
                  <span className="user-stat-label">发帖数</span>
                  <span className="user-stat-value">{profile.postNum}</span>
                </div>
                <div className="user-stat-item">
                  <span className="user-stat-label">威望</span>
                  <span className="user-stat-value">{rep}</span>
                </div>
                <div className="user-stat-item">
                  <span className="user-stat-label">财富</span>
                  <span className="user-stat-value currency-row">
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
                  </span>
                </div>
                {profile.likeCount !== undefined && (
                  <div className="user-stat-item">
                    <span className="user-stat-label">获赞</span>
                    <span className="user-stat-value">{profile.likeCount}</span>
                  </div>
                )}
                {profile.followByNum !== undefined && (
                  <div className="user-stat-item">
                    <span className="user-stat-label">粉丝</span>
                    <span className="user-stat-value">{profile.followByNum}</span>
                  </div>
                )}
              </div>

              {profile.medals.length > 0 && (
                <div className="user-medals-row">
                  <span className="user-medals-label">
                    <Award size={13} />
                    <span>勋章</span>
                  </span>
                  {profile.medals.map((medal, idx) => (
                    <span
                      key={`${medal.id ?? medal.name}-${idx}`}
                      className="user-medal-chip"
                      title={medal.description || medal.name}
                    >
                      {medal.iconUrl && (
                        <img
                          src={medal.iconUrl}
                          alt={medal.name}
                          className="user-medal-icon"
                          loading="lazy"
                        />
                      )}
                      <span>{medal.name}</span>
                    </span>
                  ))}
                </div>
              )}

              {profile.signature && (
                <div className="user-signature-box">
                  <div className="user-signature-label">签名</div>
                  <BBCodeRenderer
                    content={profile.signature}
                    showImages={showImages}
                    onImageClick={onImageClick}
                    onNavigateThread={onNavigateThread}
                    onNavigateBoard={onNavigateBoard}
                    onNavigateUser={(targetUid, username) =>
                      onNavigateUser(targetUid, username ? { uid: targetUid, username } : { uid: targetUid })
                    }
                  />
                </div>
              )}

              {profileError && (
                <div className="user-profile-warn">
                  <span>
                    {profileError.code === 'AUTH_REQUIRED'
                      ? '当前未登录，部分资料已隐藏或使用当前帖子快照展示'
                      : `资料刷新提示：${profileError.message}`}
                  </span>
                  {profileError.code === 'AUTH_REQUIRED' && (
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 24, padding: '0 8px', fontSize: 12 }}
                      onClick={onOpenLogin}
                    >
                      登录
                    </button>
                  )}
                </div>
              )}
            </section>
          ) : null}

          <div className="pivot-bar user-tabs-bar">
            <button
              type="button"
              className={`pivot-tab ${tab === 'topics' ? 'active' : ''}`}
              onClick={() => setTab('topics')}
            >
              发布的主题
            </button>
            <button
              type="button"
              className={`pivot-tab ${tab === 'replies' ? 'active' : ''}`}
              onClick={() => setTab('replies')}
            >
              发表的回复
            </button>
          </div>

          {tab === 'topics' ? (
            <>
              {topicsData && !topicsError && (
                <div className="stats-strip">
                  <button
                    type="button"
                    className="stats-clickable"
                    onClick={() => setPageModalOpen(true)}
                    title="点击跳转到指定页"
                  >
                    共{topicsData.totalRows}条，每页{topicsData.perPage}条，第{topicsData.page}页，共
                    {topicsData.totalPages}页
                  </button>
                </div>
              )}

              {topicsError?.code === 'AUTH_REQUIRED' ? (
                <div className="empty-state">
                  <div style={{ fontSize: 14, color: 'var(--text-primary)' }}>
                    {topicsError.message || '查看用户发布的主题需要登录 NGA 账号'}
                  </div>
                  <button type="button" className="btn primary" onClick={onOpenLogin}>
                    登录 NGA 账号
                  </button>
                </div>
              ) : topicsError ? (
                <div className="empty-state">
                  <div>加载失败：{topicsError.message}</div>
                  <button type="button" className="btn" onClick={handleRefresh}>
                    重试
                  </button>
                </div>
              ) : topicsLoading && !topicsData ? (
                <div className="empty-state">正在加载发布的主题...</div>
              ) : topicsData && topicsData.topics.length === 0 ? (
                <div className="empty-state">该用户暂无可显示的主题</div>
              ) : (
                <div className="topic-list">
                  {topicsData?.topics.map((topic, idx) => {
                    const hasParent =
                      topic.parentForumName && !topic.subject.includes(topic.parentForumName);
                    return (
                      <div
                        key={`${topic.tid}-${idx}`}
                        className={`topic-card ${idx % 2 === 0 ? 'even' : 'odd'}`}
                        onClick={() => onOpenThread(topic)}
                      >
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
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              {repliesData && !repliesError && (
                <div className="stats-strip">
                  <button
                    type="button"
                    className="stats-clickable"
                    onClick={() => setPageModalOpen(true)}
                    title="点击跳转到指定页"
                  >
                    {repliesData.totalRows > 0
                      ? `共${repliesData.totalRows}条，每页${repliesData.perPage}条，第${repliesData.page}页，共${repliesData.totalPages}页`
                      : `第${repliesData.page}页`}
                  </button>
                </div>
              )}

              {repliesError?.code === 'AUTH_REQUIRED' ? (
                <div className="empty-state">
                  <div style={{ fontSize: 14, color: 'var(--text-primary)' }}>
                    {repliesError.message || '查看用户发表的回复需要登录 NGA 账号'}
                  </div>
                  <button type="button" className="btn primary" onClick={onOpenLogin}>
                    登录 NGA 账号
                  </button>
                </div>
              ) : repliesError ? (
                <div className="empty-state">
                  <div>加载失败：{repliesError.message}</div>
                  <button type="button" className="btn" onClick={handleRefresh}>
                    重试
                  </button>
                </div>
              ) : (repliesLoading && !repliesLoadedOnce) || (!repliesLoadedOnce && !repliesData) ? (
                <div className="empty-state">正在加载发表的回复...</div>
              ) : repliesData && repliesData.items.length === 0 ? (
                <div className="empty-state">该用户暂无可显示的回复</div>
              ) : (
                <div className="topic-list">
                  {repliesData?.items.map((item, idx) => {
                    const hasParent =
                      item.parentForumName && !item.subject.includes(item.parentForumName);
                    const isLocating = locatingPid === item.pid && item.pid > 0;
                    return (
                      <div
                        key={`${item.tid}-${item.pid}-${idx}`}
                        className={`topic-card ${idx % 2 === 0 ? 'even' : 'odd'}`}
                        style={isLocating ? { opacity: 0.7 } : undefined}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('a, button, img')) return;
                          void handleOpenReply(item);
                        }}
                      >
                        <div className="topic-subject-row">
                          <span>
                            {plainDisplayText(item.subject)}
                            {hasParent ? ` 【${plainDisplayText(item.parentForumName ?? '')}】` : ''}
                          </span>
                          {isLocating && <span className="topic-badge">定位中...</span>}
                        </div>

                        {item.content && (
                          <div className="user-reply-content">
                            <BBCodeRenderer
                              content={item.content}
                              showImages={showImages}
                              onImageClick={onImageClick}
                              onNavigateThread={onNavigateThread}
                              onNavigateBoard={onNavigateBoard}
                              onNavigateUser={(targetUid, username) =>
                                onNavigateUser(
                                  targetUid,
                                  username ? { uid: targetUid, username } : { uid: targetUid }
                                )
                              }
                            />
                          </div>
                        )}

                        <div className="topic-meta-grid" style={{ marginTop: 6 }}>
                          <div className="topic-meta-col">
                            <div className="meta-line">
                              <Clock size={12} color="#4e6fb8" />
                              <span>{formatNgaDate(item.postDate)}</span>
                            </div>
                          </div>
                          <div className="topic-meta-col right">
                            <div className="meta-line">
                              <MessageSquare size={12} color="#7c8582" />
                              <span>{item.replies}</span>
                              {item.pid > 0 && (
                                <span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>
                                  PID {item.pid}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <footer className="commandbar">
        <BackButton onBack={onBack} />
        <button type="button" className="cmd-btn" title="刷新" onClick={handleRefresh}>
          <RotateCw size={17} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="第一页"
          disabled={activePage <= 1}
          onClick={() => setActivePage(1)}
        >
          <ArrowLeftToLine size={17} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="上一页"
          disabled={activePage <= 1}
          onClick={() => setActivePage(activePage - 1)}
        >
          <ArrowLeft size={17} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="下一页"
          disabled={nextDisabled}
          onClick={() => setActivePage(activePage + 1)}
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
        <button type="button" className="cmd-btn" title="复制 UID" onClick={handleCopyUid}>
          <Copy size={16} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="在系统浏览器中打开主页"
          onClick={() =>
            void window.nga.openExternal(`${baseUrl}/nuke.php?func=ucp&uid=${encodeURIComponent(uid)}`)
          }
        >
          <Globe size={16} />
        </button>
      </footer>

      <PageJumpModal
        open={pageModalOpen}
        currentPage={activePage}
        totalPages={activeTotalPages}
        onClose={() => setPageModalOpen(false)}
        onConfirm={(p) => setActivePage(p)}
      />
    </>
  );
};
