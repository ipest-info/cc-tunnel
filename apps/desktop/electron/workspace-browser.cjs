const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const { isIP } = require('node:net');
const path = require('node:path');

// The computer's own Chrome (or Edge) in a profile of its own for each workspace, going out through that
// workspace's proxy. Chrome takes no account for a proxy on its command line and would ask for it: it is given a
// port of this computer instead, and this process adds the account on the way to the proxy. The account is never
// written to disk or put in an argument. Without this process the port answers nothing, so the browser has no
// network rather than the computer's own.

// Opened with every start: three pages that check the exit, then the sign-in.
const testPages = [
  'https://ip.net.coffee/claude/',
  'https://ping0.cc/',
  'https://fuck-claude.com/zh/',
  'https://claude.ai/login',
];

function browserPaths(platform, env, home) {
  if (platform === 'darwin')
    return ['Google Chrome', 'Chromium', 'Microsoft Edge'].flatMap((name) =>
      ['/Applications', path.posix.join(home, 'Applications')].map((folder) =>
        path.posix.join(folder, `${name}.app`, 'Contents/MacOS', name),
      ),
    );
  if (platform === 'win32')
    return [
      'Google\\Chrome\\Application\\chrome.exe',
      'Microsoft\\Edge\\Application\\msedge.exe',
    ].flatMap((program) =>
      [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA]
        .filter(Boolean)
        .map((folder) => path.win32.join(folder, program)),
    );
  return [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/opt/google/chrome/chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ];
}

function browserArguments(profile, port) {
  return [
    `--user-data-dir=${profile}`,
    `--proxy-server=http://127.0.0.1:${port}`,
    '--lang=en-US',
    '--accept-lang=en-US',
    // WebRTC would send UDP past the proxy and show the computer's own address.
    '--webrtc-ip-handling-policy=disable_non_proxied_udp',
    '--no-first-run',
    '--no-default-browser-check',
    ...testPages,
  ];
}

// What the service says of the workspace's proxy, or undefined when it is not one that asks for an account.
function readProxy(value) {
  const { proxy, username, password } = value ?? {};
  const match =
    typeof proxy === 'string' && /^(https?):\/\/([a-zA-Z0-9.-]+):(\d{1,5})$/.exec(proxy);
  if (!match || +match[3] < 1 || +match[3] > 65535) return;
  if (![username, password].every((text) => typeof text === 'string' && text)) return;
  if (username.includes(':')) return;
  return {
    secure: match[1] === 'https',
    host: match[2],
    port: Number(match[3]),
    authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`,
  };
}

const waitMs = 20_000;
function ask(upstream, options) {
  const request = (upstream.secure ? https : http).request({
    host: upstream.host,
    port: upstream.port,
    agent: false,
    ...(upstream.secure && !isIP(upstream.host) ? { servername: upstream.host } : {}),
    ...options,
    headers: { ...options.headers, 'proxy-authorization': upstream.authorization },
  });
  return request;
}

// A tunnel to `target` (host:port) through the proxy: its socket, or the status the proxy refused it with.
function tunnel(upstream, target) {
  return new Promise((resolve, reject) => {
    const request = ask(upstream, { method: 'CONNECT', path: target, headers: { host: target } });
    const timer = setTimeout(() => request.destroy(new Error('Proxy timed out')), waitMs);
    request.once('close', () => clearTimeout(timer));
    request.once('error', reject);
    request.once('connect', (response, socket, head) => {
      clearTimeout(timer);
      if (response.statusCode === 200) return resolve({ socket, head });
      socket.destroy();
      resolve({ status: response.statusCode });
    });
    // A proxy may answer a CONNECT it refuses as any other request.
    request.once('response', (response) => {
      response.destroy();
      resolve({ status: response.statusCode });
    });
    request.end();
  });
}

const hopHeaders = new Set(['proxy-authorization', 'proxy-connection', 'connection', 'keep-alive']);

// The port the browser is given. `upstream` is read for each request: a proxy changed on the service applies to a
// browser that is already open. A refusal is never passed on as 407, which would have the browser ask for an account.
async function openForwarder(upstream, preferred) {
  const sockets = new Set();
  const server = http.createServer((request, response) => {
    const fail = () => {
      if (response.headersSent) response.destroy();
      else response.writeHead(502).end();
    };
    if (!/^http:\/\//i.test(request.url)) return void response.writeHead(400).end();
    const headers = Object.fromEntries(
      Object.entries(request.headers).filter(([name]) => !hopHeaders.has(name)),
    );
    const onward = ask(upstream(), { method: request.method, path: request.url, headers });
    onward.setTimeout(waitMs * 3, () => onward.destroy(new Error('Proxy timed out')));
    onward.once('error', fail);
    onward.once('response', (answer) => {
      if (answer.statusCode === 407) {
        answer.destroy();
        return fail();
      }
      const kept = Object.fromEntries(
        Object.entries(answer.headers).filter(([name]) => !hopHeaders.has(name)),
      );
      response.writeHead(answer.statusCode, kept);
      answer.once('error', () => response.destroy());
      answer.pipe(response);
    });
    response.once('close', () => onward.destroy());
    request.pipe(onward);
  });
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  server.on('connect', async (request, socket, head) => {
    socket.on('error', () => socket.destroy());
    let made;
    try {
      made = await tunnel(upstream(), request.url);
    } catch {
      made = {};
    }
    if (!made.socket)
      return void socket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');
    const far = made.socket;
    far.on('error', () => socket.destroy());
    far.once('close', () => socket.destroy());
    socket.once('close', () => far.destroy());
    if (socket.destroyed) return void far.destroy();
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (made.head.length) socket.write(made.head);
    if (head.length) far.write(head);
    socket.pipe(far).pipe(socket);
  });
  const listen = (port) =>
    new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', () => {
        server.off('error', reject);
        resolve();
      });
    });
  // The port of last time, for a browser left open while CC Tunnel was closed: it keeps the port it was started with.
  await listen(preferred).catch(() => listen(0));
  return {
    port: server.address().port,
    close() {
      server.close();
      for (const socket of sockets) socket.destroy();
    },
  };
}

function start(program, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

function workspaceBrowsers({
  platform = process.platform,
  env = process.env,
  home,
  exists = fs.existsSync,
  launch = start,
}) {
  const open = new Map();
  let busy = false;
  // `directory` keeps the workspace's profile, `getProxy` asks the service for its proxy.
  async function run(directory, getProxy) {
    const program = browserPaths(platform, env, home).find((candidate) => exists(candidate));
    if (!program) return 'noBrowser';
    const upstream = readProxy(await getProxy().catch(() => undefined));
    if (!upstream) return 'proxy';
    try {
      const made = await tunnel(upstream, 'claude.ai:443');
      made.socket?.destroy();
      if (made.status) return made.status === 407 ? 'proxyAuth' : 'proxyFailed';
    } catch {
      return 'proxyFailed';
    }
    fs.mkdirSync(directory, { recursive: true });
    let entry = open.get(directory);
    if (entry) entry.upstream = upstream;
    else {
      const file = path.join(directory, 'cctun-port');
      let last = 0;
      try {
        last = Number(fs.readFileSync(file, 'utf8'));
      } catch {
        // The first start of this profile.
      }
      entry = { upstream };
      const made = entry;
      entry.forwarder = await openForwarder(
        () => made.upstream,
        Number.isInteger(last) && last > 1023 && last < 65536 ? last : 0,
      );
      open.set(directory, entry);
      fs.writeFileSync(file, String(entry.forwarder.port));
    }
    await launch(program, browserArguments(directory, entry.forwarder.port));
    return 'opened';
  }
  return {
    async open(directory, getProxy) {
      if (busy) return 'busy';
      busy = true;
      try {
        return await run(directory, getProxy);
      } catch {
        return 'failed';
      } finally {
        busy = false;
      }
    },
    close() {
      for (const { forwarder } of open.values()) forwarder.close();
      open.clear();
    },
  };
}

// The browser for a service of the user's own. The service names its proxy and the account, the user types the password.
// It is kept only when asked, encrypted, and only for the proxy it was typed for.
function ownBrowsers({ browsers, encrypt, decrypt }) {
  const file = (directory) => path.join(directory, 'own-proxy.json');
  function read(directory, proxy) {
    try {
      const kept = JSON.parse(fs.readFileSync(file(directory), 'utf8'));
      if (kept.proxy !== proxy) return;
      const { username, password } = JSON.parse(decrypt(kept.account));
      return { username, password };
    } catch {
      // Nothing kept, or kept by another account of the system.
    }
  }
  const forget = (directory) => fs.rmSync(file(directory), { force: true });
  return {
    kept: (directory, own) => !!(own && read(directory, own.proxy)),
    forget,
    // `directory` belongs to the connection. `typed` is missing when the kept account is to be used.
    async open(directory, own, typed) {
      if (!own) return 'proxy';
      const account = typed ?? read(directory, own.proxy);
      if (!account) return 'account';
      const { username, password } = account;
      const result = await browsers.open(path.join(directory, '_own'), async () => ({
        proxy: own.proxy,
        username,
        password,
      }));
      if (result === 'proxyAuth' && !typed) forget(directory);
      if (result === 'opened' && typed) {
        const secret = typed.remember && encrypt(JSON.stringify({ username, password }));
        if (secret)
          fs.writeFileSync(file(directory), JSON.stringify({ proxy: own.proxy, account: secret }), {
            mode: 0o600,
          });
        else forget(directory);
      }
      return result;
    },
  };
}

module.exports = { browserArguments, browserPaths, ownBrowsers, testPages, workspaceBrowsers };
