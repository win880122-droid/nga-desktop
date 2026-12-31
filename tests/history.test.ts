import { describe, expect, it } from 'vitest';
import {
  MAX_BROWSE_HISTORY,
  filterBrowseHistory,
  groupBrowseHistoryByDate,
  removeBrowseHistoryItem,
  sanitizeBrowseHistory,
  upsertBrowseHistory,
} from '../shared/history';
import { BrowseHistoryItem } from '../shared/types';

describe('upsertBrowseHistory', () => {
  it('inserts new items at the front and preserves negative fid', () => {
    const result = upsertBrowseHistory(
      [],
      {
        tid: 1001,
        fid: -7,
        subject: '网事杂谈测试帖',
        forumName: '网事杂谈',
        author: '测试用户',
        authorId: '12345',
        lastPage: 2,
        totalPages: 5,
      },
      1700000000
    );

    expect(result).toEqual([
      {
        tid: 1001,
        fid: -7,
        subject: '网事杂谈测试帖',
        forumName: '网事杂谈',
        author: '测试用户',
        authorId: '12345',
        lastPage: 2,
        totalPages: 5,
        visitedAt: 1700000000,
      },
    ]);
  });

  it('deduplicates revisited tid, moves it to front, and keeps existing optional fields on partial update', () => {
    const initial: BrowseHistoryItem[] = [
      {
        tid: 2002,
        fid: 650,
        subject: '第二个帖子',
        forumName: '原神',
        author: '作者B',
        lastPage: 1,
        visitedAt: 1700000200,
      },
      {
        tid: 1001,
        fid: -7955747,
        subject: '第一个帖子',
        forumName: '生活万象',
        author: '作者A',
        authorId: '999',
        lastPage: 3,
        totalPages: 10,
        visitedAt: 1700000100,
      },
    ];

    const updated = upsertBrowseHistory(
      initial,
      {
        tid: 1001,
        subject: '   ',
        forumName: '',
        author: undefined,
        lastPage: undefined,
        totalPages: undefined,
      },
      1700000300
    );

    expect(updated).toHaveLength(2);
    expect(updated[0]).toEqual({
      tid: 1001,
      fid: -7955747,
      subject: '第一个帖子',
      forumName: '生活万象',
      author: '作者A',
      authorId: '999',
      lastPage: 3,
      totalPages: 10,
      visitedAt: 1700000300,
    });
    expect(updated[1].tid).toBe(2002);
  });

  it('ignores non-positive tid and returns original list reference', () => {
    const list: BrowseHistoryItem[] = [
      { tid: 1, subject: 'valid', lastPage: 1, visitedAt: 1700000000 },
    ];
    expect(upsertBrowseHistory(list, { tid: 0, subject: 'bad' })).toBe(list);
    expect(upsertBrowseHistory(list, { tid: -5, subject: 'bad' })).toBe(list);
    expect(upsertBrowseHistory(list, { tid: 1.5, subject: 'bad' })).toBe(list);
  });

  it('caps history length at MAX_BROWSE_HISTORY', () => {
    let list: BrowseHistoryItem[] = [];
    for (let i = 1; i <= MAX_BROWSE_HISTORY + 15; i++) {
      list = upsertBrowseHistory(list, { tid: i, subject: `帖子 ${i}` }, 1700000000 + i);
    }
    expect(list).toHaveLength(MAX_BROWSE_HISTORY);
    expect(list[0].tid).toBe(MAX_BROWSE_HISTORY + 15);
    expect(list[list.length - 1].tid).toBe(16);
  });
});

describe('sanitizeBrowseHistory', () => {
  it('filters malformed entries, deduplicates, preserves negative fid, and normalizes lastPage', () => {
    const dirty = [
      null,
      { tid: 0, subject: 'bad tid' },
      { tid: -10, subject: 'negative tid' },
      { tid: 100, subject: '   ' },
      { tid: 101, fid: -7, subject: ' 有效帖子 ', lastPage: -2, totalPages: 0, visitedAt: 1700000010.9 },
      { tid: 101, subject: '重复帖子', lastPage: 5, visitedAt: 1700000099 },
      { tid: 102, fid: 0, subject: '零fid省略', forumName: ' 鸣潮 ', lastPage: 'abc', totalPages: 8, visitedAt: 'bad' },
    ];

    const clean = sanitizeBrowseHistory(dirty);
    expect(clean).toEqual([
      {
        tid: 101,
        fid: -7,
        subject: '有效帖子',
        lastPage: 1,
        visitedAt: 1700000010,
      },
      {
        tid: 102,
        subject: '零fid省略',
        forumName: '鸣潮',
        lastPage: 1,
        totalPages: 8,
        visitedAt: 0,
      },
    ]);
    expect(sanitizeBrowseHistory('not-an-array')).toEqual([]);
  });
});

describe('removeBrowseHistoryItem', () => {
  it('removes the target tid without mutating the input array', () => {
    const list: BrowseHistoryItem[] = [
      { tid: 1, subject: 'a', lastPage: 1, visitedAt: 100 },
      { tid: 2, subject: 'b', lastPage: 1, visitedAt: 200 },
    ];
    const next = removeBrowseHistoryItem(list, 1);
    expect(next).toEqual([{ tid: 2, subject: 'b', lastPage: 1, visitedAt: 200 }]);
    expect(list).toHaveLength(2);
  });
});

describe('filterBrowseHistory', () => {
  const sample: BrowseHistoryItem[] = [
    { tid: 41651147, subject: 'TypeScript 心得', forumName: '消费电子 IT新闻', author: 'Alice', lastPage: 1, visitedAt: 100 },
    { tid: 50000001, subject: '周末露营指南', forumName: '生活万象', author: 'Bob', lastPage: 2, visitedAt: 200 },
  ];

  it('matches subject, forumName, author, and tid case-insensitively', () => {
    expect(filterBrowseHistory(sample, '')).toBe(sample);
    expect(filterBrowseHistory(sample, 'typescript').map((x) => x.tid)).toEqual([41651147]);
    expect(filterBrowseHistory(sample, '生活万象').map((x) => x.tid)).toEqual([50000001]);
    expect(filterBrowseHistory(sample, 'ALICE').map((x) => x.tid)).toEqual([41651147]);
    expect(filterBrowseHistory(sample, '500000').map((x) => x.tid)).toEqual([50000001]);
    expect(filterBrowseHistory(sample, '不存在')).toEqual([]);
  });
});

describe('groupBrowseHistoryByDate', () => {
  it('buckets items into today, yesterday, week, earlier and omits empty groups', () => {
    const now = new Date(2026, 11, 30, 15, 0, 0).getTime(); // 2026-12-30 15:00 local
    const toSec = (y: number, m: number, d: number, h: number) =>
      Math.floor(new Date(y, m, d, h, 0, 0).getTime() / 1000);

    const items: BrowseHistoryItem[] = [
      { tid: 1, subject: '今天浏览', lastPage: 1, visitedAt: toSec(2026, 11, 30, 8) },
      { tid: 2, subject: '昨天浏览', lastPage: 1, visitedAt: toSec(2026, 11, 29, 23) },
      { tid: 3, subject: '五天前', lastPage: 1, visitedAt: toSec(2026, 11, 25, 10) },
      { tid: 4, subject: '十天前', lastPage: 1, visitedAt: toSec(2026, 11, 20, 10) },
    ];

    const grouped = groupBrowseHistoryByDate(items, now);
    expect(grouped.map((g) => [g.key, g.label, g.items.map((i) => i.tid)])).toEqual([
      ['today', '今天', [1]],
      ['yesterday', '昨天', [2]],
      ['week', '近 7 天', [3]],
      ['earlier', '更早', [4]],
    ]);

    const onlyTodayAndEarlier = groupBrowseHistoryByDate([items[0], items[3]], now);
    expect(onlyTodayAndEarlier.map((g) => g.key)).toEqual(['today', 'earlier']);
  });
});
