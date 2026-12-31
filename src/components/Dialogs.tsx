import React, { useEffect, useState } from 'react';
import { plainDisplayText } from '@shared/bbcode';
import { X } from 'lucide-react';
import { ForumItem } from '@shared/types';
import { ForumIcon } from './ForumIcon';

export const PageJumpModal: React.FC<{
  open: boolean;
  currentPage: number;
  totalPages: number;
  onClose: () => void;
  onConfirm: (page: number) => void;
}> = ({ open, currentPage, totalPages, onClose, onConfirm }) => {
  const [val, setVal] = useState(String(currentPage));

  useEffect(() => {
    if (open) setVal(String(currentPage));
  }, [open, currentPage]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 340 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>跳转到指定页</span>
          <button type="button" className="titlebar-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const n = Math.max(1, Math.min(totalPages || 999999, Number(val) || 1));
            onConfirm(n);
            onClose();
          }}
        >
          <div className="modal-body">
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              当前第 {currentPage} 页 / 共 {totalPages} 页
            </div>
            <input
              className="input"
              type="number"
              min={1}
              max={totalPages || 999999}
              autoFocus
              value={val}
              onChange={(e) => setVal(e.target.value)}
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn primary">
              跳转
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const SearchModal: React.FC<{
  open: boolean;
  title: string;
  placeholder: string;
  initialValue?: string;
  onClose: () => void;
  onConfirm: (keyword: string) => void;
}> = ({ open, title, placeholder, initialValue = '', onClose, onConfirm }) => {
  const [val, setVal] = useState(initialValue);

  useEffect(() => {
    if (open) setVal(initialValue);
  }, [open, initialValue]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 400 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{title}</span>
          <button type="button" className="titlebar-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm(val.trim());
            onClose();
          }}
        >
          <div className="modal-body">
            <input
              className="input"
              autoFocus
              placeholder={placeholder}
              value={val}
              onChange={(e) => setVal(e.target.value)}
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn primary">
              搜索
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const FidJumpModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onGoBoard: (fid: number) => void;
  onGoThread: (tid: number) => void;
}> = ({ open, onClose, onGoBoard, onGoThread }) => {
  const [kind, setKind] = useState<'fid' | 'tid'>('fid');
  const [val, setVal] = useState('');

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>直达版块或帖子</span>
          <button type="button" className="titlebar-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(val.trim());
            if (!Number.isFinite(n) || n === 0) return;
            onClose();
            if (kind === 'fid') onGoBoard(n);
            else onGoThread(n);
          }}
        >
          <div className="modal-body">
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className={`btn ${kind === 'fid' ? 'primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setKind('fid')}
              >
                版块 FID
              </button>
              <button
                type="button"
                className={`btn ${kind === 'tid' ? 'primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setKind('tid')}
              >
                帖子 TID
              </button>
            </div>
            <input
              className="input"
              autoFocus
              placeholder={kind === 'fid' ? '例如: -7 或 650' : '例如: 41651147'}
              value={val}
              onChange={(e) => setVal(e.target.value)}
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn primary">
              前往
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const SubForumsDrawer: React.FC<{
  open: boolean;
  subForums: ForumItem[];
  onClose: () => void;
  onSelectForum: (forum: ForumItem) => void;
}> = ({ open, subForums, onClose, onSelectForum }) => {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>子版块 ({subForums.length})</span>
          <button type="button" className="titlebar-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">
          {subForums.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 24 }}>当前版块没有子版块</div>
          ) : (
            subForums.map((sf) => (
              <button
                key={sf.id}
                type="button"
                className="topic-card even"
                style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left' }}
                onClick={() => {
                  onClose();
                  onSelectForum(sf);
                }}
              >
                <div style={{ transform: 'scale(0.6)', margin: -12 }}>
                  <ForumIcon fid={sf.fid} stid={sf.stid} iconUrl={sf.iconUrl} name={plainDisplayText(sf.name)} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 500 }}>{plainDisplayText(sf.name)}</div>
                  {sf.info && (
                    <div
                      style={{
                        fontSize: 12,
                        color: 'var(--text-secondary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {plainDisplayText(sf.info)}
                    </div>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}> = ({ open, title, message, confirmLabel = '确认', danger = false, onClose, onConfirm }) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{title}</span>
          <button type="button" className="titlebar-btn" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">
          <div style={{ fontSize: 13.5, color: 'var(--text-primary)', lineHeight: 1.6 }}>{message}</div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'danger' : 'primary'}`}
            onClick={() => {
              onClose();
              onConfirm();
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
