import { contextBridge, ipcRenderer } from 'electron';
import {
  AppBootstrapState,
  AppSettings,
  AuthState,
  BrowseHistoryInput,
  BrowseHistoryItem,
  CheckInStatus,
  ForumCategory,
  ForumItem,
  GetThreadDetailParams,
  GetTopicListParams,
  NotificationsResponse,
  SubmitPostParams,
  ThreadDetailResponse,
  TopicListResponse,
  UserProfile,
  UserReplyListResponse,
  VotePostResult,
} from '../shared/types';

export interface NgaBridgeApi {
  platform: NodeJS.Platform;
  getBootstrap: () => Promise<AppBootstrapState>;
  getCategories: () => Promise<ForumCategory[]>;
  syncFavoriteForums: () => Promise<ForumItem[]>;
  toggleFavoriteForum: (forum: ForumItem) => Promise<{ favorites: ForumItem[]; added: boolean }>;
  getTopicList: (params: GetTopicListParams) => Promise<TopicListResponse>;
  getThreadDetail: (params: GetThreadDetailParams) => Promise<ThreadDetailResponse>;
  votePost: (tid: number, pid: number, value: 1 | -1) => Promise<VotePostResult>;
  submitPost: (params: SubmitPostParams) => Promise<{ ok: boolean; message: string }>;
  getNotifications: () => Promise<NotificationsResponse>;
  markNotificationsRead: () => Promise<void>;
  getCheckInStatus: () => Promise<CheckInStatus>;
  doCheckIn: () => Promise<CheckInStatus>;
  toggleTopicFavor: (tid: number, action: 'add' | 'del') => Promise<boolean>;
  getUserDetail: (uid: string) => Promise<UserProfile>;
  getUserTopics: (uid: string, page?: number) => Promise<TopicListResponse>;
  getUserReplies: (uid: string, page?: number) => Promise<UserReplyListResponse>;
  locatePost: (pid: number) => Promise<{ tid?: number; page: number }>;
  openLoginWindow: () => Promise<void>;
  setManualAuth: (uid: string, cid: string) => Promise<AuthState>;
  logout: () => Promise<AuthState>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  getBrowseHistory: () => Promise<BrowseHistoryItem[]>;
  addBrowseHistory: (input: BrowseHistoryInput) => Promise<BrowseHistoryItem[]>;
  removeBrowseHistory: (tid: number) => Promise<BrowseHistoryItem[]>;
  clearBrowseHistory: () => Promise<BrowseHistoryItem[]>;
  openExternal: (url: string) => Promise<void>;
  onAuthChanged: (listener: (auth: AuthState) => void) => () => void;
  onMenuAction: (listener: (action: string) => void) => () => void;
}

const api: NgaBridgeApi = {
  platform: process.platform,
  getBootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  getCategories: () => ipcRenderer.invoke('nga:getCategories'),
  syncFavoriteForums: () => ipcRenderer.invoke('nga:syncFavoriteForums'),
  toggleFavoriteForum: (forum) => ipcRenderer.invoke('nga:toggleFavoriteForum', forum),
  getTopicList: (params) => ipcRenderer.invoke('nga:getTopicList', params),
  getThreadDetail: (params) => ipcRenderer.invoke('nga:getThreadDetail', params),
  votePost: (tid, pid, value) => ipcRenderer.invoke('nga:votePost', tid, pid, value),
  submitPost: (params) => ipcRenderer.invoke('nga:submitPost', params),
  getNotifications: () => ipcRenderer.invoke('nga:getNotifications'),
  markNotificationsRead: () => ipcRenderer.invoke('nga:markNotificationsRead'),
  getCheckInStatus: () => ipcRenderer.invoke('nga:getCheckInStatus'),
  doCheckIn: () => ipcRenderer.invoke('nga:doCheckIn'),
  toggleTopicFavor: (tid, action) => ipcRenderer.invoke('nga:toggleTopicFavor', tid, action),
  getUserDetail: (uid) => ipcRenderer.invoke('nga:getUserDetail', uid),
  getUserTopics: (uid, page) => ipcRenderer.invoke('nga:getUserTopics', uid, page),
  getUserReplies: (uid, page) => ipcRenderer.invoke('nga:getUserReplies', uid, page),
  locatePost: (pid) => ipcRenderer.invoke('nga:locatePost', pid),
  openLoginWindow: () => ipcRenderer.invoke('auth:openLoginWindow'),
  setManualAuth: (uid, cid) => ipcRenderer.invoke('auth:setManual', uid, cid),
  logout: () => ipcRenderer.invoke('auth:logout'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  getBrowseHistory: () => ipcRenderer.invoke('history:get'),
  addBrowseHistory: (input) => ipcRenderer.invoke('history:add', input),
  removeBrowseHistory: (tid) => ipcRenderer.invoke('history:remove', tid),
  clearBrowseHistory: () => ipcRenderer.invoke('history:clear'),
  openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
  onAuthChanged: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, auth: AuthState) => listener(auth);
    ipcRenderer.on('auth:changed', handler);
    return () => ipcRenderer.removeListener('auth:changed', handler);
  },
  onMenuAction: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, action: string) => listener(action);
    ipcRenderer.on('app:menuAction', handler);
    return () => ipcRenderer.removeListener('app:menuAction', handler);
  },
};

contextBridge.exposeInMainWorld('nga', api);
