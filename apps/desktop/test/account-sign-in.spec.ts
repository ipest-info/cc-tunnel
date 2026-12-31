import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { resolve } from 'node:path';
import { screenshots } from './helpers.ts';

type Call = [string, unknown];
declare global {
  interface Window {
    accountTest: Call[];
  }
}

// The sign-in window, with a website that answers from here instead of the main process.
async function open(page: Page, saved = false) {
  await page.addInitScript((saved) => {
    const calls: [string, unknown][] = [];
    window.accountTest = calls;
    let connects = 0;
    const workspaces = [
      {
        id: 'alice',
        name: 'alice',
        kind: 'hosted',
        url: 'wss://alice.example.com/ws',
        ready: true,
        proxy: { address: '203.0.113.7', country: 'JP' },
        claude: { loggedIn: true, email: 'alice@claude.example', plan: 'max', apiKey: false },
      },
      { id: 'paused', name: 'paused', kind: 'hosted', url: 'wss://p.example.com/ws', ready: false },
      { id: 'own-1', name: '家里的服务器', kind: 'own', url: 'wss://home.test/ws', ready: true },
      {
        id: 'own-3',
        name: '云服务器',
        kind: 'own',
        url: 'wss://cloud.test:8787/ws',
        ready: true,
        stored: true,
      },
      { id: 'own-2', name: '新服务器', kind: 'own', url: null, ready: false },
    ];
    Object.assign(window, {
      desktop: {
        platform: 'win32',
        boot: { launcher: true },
        version: async () => '0.3.33.2',
        device: async () => ({ id: 'device', name: '这台电脑' }),
        onSharedChanged: () => () => {},
        saveShared: async () => {},
        accounts: async () => [],
        releaseNotes: async () => '',
        loadLauncher: async () => ({
          form: {
            url: '',
            token: '',
            fingerprint: '',
            mode: 'remote',
            remember: false,
            autoLogin: false,
          },
          signIn: false,
        }),
        startSignIn: async (form: unknown) => {
          calls.push(['start', form]);
          return {};
        },
        cancelSignIn: async () => {},
        onSignIn: () => () => {},
        onUpdateProgress: () => () => {},
        website: {
          last: async () => ({
            site: 'https://cctun.example.com',
            account: 'alice@example.com',
            saved,
          }),
          forgetPassword: async () => {
            calls.push(['forget', null]);
          },
          signIn: async (form: { password: string; remember: boolean; otp?: string }) => {
            calls.push(['signIn', form]);
            if (saved && !form.password)
              return { site: 'https://cctun.example.com', workspaces, totp: true, saved: true };
            if (form.password !== 'right-password') return { error: 'credentials' };
            if (!form.otp) return { otpRequired: true };
            return { site: 'https://cctun.example.com', workspaces, totp: false };
          },
          keep: async (workspace: unknown) => {
            calls.push(['keep', workspace]);
          },
          health: async (url: string) =>
            url.includes('home.test') ? 'unreachable' : url.includes('cloud') ? 'down' : 'ok',
          clients: async () => ({
            alice: { computers: ['办公室电脑', '家里笔记本'], total: 3, browsers: 1 },
            'own-1': { computers: ['旧电脑'], total: 1, browsers: 0 },
          }),
          secure: async (step: { kind: string; password?: string; otp?: string }) => {
            calls.push(['secure', step]);
            if (step.kind === 'begin')
              return step.password === 'right-password'
                ? {
                    seed: 'JBSWY3DPEHPK3PXP',
                    recovery: '0123456789abcdef0123456789abcdef',
                    qr: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==',
                  }
                : { error: 'verification' };
            return step.otp === '123456' ? { enabled: true } : { error: 'verification' };
          },
          connect: async (id: string) => {
            calls.push(['connect', id]);
            if (id === 'own-3')
              return { url: 'wss://cloud.test:8787/ws', token: 'own-token', fingerprint: 'AB:CD' };
            return ++connects === 1
              ? { error: 'expired' }
              : { url: 'wss://alice.example.com/ws', token: 'test-only-token-with-enough-length' };
          },
        },
      },
    });
  }, saved);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '登录 CCTUN', exact: true })).toBeVisible();
}

test('the account signs in and connects to the workspace that is chosen', async ({ page }) => {
  await open(page);
  const button = (name: string | RegExp) =>
    page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
  await expect(page.getByLabel('网站地址')).toHaveValue('cctun.example.com');
  await expect(page.getByLabel('邮箱或用户 ID')).toHaveValue('alice@example.com');
  const signIn = async (password: string) => {
    await page.getByLabel('登录密码').fill(password);
    await button('登录').click();
  };
  await signIn('wrong');
  await expect(page.getByRole('alert')).toContainText('密码或动态码不正确');
  await signIn('right-password');
  await page.getByLabel('二次验证动态码').fill('123456');
  await button('登录').click();
  await expect(button(/^alice/)).toContainText('代理：203.0.113.7 · 日本');
  await expect(button(/^alice/)).toContainText('Claude 账号：alice@claude.example · Max');
  await expect(button(/^paused/)).not.toContainText(/代理|Claude/);
  await expect(button(/^paused/)).toBeDisabled();
  await expect(button(/^新服务器/)).toBeDisabled();
  await expect(button(/^新服务器/)).toContainText('填写服务地址');

  // The website has forgotten the session: the account signs in again.
  await button(/^alice/).click();
  await expect(page.getByRole('alert')).toContainText('登录已过期');
  await signIn('right-password');
  await page.getByLabel('二次验证动态码').fill('654321');
  await button('登录').click();
  await button(/^alice/).click();
  await expect
    .poll(() => page.evaluate(() => window.accountTest.filter(([name]) => name === 'start')))
    .toMatchObject([
      [
        'start',
        {
          url: 'wss://alice.example.com/ws',
          token: 'test-only-token-with-enough-length',
          mode: 'remote',
          remember: true,
        },
      ],
    ]);
});

test('a server of the user’s own asks for its token, with its address filled in', async ({
  page,
}) => {
  await open(page);
  await page.getByLabel('登录密码').fill('right-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByLabel('二次验证动态码').fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByRole('button', { name: /^家里的服务器/ }).click();
  await expect(page.getByRole('heading', { name: '连接代理服务', exact: true })).toBeVisible();
  await expect(page.getByLabel('服务地址')).toHaveValue('wss://home.test/ws');
  await expect(page.getByLabel('服务凭据')).toHaveValue('');
  await page.getByRole('button', { name: '用账号登录', exact: true }).click();
  await expect(page.getByLabel('网站地址')).toHaveValue('cctun.example.com');
});

test('a server whose token the user keeps on the website connects at once', async ({ page }) => {
  await open(page);
  await page.getByLabel('登录密码').fill('right-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByLabel('二次验证动态码').fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  const server = page.getByRole('button', { name: /^云服务器/ });
  await expect(server).toContainText('自建 · cloud.test:8787');
  await server.click();
  await expect
    .poll(() => page.evaluate(() => window.accountTest.find(([name]) => name === 'start')?.[1]))
    .toMatchObject({
      url: 'wss://cloud.test:8787/ws',
      token: 'own-token',
      fingerprint: 'AB:CD',
    });
});

test('the list tells which workspaces do not work, and sets up two-step verification', async ({
  page,
}) => {
  await open(page);
  await page.getByLabel('登录密码').fill('right-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByLabel('二次验证动态码').fill('123456');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  const choice = (name: RegExp) => page.getByRole('button', { name });
  await expect(choice(/^家里的服务器/)).toContainText('状态异常：连不上你的服务器');
  await expect(choice(/^云服务器/)).toContainText('状态异常：工作空间没有正常运行');
  await expect(choice(/^alice/)).not.toContainText('状态异常');
  await expect(choice(/^alice/)).toContainText(
    '已有客户端连接：办公室电脑 · 家里笔记本 · 另外 1 台电脑 · 1 个浏览器',
  );
  // What was last known of one that does not answer is not shown.
  await expect(choice(/^家里的服务器/)).not.toContainText('旧电脑');
  await page.screenshot({ path: resolve(screenshots, 'workspace-trouble.png') });
  await page.getByRole('button', { name: '绑定二次验证' }).click();
  const security = page.locator('.account-security-form');
  await security.getByLabel('登录密码').fill('wrong');
  await security.getByRole('button', { name: '下一步' }).click();
  await expect(security.getByRole('alert')).toContainText('登录密码不正确');
  await security.getByLabel('登录密码').fill('right-password');
  await security.getByRole('button', { name: '下一步' }).click();
  await expect(security).toContainText('JBSWY3DPEHPK3PXP');
  await expect(security.getByRole('img', { name: '二次验证二维码' })).toBeVisible();
  await page.screenshot({ path: resolve(screenshots, 'workspace-security.png') });
  await security.getByLabel('6 位动态码').fill('000000');
  await security.getByRole('button', { name: '确认绑定' }).click();
  await expect(security.getByRole('alert')).toContainText('动态码不正确');
  await security.getByLabel('6 位动态码').fill('123456');
  await security.getByRole('button', { name: '确认绑定' }).click();
  await expect(page.getByText('账号已绑定二次验证')).toBeVisible();
  // Its credential is asked for once more, and kept on the website unless the user says no.
  await page.getByLabel(/加密保存到网站/).uncheck();
  await page.getByLabel(/加密保存到网站/).check();
  await choice(/^家里的服务器/).click();
  await expect(page.getByLabel('服务地址')).toHaveValue('wss://home.test/ws');
  expect(
    await page.evaluate(() => window.accountTest.findLast(([name]) => name === 'keep')?.[1]),
  ).toEqual({ id: 'own-1', url: 'wss://home.test/ws' });
});

test('a password that is kept signs in without being typed, until it is forgotten', async ({
  page,
}) => {
  await open(page, true);
  const password = page.getByLabel('登录密码', { exact: true });
  const keep = page.getByLabel('记住密码');
  const button = page.getByRole('button', { name: '登录', exact: true });
  await expect(password).toHaveAttribute('placeholder', '已保存，可以直接登录');
  await expect(password).toHaveValue('');
  await expect(keep).toBeChecked();
  if (screenshots) await page.screenshot({ path: resolve(screenshots, 'account-password.png') });
  await button.click();
  await expect(page.getByRole('button', { name: /^alice/ })).toBeVisible();
  expect((await page.evaluate(() => window.accountTest)).slice(0, 1)).toEqual([
    [
      'signIn',
      { site: 'cctun.example.com', account: 'alice@example.com', password: '', remember: true },
    ],
  ]);
  await page.getByRole('button', { name: '换一个账号' }).click();
  // Another account is asked for its own password.
  await page.getByLabel('邮箱或用户 ID').fill('bob@example.com');
  await expect(password).toHaveAttribute('required');
  await page.getByLabel('邮箱或用户 ID').fill('alice@example.com');
  await expect(password).not.toHaveAttribute('required');
  await keep.uncheck();
  await expect(password).toHaveAttribute('required');
  expect(await page.evaluate(() => window.accountTest.at(-1))).toEqual(['forget', null]);
});
