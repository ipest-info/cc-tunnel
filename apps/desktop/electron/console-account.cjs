const net = require('node:net');
const { claudeAccount } = require('./connections.cjs');

// Signs in to the website (the CCTUN website) with the user's account, for the sign-in window
// to offer the account's workspaces. The session stays in this process. The password is kept only if the user asks
// (see `lastSignIn`).
const TIMEOUT = 20_000;
const WAIT = 60_000;

// "example.com" and a copied page address both name the site. Only a test on this computer goes without HTTPS.
function siteOrigin(text) {
  const typed = String(text ?? '').trim();
  const address = /^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`;
  if (!URL.canParse(address)) return null;
  const { protocol, hostname, origin, username, password } = new URL(address);
  if (username || password || !hostname) return null;
  const local = protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(hostname);
  return protocol === 'https:' || local ? origin : null;
}
const socketUrl = (address) => `${address.replace(/^http/, 'ws').replace(/\/$/, '')}/ws`;

// The proxy a workspace goes out through. An earlier website says nothing of it.
function proxyOf(proxy) {
  if (!proxy) return null;
  const host = URL.canParse(proxy.address) ? new URL(proxy.address).hostname : '';
  const address = net.isIP(proxy.ip) ? proxy.ip : host;
  const country = /^[A-Z]{2}$/.test(proxy.country) ? proxy.country : null;
  return address || country ? { address, country } : null;
}

// Which clients a workspace has now, by the name of each computer; `total` counts those not named too.
function clientsOf(value) {
  if (!Array.isArray(value?.computers) || !Number.isInteger(value.browsers)) return null;
  const computers = value.computers.slice(0, 5).map((name) => String(name).slice(0, 120));
  const total = Number.isInteger(value.total) ? value.total : value.computers.length;
  return { computers, total: Math.max(total, computers.length), browsers: value.browsers };
}

// `ask` reads a page of the user's own server with its credential.
function consoleAccount({
  fetch,
  ask,
  wait = (ms) => new Promise((done) => setTimeout(done, ms)),
}) {
  let session = null;
  // The credentials of the user's own servers, asked of the website once while the session lasts, or null.
  let credentials = new Map();
  async function call(origin, path, { token, body } = {}) {
    let response;
    try {
      response = await fetch(origin + path, {
        method: path === '/connections' || path === '/entry' ? 'GET' : 'POST',
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
        headers: {
          Origin: origin,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(TIMEOUT),
      });
    } catch {
      return { error: 'unreachable' };
    }
    const result = await response.json().catch(() => null);
    if (response.ok && result) return result;
    if (response.status === 401 && token) return { error: 'expired' };
    return { error: typeof result?.error === 'string' ? result.error : 'failed' };
  }
  return {
    // `otpRequired`: the account also asks for a code. `error` is a code the window has words for.
    async signIn({ site, account, password, otp }) {
      session = null;
      credentials = new Map();
      const origin = siteOrigin(site);
      if (!origin) return { error: 'site' };
      // Any other website must not be sent a password.
      const entry = await call(origin, '/entry');
      if (entry.error === 'unreachable') return entry;
      if (entry.console !== true) return { error: 'not-console' };
      const name = String(account ?? '').trim();
      const answer = await call(origin, '/login', {
        body: {
          ...(name.includes('@') ? { email: name } : { name }),
          password: String(password ?? ''),
          ...(otp ? { otp: String(otp).trim() } : {}),
        },
      });
      if (answer.error) return { error: answer.error };
      if (answer.otpRequired) return { otpRequired: true };
      if (typeof answer.token !== 'string') return { error: 'failed' };
      const listed = await call(origin, '/connections', { token: answer.token });
      if (listed.error || !Array.isArray(listed.workspaces))
        return { error: listed.error ?? 'failed' };
      session = { origin, token: answer.token };
      return {
        site: origin,
        // Absent from an earlier website, which cannot set one up from here either.
        ...(typeof listed.totp === 'boolean' ? { totp: listed.totp } : {}),
        workspaces: listed.workspaces.map(
          ({ id, name, kind, url, ready, stored, proxy, claude }) => ({
            id: String(id),
            name: String(name),
            kind: kind === 'own' ? 'own' : 'hosted',
            url: typeof url === 'string' ? socketUrl(url) : null,
            ready: ready === true,
            stored: stored === true,
            proxy: proxyOf(proxy),
            claude: claudeAccount(claude),
          }),
        ),
      };
    },
    async connect(id) {
      if (!session) return { error: 'expired' };
      const { origin, token } = session;
      if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(String(id))) return { error: 'failed' };
      // The console works on one thing at a time, such as opening another workspace.
      for (let waited = 0; ; waited += 2000) {
        const answer = await call(origin, `/connect/${id}`, { token });
        if (answer.error === 'busy' && waited < WAIT) {
          await wait(2000);
          continue;
        }
        if (answer.error === 'expired' || answer.error === 'verify') {
          session = null;
          return { error: 'expired' };
        }
        if (answer.error) return { error: answer.error };
        if (typeof answer.url !== 'string' || typeof answer.token !== 'string')
          return { error: 'failed' };
        return {
          url: socketUrl(answer.url),
          token: answer.token,
          // Of a user's own server with a certificate it signed itself.
          fingerprint: typeof answer.fingerprint === 'string' ? answer.fingerprint : '',
        };
      }
    },
    // Which clients each workspace has now, by the workspace's ID. The website knows those of the workspaces it runs;
    // a server of the user's own is asked from here, if the website keeps its credential. Any other is left out.
    async clients() {
      if (!session) return {};
      const { origin, token } = session;
      const listed = await call(origin, '/connections', { token });
      if (!Array.isArray(listed.workspaces)) return {};
      const found = await Promise.all(
        listed.workspaces.map(async ({ id, kind, ready, stored, clients }) => {
          if (kind !== 'own') return [String(id), clientsOf(clients)];
          if (!ready || !stored || !/^[a-f0-9]{24}$/.test(String(id))) return [];
          try {
            if (!credentials.has(id)) {
              const answer = await call(origin, `/connect/${id}`, { token });
              const given = typeof answer.url === 'string' && typeof answer.token === 'string';
              credentials.set(id, given ? answer : null);
            }
            if (!credentials.get(id)) return [];
            const { url, token: secret, fingerprint = '' } = credentials.get(id);
            return [id, clientsOf(await ask(socketUrl(url), fingerprint, secret))];
          } catch {
            // Its health is told apart (see `workspaceHealth`).
            return [];
          }
        }),
      );
      return Object.fromEntries(found.filter(([, clients]) => clients));
    },
    // Has the website keep the credential of the user's own server, so that no client asks for it again.
    async keep(id, { url, token, fingerprint }) {
      if (!session) return { error: 'expired' };
      const hex = String(fingerprint ?? '')
        .replace(/[^a-f0-9]/gi, '')
        .toUpperCase();
      return call(session.origin, '/orders', {
        token: session.token,
        body: {
          kind: 'keep-connection',
          id: String(id),
          connection: { url, token, fingerprint: hex.match(/../g)?.join(':') ?? '' },
        },
      });
    },
    // Two-step verification of the account. `begin` answers with what the authenticator app needs, `confirm` turns it
    // on with a code of the app; the website then ends the account's other sessions and gives this one a new token.
    async secure({ kind, password, otp }) {
      if (!session) return { error: 'expired' };
      const begin = kind === 'begin';
      const answer = await call(session.origin, '/security', {
        token: session.token,
        body: begin
          ? { kind: 'begin', password: String(password ?? '') }
          : { kind: 'confirm', otp: String(otp ?? '').trim() },
      });
      if (answer.error) {
        if (answer.error === 'expired') session = null;
        return { error: answer.error };
      }
      if (!begin) {
        if (typeof answer.token !== 'string') return { error: 'failed' };
        session = { ...session, token: answer.token };
        return { enabled: true };
      }
      const { seed, recovery, qr } = answer;
      if (![seed, recovery, qr].every((item) => typeof item === 'string'))
        return { error: 'failed' };
      if (!qr.startsWith('data:image/png;base64,')) return { error: 'failed' };
      return { seed, recovery, qr };
    },
  };
}
// The last account that signed in to the website, for the sign-in window to offer again. Its password is kept only when
// the user asks, encrypted for the current account of the system, and never goes back to the window: that learns only
// that one is kept. It is sent to no other website, and not for another account.
function lastSignIn({ read, write, encrypt, decrypt }) {
  const nameOf = (account) =>
    String(account ?? '')
      .trim()
      .slice(0, 254);
  function passwordOf(form) {
    const last = read();
    if (!last?.password) return '';
    if (siteOrigin(form.site) !== last.site || nameOf(form.account) !== last.account) return '';
    try {
      return decrypt(last.password);
    } catch {
      return '';
    }
  }
  function forget() {
    const last = read();
    if (last?.password) write({ site: last.site, account: last.account });
  }
  return {
    load() {
      const last = read();
      if (!last) return null;
      return { site: last.site, account: last.account, saved: !!last.password };
    },
    forget,
    // Signs in with the password that was typed, or else with the one that is kept.
    async signIn(form, signIn) {
      const typed = String(form.password ?? '');
      const password = typed || passwordOf(form);
      if (!password) {
        forget();
        return { error: 'password', saved: false };
      }
      const result = await signIn({ ...form, password });
      // Changed on the website meanwhile. With a code it may be the code that is wrong.
      if (!typed && !form.otp && result.error === 'credentials') {
        forget();
        return { error: 'password', saved: false };
      }
      if (!result.workspaces) return result;
      const kept = form.remember === true ? encrypt(password) : '';
      write({
        site: result.site,
        account: nameOf(form.account),
        ...(kept ? { password: kept } : {}),
      });
      return { ...result, saved: !!kept };
    },
  };
}
// Whether a workspace answers, asked from this computer: `down` where its server does but the workspace does not run,
// `unreachable` where nothing answers. A certificate is not judged here: signing in does that.
async function workspaceHealth(fetch, url) {
  const address = String(url ?? '')
    .replace(/^ws/i, 'http')
    .replace(/\/ws$/, '/health');
  if (!/^https?:\/\//i.test(address) || !URL.canParse(address)) return 'unreachable';
  for (let attempt = 0; ; attempt++) {
    try {
      const { status } = await fetch(address, {
        redirect: 'manual',
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      // A server that keeps this page to itself still answers.
      return status >= 500 ? 'down' : 'ok';
    } catch (error) {
      if (/ERR_CERT_|ERR_SSL_|redirect/i.test(String(error?.message))) return 'ok';
      if (attempt) return 'unreachable';
    }
  }
}
module.exports = { consoleAccount, lastSignIn, siteOrigin, workspaceHealth };
