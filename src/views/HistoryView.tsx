import { BackButton } from '@/components/BackButton';
import React, { useMemo, useState } from 'react';
import { plainDisplayText } from '@shared/bbcode';
import { Clock, History, Search, Trash2, UserSquare2, X } from 'lucide-react';
import { BrowseHistoryItem } from '@shared/types';
import { filterBrowseHistory, groupBrowseHistoryByDate } from '@shared/history';
import { formatNgaDate } from '@shared/ngaUtils';
import { ConfirmModal, SearchModal } from '@/components/Dialogs';

interface HistoryViewProps {
  onBack: () => void;
  items: BrowseHistoryItem[];
  onOpenThread: (item: BrowseHistoryItem) => void;
  onRemoveItem: (tid: number) => void;
  onClearAll: () => void;
  onGoHome: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  onBack,
  items,
  onOpenThread,
  onRemoveItem,
  onClearAll,
  onGoHome,
}) => {
  const [searchKey, setSearchKey] = useState('');
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const filtered = useMemo(
    () => filterBrowseHistory(items, searchKey),
    [items, searchKey]
  );

  const groups = useMemo(
    () => groupBrowseHistoryByDate(filtered),
    [filtered]
  );

  return (
    <>
      <div className="page-body">
        {items.length > 0 && (
          <div className="stats-strip">
            <span>
              {searchKey
                ? `筛选出 ${filtered.length} / ${items.length} 条浏览记录`
                : `共 ${items.length} 条浏览记录`}
            </span>

            <div className="filter-chips">
              {searchKey && (
                <span className="filter-chip">
                  搜索: {searchKey}
                  <button
                    type="button"
                    aria-label="清除搜索"
                    onClick={() => setSearchKey('')}
                  >
                    <X size={12} />
                  </button>
                </span>
              )}
              <button
                type="button"
                className="history-clear-link"
                onClick={() => setConfirmClearOpen(true)}
              >
                <Trash2 size={13} />
                <span>清空历史</span>
              </button>
            </div>
          </div>
        )}

        {items.length === 0 ? (
          <div className="empty-state">
            <History size={36} />
            <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)' }}>
              暂无浏览历史
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              浏览帖子后将自动记录在这里，方便随时回顾
            </div>
            <button type="button" className="btn primary" onClick={onGoHome}>
              回到首页版块
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div>没有找到匹配“{searchKey}”的浏览记录</div>
            <button type="button" className="btn" onClick={() => setSearchKey('')}>
              清除筛选
            </button>
          </div>
        ) : (
          groups.map((group) => (
            <section key={group.key} className="history-group">
              <div className="history-group-header">
                <span className="forum-group-dot" />
                <span>{group.label}</span>
                <span className="history-group-count">{group.items.length}</span>
              </div>

              <div className="topic-list">
                {group.items.map((item, idx) => {
                  const hasForumSuffix =
                    item.forumName && !item.subject.includes(item.forumName);
                  return (
                    <div
                      key={item.tid}
                      className={`topic-card ${idx % 2 === 0 ? 'even' : 'odd'}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpenThread(item)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenThread(item);
                        }
                      }}
                    >
                      <div className="history-card-top">
                        <div className="topic-subject-row" style={{ marginBottom: 0 }}>
                          <span>
                            {plainDisplayText(item.subject)}
                            {hasForumSuffix ? ` 【${plainDisplayText(item.forumName ?? '')}】` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="history-delete-btn"
                          title="删除此条记录"
                          aria-label="删除此条记录"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveItem(item.tid);
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="topic-meta-grid" style={{ marginTop: 6 }}>
                        <div className="topic-meta-col">
                          {item.author && (
                            <div className="meta-line">
                              <UserSquare2 size={12} color="#7c7c9a" />
                              <span>{item.author}</span>
                            </div>
                          )}
                          <div className="meta-line">
                            <span className="history-page-badge">
                              {item.totalPages && item.totalPages > 1
                                ? `上次看到第 ${item.lastPage} / ${item.totalPages} 页`
                                : `第 ${item.lastPage} 页`}
                            </span>
                            {item.forumName ? <span>{plainDisplayText(item.forumName)}</span> : null}
                          </div>
                        </div>

                        <div className="topic-meta-col right">
                          <div className="meta-line">
                            <Clock size={12} color="#4e6fb8" />
                            <span>{formatNgaDate(item.visitedAt)}</span>
                          </div>
                          <div className="meta-line" style={{ color: 'var(--text-muted)' }}>
                            <span>TID {item.tid}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>

      <footer className="commandbar">
        <BackButton onBack={onBack} />
        <button
          type="button"
          className={`cmd-btn ${searchKey ? 'active' : ''}`}
          title="搜索浏览历史"
          onClick={() => setSearchModalOpen(true)}
        >
          <Search size={16} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="清除筛选"
          disabled={!searchKey}
          onClick={() => setSearchKey('')}
        >
          <X size={17} />
        </button>
        <button
          type="button"
          className="cmd-btn"
          title="清空浏览历史"
          disabled={items.length === 0}
          onClick={() => setConfirmClearOpen(true)}
        >
          <Trash2 size={16} />
        </button>
      </footer>

      <SearchModal
        open={searchModalOpen}
        title="搜索浏览历史"
        placeholder="输入标题、版块名、作者或 TID..."
        initialValue={searchKey}
        onClose={() => setSearchModalOpen(false)}
        onConfirm={(kw) => setSearchKey(kw)}
      />

      <ConfirmModal
        open={confirmClearOpen}
        title="清空浏览历史"
        message={`确认清空全部 ${items.length} 条浏览记录吗？此操作不可恢复。`}
        confirmLabel="确认清空"
        danger
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={onClearAll}
      />
    </>
  );
};
