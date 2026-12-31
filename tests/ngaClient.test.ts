import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const mock = vi.hoisted(() => ({ dir: '', fetch: vi.fn(), available: true }));
vi.mock('electron', () => ({
  app: { getPath: () => mock.dir },
  net: { fetch: mock.fetch },
  safeStorage: {
    isEncryptionAvailable: () => mock.available,
    getSelectedStorageBackend: () => 'test',
    encryptString: (text: string) => Buffer.from(text),
    decryptString: (buffer: Buffer) => buffer.toString(),
  },
}));

const session = { uid: '101', cid: 'test-only-value', loggedIn: true };
const config = () => path.join(mock.dir, 'nga-config.json');
const response = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

beforeEach(() => {
  vi.resetModules();
  mock.fetch.mockReset();
  mock.available = true;
  mock.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nga-test-'));
});

afterEach(() => {
  vi.useRealTimers();
  fs.rmSync(mock.dir, { recursive: true, force: true });
});

describe('account storage', () => {
  it('migrates legacy credentials and preserves empty favorites through reload', async () => {
    fs.writeFileSync(config(), JSON.stringify({ auth: session, favoriteForums: [] }));
    const { appStore } = await import('../electron/store');
    expect(appStore.getAuth()).toMatchObject(session);
    expect(fs.readFileSync(config(), 'utf8')).not.toContain(session.cid);
    vi.resetModules();
    const reloaded = (await import('../electron/store')).appStore;
    expect(reloaded.getAuth()).toMatchObject(session);
    expect(reloaded.getFavoriteForums()).toEqual([]);
    reloaded.clearAuth();
    expect(JSON.parse(fs.readFileSync(config(), 'utf8')).encryptedAuth).toBeUndefined();
  });

  it('keeps credentials in memory when OS encryption is unavailable', async () => {
    mock.available = false;
    const { appStore } = await import('../electron/store');
    appStore.setAuth(session);
    expect(appStore.getAuth()).toMatchObject(session);
    expect(fs.readFileSync(config(), 'utf8')).not.toContain(session.cid);
    vi.resetModules();
    expect((await import('../electron/store')).appStore.getAuth().loggedIn).toBe(false);
  });

  it('isolates favorites and check-in dates and restricts site settings', async () => {
    const { appStore } = await import('../electron/store');
    appStore.setAuth(session);
    appStore.setFavoriteForums([]);
    appStore.setLastCheckInDate('2026-12-01');
    appStore.updateFavoriteTopics([55], true);
    appStore.setAuth({ ...session, uid: '102' });
    expect(appStore.getLastCheckInDate()).toBeUndefined();
    expect(appStore.isFavoriteTopic(55)).toBe(false);
    expect(appStore.getFavoriteForums().length).toBeGreaterThan(0);
    appStore.setAuth(session);
    expect(appStore.getFavoriteForums()).toEqual([]);
    expect(appStore.isFavoriteTopic(55)).toBe(true);
    expect(appStore.updateSettings({ baseUrl: 'http://example.invalid' }).baseUrl).toBe('https://bbs.nga.cn');
  });
});

describe('NGA client', () => {
  const reply = { action: 'reply' as const, tid: 1, content: 'test' };
  it.each([[200, ''], [200, '<html>请输入验证码</html>'], [500, '{}'], [401, '{}'],
    [200, '{"error":1,"msg":"操作成功"}'], [200, '{}'], [200, '{"code":2,"msg":"失败"}']] as const)(
    'rejects unconfirmed posts (HTTP %i, %s)', async (status, body) => {
      const { ngaClient } = await import('../electron/ngaClient');
      mock.fetch.mockResolvedValueOnce(response(body, status));
      await expect(ngaClient.submitPost(reply)).rejects.toThrow();
    }
  );

  it('accepts confirmed JSON and HTML posts', async () => {
    const { ngaClient } = await import('../electron/ngaClient');
    for (const body of ['{"data":{"__MESSAGE":["发帖完毕"]}}', '<p>发布成功</p>', '{"success":true}']) {
      mock.fetch.mockResolvedValueOnce(response(body));
      await expect(ngaClient.submitPost(reply)).resolves.toMatchObject({ ok: true });
    }
  });

  it('rejects an untrusted redirect before a second request', async () => {
    const { ngaClient } = await import('../electron/ngaClient');
    mock.fetch.mockResolvedValueOnce(new Response(null, {
      status: 302, headers: { location: 'https://example.invalid/' },
    }));
    await expect(ngaClient.submitPost(reply)).rejects.toThrow('拦截');
    expect(mock.fetch).toHaveBeenCalledTimes(1);
  });

  it('validates a candidate session without replacing the current account', async () => {
    const { appStore } = await import('../electron/store');
    const { ngaClient } = await import('../electron/ngaClient');
    appStore.setAuth(session);
    mock.fetch.mockResolvedValueOnce(response('{}'));
    await expect(ngaClient.validateLogin('102', 'candidate')).rejects.toThrow();
    expect(appStore.getAuth()).toMatchObject(session);
    mock.fetch.mockResolvedValueOnce(response('{"data":[{"unread":0}]}'))
      .mockResolvedValueOnce(response('{"data":[{"username":"Test"}]}'));
    await expect(ngaClient.validateLogin('102', 'candidate')).resolves.toMatchObject({ username: 'Test' });
    expect(appStore.getAuth()).toMatchObject(session);
  });

  it('keeps favorites on failed updates and accepts an explicitly empty remote list', async () => {
    const { appStore } = await import('../electron/store');
    const { ngaClient } = await import('../electron/ngaClient');
    appStore.setAuth(session);
    const previous = appStore.getFavoriteForums();
    mock.fetch.mockResolvedValueOnce(response('{"error":["失败"]}'));
    await expect(ngaClient.toggleFavoriteForum(previous[0])).rejects.toThrow();
    expect(appStore.getFavoriteForums()).toEqual(previous);
    mock.fetch.mockResolvedValueOnce(response('{"data":[[]]}'));
    expect(await ngaClient.syncFavoriteForums()).toEqual([]);
  });

  it('restores topic favorites when the thread response omits the flag', async () => {
    const { appStore } = await import('../electron/store');
    const { ngaClient } = await import('../electron/ngaClient');
    appStore.setAuth(session);
    mock.fetch.mockResolvedValueOnce(response('{"code":0}'))
      .mockResolvedValueOnce(response('{"result":[]}'))
      .mockResolvedValueOnce(response('{"result":[],"favorited":"0"}'));
    await ngaClient.toggleTopicFavor(55, 'add');
    expect((await ngaClient.getThreadDetail({ tid: 55 })).favorited).toBe(true);
    expect((await ngaClient.getThreadDetail({ tid: 55 })).favorited).toBe(false);
  });

  it('uses the local calendar day and treats string zero as unchecked', async () => {
    const { appStore } = await import('../electron/store');
    const { ngaClient } = await import('../electron/ngaClient');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 1, 0, 15));
    appStore.setAuth(session);
    mock.fetch.mockResolvedValueOnce(response('{"data":[{"checked":"0"}]}'))
      .mockResolvedValueOnce(response('{"data":[{"msg":"签到成功"}]}'));
    expect((await ngaClient.getCheckInStatus()).checkedIn).toBe(false);
    await ngaClient.doCheckIn();
    expect(appStore.getLastCheckInDate()).toBe('2026-12-01');
  });
});
