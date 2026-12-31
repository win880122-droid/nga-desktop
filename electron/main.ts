import { app, BrowserWindow, ipcMain, Menu, MenuItemConstructorOptions, session, shell } from 'electron';
import path from 'node:path';
import {
  AppSettings,
  BrowseHistoryInput,
  ForumItem,
  GetThreadDetailParams,
  GetTopicListParams,
  SubmitPostParams,
} from '../shared/types';
import { appStore } from './store';
import { NgaClientError, ngaClient } from './ngaClient';
import { openLoginWindow } from './authWindow';

let mainWindow: BrowserWindow | null = null;

function broadcastMenuAction(action: string): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app:menuAction', action);
  }
}

function buildAppMenu(): void {
  const isMac = process.platform === 'darwin';
  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const, label: '关于 NGA玩家社区' },
              { type: 'separator' as const },
              {
                label: '偏好设置…',
                accelerator: 'CmdOrCtrl+,',
                click: () => broadcastMenuAction('settings'),
              },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const, label: '隐藏 NGA玩家社区' },
              { role: 'hideOthers' as const, label: '隐藏其他' },
              { role: 'unhide' as const, label: '显示全部' },
              { type: 'separator' as const },
              { role: 'quit' as const, label: '退出' },
            ],
          },
        ]
      : []),
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '浏览',
      submenu: [
        {
          label: '返回上一页',
          accelerator: 'CmdOrCtrl+[',
          click: () => broadcastMenuAction('back'),
        },
        {
          label: '刷新当前页',
          accelerator: 'CmdOrCtrl+R',
          click: () => broadcastMenuAction('refresh'),
        },
        {
          label: '返回首页',
          accelerator: 'CmdOrCtrl+Shift+H',
          click: () => broadcastMenuAction('home'),
        },
        {
          label: '浏览历史',
          accelerator: 'CmdOrCtrl+Y',
          click: () => broadcastMenuAction('history'),
        },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '切换全屏' },
        { role: 'toggleDevTools', label: '开发者工具' },
      ],
    },
    {
      label: '窗口',
      submenu: [
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
        ...(isMac ? [{ type: 'separator' as const }, { role: 'front' as const, label: '前置全部窗口' }] : [{ role: 'close' as const, label: '关闭窗口' }]),
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function createMainWindow(): BrowserWindow {
  const isMac = process.platform === 'darwin';
  const win = new BrowserWindow({
    width: 1120,
    height: 820,
    minWidth: 780,
    minHeight: 580,
    title: 'NGA玩家社区',
    backgroundColor: '#D8E2DE',
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: isMac ? { x: 14, y: 12 } : undefined,
    autoHideMenuBar: !isMac,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  return win;
}

function registerSessionRefererHook(): void {
  const filter = {
    urls: ['*://*.nga.cn/*', '*://*.nga.178.com/*', '*://*.ngabbs.com/*'],
  };
  session.defaultSession.webRequest.onBeforeSendHeaders(filter, (details, callback) => {
    const baseUrl = appStore.getSettings().baseUrl || 'https://bbs.nga.cn';
    details.requestHeaders.Referer = `${baseUrl}/`;
    callback({ requestHeaders: details.requestHeaders });
  });
}

function serializeIpcError(err: unknown): Error {
  if (err instanceof NgaClientError) {
    return new Error(JSON.stringify({ code: err.code, message: err.message }));
  }
  const msg = err instanceof Error ? err.message : String(err);
  return new Error(JSON.stringify({ code: 'API_ERROR', message: msg }));
}

function registerIpcHandlers(): void {
  ipcMain.handle('app:bootstrap', () => ({
    auth: { ...appStore.getAuth(), cid: '' },
    settings: appStore.getSettings(),
    favoriteForums: appStore.getFavoriteForums(),
    browseHistory: appStore.getBrowseHistory(),
    platform: process.platform,
  }));

  ipcMain.handle('nga:getCategories', async () => {
    try {
      return await ngaClient.getCategories();
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:syncFavoriteForums', async () => {
    try {
      return await ngaClient.syncFavoriteForums();
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:toggleFavoriteForum', async (_e, forum: ForumItem) => {
    try {
      return await ngaClient.toggleFavoriteForum(forum);
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:getTopicList', async (_e, params: GetTopicListParams) => {
    try {
      return await ngaClient.getTopicList(params);
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:getThreadDetail', async (_e, params: GetThreadDetailParams) => {
    try {
      return await ngaClient.getThreadDetail(params);
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:votePost', async (_e, tid: number, pid: number, value: 1 | -1) => {
    try {
      return await ngaClient.votePost(tid, pid, value);
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:submitPost', async (_e, params: SubmitPostParams) => {
    try {
      return await ngaClient.submitPost(params);
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:getNotifications', async () => {
    try {
      return await ngaClient.getNotifications();
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:markNotificationsRead', async () => {
    await ngaClient.markNotificationsRead();
  });

  ipcMain.handle('nga:getCheckInStatus', async () => {
    try {
      return await ngaClient.getCheckInStatus();
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:doCheckIn', async () => {
    try {
      return await ngaClient.doCheckIn();
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:toggleTopicFavor', async (_e, tid: number, action: 'add' | 'del') => {
    try {
      return await ngaClient.toggleTopicFavor(tid, action);
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:getUserDetail', async (_e, uid: string) => {
    try {
      return await ngaClient.getUserDetail(uid);
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:getUserTopics', async (_e, uid: string, page?: number) => {
    try {
      return await ngaClient.getUserTopics(uid, page);
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:getUserReplies', async (_e, uid: string, page?: number) => {
    try {
      return await ngaClient.getUserReplies(uid, page);
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('nga:locatePost', async (_e, pid: number) => {
    try {
      return await ngaClient.locatePost(pid);
    } catch (err) {
      throw serializeIpcError(err);
    }
  });

  ipcMain.handle('auth:openLoginWindow', () => {
    openLoginWindow(mainWindow, (auth) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('auth:changed', { ...auth, cid: '' });
      }
    });
  });

  ipcMain.handle('auth:setManual', async (_e, uid: string, cid: string) => {
    const previous = appStore.getAuth();
    const verified = await ngaClient.validateLogin(uid.trim(), cid.trim());
    if (appStore.getAuth() !== previous) throw new Error('登录状态已改变');
    const enriched = { ...appStore.setAuth(verified), cid: '' };
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('auth:changed', enriched);
    }
    return enriched;
  });

  ipcMain.handle('auth:logout', async () => {
    const cleared = appStore.clearAuth();
    const loginSession = session.fromPartition('persist:nga-login');
    await loginSession.clearStorageData({ storages: ['cookies'] }).catch(() => undefined);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('auth:changed', cleared);
    }
    return cleared;
  });

  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => {
    return appStore.updateSettings(patch);
  });

  ipcMain.handle('history:get', () => appStore.getBrowseHistory());

  ipcMain.handle('history:add', (_e, input: BrowseHistoryInput) => appStore.addBrowseHistory(input));

  ipcMain.handle('history:remove', (_e, tid: number) => appStore.removeBrowseHistory(tid));

  ipcMain.handle('history:clear', () => appStore.clearBrowseHistory());

  ipcMain.handle('app:openExternal', async (_e, rawUrl: string) => {
    if (/^https?:\/\//i.test(rawUrl)) {
      await shell.openExternal(rawUrl);
    }
  });
}

async function cleanupStaleGuestCookies(): Promise<void> {
  try {
    const cookies = await session.defaultSession.cookies.get({ name: 'ngaPassportUid' });
    for (const c of cookies) {
      if (/^guest/i.test(c.value || '')) {
        const host = (c.domain || 'bbs.nga.cn').replace(/^\./, '');
        const url = `${c.secure ? 'https' : 'http'}://${host}${c.path || '/'}`;
        await session.defaultSession.cookies.remove(url, c.name).catch(() => undefined);
      }
    }
  } catch {
    // ignore cleanup failures
  }
}

app.whenReady().then(() => {
  buildAppMenu();
  registerSessionRefererHook();
  registerIpcHandlers();
  void cleanupStaleGuestCookies();
  mainWindow = createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
