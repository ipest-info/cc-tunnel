import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { LogIn, TriangleAlert } from 'lucide-react';
import { localeOf, useT } from './i18n.ts';
import type { ConnectionForm } from './LoginPage.tsx';
import { serviceKey } from './shared.ts';
import type { Account } from './shared.ts';
import AccountSecurity from './AccountSecurity.tsx';

export type ClaudeAccount = {
  loggedIn: boolean;
  email?: string;
  plan?: string;
  // Works with an API key instead of a subscription.
  apiKey: boolean;
};
export type AccountWorkspace = {
  id: string;
  name: string;
  // One the platform runs, or a server of the user's own.
  kind: 'hosted' | 'own';
  url: string | null;
  ready: boolean;
  // Of a server of their own: whether the user keeps its credential on the website.
  stored?: boolean;
  // Where it goes out to the Internet: the proxy's IP address, else its host, and its country (ISO 3166).
  proxy?: { address: string; country: string | null } | null;
  // Absent where neither the website nor this computer knows it.
  claude?: ClaudeAccount;
};
const reasons = {
  site: 'connection:account.error.site',
  unreachable: 'connection:account.error.unreachable',
  'not-console': 'connection:account.error.notConsole',
  credentials: 'connection:account.error.credentials',
  password: 'connection:account.error.password',
  limited: 'connection:account.error.limited',
  expired: 'connection:account.error.expired',
  'client-role': 'connection:account.error.role',
  ipDenied: 'connection:account.error.ip',
  state: 'connection:account.error.state',
  server: 'connection:account.error.state',
  busy: 'connection:account.error.busy',
  failed: 'connection:account.error.failed',
} as const;

// Signs in to the website with the user's account, and offers the account's workspaces to connect to.
export default function AccountSignIn({
  saved,
  connecting,
  notices,
  attempt,
  connect,
  own,
}: {
  // Workspaces whose credential this computer keeps: they need no sign-in to the website.
  saved: Account[];
  connecting: boolean;
  // How the connection to a workspace went.
  notices: ReactNode;
  attempt: () => void;
  connect: (values: Partial<ConnectionForm>) => void;
  own: (url: string) => void;
}) {
  const t = useT();
  const website = window.desktop!.website!;
  const [site, setSite] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  // Asked for once the website says that the account has two-step verification.
  const [otp, setOtp] = useState<string | null>(null);
  const [remember, setRemember] = useState(true);
  // The account whose password this computer keeps, and whether to keep the one that is typed.
  const [kept, setKept] = useState<{ site: string; name: string } | null>(null);
  const [keepPassword, setKeepPassword] = useState(false);
  // Whether the website is to keep the credential of a server of the user's own, once it is typed in here.
  const [keep, setKeep] = useState(true);
  // Whether the account has two-step verification; null where the website does not say.
  const [secured, setSecured] = useState<boolean | null>(null);
  const [workspaces, setWorkspaces] = useState<AccountWorkspace[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void website.last().then((last) => {
      if (!last) return;
      setSite((typed) => typed || last.site.replace(/^https:\/\//, ''));
      setName((typed) => typed || last.account);
      if (!last.saved) return;
      setKept({ site: last.site.replace(/^https:\/\//, ''), name: last.account });
      setKeepPassword(true);
    });
  }, []);
  // What the workspaces that can be chosen answer, asked again while the list is shown.
  const [health, setHealth] = useState<Record<string, 'ok' | 'down' | 'unreachable'>>({});
  const [clients, setClients] = useState<Awaited<ReturnType<typeof website.clients>>>({});
  useEffect(() => {
    if (!workspaces) return;
    let current = true;
    const look = () => {
      void website.clients().then(
        (found) => current && setClients(found),
        () => {},
      );
      for (const { id, url, ready } of workspaces)
        if (ready && url)
          void website.health(url).then(
            (state) => current && setHealth((known) => ({ ...known, [id]: state })),
            () => {},
          );
    };
    setHealth({});
    setClients({});
    look();
    const timer = setInterval(look, 30_000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [workspaces]);
  const fail = (code: string) =>
    setError(t(reasons[code as keyof typeof reasons] ?? reasons.failed));
  async function run(task: () => Promise<void>) {
    attempt();
    setError(null);
    setBusy(true);
    try {
      await task();
    } catch {
      fail('failed');
    } finally {
      setBusy(false);
    }
  }
  // Only for the same account of the same website.
  const usesKept = !!kept && kept.site === site.trim() && kept.name === name.trim();
  function changeKeeping(keep: boolean) {
    setKeepPassword(keep);
    if (keep || !kept) return;
    setKept(null);
    void website.forgetPassword();
  }
  function signIn(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const result = await website.signIn({
        site,
        account: name,
        password,
        remember: keepPassword,
        ...(otp ? { otp } : {}),
      });
      if (result.otpRequired) return setOtp('');
      // A code is good for one attempt.
      if (otp !== null) setOtp('');
      if (result.saved === false) setKept(null);
      if (result.error) return fail(result.error);
      if (result.saved) setKept({ site: site.trim(), name: name.trim() });
      setPassword('');
      setOtp(null);
      setSecured(result.totp ?? null);
      setWorkspaces(result.workspaces ?? []);
    });
  }
  function choose(workspace: AccountWorkspace) {
    const asks = workspace.kind === 'own' && !workspace.stored;
    void website.keep(asks && keep ? { id: workspace.id, url: workspace.url! } : null);
    if (asks) {
      // This computer may have it from an earlier connection.
      const known = savedAt(workspace.url);
      return known ? reconnect(known) : own(workspace.url!);
    }
    void run(async () => {
      const { error: refused, url, token, fingerprint = '' } = await website.connect(workspace.id);
      if (refused === 'expired') setWorkspaces(null);
      if (refused || !url || !token) return fail(refused ?? 'failed');
      connect({
        id: undefined,
        url,
        token,
        fingerprint,
        mode: 'remote',
        remember,
        autoLogin: false,
      });
    });
  }
  const savedAt = (url: string | null) =>
    url ? saved.find((account) => serviceKey(account.url) === serviceKey(url)) : undefined;
  function reconnect(account: Account) {
    setError(null);
    attempt();
    connect({
      id: undefined,
      url: account.url,
      fingerprint: account.fingerprint,
      mode: account.mode,
      token: '',
      remember: true,
      autoLogin: account.autoLogin,
    });
  }
  function proxyText({ address, country }: NonNullable<AccountWorkspace['proxy']>) {
    const place = country && new Intl.DisplayNames(localeOf(t), { type: 'region' }).of(country);
    return t('connection:account.proxy', {
      proxy: [address, place].filter(Boolean).join(' · '),
    });
  }
  function clientsText({ computers, total, browsers }: (typeof clients)[string]) {
    const names = [
      ...computers,
      ...(total > computers.length
        ? [t('connection:account.moreComputers', { count: total - computers.length })]
        : []),
      ...(browsers ? [t('connection:account.browsers', { count: browsers })] : []),
    ];
    return names.length
      ? t('connection:account.clients', { names: names.join(' · ') })
      : t('connection:account.noClients');
  }
  function claudeText({ loggedIn, email, plan, apiKey }: ClaudeAccount) {
    if (apiKey) return t('connection:account.claudeKey');
    if (!loggedIn) return null;
    const name = [email, plan && plan[0].toUpperCase() + plan.slice(1)].filter(Boolean).join(' · ');
    return name ? t('connection:account.claude', { name }) : t('connection:account.claudeUnnamed');
  }
  const idle = !busy && !connecting;
  const messages = (
    <>
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : (
        notices
      )}
    </>
  );
  if (workspaces)
    return (
      <div className="connection-form">
        <p className="muted">
          {workspaces.length ? t('connection:account.choose') : t('connection:account.none')}
        </p>
        <ul className="workspace-choices">
          {workspaces.map((workspace) => (
            <li key={workspace.id}>
              <button
                type="button"
                disabled={!idle || !workspace.ready}
                onClick={() => choose(workspace)}
              >
                <span className="login-account-name">{workspace.name}</span>
                <span className="login-account-detail">
                  {!workspace.ready
                    ? workspace.url
                      ? t('connection:account.stopped')
                      : t('connection:account.noAddress')
                    : workspace.kind === 'own' && !workspace.stored && !savedAt(workspace.url)
                      ? `${t('connection:account.own')} · ${t('connection:account.ownHint')}`
                      : `${t(workspace.kind === 'own' ? 'connection:account.own' : 'connection:account.hosted')} · ${new URL(workspace.url!).host}`}
                </span>
                {clients[workspace.id] && health[workspace.id] === 'ok' && (
                  <span
                    className={`login-account-detail${clients[workspace.id].total || clients[workspace.id].browsers ? ' workspace-clients' : ''}`}
                  >
                    {clientsText(clients[workspace.id])}
                  </span>
                )}
                {workspace.ready && ['down', 'unreachable'].includes(health[workspace.id]) && (
                  <span className="login-account-detail workspace-trouble" role="status">
                    <TriangleAlert aria-hidden="true" />
                    {t(
                      health[workspace.id] === 'down'
                        ? 'connection:account.down'
                        : workspace.kind === 'own'
                          ? 'connection:account.ownUnreachable'
                          : 'connection:account.unreachable',
                    )}
                  </span>
                )}
                {workspace.proxy && (
                  <span className="login-account-detail">{proxyText(workspace.proxy)}</span>
                )}
                {workspace.claude && (
                  <span className="login-account-detail">{claudeText(workspace.claude)}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
        <label className="login-remember">
          <input
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          {t('connection:account.remember')}
        </label>
        {workspaces.some(({ kind, ready, stored }) => kind === 'own' && ready && !stored) && (
          <label className="login-remember">
            <input
              type="checkbox"
              checked={keep}
              onChange={(event) => setKeep(event.target.checked)}
            />
            {t('connection:account.keep')}
          </label>
        )}
        {secured !== null && (
          <AccountSecurity
            enabled={secured}
            changed={() => setSecured(true)}
            expired={() => {
              setWorkspaces(null);
              fail('expired');
            }}
          />
        )}
        {messages}
        {!idle && <p role="status">{t('connection:account.opening')}</p>}
        <button
          className="button"
          type="button"
          disabled={!idle}
          onClick={() => setWorkspaces(null)}
        >
          {t('connection:account.back')}
        </button>
      </div>
    );
  return (
    <form className="connection-form" onSubmit={signIn}>
      {saved.length > 0 && (
        <section>
          <p className="muted">{t('connection:account.recent')}</p>
          <ul className="workspace-choices">
            {saved.map((account) => (
              <li key={account.id}>
                <button type="button" disabled={!idle} onClick={() => reconnect(account)}>
                  <span className="login-account-name">{account.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <label>
        {t('connection:account.site')}
        <input
          value={site}
          onChange={(event) => setSite(event.target.value)}
          placeholder={t('connection:account.sitePlaceholder')}
          spellCheck={false}
          autoCapitalize="none"
          required
        />
      </label>
      <label>
        {t('connection:account.name')}
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="username"
          spellCheck={false}
          required
        />
      </label>
      <label>
        {t('connection:account.password')}
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          placeholder={usesKept ? t('connection:account.passwordKept') : undefined}
          required={!usesKept}
        />
      </label>
      <label className="login-remember">
        <input
          type="checkbox"
          checked={keepPassword}
          onChange={(event) => changeKeeping(event.target.checked)}
        />
        {t('connection:account.keepPassword')}
      </label>
      {otp !== null && (
        <label>
          {t('connection:account.otp')}
          <input
            autoFocus
            value={otp}
            onChange={(event) => setOtp(event.target.value)}
            autoComplete="one-time-code"
            maxLength={64}
            required
          />
          <small className="muted">{t('connection:account.otpHint')}</small>
        </label>
      )}
      {messages}
      <button className="button primary login-submit" disabled={!idle}>
        <LogIn />
        {busy
          ? t('connection:account.signingIn')
          : connecting
            ? t('connection:account.opening')
            : t('connection:account.signIn')}
      </button>
    </form>
  );
}
