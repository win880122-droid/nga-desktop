import { BrowserWindow, session } from 'electron';
import { AuthState } from '../shared/types';
import { appStore } from './store';
import { ngaClient } from './ngaClient';

let activeLoginWin: BrowserWindow | null = null;

async function extractAuthFromSession(targetSession: Electron.Session, baseUrl: string): Promise<{ uid: string; cid: string } | null> {
  const candidates = [baseUrl, 'https://bbs.nga.cn', 'https://ngabbs.com', 'https://nga.178.com'];
  let uid = '';
  let cid = '';

  for (const url of candidates) {
    try {
      const cookies = await targetSession.cookies.get({ url });
      for (const c of cookies) {
        const val = c.value?.trim() || '';
        if (c.name === 'ngaPassportUid' && val && !/^guest/i.test(val)) {
          uid = val;
        }
        if (c.name === 'ngaPassportCid' && val) cid = val;
      }
      if (uid && cid) return { uid, cid };
    } catch {
      // ignore invalid URL lookup
    }
  }

  const allCookies = await targetSession.cookies.get({});
  for (const c of allCookies) {
    const val = c.value?.trim() || '';
    if (c.name === 'ngaPassportUid' && val && !/^guest/i.test(val)) {
      uid = val;
    }
    if (c.name === 'ngaPassportCid' && val) cid = val;
  }
  return uid && cid && !/^guest/i.test(uid) ? { uid, cid } : null;
}

export function openLoginWindow(
  parentWindow: BrowserWindow | null,
  onSuccess: (auth: AuthState) => void
): void {
  if (activeLoginWin && !activeLoginWin.isDestroyed()) {
    activeLoginWin.focus();
    return;
  }

  const baseUrl = appStore.getSettings().baseUrl || 'https://bbs.nga.cn';
  const loginPartition = 'persist:nga-login';
  const loginSession = session.fromPartition(loginPartition);

  const win = new BrowserWindow({
    width: 480,
    height: 680,
    parent: parentWindow || undefined,
    modal: false,
    title: '登录 NGA 玩家社区',
    autoHideMenuBar: true,
    backgroundColor: '#EFF4F1',
    webPreferences: {
      partition: loginPartition,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  activeLoginWin = win;
  let completed = false;

  const tryFinalize = async () => {
    if (completed || win.isDestroyed()) return;
    const creds = await extractAuthFromSession(loginSession, baseUrl);
    if (!creds) return;
    completed = true;
    const initialAuth = appStore.setAuth({
      uid: creds.uid,
      cid: creds.cid,
      loggedIn: true,
    });
    const profile = await ngaClient.fetchUserProfile(creds.uid);
    const enriched = appStore.setAuth({
      ...initialAuth,
      ...profile,
      loggedIn: true,
    });
    onSuccess(enriched);
    if (!win.isDestroyed()) {
      win.close();
    }
  };

  const cookieListener = () => {
    void tryFinalize();
  };
  loginSession.cookies.on('changed', cookieListener);

  const pollTimer = setInterval(() => {
    void tryFinalize();
  }, 800);

  win.webContents.on('did-navigate', () => {
    void tryFinalize();
  });

  win.on('closed', () => {
    clearInterval(pollTimer);
    loginSession.cookies.removeListener('changed', cookieListener);
    activeLoginWin = null;
  });

  void win.loadURL(`${baseUrl}/nuke.php?__lib=login&__act=account&login`);
}
