const net = require('node:net');
const { claudeAccount } = require('./connections.cjs');

// Signs in to the website (the CCTUN website) with the user's account, for the sign-in window
// to offer the account's workspaces. The session stays in this process; the password is not kept.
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

function consoleAccount({ fetch, wait = (ms) => new Promise((done) => setTimeout(done, ms)) }) {
  let session = null;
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
  };
}
module.exports = { consoleAccount, siteOrigin };
