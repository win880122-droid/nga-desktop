import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { AppSettings, AuthState, BrowseHistoryInput, BrowseHistoryItem, ForumItem } from '../shared/types';
import {
  removeBrowseHistoryItem,
  sanitizeBrowseHistory,
  upsertBrowseHistory,
} from '../shared/history';

interface AccountData {
  favoriteForums: ForumItem[];
  lastCheckInDate?: string;
  favoriteTopics: number[];
}

export interface PersistedData extends AccountData {
  accounts: Record<string, AccountData>;
  auth: AuthState;
  settings: AppSettings;
  browseHistory: BrowseHistoryItem[];
}

const DEFAULT_FAVORITE_FORUMS: ForumItem[] = [
  {
    fid: -7,
    id: '-7',
    name: '网事杂谈',
    iconUrl: 'https://img4.nga.cn/ngabbs/nga_classic/f/app/-7.png',
  },
  {
    fid: -7955747,
    id: '-7955747',
    name: '生活万象',
    info: '晴风村',
    iconUrl: 'https://img4.nga.cn/ngabbs/nga_classic/f/app/-7955747.png',
  },
  {
    fid: -343809,
    id: '-343809',
    name: '寂寞的车',
    info: '车迷俱乐部',
    iconUrl: 'https://img4.nga.cn/ngabbs/nga_classic/f/app/-343809.png',
  },
  {
    fid: 436,
    id: '436',
    name: '消费电子 IT新闻',
    iconUrl: 'https://img4.nga.cn/ngabbs/nga_classic/f/app/436.png',
  },
  {
    fid: -576177,
    id: '-576177',
    name: '音乐影视',
    iconUrl: 'https://img4.nga.cn/ngabbs/nga_classic/f/app/-576177.png',
  },
  {
    fid: 650,
    id: '650',
    name: '原神',
    iconUrl: 'https://img4.nga.cn/ngabbs/nga_classic/f/app/650.png',
  },
  {
    fid: 854,
    id: '854',
    name: '鸣潮',
    iconUrl: 'https://img4.nga.cn/ngabbs/nga_classic/f/app/854.png',
  },
];

const DEFAULT_DATA: PersistedData = {
  auth: {
    uid: '',
    cid: '',
    loggedIn: false,
  },
  settings: {
    theme: 'sage',
    fontSize: 15,
    baseUrl: 'https://bbs.nga.cn',
    autoCheckIn: false,
    showSignatures: false,
    showImages: true,
  },
  favoriteForums: DEFAULT_FAVORITE_FORUMS,
  accounts: {},
  favoriteTopics: [],
  browseHistory: [],
};

function getConfigPath(): string {
  return path.join(app.getPath('userData'), 'nga-config.json');
}

export function trustedBaseUrl(value?: string): string {
  return value === 'https://ngabbs.com' ? value : 'https://bbs.nga.cn';
}

function canEncrypt(): boolean {
  return safeStorage.isEncryptionAvailable() &&
    (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
}

class AppStore {
  private encryptedAuth?: string;
  private cache: PersistedData | null = null;

  private load(): PersistedData {
    if (this.cache) return this.cache;
    const file = getConfigPath();
    if (!fs.existsSync(file)) {
      this.cache = structuredClone(DEFAULT_DATA);
      return this.cache;
    }
    let parsed: Partial<PersistedData> & { encryptedAuth?: string };
    try {
      parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!parsed || typeof parsed !== 'object') throw new SyntaxError('无效配置');
    } catch (err) {
      if (!(err instanceof SyntaxError)) throw err;
      fs.renameSync(file, file + '.corrupt-' + Date.now());
      this.cache = structuredClone(DEFAULT_DATA);
      return this.cache;
    }
    this.encryptedAuth = parsed.encryptedAuth;
    let auth = parsed.auth;
    if (this.encryptedAuth) {
      try {
        auth = JSON.parse(safeStorage.decryptString(Buffer.from(this.encryptedAuth, 'base64')));
      } catch {
        // Keep the encrypted session intact if the OS keyring is temporarily locked.
        auth = undefined;
      }
    }
    const session = auth && /^[1-9]\d*$/.test(auth.uid) && auth.cid && !/[\s;]/.test(auth.cid)
      ? { ...auth, loggedIn: true }
      : DEFAULT_DATA.auth;
    const accounts = parsed.accounts || {};
    const active = accounts[session.uid || 'guest'];
    const legacy = !parsed.accounts;
    const data: PersistedData = {
      accounts,
      auth: session,
      settings: {
        ...DEFAULT_DATA.settings,
        ...parsed.settings,
        baseUrl: trustedBaseUrl(parsed.settings?.baseUrl),
      },
      favoriteForums: active?.favoriteForums ??
        (legacy && Array.isArray(parsed.favoriteForums) ? parsed.favoriteForums : DEFAULT_FAVORITE_FORUMS),
      favoriteTopics: active?.favoriteTopics ?? [],
      lastCheckInDate: active?.lastCheckInDate ?? (legacy ? parsed.lastCheckInDate : undefined),
      browseHistory: sanitizeBrowseHistory(parsed.browseHistory),
    };
    if (parsed.auth) return this.save(data);
    this.cache = data;
    return data;
  }

  private save(data: PersistedData): PersistedData {
    const { auth, accounts, favoriteForums, lastCheckInDate, favoriteTopics, ...common } = data;
    const nextAccounts = {
      ...accounts,
      [auth.uid || 'guest']: { favoriteForums, lastCheckInDate, favoriteTopics },
    };
    let encryptedAuth = this.encryptedAuth;
    if (auth.loggedIn && auth !== this.cache?.auth) {
      encryptedAuth = canEncrypt()
        ? safeStorage.encryptString(JSON.stringify(auth)).toString('base64')
        : undefined;
    } else if (this.cache && auth !== this.cache.auth) {
      encryptedAuth = undefined;
    }
    const file = getConfigPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temporary = file + '.' + process.pid + '.tmp';
    try {
      fs.writeFileSync(temporary, JSON.stringify({ ...common, accounts: nextAccounts, encryptedAuth }), {
        mode: 0o600,
      });
      fs.renameSync(temporary, file);
    } finally {
      fs.rmSync(temporary, { force: true });
    }
    this.encryptedAuth = encryptedAuth;
    this.cache = { ...data, accounts: nextAccounts };
    return this.cache;
  }

  getAuth(): AuthState {
    return this.load().auth;
  }

  setAuth(auth: AuthState): AuthState {
    const data = this.load();
    const uid = auth.uid.trim();
    const cid = auth.cid.trim();
    const valid = Boolean(/^[1-9]\d*$/.test(uid) && cid && !/[\s;]/.test(cid));
    const next: AuthState = {
      uid: valid ? uid : '',
      cid: valid ? cid : '',
      username: valid ? auth.username : undefined,
      avatar: valid ? auth.avatar : undefined,
      loggedIn: valid,
    };
    const account = data.accounts[next.uid || 'guest'];
    this.save({
      ...data,
      auth: next,
      favoriteForums: account?.favoriteForums ?? DEFAULT_FAVORITE_FORUMS,
      favoriteTopics: account?.favoriteTopics ?? [],
      lastCheckInDate: account?.lastCheckInDate,
    });
    return next;
  }

  clearAuth(): AuthState {
    return this.setAuth({ uid: '', cid: '', loggedIn: false });
  }

  getSettings(): AppSettings {
    return this.load().settings;
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const data = this.load();
    const next: AppSettings = {
      ...data.settings,
      ...patch,
      fontSize: Math.min(22, Math.max(12, Number(patch.fontSize ?? data.settings.fontSize) || 15)),
      baseUrl: trustedBaseUrl(patch.baseUrl ?? data.settings.baseUrl),
    };
    this.save({ ...data, settings: next });
    return next;
  }

  getFavoriteForums(): ForumItem[] {
    return this.load().favoriteForums;
  }

  setFavoriteForums(forums: ForumItem[]): ForumItem[] {
    const data = this.load();
    const dedup = new Map<string, ForumItem>();
    for (const f of forums) {
      dedup.set(String(f.stid ?? f.fid), f);
    }
    const next = Array.from(dedup.values());
    this.save({ ...data, favoriteForums: next });
    return next;
  }

  toggleFavoriteForum(forum: ForumItem): { favorites: ForumItem[]; added: boolean } {
    const current = this.getFavoriteForums();
    const key = String(forum.stid ?? forum.fid);
    const exists = current.some((f) => String(f.stid ?? f.fid) === key);
    if (exists) {
      const next = current.filter((f) => String(f.stid ?? f.fid) !== key);
      return { favorites: this.setFavoriteForums(next), added: false };
    }
    return { favorites: this.setFavoriteForums([...current, forum]), added: true };
  }

  isFavoriteTopic(tid: number): boolean {
    return this.load().favoriteTopics.includes(tid);
  }

  updateFavoriteTopics(tids: number[], added: boolean): void {
    const data = this.load();
    const topics = new Set(data.favoriteTopics);
    for (const tid of tids) {
      if (added) topics.add(tid);
      else topics.delete(tid);
    }
    if (topics.size !== data.favoriteTopics.length) {
      this.save({ ...data, favoriteTopics: [...topics] });
    }
  }

  getLastCheckInDate(): string | undefined {
    return this.load().lastCheckInDate;
  }

  setLastCheckInDate(dateStr: string): void {
    const data = this.load();
    this.save({ ...data, lastCheckInDate: dateStr });
  }

  getBrowseHistory(): BrowseHistoryItem[] {
    return this.load().browseHistory;
  }

  addBrowseHistory(input: BrowseHistoryInput): BrowseHistoryItem[] {
    const data = this.load();
    const next = upsertBrowseHistory(data.browseHistory, input);
    this.save({ ...data, browseHistory: next });
    return next;
  }

  removeBrowseHistory(tid: number): BrowseHistoryItem[] {
    const data = this.load();
    const next = removeBrowseHistoryItem(data.browseHistory, tid);
    this.save({ ...data, browseHistory: next });
    return next;
  }

  clearBrowseHistory(): BrowseHistoryItem[] {
    const data = this.load();
    this.save({ ...data, browseHistory: [] });
    return [];
  }
}

export const appStore = new AppStore();
