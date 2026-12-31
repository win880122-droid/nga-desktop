import React from 'react';
import { plainDisplayText } from '@shared/bbcode';
import { Menu, User } from 'lucide-react';
import ngaLogo from '@/assets/nga-logo.svg';
import { AuthState } from '@shared/types';

interface SubHeaderProps {
  title: string;
  subtitle?: string;
  auth: AuthState;
  unreadCount: number;
  onOpenUser: () => void;
  onOpenMenu: () => void;
}

export const SubHeader: React.FC<SubHeaderProps> = ({
  title: rawTitle,
  subtitle: rawSubtitle,
  auth,
  unreadCount,
  onOpenUser,
  onOpenMenu,
}) => {
  const title = plainDisplayText(rawTitle);
  const subtitle = rawSubtitle && plainDisplayText(rawSubtitle);
  return (
    <div className="subheader">
      <div className="subheader-left">
        <img src={ngaLogo} alt="NGA" className="subheader-logo" />
        <span className="subheader-title" title={title}>
          {title}
        </span>
        {subtitle && (
          <span className="subheader-subtitle" title={subtitle}>
            {subtitle}
          </span>
        )}
      </div>
      <div className="subheader-right">
        <button
          type="button"
          className="user-pill-btn"
          onClick={onOpenUser}
          title={auth.loggedIn ? `已登录: ${auth.username || `UID ${auth.uid}`}` : '点击登录 NGA'}
        >
          <User size={15} />
          {!auth.loggedIn ? (
            <span>登录</span>
          ) : unreadCount > 0 ? (
            <span className="unread-sup">{unreadCount}</span>
          ) : auth.username ? (
            <span style={{ maxWidth: 88, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {auth.username}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          className="menu-square-btn"
          onClick={onOpenMenu}
          title="菜单与设置"
          aria-label="菜单与设置"
        >
          <Menu size={16} />
        </button>
      </div>
    </div>
  );
};
