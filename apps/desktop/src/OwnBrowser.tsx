import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { OwnProxy } from '@cc-tunnel/protocol';
import { useT } from './i18n.ts';

type Desktop = NonNullable<Window['desktop']>['ownBrowser'];

// For a service of the user's own: the browser to sign in with goes out through the proxy of that server. The service
// tells the address and the account, never the password.
export function OwnBrowser({
  own,
  connected,
  desktop = window.desktop!.ownBrowser,
}: {
  own: OwnProxy;
  connected: boolean;
  desktop?: Desktop;
}) {
  const t = useT();
  const [kept, setKept] = useState<boolean>();
  const [username, setUsername] = useState(own.username);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [starting, setStarting] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<Desktop['open']>>>();
  useEffect(() => {
    let current = true;
    void desktop.kept().then(
      (value) => current && setKept(value),
      () => current && setKept(false),
    );
    return () => {
      current = false;
    };
  }, [desktop]);
  async function start() {
    if (starting) return;
    setStarting(true);
    setResult(undefined);
    try {
      const answer = await desktop.open(
        kept ? undefined : { username: username.trim(), password, remember },
      );
      setResult(answer);
      if (answer === 'opened') setPassword('');
      setKept(await desktop.kept());
    } catch {
      setResult('failed');
    } finally {
      setStarting(false);
    }
  }
  async function change() {
    setResult(undefined);
    await desktop.forget().catch(() => undefined);
    setKept(false);
  }
  const bad = result && !['opened', 'busy'].includes(result);
  return (
    <section
      className="card account-card workspace-setup own-browser"
      aria-label={t('account:own.title')}
    >
      <h2>{t('account:own.title')}</h2>
      <p>{t('account:own.intro')}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void start();
        }}
      >
        <dl>
          <dt>{t('account:own.address')}</dt>
          <dd>{own.proxy}</dd>
        </dl>
        {kept === false && (
          <>
            <label className="own-field">
              <span>{t('account:own.username')}</span>
              <input
                value={username}
                autoComplete="off"
                spellCheck={false}
                maxLength={256}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label className="own-field">
              <span>{t('account:own.password')}</span>
              <input
                type="password"
                value={password}
                autoComplete="off"
                maxLength={1024}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={remember}
                onChange={(event) => setRemember(event.target.checked)}
              />
              {t('account:own.remember')}
            </label>
          </>
        )}
        <div className="workspace-actions">
          <button
            type="submit"
            className="button primary"
            disabled={
              starting ||
              !connected ||
              kept === undefined ||
              (!kept && (!username.trim() || !password))
            }
          >
            <ExternalLink />
            {t('account:setup.browser')}
          </button>
          {kept && (
            <button
              type="button"
              className="button secondary"
              disabled={starting}
              onClick={() => void change()}
            >
              {t('account:own.change')}
            </button>
          )}
          <span role="status" className={bad ? 'setup-bad' : ''}>
            {starting
              ? t('account:setup.starting')
              : result === 'proxyAuth' || result === 'proxyFailed' || result === 'account'
                ? t(`account:own.result.${result}`)
                : result && t(`account:setup.browserResult.${result}`)}
          </span>
        </div>
      </form>
      <p className="muted">{t('account:setup.browserPages')}</p>
      <p className="muted">{t('account:setup.browserKeep')}</p>
    </section>
  );
}
