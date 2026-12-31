import { version } from '../../package.json';
import React from 'react';
import { Bell, Bookmark, CalendarCheck2, History, Home, Monitor, Moon, Sun, X } from 'lucide-react';
import { AppSettings, ThemeMode } from '@shared/types';

interface MenuDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  historyCount: number;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onGoHome: () => void;
  onOpenFavorTopics: () => void;
  onOpenHistory: () => void;
  onOpenUserDrawer: () => void;
  onJumpFid: () => void;
}

const THEME_OPTIONS: Array<{ id: ThemeMode; label: string; icon: React.ReactNode }> = [
  { id: 'sage', label: '护眼青灰', icon: <Monitor size={14} /> },
  { id: 'dark', label: '夜间深色', icon: <Moon size={14} /> },
  { id: 'cream', label: '经典米黄', icon: <Sun size={14} /> },
];

export const MenuDrawer: React.FC<MenuDrawerProps> = ({
  open,
  onClose,
  settings,
  historyCount,
  onUpdateSettings,
  onGoHome,
  onOpenFavorTopics,
  onOpenHistory,
  onOpenUserDrawer,
  onJumpFid,
}) => {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>菜单与设置</span>
          <button type="button" className="titlebar-btn" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ flex: 1 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>快捷导航</div>
            <button
              type="button"
              className="btn"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => {
                onClose();
                onGoHome();
              }}
            >
              <Home size={15} />
              <span>回到首页版块</span>
            </button>
            <button
              type="button"
              className="btn"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => {
                onClose();
                onOpenFavorTopics();
              }}
            >
              <Bookmark size={15} />
              <span>我的收藏主题</span>
            </button>
            <button
              type="button"
              className="btn"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => {
                onClose();
                onOpenHistory();
              }}
            >
              <History size={15} />
              <span>浏览历史</span>
              {historyCount > 0 && <span className="menu-nav-count">{historyCount}</span>}
            </button>
            <button
              type="button"
              className="btn"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => {
                onClose();
                onOpenUserDrawer();
              }}
            >
              <CalendarCheck2 size={15} />
              <span>每日签到 &amp; 消息提醒</span>
            </button>
            <button
              type="button"
              className="btn"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => {
                onClose();
                onJumpFid();
              }}
            >
              <Bell size={15} />
              <span>直达指定版块 (FID / TID)</span>
            </button>
          </div>

          <div style={{ borderTop: '1px solid var(--border-inner)', paddingTop: 12 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 8 }}>
              界面主题
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {THEME_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`btn ${settings.theme === t.id ? 'primary' : ''}`}
                  style={{ padding: '0 6px', fontSize: 12.5 }}
                  onClick={() => void onUpdateSettings({ theme: t.id })}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--border-inner)', paddingTop: 12 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12.5,
                marginBottom: 6,
              }}
            >
              <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>正文字号</span>
              <span>{settings.fontSize} px</span>
            </div>
            <input
              type="range"
              min={12}
              max={22}
              value={settings.fontSize}
              style={{ width: '100%' }}
              onChange={(e) => void onUpdateSettings({ fontSize: Number(e.target.value) })}
            />
          </div>

          <div style={{ borderTop: '1px solid var(--border-inner)', paddingTop: 12 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 6 }}>
              NGA 站点域名
            </div>
            <select
              className="select"
              value={settings.baseUrl}
              onChange={(e) => void onUpdateSettings({ baseUrl: e.target.value })}
            >
              <option value="https://bbs.nga.cn">bbs.nga.cn（主站）</option>
              <option value="https://ngabbs.com">ngabbs.com（备用镜像）</option>
            </select>
          </div>

          <div
            style={{
              borderTop: '1px solid var(--border-inner)',
              paddingTop: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
              <span>启动时自动签到</span>
              <input
                type="checkbox"
                checked={settings.autoCheckIn}
                onChange={(e) => void onUpdateSettings({ autoCheckIn: e.target.checked })}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
              <span>显示帖子内图片</span>
              <input
                type="checkbox"
                checked={settings.showImages}
                onChange={(e) => void onUpdateSettings({ showImages: e.target.checked })}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
              <span>显示用户签名</span>
              <input
                type="checkbox"
                checked={settings.showSignatures}
                onChange={(e) => void onUpdateSettings({ showSignatures: e.target.checked })}
              />
            </label>
          </div>

          <div
            style={{
              marginTop: 'auto',
              paddingTop: 12,
              borderTop: '1px solid var(--border-inner)',
              fontSize: 12,
              color: 'var(--text-muted)',
            }}
          >
            NGA玩家社区 · 跨平台清爽客户端 v{version}
          </div>
        </div>
      </aside>
    </div>
  );
};
