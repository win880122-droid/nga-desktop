import {
  PostUser,
  UserMedal,
  UserProfile,
  UserReplyItem,
  UserReplyListResponse,
} from './types';
import {
  decodeAnonymousName,
  decodeHtmlEntities,
  normalizeNgaImageUrl,
  parseNgaAvatar,
  parseNgaTimestamp,
} from './ngaUtils';

function extractOrderedObjects(collection: unknown): Record<string, unknown>[] {
  if (!collection) return [];
  if (Array.isArray(collection)) {
    return collection.filter(
      (item): item is Record<string, unknown> => Boolean(item && typeof item === 'object')
    );
  }
  if (typeof collection === 'object') {
    const obj = collection as Record<string, unknown>;
    const numericKeys = Object.keys(obj)
      .filter((k) => /^-?\d+$/.test(k))
      .sort((a, b) => Number(a) - Number(b));
    return numericKeys
      .map((k) => obj[k])
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
  }
  return [];
}

function normalizeNonEmptyString(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const decoded = decodeHtmlEntities(String(raw)).trim();
  return decoded ? decoded : undefined;
}

function hasMuteBuff(buffsRaw: unknown): boolean {
  const entries = extractOrderedObjects(buffsRaw);
  return entries.some((entry) => String(entry['1'] ?? entry.type ?? '') === '105');
}

function parseBuffDescriptions(buffsRaw: unknown): string[] | undefined {
  const entries = extractOrderedObjects(buffsRaw);
  const descs = entries
    .map((entry) => normalizeNonEmptyString(entry['9']))
    .filter((d): d is string => Boolean(d));
  return descs.length > 0 ? descs : undefined;
}

function parseMedals(rawMedal: unknown): UserMedal[] {
  if (Array.isArray(rawMedal)) {
    const out: UserMedal[] = [];
    for (const item of rawMedal) {
      if (!item || typeof item !== 'object') continue;
      const m = item as Record<string, unknown>;
      const iconUrl = normalizeNgaImageUrl(String(m.icon ?? ''));
      const rawId = Number(m.id ?? 0);
      const id = Number.isInteger(rawId) && rawId > 0 ? rawId : undefined;
      const name = normalizeNonEmptyString(m.name);
      if (!name && !iconUrl) continue;
      const description = normalizeNonEmptyString(m.dscp);
      const medal: UserMedal = {
        name: name || `勋章 #${id ?? ''}`,
        iconUrl,
      };
      if (id !== undefined) medal.id = id;
      if (description) medal.description = description;
      out.push(medal);
    }
    return out;
  }

  if (typeof rawMedal === 'string' && rawMedal.trim()) {
    const out: UserMedal[] = [];
    for (const part of rawMedal.split(',')) {
      const id = Number(part.trim());
      if (!Number.isInteger(id) || id <= 0) continue;
      out.push({
        id,
        name: `勋章 #${id}`,
        iconUrl: `https://img4.nga.cn/ngabbs/medal/${id}.gif`,
      });
    }
    return out;
  }

  return [];
}

function parseOptionalNonNegInt(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.floor(n);
}

export function isNavigableUid(uid?: string | number | null, isAnonymous?: boolean): boolean {
  if (isAnonymous) return false;
  const trimmed = String(uid ?? '').trim();
  if (!/^\d+$/.test(trimmed)) return false;
  return Number(trimmed) > 0;
}

export function isFallbackUidUsername(username: string, uid: string): boolean {
  const trimmed = username.trim();
  if (!trimmed) return true;
  const cleanUid = uid.trim();
  if (!cleanUid) return false;
  if (trimmed === cleanUid) return true;
  return new RegExp(`^UID:?${cleanUid}$`, 'i').test(trimmed);
}

export function createInitialUserProfile(uid: string, seed?: Partial<PostUser>): UserProfile {
  const cleanUid = uid.trim();
  return {
    uid: cleanUid,
    username: seed?.username?.trim() || `UID${cleanUid}`,
    avatar: seed?.avatar || '',
    groupName: seed?.groupName || '用户',
    regDate: seed?.regDate || 0,
    postNum: seed?.postNum || 0,
    money: seed?.money || 0,
    rvrc: seed?.rvrc || 0,
    signature: seed?.signature,
    medals: [],
  };
}

export function mergeUserProfile(remote: UserProfile, fallback?: Partial<PostUser>): UserProfile {
  if (!fallback) return remote;

  const fallbackName = fallback.username?.trim() || '';
  const useFallbackName =
    isFallbackUidUsername(remote.username, remote.uid) &&
    Boolean(fallbackName) &&
    !fallback.isAnonymous &&
    !isFallbackUidUsername(fallbackName, remote.uid);

  const groupName =
    remote.groupName && remote.groupName !== '用户'
      ? remote.groupName
      : fallback.groupName || remote.groupName || '用户';

  return {
    ...remote,
    username: useFallbackName ? fallbackName : remote.username,
    avatar: remote.avatar || fallback.avatar || '',
    groupName,
    regDate: remote.regDate > 0 ? remote.regDate : fallback.regDate || 0,
    postNum: remote.postNum > 0 ? remote.postNum : fallback.postNum || 0,
    money: remote.money > 0 ? remote.money : fallback.money || 0,
    rvrc: remote.rvrc !== 0 ? remote.rvrc : fallback.rvrc || 0,
    signature: remote.signature || fallback.signature || undefined,
  };
}

export function parseUserProfilePayload(
  raw: Record<string, unknown>,
  fallbackUid: string,
  source: 'app_api' | 'ucp'
): UserProfile {
  const uid = String(raw.uid ?? fallbackUid).trim();
  const nickname = normalizeNonEmptyString(raw.nickname);
  const rawUsername = String(raw.username ?? '').trim();
  const username =
    nickname || decodeAnonymousName(decodeHtmlEntities(rawUsername || `UID${uid}`));

  const groupName = normalizeNonEmptyString(raw.group ?? raw.member) || '用户';
  const title =
    normalizeNonEmptyString(raw.conferred_title) || normalizeNonEmptyString(raw.title);
  const rawHonor = normalizeNonEmptyString(raw.honor);
  const honor = rawHonor && rawHonor !== title ? rawHonor : undefined;

  const regDate = parseNgaTimestamp(raw.regdate);
  const lastVisit = parseNgaTimestamp(raw.lastvisit || raw.thisvisit) || undefined;
  const lastPost = parseNgaTimestamp(raw.lastpost) || undefined;
  const postNum = Math.max(0, Number(raw.posts ?? raw.postnum ?? 0) || 0);
  const money = Math.max(0, Number(raw.money ?? 0) || 0);

  let rvrc = 0;
  const fameNum = Number(raw.fame);
  if (raw.fame !== undefined && Number.isFinite(fameNum) && fameNum !== 0) {
    rvrc = Math.trunc(fameNum);
  } else if (source === 'app_api') {
    rvrc = Math.round((Number(raw.rvrc) || 0) * 10);
  } else {
    rvrc = Math.trunc(Number(raw.rvrc) || 0);
  }

  const ipLocation = normalizeNonEmptyString(raw.ipLoc);
  const rawSig = raw.signature ?? raw.sign;
  const signature =
    typeof rawSig === 'string' && rawSig.trim() ? rawSig.trim() : undefined;

  const isMuted = Boolean(
    Number(raw.muteTime) > 0 || raw.mute === true || raw.mute === 1 || hasMuteBuff(raw.buffs)
  );

  const medals = parseMedals(raw.medal);
  const followByNum = parseOptionalNonNegInt(raw.follow_by_num);
  const likeCount = parseOptionalNonNegInt(raw.count_like);
  const buffDescriptions = parseBuffDescriptions(raw.buffs);

  const profile: UserProfile = {
    uid,
    username,
    avatar: parseNgaAvatar(raw.avatar),
    groupName,
    regDate,
    postNum,
    money,
    rvrc,
    medals,
  };
  if (title) profile.title = title;
  if (honor) profile.honor = honor;
  if (lastVisit) profile.lastVisit = lastVisit;
  if (lastPost) profile.lastPost = lastPost;
  if (ipLocation) profile.ipLocation = ipLocation;
  if (signature) profile.signature = signature;
  if (isMuted) profile.isMuted = true;
  if (followByNum !== undefined) profile.followByNum = followByNum;
  if (likeCount !== undefined) profile.likeCount = likeCount;
  if (buffDescriptions) profile.buffDescriptions = buffDescriptions;

  return profile;
}

export function parseUserReplyEntries(
  data: Record<string, unknown>,
  uid: string,
  requestedPage: number
): UserReplyListResponse {
  const rawTopics = extractOrderedObjects(data.__T);
  const items: UserReplyItem[] = [];

  for (const t of rawTopics) {
    const p =
      t.__P && typeof t.__P === 'object' ? (t.__P as Record<string, unknown>) : {};
    const quoteFrom = Number(t.quote_from ?? 0);
    const rawTid = Number(p.tid ?? t.tid ?? 0);
    const tid =
      quoteFrom > 0 && !String(t.tpcurl || '').includes(String(rawTid)) ? quoteFrom : rawTid;
    if (!Number.isFinite(tid) || tid <= 0) continue;

    const pid = Number(p.pid ?? 0) || 0;
    const fid = Number(t.fid ?? p.fid ?? 0) || 0;
    const subject = decodeHtmlEntities(String(t.subject || p.subject || `主题 #${tid}`));
    const parentObj = t.parent as Record<string, unknown> | undefined;
    const parentForumName =
      parentObj && typeof parentObj === 'object'
        ? normalizeNonEmptyString(parentObj['2'] ?? parentObj.name)
        : undefined;
    const content = String(p.content ?? '');
    const postDate = parseNgaTimestamp(p.postdate ?? t.postdate ?? t.lastpost);
    const authorId = String(p.authorid ?? t.authorid ?? uid);
    const replies = Number(t.replies ?? 0) || 0;

    const item: UserReplyItem = {
      tid,
      pid,
      fid,
      subject,
      content,
      postDate,
      authorId,
      replies,
    };
    if (parentForumName) item.parentForumName = parentForumName;
    items.push(item);
  }

  const totalRows = Math.max(0, Number(data.__ROWS ?? 0) || 0);
  const perPage = Math.max(1, Number(data.__T__ROWS_PAGE ?? 20) || 20);
  const page = Math.max(1, Number(data.__PAGE ?? requestedPage) || requestedPage);
  const totalPages =
    totalRows > 0
      ? Math.max(page, Math.ceil(totalRows / perPage))
      : items.length >= perPage
      ? page + 1
      : page;
  const hasMore = totalRows > 0 ? page < totalPages : items.length > 0;

  return {
    page,
    totalPages,
    totalRows,
    perPage,
    hasMore,
    items,
  };
}

export function parseLocatePostLocation(
  locationHeader: string,
  baseUrl: string
): { tid?: number; page: number } | null {
  try {
    const url = new URL(locationHeader, baseUrl);
    if (!url.searchParams.has('tid')) {
      return null;
    }
    const tidVal = Number(url.searchParams.get('tid') || 0) || undefined;
    const pageRaw = Number(url.searchParams.get('page') || 1);
    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
    return { tid: tidVal, page };
  } catch {
    return null;
  }
}
