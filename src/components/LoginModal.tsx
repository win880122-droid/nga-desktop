import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Globe, KeyRound, X } from 'lucide-react';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onOpenOfficialWindow: () => Promise<void>;
  onManualLogin: (uid: string, cid: string) => Promise<void>;
}

function parseCookieInput(raw: string): { uid: string; cid: string } | null {
  const uidMatch = raw.match(/ngaPassportUid\s*=\s*([^;\s]+)/i);
  const cidMatch = raw.match(/ngaPassportCid\s*=\s*([^;\s]+)/i);
  if (uidMatch?.[1] && cidMatch?.[1]) {
    try {
      return {
        uid: decodeURIComponent(uidMatch[1]),
        cid: decodeURIComponent(cidMatch[1]),
      };
    } catch {
      return null;
    }
  }
  return null;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  open,
  onClose,
  onOpenOfficialWindow,
  onManualLogin,
}) => {
  const [showManual, setShowManual] = useState(false);
  const [cookieStr, setCookieStr] = useState('');
  const [uid, setUid] = useState('');
  const [cid, setCid] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleOfficial = async () => {
    setError('');
    await onOpenOfficialWindow();
  };

  const handleCookiePaste = (value: string) => {
    setCookieStr(value);
    const parsed = parseCookieInput(value);
    setUid(parsed?.uid ?? '');
    setCid(parsed?.cid ?? '');
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = uid.trim();
    const c = cid.trim();
    if (!u || !c) {
      setError('请填写完整的 ngaPassportUid 和 ngaPassportCid');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onManualLogin(u, c);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '导入失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>登录 NGA 玩家社区</span>
          <button type="button" className="titlebar-btn" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>
            NGA 论坛对大多数板块与帖子要求登录后访问。点击下方按钮将打开官方登录页面，登录成功后会自动同步凭证并关闭窗口。
          </p>
          <button type="button" className="btn primary" style={{ height: 38 }} onClick={handleOfficial}>
            <Globe size={16} />
            <span>打开 NGA 官方登录窗口（推荐）</span>
          </button>

          <div style={{ borderTop: '1px solid var(--border-inner)', paddingTop: 10 }}>
            <button
              type="button"
              className="bb-collapse-toggle"
              style={{ borderRadius: 4 }}
              onClick={() => setShowManual((v) => !v)}
            >
              {showManual ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              <KeyRound size={14} />
              <span>手动导入 Cookie / UID & CID（备用）</span>
            </button>

            {showManual && (
              <form
                onSubmit={handleManualSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}
              >
                <textarea
                  className="textarea"
                  rows={2}
                  placeholder="可直接粘贴完整 Cookie（自动识别 ngaPassportUid 与 ngaPassportCid）"
                  value={cookieStr}
                  onChange={(e) => handleCookiePaste(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="ngaPassportUid（数字 UID）"
                  value={uid}
                  onChange={(e) => setUid(e.target.value)}
                />
                <input
                  className="input"
                  type="password"
                  placeholder="ngaPassportCid（认证密钥）"
                  value={cid}
                  onChange={(e) => setCid(e.target.value)}
                />
                {error && <div style={{ color: 'var(--badge-red)', fontSize: 12.5 }}>{error}</div>}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn" disabled={submitting}>
                    {submitting ? '保存中...' : '确认导入'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
