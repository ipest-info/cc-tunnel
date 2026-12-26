import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

type Call = [string, unknown];
declare global {
  interface Window {
    accountTest: Call[];
  }
}

// The sign-in window, with a website that answers from here instead of the main process.
async function open(page: Page) {
  await page.addInitScript(() => {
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
          last: async () => ({ site: 'https://cctun.example.com', account: 'alice@example.com' }),
          signIn: async (form: { password: string; otp?: string }) => {
            calls.push(['signIn', form]);
            if (form.password !== 'right-password') return { error: 'credentials' };
            if (!form.otp) return { otpRequired: true };
            return { site: 'https://cctun.example.com', workspaces };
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
  });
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
