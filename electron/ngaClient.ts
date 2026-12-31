import { net } from 'electron';
import iconv from 'iconv-lite';
import {
  AuthState,
  CheckInStatus,
  ForumCategory,
  ForumGroup,
  ForumItem,
  GetThreadDetailParams,
  GetTopicListParams,
  NgaApiError,
  NotificationItem,
  NotificationsResponse,
  PostAttachment,
  PostItem,
  PostUser,
  SubmitPostParams,
  ThreadDetailResponse,
  TopicItem,
  TopicListResponse,
  UserProfile,
  UserReplyListResponse,
  VotePostResult,
} from '../shared/types';
import {
  isNavigableUid,
  parseLocatePostLocation,
  parseUserProfilePayload,
  parseUserReplyEntries,
} from '../shared/userProfile';
import {
  decodeAnonymousName,
  decodeHtmlEntities,
  escapeForNgaSubmit,
  normalizeNgaImageUrl,
  parseDevice,
  parseNgaAvatar,
  parseNgaTimestamp,
  parseTopicTitleStyle,
  resolveForumIconUrl,
  sanitizeNgaJson,
} from '../shared/ngaUtils';
import { appStore } from './store';

const MOBILE_UA = 'Nga_Official/90603 (iPhone14,2; iOS 17.0)';

export class NgaClientError extends Error {
  code: NgaApiError['code'];

  constructor(code: NgaApiError['code'], message: string) {
    super(message);
    this.code = code;
    this.name = 'NgaClientError';
  }
}

function encodeGbkComponent(input: string): string {
  const safe = escapeForNgaSubmit(input);
  const buf = iconv.encode(safe, 'gb18030');
  let out = '';
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    if (b === 0x20) {
      out += '+';
    } else if (
      (b >= 0x30 && b <= 0x39) ||
      (b >= 0x41 && b <= 0x5a) ||
      (b >= 0x61 && b <= 0x7a) ||
      b === 0x2d ||
      b === 0x5f ||
      b === 0x2e ||
      b === 0x2a
    ) {
      out += String.fromCharCode(b);
    } else {
      out += `%${b.toString(16).toUpperCase().padStart(2, '0')}`;
    }
  }
  return out;
}

function encodeGbkForm(fields: Record<string, string | number | undefined>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    parts.push(`${encodeGbkComponent(k)}=${encodeGbkComponent(String(v))}`);
  }
  return parts.join('&');
}

function decodeResponseBuffer(buf: Buffer, contentType: string): string {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('gbk') || ct.includes('gb2312') || ct.includes('gb18030')) {
    return iconv.decode(buf, 'gb18030');
  }
  if (ct.includes('utf-8') || ct.includes('utf8')) {
    return buf.toString('utf8');
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return iconv.decode(buf, 'gb18030');
  }
}

function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function extractOrderedEntries<T = Record<string, unknown>>(collection: unknown): T[] {
  if (!collection) return [];
  if (Array.isArray(collection)) {
    return collection.filter((item): item is T => Boolean(item && typeof item === 'object'));
  }
  if (typeof collection === 'object') {
    const obj = collection as Record<string, unknown>;
    const numericKeys = Object.keys(obj)
      .filter((k) => /^-?\d+$/.test(k))
      .sort((a, b) => Number(a) - Number(b));
    return numericKeys
      .map((k) => obj[k])
      .filter((item): item is T => Boolean(item && typeof item === 'object'));
  }
  return [];
}

function extractErrorMessage(parsed: Record<string, unknown>): string | null {
  if (typeof parsed.error === 'number' && parsed.error !== 0) return String(parsed.msg || parsed.error);
  if (typeof parsed.error === 'string' && parsed.error !== '0' && parsed.error.trim()) return stripHtmlTags(parsed.error);
  if (Array.isArray(parsed.error) && parsed.error.length > 0) {
    const parts = parsed.error
      .filter((x): x is string | number => typeof x === 'string' || typeof x === 'number')
      .map((x) => stripHtmlTags(String(x)))
      .filter(Boolean);
    if (parts.length > 0) return parts.join(' - ');
  } else if (parsed.error && typeof parsed.error === 'object') {
    const entries = Object.values(parsed.error as Record<string, unknown>)
      .filter((x): x is string | number => typeof x === 'string' || typeof x === 'number')
      .map((x) => stripHtmlTags(String(x)))
      .filter(Boolean);
    if (entries.length > 0) return entries.join(' - ');
  }
  const data = parsed.data as Record<string, unknown> | undefined;
  if (data && Array.isArray(data.__MESSAGE) && data.__MESSAGE.length > 0) {
    const parts = data.__MESSAGE
      .filter((x): x is string | number => typeof x === 'string' || typeof x === 'number')
      .map((x) => stripHtmlTags(String(x)))
      .filter(Boolean);
    if (parts.length > 0) return parts.join(' - ');
  }
  return null;
}

function isAuthErrorMessage(msg: string, status: number): boolean {
  if (status === 401 || status === 403) return true;
  return /未登录|请先登录|必须登录|访客不能|登录.*过期|需要.*登录|1:未登录|2048:/i.test(msg);
}

function checkRequestUrl(url: string): void {
  const target = new URL(url);
  if (!['https://bbs.nga.cn', 'https://ngabbs.com', 'https://nga.178.com', 'https://nga.cn'].includes(target.origin)
    || target.username || target.password) {
    throw new NgaClientError('NETWORK_ERROR', '已拦截非 NGA 站点的请求');
  }
}

function localDay(date = new Date()): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, '0')).join('-');
}

function flag(value: unknown): boolean {
  return value === true || value === 1 || value === '1';
}

function checkMutation(result: Record<string, unknown>): void {
  const message = String(result.msg || result.message || '');
  const failed = /失败|禁止|权限不足|错误|未登录/.test(message) ||
    (result.code !== undefined && Number(result.code) !== 0) ||
    result.success === false || result.ok === false || result.error === true;
  if (failed || Object.keys(result).length === 0) {
    throw new NgaClientError('API_ERROR', message || '操作未确认，请刷新后重试');
  }
}

class NgaClient {
  constructor(private readonly candidate?: AuthState) {}

  async validateLogin(uid: string, cid: string): Promise<AuthState> {
    if (!/^[1-9]\d*$/.test(uid) || !cid || /[\s;]/.test(cid)) {
      throw new NgaClientError('AUTH_REQUIRED', '登录信息格式错误');
    }
    const candidate = { uid, cid, loggedIn: true };
    const client = new NgaClient(candidate);
    // Public profile data alone does not establish a logged-in session.
    const parsed = await client.requestJson('/nuke.php?__lib=noti&__act=get_all&raw=3&__output=11', {
      method: 'POST', body: 'raw=3',
    });
    const root = ((parsed.data ?? parsed) as Record<string, unknown>)['0'];
    if (Number(parsed.code ?? 0) !== 0 || !root || typeof root !== 'object' ||
        !('unread' in root || '0' in root || '1' in root || '2' in root)) {
      throw new NgaClientError('AUTH_REQUIRED', '无法验证登录状态，请重新登录');
    }
    return { ...candidate, ...await client.fetchUserProfile(uid) };
  }

  private getBaseUrl(): string {
    return appStore.getSettings().baseUrl || 'https://bbs.nga.cn';
  }

  private collectSetCookies(res: Response, targetMap: Map<string, string>): void {
    const hdrs = res.headers as Headers & { getSetCookie?: () => string[] };
    const list: string[] =
      typeof hdrs.getSetCookie === 'function'
        ? hdrs.getSetCookie()
        : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie')!]
        : [];
    for (const rawCookie of list) {
      const firstPair = rawCookie.split(';')[0]?.trim();
      if (!firstPair) continue;
      const eqIdx = firstPair.indexOf('=');
      if (eqIdx <= 0) continue;
      const name = firstPair.slice(0, eqIdx).trim();
      const val = firstPair.slice(eqIdx + 1).trim();
      if (name === 'ngaPassportUid' && /^guest/i.test(val)) continue;
      if (name === 'ngaPassportUid' || name === 'ngaPassportCid') continue;
      targetMap.set(name, val);
    }
  }

  private buildCookieHeader(tempCookies: Map<string, string>, auth: AuthState): string {
    const merged = new Map(tempCookies);
    if (auth.loggedIn && auth.uid && auth.cid && !/^guest/i.test(auth.uid)) {
      merged.set('ngaPassportUid', auth.uid);
      merged.set('ngaPassportCid', auth.cid);
    }
    return Array.from(merged.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  private async requestRaw(
    pathWithQuery: string,
    options: {
      method?: 'GET' | 'POST';
      body?: string;
      userAgent?: string;
      contentType?: string;
    } = {}
  ): Promise<{ status: number; text: string }> {
    const baseUrl = this.getBaseUrl();
    let currentUrl = pathWithQuery.startsWith('http') ? pathWithQuery : `${baseUrl}${pathWithQuery}`;
    let method = options.method || 'GET';
    let body = options.body;
    const auth = this.candidate ?? appStore.getAuth();
    const signal = AbortSignal.timeout(20000);
    const tempCookies = new Map<string, string>();
    const doFetch = net?.fetch ? net.fetch.bind(net) : fetch;

    let res: Response | null = null;
    for (let hop = 0; hop <= 5; hop++) {
      checkRequestUrl(currentUrl);
      const headers: Record<string, string> = {
        'User-Agent': options.userAgent || MOBILE_UA,
        Referer: `${baseUrl}/`,
        Accept: 'application/json, text/javascript, */*; q=0.01',
      };
      const cookieStr = this.buildCookieHeader(tempCookies, auth);
      if (cookieStr) {
        headers.Cookie = cookieStr;
      }
      if (body !== undefined) {
        headers['Content-Type'] = options.contentType || 'application/x-www-form-urlencoded';
      }

      try {
        res = await doFetch(currentUrl, {
          method,
          headers,
          body,
          signal,
          credentials: 'omit',
          redirect: 'manual',
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const causeObj =
          err instanceof Error && 'cause' in err ? (err.cause as { code?: string; message?: string }) : undefined;
        const causeMsg = causeObj?.code || causeObj?.message || '';
        throw new NgaClientError('NETWORK_ERROR', `网络请求失败: ${msg}${causeMsg ? ` (${causeMsg})` : ''}`);
      }

      this.collectSetCookies(res, tempCookies);

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) break;
        if (hop === 5) {
          throw new NgaClientError('NETWORK_ERROR', '网络请求失败: 重定向次数过多');
        }
        currentUrl = new URL(location, currentUrl).toString();
        if (res.status === 301 || res.status === 302 || res.status === 303) {
          method = 'GET';
          body = undefined;
        }
        continue;
      }
      break;
    }

    if (!res) {
      throw new NgaClientError('NETWORK_ERROR', '网络请求失败: 未收到响应');
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (!this.candidate && appStore.getAuth() !== auth) {
      throw new NgaClientError('AUTH_REQUIRED', '登录状态已改变');
    }
    const text = decodeResponseBuffer(buf, res.headers.get('content-type') || '');
    return { status: res.status, text };
  }

  private async requestJson(
    pathWithQuery: string,
    options: {
      method?: 'GET' | 'POST';
      body?: string;
      userAgent?: string;
      contentType?: string;
    } = {}
  ): Promise<Record<string, unknown>> {
    const { status, text } = await this.requestRaw(pathWithQuery, options);
    if (status === 401 || status === 403) {
      throw new NgaClientError('AUTH_REQUIRED', '请重新登录 NGA 账号');
    }
    const trimmed = text.trim();

    // NGA sometimes returns an HTML login/403 error page instead of JSON
    if (trimmed.startsWith('<')) {
      const plain = stripHtmlTags(trimmed);
      if (status === 403 || isAuthErrorMessage(plain, status)) {
        throw new NgaClientError('AUTH_REQUIRED', '当前未登录或登录已失效，请先登录 NGA 账号');
      }
      throw new NgaClientError('PARSE_ERROR', plain.slice(0, 180) || `HTTP ${status}`);
    }

    let parsed: Record<string, unknown>;
    try {
      const sanitized = sanitizeNgaJson(trimmed);
      parsed = JSON.parse(sanitized) as Record<string, unknown>;
    } catch (err) {
      if (status === 403) {
        throw new NgaClientError('AUTH_REQUIRED', '需要登录 NGA 账号才能访问此内容');
      }
      throw new NgaClientError(
        'PARSE_ERROR',
        `响应解析失败: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    const errMsg = extractErrorMessage(parsed);
    if (errMsg) {
      if (isAuthErrorMessage(errMsg, status)) {
        throw new NgaClientError('AUTH_REQUIRED', errMsg);
      }
      throw new NgaClientError('API_ERROR', errMsg);
    }

    if (status < 200 || status >= 300) {
      throw new NgaClientError('API_ERROR', `请求失败 (HTTP ${status})`);
    }

    return parsed;
  }

  async getCategories(): Promise<ForumCategory[]> {
    const parsed = await this.requestJson('/app_api.php?__lib=home&__act=category&_v=2', {
      method: 'POST',
      userAgent: MOBILE_UA,
      body: '__lib=home&__act=category&_v=2',
    });

    const rawCategories: Record<string, unknown>[] = [];
    if (parsed.forum_recommend && typeof parsed.forum_recommend === 'object') {
      rawCategories.push(parsed.forum_recommend as Record<string, unknown>);
    }
    if (Array.isArray(parsed.result)) {
      for (const c of parsed.result) {
        if (c && typeof c === 'object') {
          rawCategories.push(c as Record<string, unknown>);
        }
      }
    }

    return rawCategories.map((cat, idx) => {
      const rawGroups = Array.isArray(cat.groups) ? cat.groups : [];
      const groups: ForumGroup[] = rawGroups.map((gRaw, gIdx) => {
        const g = (gRaw || {}) as Record<string, unknown>;
        const rawForums = Array.isArray(g.forums) ? g.forums : [];
        const forums: ForumItem[] = rawForums.map((fRaw) => {
          const f = (fRaw || {}) as Record<string, unknown>;
          const fid = Number(f.fid ?? f.id ?? 0);
          const stid =
            f.stid !== undefined && f.stid !== '' && String(f.stid) !== '0'
              ? Number(f.stid)
              : undefined;
          const id = String(stid ?? fid);
          return {
            fid,
            stid,
            id,
            name: decodeHtmlEntities(String(f.name || f.nameS || `版块 ${id}`)),
            info: f.info ? decodeHtmlEntities(String(f.info)) : undefined,
            iconUrl: resolveForumIconUrl(fid, stid, f.icon ? String(f.icon) : undefined),
          };
        });
        return {
          id: String(g.id ?? `${idx}-${gIdx}`),
          name: decodeHtmlEntities(String(g.name || cat.name || '版块列表')),
          forums,
        };
      });

      return {
        id: String(cat._id ?? cat.id ?? `cat-${idx}`),
        name: decodeHtmlEntities(String(cat.name || '分类')),
        groups,
      };
    });
  }

  private forumQueue: Promise<void> = Promise.resolve();

  private queueForumChange<T>(operation: () => Promise<T>): Promise<T> {
    const auth = appStore.getAuth();
    const pending = this.forumQueue.then(() => {
      if (auth !== appStore.getAuth()) throw new NgaClientError('AUTH_REQUIRED', '账号已切换');
      return operation();
    });
    this.forumQueue = pending.then(() => undefined, () => undefined);
    return pending;
  }

  syncFavoriteForums(): Promise<ForumItem[]> {
    return this.queueForumChange(() => this.loadFavoriteForums());
  }

  private async loadFavoriteForums(): Promise<ForumItem[]> {
    const auth = appStore.getAuth();
    if (!auth.loggedIn) {
      return appStore.getFavoriteForums();
    }

    try {
      const parsed = await this.requestJson('/nuke.php?__lib=forum_favor2&__act=forum_favor&__output=11', {
        method: 'POST',
        body: 'action=get',
      });
      const data = (parsed.data ?? parsed) as Record<string, unknown>;
      const rawMap = (data['0'] ?? data.result) as Record<string, unknown>;
      const entries = extractOrderedEntries<Record<string, unknown>>(rawMap);
      if (entries.length > 0 || (rawMap && typeof rawMap === 'object' && !Object.keys(rawMap).length)) {
        const remote: ForumItem[] = entries.map((f) => {
          const fid = Number(f.fid ?? f.id ?? 0);
          const stid =
            f.stid !== undefined && f.stid !== '' && String(f.stid) !== '0'
              ? Number(f.stid)
              : undefined;
          return {
            fid,
            stid,
            id: String(stid ?? fid),
            name: decodeHtmlEntities(String(f.name || `版块 ${fid}`)),
            info: f.info ? decodeHtmlEntities(String(f.info)) : undefined,
            iconUrl: resolveForumIconUrl(fid, stid, f.icon ? String(f.icon) : undefined),
          };
        });
        return appStore.setFavoriteForums(remote);
      }
    } catch (err) {
      if (auth !== appStore.getAuth()) throw err;
      // The cached list is still available offline.
    }
    return appStore.getFavoriteForums();
  }

  toggleFavoriteForum(forum: ForumItem): Promise<{ favorites: ForumItem[]; added: boolean }> {
    return this.queueForumChange(async () => {
      if (appStore.getAuth().loggedIn) {
        const id = forum.stid ?? forum.fid;
        const exists = appStore.getFavoriteForums().some((f) => (f.stid ?? f.fid) === id);
        const result = await this.requestJson('/nuke.php?__lib=forum_favor2&__act=forum_favor&__output=11', {
          method: 'POST',
          body: encodeGbkForm({ action: exists ? 'del' : 'add', fid: id }),
        });
        checkMutation(result);
      }
      return appStore.toggleFavoriteForum(forum);
    });
  }

  async getTopicList(params: GetTopicListParams): Promise<TopicListResponse> {
    const queryParts: string[] = ['__output=11', '__inchst=UTF8'];
    const page = Math.max(1, params.page ?? 1);
    queryParts.push(`page=${page}`);

    if (params.favorOnly) {
      queryParts.push('favor=1');
    } else if (params.stid !== undefined) {
      queryParts.push(`stid=${params.stid}`);
    } else if (params.fid !== undefined) {
      queryParts.push(`fid=${params.fid}`);
    }

    if (params.recommend) {
      queryParts.push('recommend=1');
    }
    if (params.orderByPostDate) {
      queryParts.push('order_by=postdatedesc');
    }
    if (params.key && params.key.trim()) {
      queryParts.push(`key=${encodeURIComponent(params.key.trim())}`);
    }
    if (params.authorId && params.authorId.trim()) {
      queryParts.push(`authorid=${encodeURIComponent(params.authorId.trim())}`);
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = await this.requestJson(`/thread.php?${queryParts.join('&')}`, {
        method: 'GET',
      });
    } catch (err) {
      if (err instanceof NgaClientError && err.code === 'PARSE_ERROR') {
        const fallbackQuery = queryParts.map((q) => (q === '__output=11' ? '__output=8' : q));
        parsed = await this.requestJson(`/thread.php?${fallbackQuery.join('&')}`, {
          method: 'GET',
        });
      } else {
        throw err;
      }
    }

    const data = (parsed.data ?? parsed) as Record<string, unknown>;
    const forumInfo = (data.__F ?? {}) as Record<string, unknown>;
    const toppedTid = forumInfo.topped_topic ? Number(forumInfo.topped_topic) || undefined : undefined;
    const totalRows = Number(data.__ROWS ?? 0);
    const perPage = Math.max(1, Number(data.__T__ROWS_PAGE ?? 35));
    const currentPage = Math.max(1, Number(data.__PAGE ?? page));
    const totalPages = Math.max(1, Math.ceil(totalRows / perPage));

    const rawTopics = extractOrderedEntries<Record<string, unknown>>(data.__T);
    const topics: TopicItem[] = rawTopics.map((t) => {
      const parentObj = t.parent as Record<string, unknown> | undefined;
      const parentForumName =
        parentObj && typeof parentObj === 'object'
          ? decodeHtmlEntities(String(parentObj['2'] ?? parentObj.name ?? ''))
          : undefined;
      const typeBits = Number(t.type ?? 0);
      const quoteFrom = Number(t.quote_from ?? 0);
      const rawTid = Number(t.tid ?? 0);
      const tid = quoteFrom > 0 && !String(t.tpcurl || '').includes(String(rawTid)) ? quoteFrom : rawTid;

      return {
        tid,
        fid: Number(t.fid ?? params.fid ?? 0),
        stid: t.stid ? Number(t.stid) : undefined,
        subject: decodeHtmlEntities(String(t.subject || '')),
        titleStyle: parseTopicTitleStyle(
          t.topic_misc ? String(t.topic_misc) : undefined,
          t.titlefont ? String(t.titlefont) : undefined
        ),
        parentForumName: parentForumName || undefined,
        author: decodeAnonymousName(decodeHtmlEntities(String(t.author || ''))),
        authorId: String(t.authorid ?? ''),
        lastPoster: decodeAnonymousName(decodeHtmlEntities(String(t.lastposter || ''))),
        postDate: parseNgaTimestamp(t.postdate),
        lastPost: parseNgaTimestamp(t.lastpost ?? t.postdate),
        replies: Number(t.replies ?? 0),
        isTopped: Boolean(toppedTid && rawTid === toppedTid),
        isLocked: (typeBits & 1024) !== 0,
        isDigest: Number(t.digest ?? 0) > 0,
        hasAttachment: (typeBits & 8) !== 0,
        recommend: Number(t.recommend ?? 0),
      };
    });

    const subForums: ForumItem[] = [];
    const rawSubSource = forumInfo.sub_forums;
    if (Array.isArray(rawSubSource)) {
      for (const item of rawSubSource) {
        if (!item || typeof item !== 'object') continue;
        const sf = item as Record<string, unknown>;
        const sfFid = Number(sf.fid ?? sf.id ?? 0);
        const sfStid = sf.stid ? Number(sf.stid) : undefined;
        const name = decodeHtmlEntities(String(sf.name ?? sf['0'] ?? ''));
        if (!name) continue;
        subForums.push({
          fid: sfFid,
          stid: sfStid,
          id: String(sfStid ?? sfFid),
          name,
          info: sf.info ? decodeHtmlEntities(String(sf.info)) : undefined,
          iconUrl: resolveForumIconUrl(sfFid, sfStid, sf.icon ? String(sf.icon) : undefined),
        });
      }
    } else if (rawSubSource && typeof rawSubSource === 'object') {
      for (const [key, val] of Object.entries(rawSubSource as Record<string, unknown>)) {
        if (Array.isArray(val)) {
          const rawId = Number(val[0] ?? key.replace(/^t/, '')) || 0;
          const name = decodeHtmlEntities(String(val[1] ?? ''));
          if (!name) continue;
          const info = val[2] ? decodeHtmlEntities(String(val[2])) : undefined;
          const isStid = key.startsWith('t');
          const sfFid = isStid ? Number(forumInfo.fid ?? params.fid ?? 0) : rawId;
          const sfStid = isStid ? rawId : undefined;
          subForums.push({
            fid: sfFid,
            stid: sfStid,
            id: String(sfStid ?? sfFid),
            name,
            info,
            iconUrl: resolveForumIconUrl(sfFid, sfStid),
          });
        } else if (val && typeof val === 'object') {
          const sf = val as Record<string, unknown>;
          const sfFid = Number(sf.fid ?? sf.id ?? 0);
          const sfStid = sf.stid ? Number(sf.stid) : undefined;
          const name = decodeHtmlEntities(String(sf.name ?? sf['0'] ?? ''));
          if (!name) continue;
          subForums.push({
            fid: sfFid,
            stid: sfStid,
            id: String(sfStid ?? sfFid),
            name,
            info: sf.info ? decodeHtmlEntities(String(sf.info)) : undefined,
            iconUrl: resolveForumIconUrl(sfFid, sfStid, sf.icon ? String(sf.icon) : undefined),
          });
        }
      }
    }

    if (params.favorOnly && appStore.getAuth().loggedIn) {
      appStore.updateFavoriteTopics(topics.map((topic) => topic.tid), true);
    }
    const forumName = params.favorOnly
      ? '我的收藏主题'
      : params.authorId && !forumInfo.name
      ? '用户主题'
      : decodeHtmlEntities(String(forumInfo.name || `版块 ${params.stid ?? params.fid ?? ''}`));

    return {
      forumName,
      fid: Number(forumInfo.fid ?? params.fid ?? 0),
      stid: forumInfo.stid ? Number(forumInfo.stid) : params.stid,
      totalRows,
      perPage,
      page: currentPage,
      totalPages,
      topics,
      subForums,
      toppedTid,
    };
  }

  private parsePostRecord(
    raw: Record<string, unknown>,
    usersMap: Record<string, unknown>,
    groupsMap: Record<string, unknown>,
    fallbackSubject?: string
  ): PostItem {
    const authorId = String(raw.authorid ?? '');
    const userObj = (usersMap[authorId] ?? {}) as Record<string, unknown>;
    const memberId = String(userObj.memberid ?? '');
    const groupObj = groupsMap[memberId] as Record<string, unknown> | string | undefined;
    let groupName = '用户';
    if (typeof groupObj === 'string') {
      groupName = groupObj;
    } else if (groupObj && typeof groupObj === 'object') {
      groupName = String(groupObj['0'] ?? groupObj.name ?? '用户');
    }

    const rawUsername = String(userObj.username ?? raw.author ?? authorId ?? '匿名');
    const decodedName = decodeAnonymousName(decodeHtmlEntities(rawUsername));
    const isAnonymous = rawUsername.startsWith('#anony_') || Number(authorId) < 0;

    const user: PostUser = {
      uid: authorId,
      username: decodedName,
      avatar: parseNgaAvatar(userObj.avatar),
      postNum: Number(userObj.postnum ?? 0),
      money: Number(userObj.money ?? 0),
      rvrc: Number(userObj.rvrc ?? userObj.reputation ?? 0),
      groupName: decodeHtmlEntities(groupName),
      regDate: parseNgaTimestamp(userObj.regdate),
      isAnonymous,
      signature: userObj.signature ? String(userObj.signature) : undefined,
    };

    const rawAttachs = extractOrderedEntries<Record<string, unknown>>(raw.attachs);
    const attachments: PostAttachment[] = rawAttachs
      .map((a) => {
        const url = normalizeNgaImageUrl(String(a.attachurl ?? a.url ?? ''));
        if (!url) return null;
        const ext = a.ext ? String(a.ext).toLowerCase() : undefined;
        const hasThumb = Boolean(a.thumb && Number(a.thumb) > 0);
        return {
          url,
          name: decodeHtmlEntities(String(a.name || '附件')),
          thumbUrl: hasThumb ? `${url}.thumb.jpg` : url,
          ext,
          size: a.size ? Number(a.size) : undefined,
        } as PostAttachment;
      })
      .filter((x): x is PostAttachment => Boolean(x));

    const comments = extractOrderedEntries<Record<string, unknown>>(raw.comment).map((c) =>
      this.parsePostRecord(c, usersMap, groupsMap)
    );
    const hotReplies = extractOrderedEntries<Record<string, unknown>>(raw.hotreply).map((c) =>
      this.parsePostRecord(c, usersMap, groupsMap)
    );

    const floor = Number(raw.lou ?? 0);
    const rawSubject = raw.subject ? decodeHtmlEntities(String(raw.subject)) : undefined;

    return {
      pid: Number(raw.pid ?? 0),
      tid: Number(raw.tid ?? 0),
      fid: Number(raw.fid ?? 0),
      floor,
      subject: rawSubject || (floor === 0 ? fallbackSubject : undefined),
      content: String(raw.content ?? ''),
      postDate: parseNgaTimestamp(raw.postdatetimestamp ?? raw.postdate),
      score: Number(raw.score ?? 0),
      voteState: 'none',
      authorId,
      user,
      device: parseDevice(raw.from_client ? String(raw.from_client) : undefined),
      alterInfo: raw.alterinfo ? decodeHtmlEntities(String(raw.alterinfo)) : undefined,
      attachments,
      comments,
      hotReplies,
    };
  }

  private parseAppApiPost(
    raw: Record<string, unknown>,
    fallbackSubject?: string,
    attachPrefix?: string,
    tauthor?: string,
    tauthorId?: string
  ): PostItem {
    const author =
      raw.author && typeof raw.author === 'object' ? (raw.author as Record<string, unknown>) : {};
    const authorId = String(author.uid ?? raw.authorid ?? '');
    const floor = Number(raw.lou ?? 0);
    const rawUsername = String(author.username ?? '');
    const nickname = author.nickname ? decodeHtmlEntities(String(author.nickname)).trim() : '';
    let displayName = nickname || decodeAnonymousName(decodeHtmlEntities(rawUsername || authorId || '匿名'));
    if (
      !nickname &&
      /^UID:/i.test(rawUsername) &&
      tauthor &&
      ((floor === 0) || (tauthorId && authorId === tauthorId))
    ) {
      displayName = decodeAnonymousName(decodeHtmlEntities(tauthor));
    }
    const isAnonymous = rawUsername.startsWith('#anony_') || Number(authorId) < 0;

    const user: PostUser = {
      uid: authorId,
      username: displayName,
      avatar: parseNgaAvatar(author.avatar),
      postNum: Number(author.postnum ?? 0),
      money: Number(author.money ?? 0),
      rvrc: Math.round((Number(author.rvrc) || 0) * 10),
      groupName: decodeHtmlEntities(String(author.member || '用户')),
      regDate: parseNgaTimestamp(author.regdate),
      isAnonymous,
      signature: author.signature ? String(author.signature) : undefined,
    };

    const rawAttachs = extractOrderedEntries<Record<string, unknown>>(raw.attches ?? raw.attachs);
    const attachments: PostAttachment[] = rawAttachs
      .map((a) => {
        const rawUrl = String(a.attachurl ?? a.url ?? '').trim();
        let url = normalizeNgaImageUrl(rawUrl);
        if (attachPrefix && rawUrl && !/^https?:\/\//i.test(rawUrl) && !rawUrl.startsWith('./')) {
          url = `${attachPrefix.replace(/\/+$/, '')}/${rawUrl.replace(/^\/+/, '')}`;
        }
        if (!url) return null;
        const ext = a.ext ? String(a.ext).toLowerCase() : undefined;
        const hasThumb = Boolean(a.thumb && Number(a.thumb) > 0);
        return {
          url,
          name: decodeHtmlEntities(String(a.name || '附件')),
          thumbUrl: hasThumb ? `${url}.thumb.jpg` : url,
          ext,
          size: a.size ? Number(a.size) : undefined,
        } as PostAttachment;
      })
      .filter((x): x is PostAttachment => Boolean(x));

    const comments = extractOrderedEntries<Record<string, unknown>>(raw.comments ?? raw.comment).map((c) =>
      this.parseAppApiPost(c, undefined, attachPrefix, tauthor, tauthorId)
    );
    const hotReplies = extractOrderedEntries<Record<string, unknown>>(raw.hotreply ?? raw.hot_replies).map((c) =>
      this.parseAppApiPost(c, undefined, attachPrefix, tauthor, tauthorId)
    );

    const rawSubject = raw.subject ? decodeHtmlEntities(String(raw.subject)) : undefined;

    return {
      pid: Number(raw.pid ?? 0),
      tid: Number(raw.tid ?? 0),
      fid: Number(raw.fid ?? 0),
      floor,
      subject: rawSubject || (floor === 0 ? fallbackSubject : undefined),
      content: String(raw.content ?? ''),
      postDate: parseNgaTimestamp(raw.postdatetimestamp ?? raw.postdate),
      score: Number(raw.vote_good ?? raw.score ?? 0),
      voteState: 'none',
      authorId,
      user,
      device: parseDevice(raw.from_client ? String(raw.from_client) : undefined),
      alterInfo: raw.alterinfo ? decodeHtmlEntities(String(raw.alterinfo)) : undefined,
      attachments,
      comments,
      hotReplies,
    };
  }

  private async getThreadDetailViaAppApi(params: GetThreadDetailParams): Promise<ThreadDetailResponse> {
    const form = new URLSearchParams();
    form.set('tid', String(params.tid));
    form.set('page', String(Math.max(1, params.page ?? 1)));
    if (params.authorId && params.authorId.trim()) {
      form.set('authorid', params.authorId.trim());
    }
    if (params.pid) {
      form.set('pid', String(params.pid));
    }

    const parsed = await this.requestJson('/app_api.php?__lib=post&__act=list', {
      method: 'POST',
      userAgent: MOBILE_UA,
      body: form.toString(),
    });

    const code = parsed.code !== undefined ? Number(parsed.code) : 0;
    const msg = parsed.msg ? stripHtmlTags(String(parsed.msg)) : '';
    if (code === 12 || (code !== 0 && isAuthErrorMessage(msg, 200))) {
      throw new NgaClientError('AUTH_REQUIRED', msg || '当前未登录或登录已失效，请先登录 NGA 账号');
    }
    if (code !== 0) {
      throw new NgaClientError('API_ERROR', msg || `加载帖子失败 (code ${code})`);
    }

    const subject = decodeHtmlEntities(String(parsed.tsubject || `主题 ${params.tid}`));
    const forumName = decodeHtmlEntities(String(parsed.forum_name || ''));
    const tauthor = parsed.tauthor ? String(parsed.tauthor) : undefined;
    const tauthorId = parsed.tauthorid !== undefined ? String(parsed.tauthorid) : undefined;
    const attachPrefix = parsed.attachPrefix ? String(parsed.attachPrefix) : undefined;

    const rawPosts = extractOrderedEntries<Record<string, unknown>>(parsed.result);
    const posts = rawPosts.map((p) =>
      this.parseAppApiPost(p, subject, attachPrefix, tauthor, tauthorId)
    );

    const totalRows = Number(parsed.vrows ?? posts.length);
    const perPage = Math.max(1, Number(parsed.perPage ?? 20));
    const currentPage = Math.max(1, Number(parsed.currentPage ?? params.page ?? 1));
    const totalPages = Math.max(1, Number(parsed.totalPage ?? Math.ceil(totalRows / perPage)));
    const floor0Post = posts.find((p) => p.floor === 0);
    const trimmedTauthor = tauthor ? tauthor.trim() : '';
    const authorName =
      floor0Post?.user.username ||
      (trimmedTauthor ? decodeAnonymousName(decodeHtmlEntities(trimmedTauthor)) : undefined);

    return {
      tid: params.tid,
      fid: Number(parsed.fid ?? posts[0]?.fid ?? 0),
      subject,
      forumName,
      authorId: tauthorId ?? posts[0]?.authorId ?? '',
      authorName,
      favorited: this.topicFavorite(params.tid, parsed),
      totalRows,
      perPage,
      page: currentPage,
      totalPages,
      posts,
    };
  }

  private async getThreadDetailViaReadPhp(params: GetThreadDetailParams): Promise<ThreadDetailResponse> {
    const queryParts: string[] = ['__output=11', `tid=${params.tid}`, `page=${Math.max(1, params.page ?? 1)}`];
    if (params.authorId && params.authorId.trim()) {
      queryParts.push(`authorid=${encodeURIComponent(params.authorId.trim())}`);
    }
    if (params.pid) {
      queryParts.push(`pid=${params.pid}`);
    }

    const parsed = await this.requestJson(`/read.php?${queryParts.join('&')}`, {
      method: 'GET',
    });

    const data = (parsed.data ?? parsed) as Record<string, unknown>;
    const topicObj = (data.__T ?? {}) as Record<string, unknown>;
    const forumObj = (data.__F ?? {}) as Record<string, unknown>;
    const usersMap = (data.__U ?? {}) as Record<string, unknown>;
    const groupsMap = ((usersMap.__GROUPS as Record<string, unknown>) ?? {}) as Record<string, unknown>;

    const subject = decodeHtmlEntities(String(topicObj.subject || `主题 ${params.tid}`));
    const forumName = decodeHtmlEntities(String(forumObj.name || ''));
    const totalRows = Number(data.__ROWS ?? 0);
    const perPage = Math.max(1, Number(data.__R__ROWS_PAGE ?? 20));
    const currentPage = Math.max(1, Number(data.__PAGE ?? params.page ?? 1));
    const totalPages = Math.max(1, Math.ceil(totalRows / perPage));

    const rawPosts = extractOrderedEntries<Record<string, unknown>>(data.__R);
    const posts = rawPosts.map((p) => this.parsePostRecord(p, usersMap, groupsMap, subject));
    const floor0Post = posts.find((p) => p.floor === 0);
    const rawTopicAuthor = topicObj.author ? String(topicObj.author).trim() : '';
    const authorName =
      floor0Post?.user.username ||
      (rawTopicAuthor ? decodeAnonymousName(decodeHtmlEntities(rawTopicAuthor)) : undefined);

    return {
      tid: Number(topicObj.tid ?? params.tid),
      fid: Number(topicObj.fid ?? forumObj.fid ?? 0),
      subject,
      forumName,
      authorId: String(topicObj.authorid ?? posts[0]?.authorId ?? ''),
      authorName,
      favorited: this.topicFavorite(params.tid, topicObj),
      totalRows,
      perPage,
      page: currentPage,
      totalPages,
      posts,
    };
  }

  private topicFavorite(tid: number, topic: Record<string, unknown>): boolean {
    if (!appStore.getAuth().loggedIn) return false;
    const value = topic.favorited ?? topic.is_favor ?? topic.isFavor ?? topic.favor;
    if (value === undefined || value === null) return appStore.isFavoriteTopic(tid);
    const favorite = flag(value);
    appStore.updateFavoriteTopics([tid], favorite);
    return favorite;
  }

  async getThreadDetail(params: GetThreadDetailParams): Promise<ThreadDetailResponse> {
    try {
      return await this.getThreadDetailViaAppApi(params);
    } catch (err) {
      if (err instanceof NgaClientError && err.code === 'AUTH_REQUIRED') {
        throw err;
      }
      return await this.getThreadDetailViaReadPhp(params);
    }
  }

  async votePost(tid: number, pid: number, value: 1 | -1): Promise<VotePostResult> {
    const parsed = await this.requestJson('/nuke.php?__lib=topic_recommend&__act=add&__output=11', {
      method: 'POST',
      body: encodeGbkForm({
        __lib: 'topic_recommend',
        __act: 'add',
        tid,
        pid,
        value,
        raw: 3,
      }),
    });

    const data = (parsed.data ?? parsed) as Record<string, unknown>;
    const rawDelta = Number(data['1'] ?? data['0'] ?? 0);
    const delta = Number.isFinite(rawDelta) ? rawDelta : 0;
    const state: VotePostResult['state'] = delta > 0 ? 'up' : delta < 0 ? 'down' : 'none';
    return { delta, state };
  }

  async submitPost(params: SubmitPostParams): Promise<{ ok: boolean; message: string }> {
    const form: Record<string, string | number | undefined> = {
      step: 2,
      action: params.action,
      post_content: params.content,
      post_subject: params.subject,
      __output: 11,
    };

    if (params.action === 'new') {
      if (params.stid) form.stid = params.stid;
      else if (params.fid !== undefined) form.fid = params.fid;
    } else {
      if (params.tid !== undefined) form.tid = params.tid;
      if (params.pid !== undefined) form.pid = params.pid;
    }

    if (params.comment) form.comment = 1;
    if (params.anonymous) form.anony = 1;

    const { status, text } = await this.requestRaw('/post.php', {
      method: 'POST',
      body: encodeGbkForm(form),
    });

    if (status === 401 || status === 403) {
      throw new NgaClientError('AUTH_REQUIRED', '请重新登录 NGA 账号');
    }
    if (status < 200 || status >= 300) {
      throw new NgaClientError('API_ERROR', '提交失败 (HTTP ' + status + ')');
    }
    const trimmed = text.trim();
    let message = stripHtmlTags(trimmed);
    let confirmed = false;
    if (trimmed.startsWith('{') || trimmed.startsWith('window.script_muti_get_var_store')) {
      const parsed = JSON.parse(sanitizeNgaJson(trimmed)) as Record<string, unknown>;
      const data = (parsed.data ?? {}) as Record<string, unknown>;
      message = stripHtmlTags(String(parsed.msg ?? parsed.message ?? data.__MESSAGE ?? data.msg ?? ''));
      const explicitError = extractErrorMessage({ error: parsed.error });
      if (explicitError || parsed.error === true || parsed.ok === false || parsed.success === false || Number(parsed.code ?? 0) !== 0) {
        const reason = explicitError || message || '提交失败';
        throw new NgaClientError(isAuthErrorMessage(reason, status) ? 'AUTH_REQUIRED' : 'API_ERROR', reason);
      }
      confirmed = parsed.ok === true || parsed.success === true ||
        Number(data.pid) > 0 || (params.action === 'new' && Number(data.tid) > 0);
    }
    if (isAuthErrorMessage(message, status)) {
      throw new NgaClientError('AUTH_REQUIRED', '请先登录后再发帖或回帖');
    }
    if (!/错误|失败|禁止|间隔|权限|验证码|未成功/.test(message) &&
        (confirmed || /发[帖贴]完毕|发布成功|回复成功|操作成功|修改完毕|修改成功/.test(message))) {
      return { ok: true, message: '发布成功' };
    }
    throw new NgaClientError('API_ERROR', message.slice(0, 160) || '未确认发布结果，请先刷新帖子核对');
  }

  async getNotifications(): Promise<NotificationsResponse> {
    const auth = appStore.getAuth();
    if (!auth.loggedIn) {
      return { unreadCount: 0, items: [] };
    }

    const parsed = await this.requestJson('/nuke.php?__lib=noti&__act=get_all&raw=3&__output=11', {
      method: 'POST',
      body: 'raw=3',
    });

    const data = (parsed.data ?? parsed) as Record<string, unknown>;
    const root = (data['0'] ?? {}) as Record<string, unknown>;
    const unreadCount = Number(root.unread ?? 0);

    const typeMap: Record<number, string> = {
      1: '回复主题',
      2: '回复了你',
      3: '提到了你',
      4: '系统通知',
      5: '评论了你',
      7: '评分提醒',
      8: '贴条回复',
    };

    const items: NotificationItem[] = [];
    for (const bucketKey of ['0', '1', '2']) {
      const bucket = root[bucketKey];
      const entries = extractOrderedEntries<Record<string, unknown>>(bucket);
      for (const entry of entries) {
        const type = Number(entry['0'] ?? 0);
        const fromUid = String(entry['1'] ?? '');
        const fromUsername = decodeAnonymousName(decodeHtmlEntities(String(entry['2'] ?? '用户')));
        const subject = decodeHtmlEntities(String(entry['5'] ?? '查看帖子'));
        const tid = Number(entry['6'] ?? 0);
        const pid = Number(entry['7'] ?? 0);
        const targetPid = Number(entry['8'] ?? 0);
        const timestamp = Number(entry['9'] ?? 0);
        const page = Math.max(1, Number(entry['10'] ?? 1));
        if (!tid) continue;
        items.push({
          id: `${timestamp}-${type}-${tid}-${pid}`,
          type,
          typeLabel: typeMap[type] || '消息提醒',
          fromUid,
          fromUsername,
          tid,
          pid,
          targetPid,
          page,
          subject,
          timestamp,
        });
      }
    }

    items.sort((a, b) => b.timestamp - a.timestamp);
    return {
      unreadCount: unreadCount || items.length,
      items,
    };
  }

  async markNotificationsRead(): Promise<void> {
    const auth = appStore.getAuth();
    if (!auth.loggedIn) return;
    await this.requestJson('/nuke.php?__lib=noti&__act=if&__output=11', {
      method: 'POST',
      body: 'clear=1',
    }).catch(() => undefined);
  }

  async getCheckInStatus(): Promise<CheckInStatus> {
    const auth = appStore.getAuth();
    if (!auth.loggedIn) {
      return { checkedIn: false, continued: 0, sum: 0 };
    }

    try {
      const parsed = await this.requestJson('/nuke.php?__lib=check_in&__act=get_stat&__output=11', {
        method: 'POST',
        body: '',
      });
      const data = (parsed.data ?? parsed) as Record<string, unknown>;
      const info = (data['0'] ?? data) as Record<string, unknown>;
      const continued = Number(info.continued ?? 0);
      const sum = Number(info.sum ?? 0);
      const last = Number(info.last ?? 0);
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const checkedToday =
        flag(info.is_checked) || flag(info.checked) || last * 1000 >= todayStart.getTime();
      return {
        checkedIn: checkedToday,
        continued,
        sum,
      };
    } catch {
      const todayKey = localDay();
      return {
        checkedIn: appStore.getLastCheckInDate() === todayKey,
        continued: 0,
        sum: 0,
      };
    }
  }

  async doCheckIn(): Promise<CheckInStatus> {
    const parsed = await this.requestJson('/nuke.php?__lib=check_in&__act=check_in&__output=11', {
      method: 'POST',
      body: '',
    });
    checkMutation(parsed);
    const data = (parsed.data ?? parsed) as Record<string, unknown>;
    const info = (data['0'] ?? data) as Record<string, unknown>;
    const todayKey = localDay();
    appStore.setLastCheckInDate(todayKey);
    return {
      checkedIn: true,
      continued: Number(info.continued ?? 0),
      sum: Number(info.sum ?? 0),
      message: String(info['0'] ?? info.msg ?? '签到成功'),
    };
  }

  async toggleTopicFavor(tid: number, action: 'add' | 'del'): Promise<boolean> {
    const result = await this.requestJson('/nuke.php?__lib=topic_favor&__act=topic_favor&__output=11', {
      method: 'POST',
      body: encodeGbkForm({
        action,
        tid,
      }),
    });
    checkMutation(result);
    appStore.updateFavoriteTopics([tid], action === 'add');
    return action === 'add';
  }

  private async fetchUserAvatarFallback(uid: string): Promise<string> {
    try {
      const parsed = await this.requestJson('/nuke.php?__lib=ucp&__act=get_avatar&__output=11', {
        method: 'POST',
        body: encodeGbkForm({ uid }),
      });
      const data = (parsed.data ?? parsed) as Record<string, unknown>;
      return parseNgaAvatar(data['0']);
    } catch {
      return '';
    }
  }

  async getUserDetail(uid: string): Promise<UserProfile> {
    const cleanUid = String(uid ?? '').trim();
    if (!isNavigableUid(cleanUid)) {
      throw new NgaClientError('API_ERROR', '无效的用户 UID');
    }

    let profile: UserProfile | null = null;
    try {
      const parsed = await this.requestJson('/app_api.php?__lib=user&__act=detail', {
        method: 'POST',
        userAgent: MOBILE_UA,
        body: new URLSearchParams({ uid: cleanUid }).toString(),
      });
      const code = parsed.code !== undefined ? Number(parsed.code) : 0;
      const msg = parsed.msg ? stripHtmlTags(String(parsed.msg)) : '';
      if (code === 12 || code === 2048 || (code !== 0 && isAuthErrorMessage(msg, 200))) {
        throw new NgaClientError('AUTH_REQUIRED', msg || '当前未登录或登录已失效，请先登录 NGA 账号');
      }
      if (code !== 0) {
        throw new NgaClientError('API_ERROR', msg || `获取用户资料失败 (code ${code})`);
      }
      if (parsed.result && typeof parsed.result === 'object') {
        profile = parseUserProfilePayload(
          parsed.result as Record<string, unknown>,
          cleanUid,
          'app_api'
        );
      } else {
        throw new NgaClientError('PARSE_ERROR', '用户资料格式异常');
      }
    } catch (err) {
      if (err instanceof NgaClientError && err.code === 'AUTH_REQUIRED') {
        throw err;
      }
      const parsed = await this.requestJson('/nuke.php?__lib=ucp&__act=get&__output=11', {
        method: 'POST',
        body: encodeGbkForm({ uid: cleanUid }),
      });
      const data = (parsed.data ?? parsed) as Record<string, unknown>;
      const info = (data['0'] ?? data) as Record<string, unknown>;
      profile = parseUserProfilePayload(info, cleanUid, 'ucp');
    }

    if (!profile.avatar) {
      const fallbackAvatar = await this.fetchUserAvatarFallback(cleanUid);
      if (fallbackAvatar) {
        profile = { ...profile, avatar: fallbackAvatar };
      }
    }

    return profile;
  }

  async getUserTopics(uid: string, page = 1): Promise<TopicListResponse> {
    const cleanUid = String(uid ?? '').trim();
    if (!isNavigableUid(cleanUid)) {
      throw new NgaClientError('API_ERROR', '无效的用户 UID');
    }
    const safePage = Math.max(1, page);
    try {
      return await this.getTopicList({ authorId: cleanUid, page: safePage });
    } catch (err) {
      if (
        err instanceof NgaClientError &&
        err.code === 'API_ERROR' &&
        /没有.*主题|找不到.*主题|没有符合条件|无结果/i.test(err.message)
      ) {
        return {
          forumName: '用户主题',
          fid: 0,
          totalRows: 0,
          perPage: 35,
          page: safePage,
          totalPages: safePage,
          topics: [],
          subForums: [],
        };
      }
      throw err;
    }
  }

  async getUserReplies(uid: string, page = 1): Promise<UserReplyListResponse> {
    const cleanUid = String(uid ?? '').trim();
    if (!isNavigableUid(cleanUid)) {
      throw new NgaClientError('API_ERROR', '无效的用户 UID');
    }
    const safePage = Math.max(1, page);
    const queryParts = [
      '__output=11',
      '__inchst=UTF8',
      'searchpost=1',
      `authorid=${encodeURIComponent(cleanUid)}`,
      `page=${safePage}`,
    ];

    let parsed: Record<string, unknown>;
    try {
      parsed = await this.requestJson(`/thread.php?${queryParts.join('&')}`, {
        method: 'GET',
      });
    } catch (err) {
      if (err instanceof NgaClientError && err.code === 'PARSE_ERROR') {
        const fallbackQuery = queryParts.map((q) => (q === '__output=11' ? '__output=8' : q));
        parsed = await this.requestJson(`/thread.php?${fallbackQuery.join('&')}`, {
          method: 'GET',
        });
      } else if (
        err instanceof NgaClientError &&
        err.code === 'API_ERROR' &&
        /没有.*主题|找不到.*主题|没有符合条件|没有.*回复|无结果/i.test(err.message)
      ) {
        return {
          page: safePage,
          totalPages: safePage,
          totalRows: 0,
          perPage: 20,
          hasMore: false,
          items: [],
        };
      } else {
        throw err;
      }
    }

    const data = (parsed.data ?? parsed) as Record<string, unknown>;
    return parseUserReplyEntries(data, cleanUid, safePage);
  }

  async locatePost(pid: number): Promise<{ tid?: number; page: number }> {
    if (!Number.isInteger(pid) || pid <= 0) {
      return { page: 1 };
    }
    const baseUrl = this.getBaseUrl();
    let currentUrl = `${baseUrl}/read.php?pid=${pid}&to=1`;
    const doFetch = net?.fetch ? net.fetch.bind(net) : fetch;
    const auth = this.candidate ?? appStore.getAuth();
    const signal = AbortSignal.timeout(20000);
    const tempCookies = new Map<string, string>();

    try {
      for (let hop = 0; hop < 4; hop++) {
        checkRequestUrl(currentUrl);
        const headers: Record<string, string> = {
          'User-Agent': MOBILE_UA,
          Referer: `${baseUrl}/`,
        };
        const cookieStr = this.buildCookieHeader(tempCookies, auth);
        if (cookieStr) {
          headers.Cookie = cookieStr;
        }
        const res = await doFetch(currentUrl, {
          method: 'GET',
          headers,
          signal,
          credentials: 'omit',
          redirect: 'manual',
        });
        this.collectSetCookies(res, tempCookies);
        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get('location');
          if (!location) break;
          const located = parseLocatePostLocation(location, currentUrl);
          if (located) return located;
          currentUrl = new URL(location, currentUrl).toString();
          continue;
        }
        break;
      }
    } catch {
      // fall through to default page 1
    }
    return { page: 1 };
  }

  async fetchUserProfile(uid: string): Promise<Partial<AuthState>> {
    if (!uid) return {};
    try {
      const parsed = await this.requestJson('/nuke.php?__lib=ucp&__act=get&__output=11', {
        method: 'POST',
        body: encodeGbkForm({ uid }),
      });
      const data = (parsed.data ?? parsed) as Record<string, unknown>;
      const info = (data['0'] ?? data) as Record<string, unknown>;
      return {
        username: info.username ? decodeHtmlEntities(String(info.username)) : undefined,
        avatar: parseNgaAvatar(info.avatar),
      };
    } catch {
      return {};
    }
  }
}

export const ngaClient = new NgaClient();
