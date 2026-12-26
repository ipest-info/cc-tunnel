import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
const { consoleAccount, siteOrigin } = createRequire(import.meta.url)(
  '../electron/console-account.cjs',
);

// A website that answers each path from `answers`: [status, body], or a function of the request.
function website(answers) {
  const asked = [];
  const fetch = async (url, options) => {
    const { origin, pathname } = new URL(url);
    asked.push([origin, pathname, options]);
    const answer = answers[pathname] ?? [404, { error: 'missing' }];
    const [status, body] = typeof answer === 'function' ? answer(options) : answer;
    return new Response(JSON.stringify(body), { status });
  };
  return { asked, account: consoleAccount({ fetch, wait: async () => {} }) };
}
const form = { site: 'cctun.example.com', account: 'alice@example.com', password: 'a password' };
const entry = [200, { console: true }];

test('the website is an HTTPS address, or a test on this computer', () => {
  assert.equal(siteOrigin(' cctun.example.com '), 'https://cctun.example.com');
  assert.equal(siteOrigin('https://cctun.example.com/#account'), 'https://cctun.example.com');
  assert.equal(siteOrigin('http://127.0.0.1:8080'), 'http://127.0.0.1:8080');
  for (const bad of ['', 'http://cctun.example.com', 'https://a:b@cctun.example.com', 'ftp://a.b'])
    assert.equal(siteOrigin(bad), null, bad);
});

test('no other website is sent the password', async () => {
  for (const answer of [
    [200, { hello: true }],
    [404, {}],
  ]) {
    const { asked, account } = website({ '/entry': answer });
    assert.deepEqual(await account.signIn(form), { error: 'not-console' });
    assert.deepEqual(
      asked.map(([, path]) => path),
      ['/entry'],
    );
  }
});

test('an account signs in, with its code when asked, and gets a workspace’s token', async () => {
  let busy = 2;
  const { asked, account } = website({
    '/entry': entry,
    '/login': ({ body }) =>
      JSON.parse(body).otp ? [200, { token: 'session' }] : [200, { otpRequired: true }],
    '/connections': [
      200,
      {
        workspaces: [
          {
            id: 'alice',
            name: 'alice',
            kind: 'hosted',
            url: 'https://a.example.com',
            ready: true,
            proxy: { address: 'http://p.example.com:80', ip: '203.0.113.7', country: 'JP' },
            claude: { loggedIn: true, email: 'a@example.com', plan: 'max', apiKey: false, x: 1 },
          },
          { id: 'own-1', name: 'home', kind: 'own', url: null, ready: false },
        ],
      },
    ],
    '/connect/alice': () =>
      busy-- > 0
        ? [409, { error: 'busy' }]
        : [200, { url: 'https://a.example.com', token: 'service token' }],
    '/connect/0f1e2d': [
      200,
      { url: 'https://own.example.com:8787', token: 'own token', fingerprint: 'AB:CD' },
    ],
  });
  assert.deepEqual(await account.connect('alice'), { error: 'expired' });
  assert.deepEqual(await account.signIn(form), { otpRequired: true });
  const { workspaces } = await account.signIn({ ...form, otp: ' 123456 ' });
  assert.deepEqual(
    workspaces.map(({ url, ready }) => [url, ready]),
    [
      ['wss://a.example.com/ws', true],
      [null, false],
    ],
  );
  assert.deepEqual(workspaces[0].proxy, { address: '203.0.113.7', country: 'JP' });
  assert.deepEqual(workspaces[0].claude, {
    loggedIn: true,
    email: 'a@example.com',
    plan: 'max',
    apiKey: false,
  });
  // An earlier website says neither.
  assert.deepEqual([workspaces[1].proxy, workspaces[1].claude], [null, undefined]);
  assert.deepEqual(await account.connect('alice'), {
    url: 'wss://a.example.com/ws',
    token: 'service token',
    fingerprint: '',
  });
  assert.equal(asked.at(-1)[2].headers.Authorization, 'Bearer session');
  // The user's own server goes by the number of its order, and may have a certificate of its own.
  assert.deepEqual(await account.connect('0f1e2d'), {
    url: 'wss://own.example.com:8787/ws',
    token: 'own token',
    fingerprint: 'AB:CD',
  });
  assert.deepEqual(await account.connect('../accounts'), { error: 'failed' });
});

test('a session the website no longer knows has to sign in again', async () => {
  const { account } = website({
    '/entry': entry,
    '/login': [200, { token: 'session' }],
    '/connections': [200, { workspaces: [] }],
    '/connect/alice': [401, { error: 'login' }],
  });
  await account.signIn(form);
  assert.deepEqual(await account.connect('alice'), { error: 'expired' });
  assert.deepEqual(await account.connect('alice'), { error: 'expired' });
});
