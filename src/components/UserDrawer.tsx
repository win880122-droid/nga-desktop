import React, { useEffect, useState } from 'react';
import { plainDisplayText } from '@shared/bbcode';
import { Bell, CalendarCheck2, CheckCheck, LogOut, RefreshCw, User, X } from 'lucide-react';
import { AuthState, CheckInStatus, NotificationsResponse, PostUser } from '@shared/types';
import { formatNgaDate } from '@shared/ngaUtils';
import { isNavigableUid } from '@shared/userProfile';

interface UserDrawerProps {
  open: boolean;
  onClose: () => void;
  auth: AuthState;
  notifications: NotificationsResponse;
  onRefreshNotifications: () => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onOpenThread: (tid: number, page?: number, pid?: number, subject?: string) => void;
  onOpenUser: (uid: string, initialUser?: Partial<PostUser>) => void;
  onOpenLogin: () => void;
  onLogout: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}

export const UserDrawer: React.FC<UserDrawerProps> = ({
  open,
  onClose,
  auth,
  notifications,
  onRefreshNotifications,
  onMarkAllRead,
  onOpenThread,
  onOpenUser,
  onOpenLogin,
  onLogout,
  onToast,
}) => {
  const [checkIn, setCheckIn] = useState<CheckInStatus>({ checkedIn: false, continued: 0, sum: 0 });
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!open || !auth.loggedIn) return;
    window.nga
      .getCheckInStatus()
      .then(setCheckIn)
      .catch(() => undefined);
  }, [open, auth.loggedIn]);

  if (!open) return null;

  const handleCheckIn = async () => {
    setChecking(true);
    try {
      const res = await window.nga.doCheckIn();
      setCheckIn(res);
      onToast(res.message || '今日签到成功');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '签到失败', true);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>账号与消息提醒</span>
          <button type="button" className="titlebar-btn" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ flex: 1 }}>
          {!auth.loggedIn ? (
            <div className="empty-state" style={{ padding: '24px 10px' }}>
              <User size={36} />
              <div>当前尚未登录 NGA 账号</div>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  onClose();
                  onOpenLogin();
                }}
              >
                立即登录
              </button>
            </div>
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 10,
                  borderRadius: 6,
                  background: 'var(--bg-row-even)',
                  border: '1px solid var(--border-inner)',
                }}
              >
                <button
                  type="button"
                  className="user-drawer-profile-btn"
                  title="查看我的主页"
                  onClick={() => {
                    if (!isNavigableUid(auth.uid)) return;
                    onClose();
                    onOpenUser(auth.uid, {
                      uid: auth.uid,
                      username: auth.username,
                      avatar: auth.avatar,
                    });
                  }}
                >
                  {auth.avatar ? (
                    <img
                      src={auth.avatar}
                      alt={auth.username || auth.uid}
                      style={{ width: 42, height: 42, borderRadius: 4, objectFit: 'cover' }}
                    />
                  ) : (
                    <div className="post-avatar-placeholder" style={{ width: 42, height: 42 }}>
                      <User size={20} />
                    </div>
                  )}
                  <div>
                    <div style={{ fontWeight: 600 }}>{auth.username || `UID ${auth.uid}`}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>UID: {auth.uid}</div>
                  </div>
                </button>
                <button type="button" className="btn danger" onClick={onLogout} title="退出登录">
                  <LogOut size={14} />
                  <span>退出</span>
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 10,
                  borderRadius: 6,
                  background: 'var(--bg-row-odd)',
                  border: '1px solid var(--border-inner)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>
                    <CalendarCheck2 size={15} />
                    <span>每日签到</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {checkIn.sum > 0
                      ? `连续 ${checkIn.continued} 天 · 累计 ${checkIn.sum} 天`
                      : '签到领取铜币奖励'}
                  </div>
                </div>
                <button
                  type="button"
                  className={`btn ${checkIn.checkedIn ? '' : 'primary'}`}
                  disabled={checking || checkIn.checkedIn}
                  onClick={handleCheckIn}
                >
                  {checkIn.checkedIn ? '已签到' : checking ? '签到中...' : '签到'}
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 4,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                  <Bell size={15} />
                  <span>消息提醒 ({notifications.unreadCount})</span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ height: 26, padding: '0 8px', fontSize: 12 }}
                    onClick={() => void onRefreshNotifications()}
                  >
                    <RefreshCw size={12} />
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ height: 26, padding: '0 8px', fontSize: 12 }}
                    onClick={() => void onMarkAllRead()}
                  >
                    <CheckCheck size={12} />
                    <span>已读</span>
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {notifications.items.length === 0 ? (
                  <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    暂无未读提醒
                  </div>
                ) : (
                  notifications.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="topic-card even"
                      style={{ textAlign: 'left', padding: '8px 10px' }}
                      onClick={() => {
                        onClose();
                        onOpenThread(item.tid, item.page, item.pid || item.targetPid, item.subject);
                      }}
                    >
                      <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 500 }}>
                        {item.fromUsername} · {item.typeLabel}
                      </div>
                      <div
                        style={{
                          fontSize: 13,
                          margin: '3px 0',
                          color: 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {plainDisplayText(item.subject)}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {formatNgaDate(item.timestamp)}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
