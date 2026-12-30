import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { PROTOCOL_VERSION } from '@cc-tunnel/protocol';
import type { AccountState } from '@cc-tunnel/protocol';
import { screenshots } from './helpers.ts';

test('setup token can be configured before any session, stays masked, and ordinary browser login still works after logout', async ({
  page,
}) => {
  let account: AccountState = { loggedIn: false, authMethod: 'none', login: null };
  const received: { type: string; token?: string; code?: string; method?: string }[] = [];
  let failSave = true;
  await page.routeWebSocket('ws://127.0.0.1:18921/ws', (route) => {
    const reply = (value: unknown) => route.send(JSON.stringify(value));
    route.onMessage((raw) => {
      const message = JSON.parse(String(raw));
      if (message.type === 'device') return;
      if (message.type === 'auth') {
        reply({
          type: 'ready',
          protocolVersion: PROTOCOL_VERSION,
          serverDeviceId: '00000000-0000-4000-8000-000000000001',
          version: '0.3.14',
          connectionId: randomUUID(),
          adapter: 'claude-code',
          projects: [],
          sessions: [],
        });
        return;
      }
      if (message.type.startsWith('account.')) received.push(message);
      if (message.type === 'account.token') {
        if (failSave) {
          reply({
            type: 'response',
            requestId: message.requestId,
            ok: false,
            message: '测试保存失败',
          });
          return;
        }
        account = { loggedIn: true, authMethod: 'oauth_token', login: null };
      }
      if (message.type === 'account.logout')
        account = { loggedIn: false, authMethod: 'none', login: null };
      if (message.type === 'account.login')
        account = {
          ...account,
          login: { url: 'https://claude.ai/oauth/authorize?test=fixture', method: message.method },
        };
      if (message.type === 'account.code') {
        if (account.login?.method === 'setup-token')
          reply({ type: 'account.token.created', token: 'generated-token-fixture', saved: true });
        account =
          account.login?.method === 'setup-token'
            ? { loggedIn: true, authMethod: 'oauth_token', login: null }
            : {
                loggedIn: true,
                authMethod: 'claude.ai',
                email: 'fixture@example.invalid',
                login: null,
              };
      }
      if (message.type.startsWith('account.')) reply({ type: 'account.state', ...account });
      reply({ type: 'response', requestId: message.requestId, ok: true });
    });
  });
  await page.goto('/');
  await page.getByLabel('服务地址', { exact: true }).fill('ws://127.0.0.1:18921/ws');
  await page.getByLabel('服务凭据', { exact: true }).fill('test-only-account-connection-token');
  await page.getByRole('button', { name: '连接', exact: true }).click();
  await page.getByRole('button', { name: '设置与账号', exact: true }).click();
  await page.getByRole('menuitem', { name: '设置', exact: true }).click();
  await page
    .getByRole('navigation', { name: '设置分类' })
    .getByRole('button', { name: '账号与额度', exact: true })
    .click();
  await expect(page.getByRole('button', { name: '普通登录', exact: true })).toBeVisible();
  await page.screenshot({ path: resolve(screenshots, 'account-login-options.png') });
  await page.getByRole('button', { name: 'Setup token 登录', exact: true }).click();
  const form = page.getByRole('form', { name: '使用 setup token', exact: true });
  const token = form.getByLabel('Setup token', { exact: true });
  await expect(token).toHaveAttribute('type', 'password');
  await token.fill('cancelled-token');
  await form.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: 'Setup token 登录', exact: true }).click();
  await expect(token).toHaveValue('');
  const save = form.getByRole('button', { name: '保存并使用', exact: true });
  // The authorization page's code pasted here instead of in step 2 is told at once and cannot be saved.
  await token.fill('aBcD1234efGh#5678state');
  await expect(form.getByRole('alert')).toContainText('这是授权页的代码，不是令牌');
  await expect(save).toBeDisabled();
  await page.screenshot({ path: resolve(screenshots, 'setup-token-code-pasted.png') });
  await token.fill('not-a-token');
  await expect(form.getByRole('alert')).toContainText('令牌以 sk-ant-oat 开头');
  await expect(save).toBeDisabled();
  await token.fill('sk-ant-o');
  await expect(form.getByRole('alert')).toHaveCount(0);
  await token.fill('sk-ant-oat01-fixture');
  await page.screenshot({ path: resolve(screenshots, 'setup-token-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: resolve(screenshots, 'setup-token-narrow.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await form.getByRole('button', { name: '保存并使用', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('测试保存失败');
  await expect(token).toHaveValue('sk-ant-oat01-fixture');
  failSave = false;
  await form.getByRole('button', { name: '保存并使用', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Setup token 已配置', exact: true }),
  ).toBeVisible();
  await expect(form).toHaveCount(0);
  expect(
    received.filter((item) => item.type === 'account.token').map((item) => item.token),
  ).toEqual(['sk-ant-oat01-fixture', 'sk-ant-oat01-fixture']);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'sk-ant-oat01-fixture',
  );
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  const confirm = page.getByRole('group', { name: '确认退出登录', exact: true });
  await expect(confirm).toContainText('移除服务端保存的 setup token');
  await confirm.getByRole('button', { name: '退出登录', exact: true }).click();
  await page.getByRole('button', { name: 'Setup token 登录', exact: true }).click();
  await page.getByRole('button', { name: '生成 setup token', exact: true }).click();
  const generated = page.getByRole('form', { name: '登录 Claude 账号', exact: true });
  await expect(generated).toContainText('正在通过服务端生成 setup token');
  await generated.getByLabel('授权码', { exact: true }).fill('generated#fixture-state');
  await generated.getByRole('button', { name: '完成登录', exact: true }).click();
  const tokenDialog = page.getByRole('dialog');
  await expect(
    tokenDialog.getByRole('heading', { name: 'Setup token 已生成', exact: true }),
  ).toBeVisible();
  await expect(tokenDialog.getByLabel('生成的 setup token')).toHaveValue('generated-token-fixture');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await tokenDialog.getByRole('button', { name: '复制 token', exact: true }).click();
  await expect(tokenDialog.getByRole('button', { name: '已复制', exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('generated-token-fixture');
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'generated-token-fixture',
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: resolve(screenshots, 'setup-token-created.png') });
  await tokenDialog.getByRole('button', { name: '关闭', exact: true }).last().click();
  await expect(tokenDialog).toHaveCount(0);
  await page
    .getByRole('navigation', { name: '设置分类' })
    .getByRole('button', { name: 'CLI 设置', exact: true })
    .click();
  await page
    .getByRole('navigation', { name: '设置分类' })
    .getByRole('button', { name: '账号与额度', exact: true })
    .click();
  await expect(page.getByLabel('生成的 setup token')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Setup token 已配置', exact: true }),
  ).toBeVisible();
  expect(
    received.some((item) => item.type === 'account.login' && item.method === 'setup-token'),
  ).toBe(true);
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await confirm.getByRole('button', { name: '退出登录', exact: true }).click();
  await page.getByRole('button', { name: '普通登录', exact: true }).click();
  const login = page.getByRole('form', { name: '登录 Claude 账号', exact: true });
  await expect(login.getByRole('button', { name: '打开授权页', exact: true })).toBeVisible();
  await login.getByLabel('授权码', { exact: true }).fill('code#fixture-state');
  await login.getByRole('button', { name: '完成登录', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'fixture@example.invalid', exact: true }),
  ).toBeVisible();
  // The workspace's window says it too, wide or narrow, without the settings being opened.
  await page.getByRole('button', { name: '会话', exact: true }).click();
  const label = page.getByRole('button', { name: /^Claude 账号：fixture@example\.invalid/ });
  await expect(label.filter({ visible: true })).toHaveCount(1);
  await page.screenshot({ path: resolve(screenshots, 'claude-account-label.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(label.filter({ visible: true })).toHaveCount(0);
  await page.getByRole('button', { name: '展开会话列表', exact: true }).click();
  await expect(label.filter({ visible: true })).toHaveCount(1);
  await page.screenshot({ path: resolve(screenshots, 'claude-account-label-narrow.png') });
  await label.filter({ visible: true }).click();
  await expect(
    page.getByRole('heading', { name: 'fixture@example.invalid', exact: true }),
  ).toBeVisible();
  expect(received.filter((item) => item.type === 'account.code').map((item) => item.code)).toEqual([
    'generated#fixture-state',
    'code#fixture-state',
  ]);
});

for (const mode of ['terminal', 'api-key'] as const) {
  test(`legacy ${mode} workspace keeps personal account controls and optional setup`, async ({
    page,
  }) => {
    const requests: string[] = [];
    let signedIn = false;
    await page.routeWebSocket('ws://127.0.0.1:18921/ws', (route) => {
      const reply = (value: unknown) => route.send(JSON.stringify(value));
      route.onMessage((raw) => {
        const message = JSON.parse(String(raw));
        requests.push(message.type);
        if (message.type === 'device') return;
        if (message.type === 'auth')
          return reply({
            type: 'ready',
            protocolVersion: PROTOCOL_VERSION,
            serverDeviceId: randomUUID(),
            version: '0.3.30',
            connectionId: randomUUID(),
            adapter: 'claude-code',
            projects: [],
            sessions: [],
            workspaceCheck: mode === 'terminal' ? true : undefined,
            workspace: { id: 'alice', mode, network: 'proxy', browserProxy: 'Office A' },
          });
        if (message.type === 'workspace.check') {
          const first = requests.filter((name) => name === 'workspace.check').length === 1;
          reply({
            type: 'workspace.network',
            requestId: message.requestId,
            result: first
              ? { status: 'failed', stage: 'certificate', checkedAt: Date.now() }
              : { status: 'reachable', http: 404, checkedAt: Date.now() },
          });
        }
        if (message.type === 'account.status')
          reply({
            type: 'account.state',
            loggedIn: signedIn,
            authMethod: signedIn ? 'claude.ai' : 'none',
            organization: 'Example',
            login: null,
            use: 'subscription',
          });
        reply({ type: 'response', requestId: message.requestId, ok: true });
      });
    });
    await page.goto('/');
    await page.getByLabel('服务地址', { exact: true }).fill('ws://127.0.0.1:18921/ws');
    await page.getByLabel('服务凭据', { exact: true }).fill('test-only-account-connection-token');
    await page.getByRole('button', { name: '连接', exact: true }).click();
    await page.getByRole('button', { name: '设置与账号', exact: true }).click();
    await page.getByRole('menuitem', { name: '设置', exact: true }).click();
    await page
      .getByRole('navigation', { name: '设置分类' })
      .getByRole('button', { name: '账号与额度', exact: true })
      .click();
    const setup = page.getByRole('region', { name: '工作空间设置' });
    await expect(setup).toContainText('工作空间 · alice');
    await expect(page.getByRole('button', { name: '普通登录', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Setup token 登录', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '添加 API key', exact: true })).toBeVisible();
    if (mode === 'terminal') {
      await expect(setup).toContainText('使用当前工作空间的代理和账密');
      await expect(setup).not.toContainText('Office A');
      expect(requests).not.toContain('workspace.check');
      await setup.getByRole('button', { name: '测试出网' }).click();
      await expect(setup).toContainText('证书验证失败');
      await setup.getByRole('button', { name: '测试出网' }).click();
      await expect(setup).toContainText('HTTP 404');
      await expect(setup.getByRole('checkbox')).not.toBeChecked();
      await setup.getByRole('checkbox').check();
      await expect(setup).toContainText('等待本人登录');
      signedIn = true;
      await setup.getByRole('button', { name: '重新检查' }).click();
      await expect(setup).toContainText('账号已登录 · Example');
    } else {
      await expect(setup).toContainText('启动浏览器');
      await expect(setup).toContainText('当前服务未提供自检');
      await expect(setup).toContainText('等待本人登录');
    }
    expect(
      requests.filter((name) => name.startsWith('account.') && name !== 'account.status'),
    ).toEqual([]);
    if (signedIn) {
      await expect(page.getByRole('button', { name: '退出登录', exact: true })).toBeVisible();
    } else {
      await page.getByRole('button', { name: '普通登录', exact: true }).click();
      await expect.poll(() => requests.includes('account.login')).toBe(true);
    }
    await page.setViewportSize({ width: 760, height: 780 });
    await expect(setup).toBeVisible();
    expect(await setup.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  });
}

test('employee preview separates network, profile and authorization without real credentials', async ({
  page,
}) => {
  await page.goto('/workspace-demo.html');
  const setup = page.getByRole('region', { name: '工作空间设置' });
  await expect(setup).toContainText('使用当前工作空间的代理和账密');
  await expect(setup).not.toContainText('Office A');
  await page.screenshot({ path: resolve(screenshots, 'workspace-onboarding.png'), fullPage: true });
  const button = (name: string) => setup.getByRole('button', { name, exact: true });
  await page.getByLabel('模拟网络场景').selectOption('auth');
  await button('测试出网').click();
  await expect(setup).toContainText('代理要求认证');
  await page.getByLabel('模拟网络场景').selectOption('ok');
  await button('测试出网').click();
  await expect(setup).toContainText('HTTP 200');
  await page.getByLabel('模拟网络场景').selectOption('auth');
  await button('启动浏览器').click();
  await expect(setup).toContainText('代理拒绝了账号或密码，浏览器未启动');
  await page.getByLabel('模拟网络场景').selectOption('ok');
  await button('启动浏览器').click();
  await expect(setup).toContainText('浏览器已启动，请核对三个检测页面');
  await setup.getByRole('checkbox').check();
  await expect(setup).toContainText(/普通登录.*Setup token 登录.*复制链接/);
  await expect(setup).toContainText('等待本人登录');
  await button('重新检查').click();
  await expect(setup).toContainText('账号已登录 · 示例团队');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel('账号与授权方式').selectOption('api');
  await expect(setup).toContainText('启动浏览器');
  await expect(setup).not.toContainText('示例团队');
  await expect(setup).toContainText('当前使用 API key');
});

test('the browser starts for this workspace only, and says why it did not', async ({ page }) => {
  await page.goto('/workspace-demo.html');
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { createElement } = (await load('/@id/react')).default;
    const { createRoot } = (await load('/@id/react-dom/client')).default;
    const { WorkspaceSetup } = await load('/src/WorkspaceSetup.tsx');
    const started: string[] = [];
    Object.assign(window, { started });
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    createRoot(host).render(
      createElement(WorkspaceSetup, {
        workspace: { id: 'alice', mode: 'terminal', network: 'proxy' },
        account: null,
        connected: true,
        check: async () => {},
        startBrowser: async (id: string) => {
          started.push(id);
          return started.length === 1 ? 'noBrowser' : 'opened';
        },
      }),
    );
  });
  const setup = page.getByRole('region', { name: '工作空间设置' });
  const start = setup.getByRole('button', { name: '启动浏览器', exact: true });
  await start.click();
  await expect(setup).toContainText('请先安装 Google Chrome');
  await setup.getByRole('checkbox').check();
  await start.click();
  await expect(setup).toContainText('浏览器已启动');
  // A new window is to be checked again.
  await expect(setup.getByRole('checkbox')).not.toBeChecked();
  expect(await page.evaluate(() => (window as unknown as { started: string[] }).started)).toEqual([
    'alice',
    'alice',
  ]);
});

test('the browser for a self-hosted service asks for the password of its proxy once', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const opened: unknown[] = [];
    let kept = false;
    Object.assign(window, { opened });
    const ownBrowser = {
      kept: async () => kept,
      forget: async () => void (kept = false),
      open: async (account?: { password: string; remember: boolean }) => {
        opened.push(account ?? 'kept');
        if (account?.password === 'wrong') return 'proxyAuth';
        if (account) kept = account.remember;
        return 'opened';
      },
    };
    Object.assign(window, { ownBrowser });
  });
  await page.goto('/workspace-demo.html');
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { createElement } = (await load('/@id/react')).default;
    const { createRoot } = (await load('/@id/react-dom/client')).default;
    const { OwnBrowser } = await load('/src/OwnBrowser.tsx');
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    createRoot(host).render(
      createElement(OwnBrowser, {
        own: { proxy: 'http://proxy.example.com:8080', username: 'alice' },
        connected: true,
        desktop: (window as unknown as { ownBrowser: unknown }).ownBrowser,
      }),
    );
  });
  const card = page.getByRole('region', { name: '启动登录浏览器' });
  const start = card.getByRole('button', { name: '启动浏览器', exact: true });
  const password = card.getByLabel('代理密码', { exact: true });
  await expect(card).toContainText('http://proxy.example.com:8080');
  await expect(card.getByLabel('代理账号', { exact: true })).toHaveValue('alice');
  await expect(start).toBeDisabled();
  await password.fill('wrong');
  await start.click();
  await expect(card.getByRole('status')).toContainText('代理拒绝了账号或密码');
  await password.fill('secret');
  await start.click();
  await expect(card.getByRole('status')).toContainText('浏览器已启动');
  await expect(password).toHaveCount(0);
  await start.click();
  await card.getByRole('button', { name: '更换账密', exact: true }).click();
  await expect(password).toHaveValue('');
  expect(await page.evaluate(() => (window as unknown as { opened: unknown[] }).opened)).toEqual([
    { username: 'alice', password: 'wrong', remember: true },
    { username: 'alice', password: 'secret', remember: true },
    'kept',
  ]);
  await page.setViewportSize({ width: 390, height: 780 });
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});

test('a workspace behind a proxy offers only the link, never the everyday browser', async ({
  page,
}) => {
  await page.goto('/workspace-demo.html');
  for (const network of ['proxy', undefined]) {
    await page.evaluate(async (network) => {
      const load = (path: string) => import(/* @vite-ignore */ path);
      const { createElement } = (await load('/@id/react')).default;
      const { createRoot } = (await load('/@id/react-dom/client')).default;
      const { default: Panel } = await load('/src/AccountPanel.tsx');
      window.desktop = {} as never;
      document.body.innerHTML = '<div id="panel"></div>';
      createRoot(document.getElementById('panel')!).render(
        createElement(Panel, {
          client: {
            state: {
              status: 'connected',
              adapter: 'claude-code',
              workspace: network && { id: 'alice', mode: 'terminal', network },
            },
            fetch: async () => null,
            request: async () => {},
            subscribe: () => () => {},
          },
          account: {
            loggedIn: false,
            authMethod: 'none',
            login: { url: 'https://claude.ai/oauth/authorize?test=fixture', method: 'browser' },
          },
          capabilities: null,
          refreshing: false,
          quota: null,
          disabled: false,
          error: null,
          refresh: () => {},
        }),
      );
    }, network);
    await expect(page.getByRole('button', { name: '复制链接', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '打开授权页', exact: true })).toHaveCount(
      network ? 0 : 1,
    );
  }
});
