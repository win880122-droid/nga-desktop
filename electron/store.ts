import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { AppSettings, AuthState, BrowseHistoryInput, BrowseHistoryItem, ForumItem } from '../shared/types';
import {
  removeBrowseHistoryItem,
  sanitizeBrowseHistory,
  upsertBrowseHistory,
} from '../shared/history';

export interface PersistedData {
  auth: AuthState;
  settings: AppSettings;
  favoriteForums: ForumItem[];
  browseHistory: BrowseHistoryItem[];
  lastCheckInDate?: string;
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
  browseHistory: [],
};

function getConfigPath(): string {
  return path.join(app.getPath('userData'), 'nga-config.json');
}

class AppStore {
  private cache: PersistedData | null = null;

  private load(): PersistedData {
    if (this.cache) return this.cache;
    const file = getConfigPath();
    try {
      if (fs.existsSync(file)) {
        const raw = fs.readFileSync(file, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedData>;
        const loadedUid = (parsed.auth?.uid || '').trim();
        const loadedCid = (parsed.auth?.cid || '').trim();
        const validAuth = Boolean(loadedUid && loadedCid && !/^guest/i.test(loadedUid));
        this.cache = {
          auth: {
            ...DEFAULT_DATA.auth,
            ...(validAuth ? parsed.auth : {}),
            loggedIn: validAuth,
          },
          settings: {
            ...DEFAULT_DATA.settings,
            ...(parsed.settings || {}),
          },
          favoriteForums:
            Array.isArray(parsed.favoriteForums) && parsed.favoriteForums.length > 0
              ? parsed.favoriteForums
              : DEFAULT_FAVORITE_FORUMS,
          browseHistory: sanitizeBrowseHistory(parsed.browseHistory),
          lastCheckInDate: parsed.lastCheckInDate,
        };
        return this.cache;
      }
    } catch {
      // fall through to defaults
    }
    this.cache = structuredClone(DEFAULT_DATA);
    return this.cache;
  }

  private save(data: PersistedData): void {
    this.cache = data;
    const file = getConfigPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  }

  getAuth(): AuthState {
    return this.load().auth;
  }

  setAuth(auth: AuthState): AuthState {
    const data = this.load();
    const uid = auth.uid.trim();
    const cid = auth.cid.trim();
    const valid = Boolean(uid && cid && !/^guest/i.test(uid));
    const next: AuthState = {
      uid: valid ? uid : '',
      cid: valid ? cid : '',
      username: valid ? auth.username : undefined,
      avatar: valid ? auth.avatar : undefined,
      loggedIn: valid,
    };
    this.save({ ...data, auth: next });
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
      baseUrl: (patch.baseUrl || data.settings.baseUrl || 'https://bbs.nga.cn').replace(/\/+$/, ''),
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
