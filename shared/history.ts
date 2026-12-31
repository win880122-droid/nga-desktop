import { BrowseHistoryInput, BrowseHistoryItem } from './types';

export const MAX_BROWSE_HISTORY = 200;

export interface BrowseHistoryGroup {
  key: 'today' | 'yesterday' | 'week' | 'earlier';
  label: string;
  items: BrowseHistoryItem[];
}

function normalizePositiveInt(raw: unknown): number | undefined {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return undefined;
  return num;
}

function normalizeNonZeroInt(raw: unknown): number | undefined {
  const num = Number(raw);
  if (!Number.isInteger(num) || num === 0) return undefined;
  return num;
}

function normalizeOptionalString(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed ? trimmed : undefined;
}

export function sanitizeBrowseHistory(raw: unknown): BrowseHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const out: BrowseHistoryItem[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const tid = normalizePositiveInt(obj.tid);
    if (!tid || seen.has(tid)) continue;

    const subject = normalizeOptionalString(obj.subject);
    if (!subject) continue;

    const fid = normalizeNonZeroInt(obj.fid);
    const forumName = normalizeOptionalString(obj.forumName);
    const author = normalizeOptionalString(obj.author);
    const authorId = normalizeOptionalString(obj.authorId);
    const lastPage = normalizePositiveInt(obj.lastPage) ?? 1;
    const totalPages = normalizePositiveInt(obj.totalPages);
    const visitedAtRaw = Number(obj.visitedAt);
    const visitedAt = Number.isFinite(visitedAtRaw) && visitedAtRaw > 0 ? Math.trunc(visitedAtRaw) : 0;

    const item: BrowseHistoryItem = {
      tid,
      subject,
      lastPage,
      visitedAt,
    };
    if (fid !== undefined) item.fid = fid;
    if (forumName !== undefined) item.forumName = forumName;
    if (author !== undefined) item.author = author;
    if (authorId !== undefined) item.authorId = authorId;
    if (totalPages !== undefined) item.totalPages = totalPages;

    seen.add(tid);
    out.push(item);

    if (out.length >= MAX_BROWSE_HISTORY) break;
  }

  return out;
}

export function upsertBrowseHistory(
  list: BrowseHistoryItem[],
  input: BrowseHistoryInput,
  nowSec: number = Math.floor(Date.now() / 1000)
): BrowseHistoryItem[] {
  const tid = normalizePositiveInt(input.tid);
  if (!tid) return list;

  const existing = list.find((item) => item.tid === tid);
  const subject = normalizeOptionalString(input.subject) ?? existing?.subject ?? `主题 #${tid}`;
  const fid = normalizeNonZeroInt(input.fid) ?? existing?.fid;
  const forumName = normalizeOptionalString(input.forumName) ?? existing?.forumName;
  const author = normalizeOptionalString(input.author) ?? existing?.author;
  const authorId = normalizeOptionalString(input.authorId) ?? existing?.authorId;
  const lastPage = normalizePositiveInt(input.lastPage) ?? existing?.lastPage ?? 1;
  const totalPages = normalizePositiveInt(input.totalPages) ?? existing?.totalPages;
  const visitedAt = Number.isFinite(nowSec) && nowSec > 0 ? Math.trunc(nowSec) : 0;

  const nextItem: BrowseHistoryItem = {
    tid,
    subject,
    lastPage,
    visitedAt,
  };
  if (fid !== undefined) nextItem.fid = fid;
  if (forumName !== undefined) nextItem.forumName = forumName;
  if (author !== undefined) nextItem.author = author;
  if (authorId !== undefined) nextItem.authorId = authorId;
  if (totalPages !== undefined) nextItem.totalPages = totalPages;

  return [nextItem, ...list.filter((item) => item.tid !== tid)].slice(0, MAX_BROWSE_HISTORY);
}

export function removeBrowseHistoryItem(
  list: BrowseHistoryItem[],
  tid: number
): BrowseHistoryItem[] {
  return list.filter((item) => item.tid !== tid);
}

export function filterBrowseHistory(
  list: BrowseHistoryItem[],
  keyword: string
): BrowseHistoryItem[] {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return list;
  return list.filter((item) => {
    if (item.subject.toLowerCase().includes(kw)) return true;
    if (item.forumName && item.forumName.toLowerCase().includes(kw)) return true;
    if (item.author && item.author.toLowerCase().includes(kw)) return true;
    if (String(item.tid).includes(kw)) return true;
    return false;
  });
}

export function groupBrowseHistoryByDate(
  list: BrowseHistoryItem[],
  nowMs: number = Date.now()
): BrowseHistoryGroup[] {
  const nowDate = new Date(nowMs);
  const startOfToday = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  ).getTime();
  const DAY_MS = 86400000;
  const startOfYesterday = startOfToday - DAY_MS;
  const startOfWeek = startOfToday - 6 * DAY_MS;

  const buckets: BrowseHistoryGroup[] = [
    { key: 'today', label: '今天', items: [] },
    { key: 'yesterday', label: '昨天', items: [] },
    { key: 'week', label: '近 7 天', items: [] },
    { key: 'earlier', label: '更早', items: [] },
  ];

  for (const item of list) {
    const ms = item.visitedAt * 1000;
    if (ms >= startOfToday) {
      buckets[0].items.push(item);
    } else if (ms >= startOfYesterday) {
      buckets[1].items.push(item);
    } else if (ms >= startOfWeek) {
      buckets[2].items.push(item);
    } else {
      buckets[3].items.push(item);
    }
  }

  return buckets.filter((group) => group.items.length > 0);
}
