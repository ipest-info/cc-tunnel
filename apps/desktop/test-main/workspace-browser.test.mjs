import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  browserArguments,
  browserPaths,
  ownBrowsers,
  testPages,
  workspaceBrowsers,
} from '../electron/workspace-browser.cjs';

const account = { username: 'alice', password: 'p@ss:#%41 x' };
const expected = `Basic ${Buffer.from(`${account.username}:${account.password}`).toString('base64')}`;

// A proxy that asks for an account: a tunnel echoes what it is sent, a plain request says what it got.
async function startProxy(t, accepts = () => true) {
  const seen = [];
  const sockets = new Set();
  const server = createServer((req, res) => {
    seen.push(req.url);
    if (req.headers['proxy-authorization'] !== expected || !accepts())
      return res.writeHead(407).end();
    res.end(JSON.stringify({ url: req.url, headers: req.headers }));
  });
  server.on('connection', (socket) => sockets.add(socket));
  server.on('connect', (req, socket) => {
    socket.on('error', () => {});
    seen.push(req.url);
    if (req.headers['proxy-authorization'] !== expected || !accepts())
      return socket.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n');
    socket.write('HTTP/1.1 200 OK\r\n\r\n');
    socket.pipe(socket);
  });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  t.after(() => {
    server.close();
    for (const socket of sockets) socket.destroy();
  });
  return { seen, server, proxy: `http://127.0.0.1:${server.address().port}` };
}

function setup(t, options = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'cctun-browser-'));
  const launches = [];
  const make = () =>
    workspaceBrowsers({
      platform: 'linux',
      env: {},
      home: '/home/alice',
      exists: (path) => path === '/usr/bin/chromium',
      launch: async (program, args) => void launches.push({ program, args }),
      ...options,
    });
  const browsers = make();
  t.after(() => {
    browsers.close();
    rmSync(directory, { recursive: true, force: true });
  });
  return { browsers, directory: join(directory, 'alice'), launches, make };
}
const portOf = ({ args }) =>
  Number(
    /^--proxy-server=http:\/\/127\.0\.0\.1:(\d+)$/.exec(
      args.find((a) => /proxy-server/.test(a)),
    )[1],
  );

async function tunnelled(port, text) {
  const socket = connect(port, '127.0.0.1');
  socket.on('error', () => {});
  socket.write('CONNECT example.org:443 HTTP/1.1\r\nHost: example.org:443\r\n\r\n');
  const [first] = await once(socket, 'data');
  if (!/^HTTP\/1\.1 200 /.test(first)) return String(first).split('\r\n')[0];
  socket.write(text);
  const [echo] = await once(socket, 'data');
  socket.destroy();
  return String(echo);
}

test('the installed Chrome is used first, then Edge, on macOS and Windows', () => {
  const mac = browserPaths('darwin', {}, '/Users/alice');
  assert.equal(mac[0], '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
  assert.ok(
    mac.includes('/Users/alice/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
  );
  assert.match(mac.at(-1), /Microsoft Edge$/);
  const windows = browserPaths(
    'win32',
    { ProgramFiles: 'C:\\Program Files', LOCALAPPDATA: 'C:\\Users\\alice\\AppData\\Local' },
    'C:\\Users\\alice',
  );
  assert.deepEqual(windows, [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Users\\alice\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Users\\alice\\AppData\\Local\\Microsoft\\Edge\\Application\\msedge.exe',
  ]);
});

test('the browser gets its own profile, the four pages and never the account', async (t) => {
  const { proxy } = await startProxy(t);
  const { browsers, directory, launches } = setup(t);
  assert.equal(await browsers.open(directory, async () => ({ proxy, ...account })), 'opened');
  const [{ program, args }] = launches;
  assert.equal(program, '/usr/bin/chromium');
  assert.ok(args.includes(`--user-data-dir=${directory}`));
  assert.deepEqual(testPages, [
    'https://ip.net.coffee/claude/',
    'https://ping0.cc/',
    'https://fuck-claude.com/zh/',
    'https://claude.ai/login',
  ]);
  assert.deepEqual(args.slice(-4), testPages);
  assert.deepEqual(args, browserArguments(directory, portOf(launches[0])));
  assert.doesNotMatch(args.join(' '), /alice:|p@ss|p%40ss/);
  for (const name of readdirSync(directory))
    assert.doesNotMatch(readFileSync(join(directory, name), 'utf8'), /p@ss/);
});

test('tunnels and plain requests reach the proxy with the account, and a new account applies at once', async (t) => {
  let accepted = true;
  const { proxy, seen } = await startProxy(t, () => accepted);
  const { browsers, directory, launches } = setup(t);
  assert.equal(await browsers.open(directory, async () => ({ proxy, ...account })), 'opened');
  const port = portOf(launches[0]);
  assert.equal(await tunnelled(port, 'hello'), 'hello');
  assert.deepEqual(seen, ['claude.ai:443', 'example.org:443']);
  const answer = await new Promise((resolve, reject) => {
    request({ port, host: '127.0.0.1', path: 'http://example.org/a?b=1' }, async (res) => {
      let text = '';
      for await (const chunk of res) text += chunk;
      resolve(JSON.parse(text));
    })
      .on('error', reject)
      .end();
  });
  assert.equal(answer.url, 'http://example.org/a?b=1');
  // A web page cannot use the port as a web server.
  const direct = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(direct.status, 400);
  // Refused by the proxy later on: the browser sees an error, never a question for the account.
  accepted = false;
  assert.match(await tunnelled(port, 'x'), / 502 /);
  accepted = true;
  assert.equal(await browsers.open(directory, async () => ({ proxy, ...account })), 'opened');
  assert.equal(portOf(launches[1]), port);
});

test('nothing starts without a browser or a proxy that answers', async (t) => {
  const { proxy, server } = await startProxy(t);
  const { browsers, directory, launches } = setup(t);
  const none = setup(t, { exists: () => false });
  assert.equal(await none.browsers.open(none.directory, async () => assert.fail()), 'noBrowser');
  for (const value of [
    undefined,
    { proxy },
    { proxy, username: '', password: 'x' },
    { proxy, username: 'a:b', password: 'x' },
    { ...account, proxy: 'socks5://127.0.0.1:1' },
    { ...account, proxy: 'http://127.0.0.1:70000' },
  ])
    assert.equal(await browsers.open(directory, async () => value), 'proxy');
  const rejected = async () => ({ proxy, username: 'alice', password: 'old' });
  assert.equal(await browsers.open(directory, rejected), 'proxyAuth');
  server.close();
  server.closeAllConnections();
  assert.equal(await browsers.open(directory, async () => ({ proxy, ...account })), 'proxyFailed');
  assert.deepEqual(launches, []);
  assert.equal(existsSync(directory), false);
});

test('after a restart a browser left open finds its port again, and one start runs at a time', async (t) => {
  const { proxy } = await startProxy(t);
  const { browsers, directory, launches, make } = setup(t);
  const get = async () => ({ proxy, ...account });
  const first = browsers.open(directory, get);
  assert.equal(await browsers.open(directory, get), 'busy');
  assert.equal(await first, 'opened');
  browsers.close();
  // Without this program the port answers nothing: the browser has no network.
  await assert.rejects(fetch(`http://127.0.0.1:${portOf(launches[0])}/`));
  const again = make();
  t.after(() => again.close());
  assert.equal(await again.open(directory, get), 'opened');
  assert.equal(portOf(launches[1]), portOf(launches[0]));
});

test('the account for a proxy of the user’s own is kept only when asked, encrypted, and for that proxy', async (t) => {
  const { proxy } = await startProxy(t);
  const { browsers, directory, launches } = setup(t);
  const code = (text) => Buffer.from(text).toString('base64');
  const own = ownBrowsers({
    browsers,
    encrypt: code,
    decrypt: (text) => Buffer.from(text, 'base64').toString(),
  });
  const server = { proxy, username: 'alice' };
  const typed = { ...account, remember: true };
  assert.equal(await own.open(directory, undefined, typed), 'proxy');
  assert.equal(await own.open(directory, server), 'account');
  assert.equal(await own.open(directory, server, { ...typed, password: 'old' }), 'proxyAuth');
  assert.equal(own.kept(directory, server), false);
  assert.equal(await own.open(directory, server, { ...typed, remember: false }), 'opened');
  assert.equal(own.kept(directory, server), false);
  assert.equal(await own.open(directory, server, typed), 'opened');
  assert.equal(own.kept(directory, server), true);
  assert.doesNotMatch(readFileSync(join(directory, 'own-proxy.json'), 'utf8'), /p@ss|alice/);
  assert.equal(await own.open(directory, server), 'opened');
  assert.equal(launches.length, 3);
  assert.doesNotMatch(launches.map(({ args }) => args.join(' ')).join(' '), /p@ss/);
  // Another proxy on the server: the kept account is never sent there.
  const moved = { ...server, proxy: 'http://127.0.0.1:9' };
  assert.equal(own.kept(directory, moved), false);
  assert.equal(await own.open(directory, moved), 'account');
  own.forget(directory);
  assert.equal(await own.open(directory, server), 'account');
  // A system that cannot encrypt keeps nothing.
  const plain = ownBrowsers({ browsers, encrypt: () => '', decrypt: () => '' });
  assert.equal(await plain.open(directory, server, typed), 'opened');
  assert.equal(plain.kept(directory, server), false);
});
