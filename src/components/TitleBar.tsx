import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface TitleBarProps {
  isMac: boolean;
  canGoBack: boolean;
  onBack: () => void;
  title?: string;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  isMac,
  canGoBack,
  onBack,
  title = 'NGA玩家社区',
}) => {
  return (
    <header className={`titlebar ${isMac ? 'is-mac' : ''}`}>
      {canGoBack && (
        <button
          type="button"
          className="titlebar-btn"
          title="返回 (Cmd/Ctrl+[)"
          aria-label="返回"
          onClick={onBack}
        >
          <ArrowLeft size={16} />
        </button>
      )}
      <span className="titlebar-title">{title}</span>
    </header>
  );
};
