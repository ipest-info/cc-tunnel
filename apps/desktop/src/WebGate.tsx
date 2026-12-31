import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import type { WebLoginState, WebSession } from '@cc-tunnel/protocol';
import { localeOf, useT } from './i18n.ts';
import { browserLogin, browserLogout, browserSession } from './browser-api.ts';
import { App } from './App.tsx';

// The console signs users of managed workspaces in: it sends them back with a ticket, and with the state that says that
// this tab asked for it.
const STATE = 'cc-tunnel-console-state';
const arrival: { fromConsole?: boolean; ticket?: string } = (() => {
  const params = new URLSearchParams(location.hash.slice(1));
  const ticket = params.get('ticket');
  const fromConsole = params.has('account');
  if (!ticket && !fromConsole) return {};
  history.replaceState(null, '', location.pathname + location.search);
  window.opener = null;
  const asked = sessionStorage.getItem(STATE);
  sessionStorage.removeItem(STATE);
  return { fromConsole, ...(ticket && asked && params.get('state') === asked ? { ticket } : {}) };
})();
function toConsole({ url, workspace }: NonNullable<WebLoginState['console']>) {
  const state = [...crypto.getRandomValues(new Uint8Array(16))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  sessionStorage.setItem(STATE, state);
  location.assign(`${url}/#${new URLSearchParams({ connect: workspace, state })}`);
}

// Above the page of a browser: what its user should know as long as it is open.
function PageNotice({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const shell = element.closest<HTMLElement>('.shell');
    if (!shell) return;
    const observer = new ResizeObserver(() =>
      shell.style.setProperty(
        '--web-warning-height',
        `${element.getBoundingClientRect().height}px`,
      ),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <p ref={ref} className="web-trust-warning" role="note">
      <ShieldAlert aria-hidden="true" />
      {children}
    </p>
  );
}
export function CertificateWarning() {
  return <PageNotice>{useT()('connection:web.selfSigned')}</PageNotice>;
}
export function VisitNotice({ session }: { session: WebSession }) {
  const t = useT();
  const time = new Date(session.expiresAt).toLocaleString(localeOf(t), {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  return (
    <PageNotice>
      {session.visit === 'use'
        ? t('connection:web.visitUse', { time })
        : t('connection:web.visitView', { time })}
    </PageNotice>
  );
}
export default function WebGate() {
  const t = useT();
  const [session, setSession] = useState<WebLoginState | null>(null);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const generation = useRef(0);
  // Of an account that signed in at the console, for a workspace that asks for its own code as well.
  const [ticket, setTicket] = useState<string | undefined>();
  const [manual, setManual] = useState(false);
  const check = useCallback(async () => {
    const current = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const next = await browserSession();
      if (current !== generation.current) return;
      const { ticket, fromConsole } = arrival;
      arrival.ticket = arrival.fromConsole = undefined;
      setSession(next);
      if (next.authenticated) return;
      if (ticket && next.totpEnabled) setTicket(ticket);
      else if (ticket) {
        const entered = await browserLogin({ ticket });
        if (current === generation.current) setSession(entered);
      } else if (fromConsole && next.console) toConsole(next.console);
    } catch (error) {
      if (current === generation.current)
        setError(error instanceof Error ? error.message : t('connection:web.stateFailed'));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }, []);
  useEffect(() => {
    void check();
    return () => {
      generation.current++;
    };
  }, [check]);
  const expired = useCallback(() => {
    setSession((value) => (value ? { ...value, authenticated: false, session: undefined } : null));
    setPassword('');
    setCode('');
    setTicket(undefined);
    setError(t('connection:web.ended'));
    void check();
  }, [check]);
  const logout = useCallback(async () => {
    try {
      await browserLogout();
      expired();
      setError('');
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : t('connection:web.logoutFailed'));
    }
  }, [expired]);
  if (session?.authenticated)
    return (
      <App
        browser={{
          selfSigned: session.selfSigned,
          visit: session.session?.visit && session.session,
          expired,
          logout,
        }}
      />
    );
  return (
    <main className="web-login">
      <section className="web-login-body">
        <h1>CC Tunnel</h1>
        <p className="muted">{t('connection:web.title')}</p>
        {session?.selfSigned && <CertificateWarning />}
        {!session ? (
          <>
            <p role="status">{busy ? t('connection:web.connecting') : error}</p>
            {!busy && (
              <button className="button" onClick={() => void check()}>
                {t('common:retry')}
              </button>
            )}
          </>
        ) : session.console && !manual && !ticket ? (
          <div className="web-login-account">
            <p className="muted">
              {t('connection:web.accountHint', { workspace: session.console.workspace })}
            </p>
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            <button
              className="button primary"
              disabled={busy}
              onClick={() => toConsole(session.console!)}
            >
              {busy ? t('connection:web.signingIn') : t('connection:web.account')}
            </button>
            <button
              className="button"
              disabled={busy}
              onClick={() => {
                setError('');
                setManual(true);
              }}
            >
              {t('connection:web.useToken')}
            </button>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (busy) return;
              const current = ++generation.current;
              setBusy(true);
              setError('');
              void browserLogin({
                ...(ticket ? { ticket } : { password }),
                ...(session.totpEnabled ? { code } : {}),
              })
                .then(
                  (value) => {
                    if (current !== generation.current) return;
                    setPassword('');
                    setCode('');
                    setTicket(undefined);
                    setSession(value);
                  },
                  (error: unknown) => {
                    if (current === generation.current)
                      setError(error instanceof Error ? error.message : t('connection:web.failed'));
                  },
                )
                .finally(() => {
                  if (current === generation.current) setBusy(false);
                });
            }}
          >
            {ticket ? (
              <p className="muted">{t('connection:web.accountCode')}</p>
            ) : (
              <label>
                {t('connection:login.token')}
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  disabled={busy}
                />
              </label>
            )}
            {session.totpEnabled && (
              <label>
                {t('connection:web.totp')}
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  required
                  disabled={busy}
                />
              </label>
            )}
            {!session.totpEnabled && <p className="muted">{t('connection:web.totpAdvice')}</p>}
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            <button className="button primary" disabled={busy}>
              {busy ? t('connection:web.signingIn') : t('connection:web.signIn')}
            </button>
            {session.console && (
              <button
                className="button"
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setTicket(undefined);
                  setManual(false);
                }}
              >
                {t('connection:web.useAccount')}
              </button>
            )}
          </form>
        )}
      </section>
    </main>
  );
}
