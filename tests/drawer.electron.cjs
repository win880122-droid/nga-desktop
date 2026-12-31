// Run with npm run build && npx electron tests/drawer.electron.cjs
const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path');

async function testDrawer() {
  ipcMain.handle('app:bootstrap', () => ({
    platform: process.platform,
    auth: { loggedIn: true, uid: '123' },
    settings: { theme: 'light', fontSize: 14 },
    favoriteForums: [],
  }));
  ipcMain.handle('nga:getCategories', () => []);
  ipcMain.handle('nga:syncFavoriteForums', () => []);
  ipcMain.handle('nga:getNotifications', () => ({ unreadCount: 0, items: [] }));
  ipcMain.handle('nga:getCheckInStatus', () => ({ checkedIn: false, continued: 0, sum: 0 }));

  const win = new BrowserWindow({
    width: 1120,
    height: 820,
    titleBarStyle: 'hiddenInset',
    webPreferences: { preload: path.resolve(__dirname, '../dist-electron/preload.cjs') },
  });
  await win.loadFile(path.resolve(__dirname, '../dist/index.html'));
  const run = (code) => win.webContents.executeJavaScript(code);
  const waitForCount = async (selector, expected) => {
    const count = () => run(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
    const deadline = Date.now() + 2000;
    while (await count() !== expected && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.equal(await count(), expected, selector);
  };

  await waitForCount('.user-pill-btn[title*="123"]', 1);
  for (let attempt = 0; attempt < 2; attempt++) {
    await run(`document.querySelector('.user-pill-btn').click()`);
    await waitForCount('.drawer-panel', 1);
    const [x, y] = await run(`(() => {
      const button = document.querySelector('.drawer-panel [aria-label="关闭"]');
      const rect = button.getBoundingClientRect();
      return [Math.round(rect.x + rect.width / 2), Math.round(rect.y + rect.height / 2)];
    })()`);
    for (const type of ['mouseDown', 'mouseUp']) {
      win.webContents.sendInputEvent({ type, x, y, button: 'left', clickCount: 1 });
    }
    await waitForCount('.drawer-backdrop', 0);
  }
}

app.whenReady().then(testDrawer).then(() => app.exit(0), (error) => {
  console.error(error);
  app.exit(1);
});
