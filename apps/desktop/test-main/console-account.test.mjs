import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
const { consoleAccount, lastSignIn, siteOrigin, workspaceHealth } = createRequire(import.meta.url)(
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
  return { asked, fetch, account: consoleAccount({ fetch, wait: async () => {} }) };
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

test('the website keeps a credential and sets up two-step verification for the session', async () => {
  const tokens = [];
  const bodies = [];
  const answer = (value) => (options) => {
    tokens.push(options.headers.Authorization);
    bodies.push(options.body && JSON.parse(options.body));
    return typeof value === 'function' ? value(bodies.at(-1)) : [200, value];
  };
  const qr = 'data:image/png;base64,AA';
  const { account } = website({
    '/entry': entry,
    '/login': [200, { token: 'first' }],
    '/connections': [200, { workspaces: [], totp: false }],
    '/orders': answer({ order: {} }),
    '/security': answer((body) =>
      body.kind === 'begin'
        ? [200, { seed: 'S', recovery: 'R', qr }]
        : body.otp === '123456'
          ? [200, { token: 'second', enabled: true }]
          : [403, { error: 'verification' }],
    ),
  });
  assert.deepEqual(await account.keep('0f1e2d', {}), { error: 'expired' });
  assert.deepEqual(await account.secure({ kind: 'begin' }), { error: 'expired' });
  assert.equal((await account.signIn(form)).totp, false);
  const login = { url: 'wss://own.example.com/ws', token: 'own token', remember: true };
  await account.keep('0f1e2d', { ...login, fingerprint: 'ab:12cd' });
  assert.deepEqual(bodies.at(-1), {
    kind: 'keep-connection',
    id: '0f1e2d',
    connection: { url: login.url, token: login.token, fingerprint: 'AB:12:CD' },
  });
  await account.keep('0f1e2d', { ...login, fingerprint: '' });
  assert.equal(bodies.at(-1).connection.fingerprint, '');
  assert.deepEqual(await account.secure({ kind: 'begin', password: 'p' }), {
    seed: 'S',
    recovery: 'R',
    qr,
  });
  assert.deepEqual(await account.secure({ kind: 'confirm', otp: '1' }), { error: 'verification' });
  assert.deepEqual(await account.secure({ kind: 'confirm', otp: ' 123456 ' }), { enabled: true });
  // The website ended the first session with it.
  await account.keep('0f1e2d', { ...login, fingerprint: '' });
  assert.equal(tokens.at(-2), 'Bearer first');
  assert.equal(tokens.at(-1), 'Bearer second');
});

test('a workspace that does not run is told from one that does not answer', async () => {
  const asked = [];
  const health = (result) =>
    workspaceHealth(async (url) => {
      asked.push(url);
      if (result instanceof Error) throw result;
      return { status: result };
    }, 'wss://own.example.com:8787/ws');
  assert.equal(await health(200), 'ok');
  assert.equal(await health(404), 'ok');
  assert.equal(await health(502), 'down');
  assert.equal(await health(new Error('net::ERR_CERT_AUTHORITY_INVALID')), 'ok');
  assert.deepEqual(new Set(asked), new Set(['https://own.example.com:8787/health']));
  asked.length = 0;
  assert.equal(await health(new Error('net::ERR_CONNECTION_REFUSED')), 'unreachable');
  assert.equal(asked.length, 2);
  assert.equal(await workspaceHealth(null, 'file:///x'), 'unreachable');
});

test('the sign-in window learns which clients each workspace has', async () => {
  const id = '0123456789abcdef01234567';
  const off = '1123456789abcdef01234567';
  let given = 0;
  const { fetch } = website({
    '/entry': entry,
    '/login': [200, { token: 'first' }],
    '/connections': [
      200,
      {
        workspaces: [
          {
            id: 'alice',
            kind: 'hosted',
            ready: true,
            clients: { computers: ['pc'], total: 7, browsers: 2 },
          },
          { id: 'older', kind: 'hosted', ready: true },
          { id, kind: 'own', ready: true, stored: true },
          { id: off, kind: 'own', ready: true, stored: false },
        ],
      },
    ],
    [`/connect/${id}`]: () => {
      given++;
      return [200, { url: 'https://own.example.com:8787', token: 'own', fingerprint: 'AB' }];
    },
  });
  const asked = [];
  let answer = { computers: ['nas'], browsers: 0 };
  const account = consoleAccount({
    fetch,
    ask: async (...args) => {
      asked.push(args);
      if (!answer) throw new Error('offline');
      return answer;
    },
  });
  assert.deepEqual(await account.clients(), {});
  await account.signIn(form);
  const alice = { computers: ['pc'], total: 7, browsers: 2 };
  assert.deepEqual(await account.clients(), {
    alice,
    [id]: { computers: ['nas'], total: 1, browsers: 0 },
  });
  assert.deepEqual(asked, [['wss://own.example.com:8787/ws', 'AB', 'own']]);
  answer = null;
  assert.deepEqual(await account.clients(), { alice });
  assert.equal(given, 1);
});

test('the password is kept only when asked, and used for the same account of the same website alone', async () => {
  let kept;
  const sent = [];
  let answer = { site: 'https://cctun.example.com', workspaces: [] };
  const last = lastSignIn({
    read: () => kept,
    write: (value) => (kept = value),
    encrypt: (text) => Buffer.from(text).toString('base64'),
    decrypt: (text) => Buffer.from(text, 'base64').toString(),
  });
  const signIn = (changes = {}) =>
    last.signIn({ ...form, password: '', remember: true, ...changes }, async (full) => {
      sent.push(full.password);
      return answer;
    });
  assert.equal(last.load(), null);
  assert.equal((await signIn({ password: form.password, remember: false })).saved, false);
  assert.deepEqual(last.load(), { site: answer.site, account: form.account, saved: false });
  assert.deepEqual(await signIn(), { error: 'password', saved: false });

  assert.equal((await signIn({ password: form.password })).saved, true);
  assert.ok(!JSON.stringify(kept).includes(form.password));
  assert.deepEqual(last.load(), { site: answer.site, account: form.account, saved: true });
  sent.length = 0;
  assert.equal((await signIn()).saved, true);
  assert.deepEqual(sent, [form.password]);

  // A wrong code, too many attempts or no network say nothing of the password.
  for (const [error, otp] of [
    ['credentials', '000000'],
    ['limited', undefined],
    ['unreachable', undefined],
  ]) {
    answer = { error };
    assert.deepEqual(await signIn({ otp }), { error });
    assert.equal(last.load().saved, true);
  }
  answer = { error: 'credentials' };
  assert.deepEqual(await signIn(), { error: 'password', saved: false });
  assert.equal(last.load().saved, false);

  for (const other of [{ site: 'other.example.com' }, { account: 'bob@example.com' }]) {
    answer = { site: 'https://cctun.example.com', workspaces: [] };
    await signIn({ password: form.password });
    sent.length = 0;
    assert.deepEqual(await signIn(other), { error: 'password', saved: false });
    assert.deepEqual(sent, []);
  }
  await signIn({ password: form.password });
  last.forget();
  assert.deepEqual(kept, { site: 'https://cctun.example.com', account: form.account });
});
