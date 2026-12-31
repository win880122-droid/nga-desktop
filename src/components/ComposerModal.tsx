import React, { useEffect, useRef, useState } from 'react';
import { plainDisplayText } from '@shared/bbcode';
import { Bold, ChevronDown, EyeOff, Image, Link2, Quote, Smile, Strikethrough, X } from 'lucide-react';
import { EMOTICON_GROUPS } from '@shared/emoticons';
import { parseIpcError } from '@/utils/error';
import { SubmitPostParams } from '@shared/types';

export interface ComposerContext {
  action: 'new' | 'reply' | 'quote' | 'modify';
  title: string;
  fid?: number;
  stid?: number;
  tid?: number;
  pid?: number;
  initialSubject?: string;
  initialContent?: string;
  comment?: boolean;
}

interface ComposerModalProps {
  context: ComposerContext | null;
  onClose: () => void;
  onSuccess: () => void;
  onAuthRequired: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}

export const ComposerModal: React.FC<ComposerModalProps> = ({
  context,
  onClose,
  onSuccess,
  onAuthRequired,
  onToast,
}) => {
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [emojiTab, setEmojiTab] = useState(EMOTICON_GROUPS[0].id);
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const drafts = useRef(new Map<string, { subject: string; content: string; anonymous: boolean }>());
  const draftKey = context && JSON.stringify([
    context.action, context.fid, context.stid, context.tid, context.pid, context.comment,
  ]);

  useEffect(() => {
    if (!context || !draftKey) return;
    const draft = drafts.current.get(draftKey);
    setSubject(draft?.subject ?? context.initialSubject ?? '');
    setContent(draft?.content ?? context.initialContent ?? '');
    setAnonymous(draft?.anonymous ?? false);
    setShowEmoji(false);
  }, [context, draftKey]);

  if (!context || !draftKey) return null;

  const closeEditor = () => {
    if (submitting) return;
    if (content !== (context.initialContent ?? '') || subject !== (context.initialSubject ?? '')) {
      drafts.current.set(draftKey, { subject, content, anonymous });
    } else {
      drafts.current.delete(draftKey);
    }
    onClose();
  };

  const insertSnippet = (before: string, after = '') => {
    if (submitting) return;
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => `${prev}${before}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end);
    const next = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + before.length + selected.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!content.trim()) {
      onToast('请输入正文内容', true);
      return;
    }
    if (context.action === 'new' && !subject.trim()) {
      onToast('发新帖请填写标题', true);
      return;
    }

    setSubmitting(true);
    try {
      const payload: SubmitPostParams = {
        action: context.action,
        fid: context.fid,
        stid: context.stid,
        tid: context.tid,
        pid: context.pid,
        subject: subject.trim() || undefined,
        content,
        comment: context.comment,
        anonymous,
      };
      const res = await window.nga.submitPost(payload);
      if (!res.ok) throw new Error(res.message || '未确认发布结果');
      drafts.current.delete(draftKey);
      onToast(res.message || '发布成功');
      onClose();
      onSuccess();
    } catch (err) {
      const { code, message: msg } = parseIpcError(err);
      if (code === 'AUTH_REQUIRED' || msg.includes('登录')) {
        onAuthRequired();
      } else {
        onToast(msg, true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeGroup = EMOTICON_GROUPS.find((g) => g.id === emojiTab) || EMOTICON_GROUPS[0];

  return (
    <div className="modal-backdrop" onClick={closeEditor}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{plainDisplayText(context.title)}</span>
          <button type="button" className="titlebar-btn" onClick={closeEditor} aria-label="关闭">
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {(context.action === 'new' || context.action === 'modify') && (
              <input
                className="input"
                placeholder="标题"
                disabled={submitting}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              <button type="button" className="btn" style={{ height: 28, padding: '0 8px' }} title="加粗" onClick={() => insertSnippet('[b]', '[/b]')}>
                <Bold size={14} />
              </button>
              <button type="button" className="btn" style={{ height: 28, padding: '0 8px' }} title="删除线" onClick={() => insertSnippet('[del]', '[/del]')}>
                <Strikethrough size={14} />
              </button>
              <button type="button" className="btn" style={{ height: 28, padding: '0 8px' }} title="折叠" onClick={() => insertSnippet('[collapse=点击展开]', '[/collapse]')}>
                <ChevronDown size={14} />
                <span style={{ fontSize: 12 }}>折叠</span>
              </button>
              <button type="button" className="btn" style={{ height: 28, padding: '0 8px' }} title="引用" onClick={() => insertSnippet('[quote]', '[/quote]')}>
                <Quote size={14} />
              </button>
              <button type="button" className="btn" style={{ height: 28, padding: '0 8px' }} title="链接" onClick={() => insertSnippet('[url=https://]', '[/url]')}>
                <Link2 size={14} />
              </button>
              <button type="button" className="btn" style={{ height: 28, padding: '0 8px' }} title="图片" onClick={() => insertSnippet('[img]', '[/img]')}>
                <Image size={14} />
              </button>
              <button
                type="button"
                className={`btn ${showEmoji ? 'primary' : ''}`}
                style={{ height: 28, padding: '0 10px' }}
                onClick={() => setShowEmoji((v) => !v)}
              >
                <Smile size={14} />
                <span style={{ fontSize: 12 }}>表情</span>
              </button>
            </div>

            {showEmoji && (
              <div
                style={{
                  border: '1px solid var(--border-card)',
                  borderRadius: 6,
                  background: 'var(--bg-row-even)',
                  padding: 8,
                }}
              >
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  {EMOTICON_GROUPS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      className={`btn ${emojiTab === g.id ? 'primary' : ''}`}
                      style={{ height: 24, padding: '0 8px', fontSize: 12 }}
                      onClick={() => setEmojiTab(g.id)}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(46px, 1fr))',
                    gap: 6,
                    maxHeight: 170,
                    overflowY: 'auto',
                  }}
                >
                  {activeGroup.items.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      title={item.code}
                      style={{
                        border: '1px solid transparent',
                        borderRadius: 4,
                        background: 'transparent',
                        padding: 4,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      onClick={() => insertSnippet(item.code)}
                    >
                      <img src={item.url} alt={item.name} style={{ maxWidth: 38, maxHeight: 38 }} loading="lazy" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <textarea
              disabled={submitting}
              ref={textareaRef}
              className="textarea"
              rows={8}
              placeholder={context.comment ? '请输入贴条内容...' : '请输入正文内容（支持 BBCode 与 NGA 表情）...'}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              <input type="checkbox" disabled={submitting} checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
              <EyeOff size={13} />
              <span>匿名发布（需版块支持且扣除铜币）</span>
            </label>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" disabled={submitting} onClick={closeEditor}>
              暂存并关闭
            </button>
            <button type="submit" className="btn primary" disabled={submitting}>
              {submitting ? '提交中...' : '发送'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
