import { useState } from 'react';
import {
  ExternalLink,
  RefreshCw,
  SquareTerminal,
  Globe,
  CheckCircle2,
  Circle,
  AlertCircle,
} from 'lucide-react';
import type { AccountState, Workspace, WorkspaceNetwork } from '@cc-tunnel/protocol';
import { localeOf, useT } from './i18n.ts';
import { Picture } from './Picture.tsx';

// Use the same redacted images as the offline guide. Server-only builds omit the
// desktop toolkit, so the instructions must also work without these assets.
const loginImages = import.meta.glob<string>(
  '../../../deploy/enterprise/client-guides/guide/images/login-*.png',
  { eager: true, query: '?url', import: 'default' },
);

function TerminalLoginGuide() {
  const t = useT();
  const steps = [
    ['method', t('account:setup.loginMethod')],
    ['url', t('account:setup.loginUrl')],
    ['code', t('account:setup.loginCode')],
    ['paste', t('account:setup.loginPaste')],
  ];
  return (
    <details className="terminal-login-guide">
      <summary>{t('account:setup.loginGuide')}</summary>
      {steps.map(([name, text], index) => {
        const src =
          loginImages[`../../../deploy/enterprise/client-guides/guide/images/login-${name}.png`];
        return (
          <figure key={name}>
            <figcaption>
              {index + 1}. {text}
            </figcaption>
            {src && <Picture src={src} alt={text} loading="lazy" />}
          </figure>
        );
      })}
    </details>
  );
}

type BrowserStart = NonNullable<Window['desktop']>['openWorkspaceBrowser'];

// A successful network check or an open browser is independent of the official CLI's sign-in.
export function WorkspaceSetup({
  workspace,
  account,
  connected,
  openTerminal,
  check,
  probe,
  startBrowser = window.desktop?.openWorkspaceBrowser,
}: {
  workspace: Workspace;
  account: AccountState | null;
  connected: boolean;
  openTerminal?: () => Promise<void>;
  check: () => Promise<unknown>;
  probe?: () => Promise<WorkspaceNetwork>;
  startBrowser?: BrowserStart;
}) {
  const t = useT();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [unknown, setUnknown] = useState(false);
  const [network, setNetwork] = useState<WorkspaceNetwork>();
  const [probing, setProbing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [started, setStarted] = useState<Awaited<ReturnType<BrowserStart>>>();
  const signedIn = !!(
    connected &&
    !unknown &&
    account?.loggedIn &&
    (account.authMethod === 'claude.ai' || account.authMethod === 'oauth_token') &&
    (!account.loginExpiresAt || Date.parse(account.loginExpiresAt) > Date.now())
  );
  const usingKey = connected && !unknown && account?.use === 'api-key';
  const authorized = signedIn || usingKey;
  const failed =
    network?.status === 'failed' || (network?.status === 'reachable' && network.http === 407);
  async function perform(action: () => Promise<unknown>, error: string, checking = false) {
    setBusy(true);
    setFailure('');
    try {
      await action();
      if (checking) setUnknown(false);
    } catch {
      if (checking) setUnknown(true);
      setFailure(error);
    } finally {
      setBusy(false);
    }
  }
  async function launchBrowser() {
    if (!startBrowser || starting) return;
    setStarting(true);
    setStarted(undefined);
    setConfirmed(false);
    try {
      setStarted(await startBrowser(workspace.id));
    } catch {
      setStarted('failed');
    } finally {
      setStarting(false);
    }
  }
  async function testNetwork() {
    if (!probe || probing) return;
    setProbing(true);
    setNetwork(undefined);
    try {
      setNetwork(await probe());
    } catch {
      setNetwork({ status: 'failed', stage: 'check', checkedAt: Date.now() });
    } finally {
      setProbing(false);
    }
  }
  const badge = (done: boolean, bad = false) =>
    bad ? (
      <AlertCircle className="setup-bad" aria-hidden />
    ) : done ? (
      <CheckCircle2 className="setup-done" aria-hidden />
    ) : (
      <Circle aria-hidden />
    );
  return (
    <section className="card account-card workspace-setup" aria-label={t('account:setup.title')}>
      <div className="workspace-heading">
        <h2>{t('account:setup.heading', { id: workspace.id })}</h2>
        <span className={connected ? 'setup-done' : 'setup-bad'}>
          {connected ? t('account:setup.connected') : t('account:setup.offline')}
        </span>
      </div>
      <ol>
        <li>
          <strong>
            {badge(confirmed)}
            {t('account:setup.prepare')}
          </strong>
          <p>
            {workspace.network === 'proxy'
              ? t('account:setup.profileProxy')
              : t('account:setup.browserDirect')}
          </p>
          {startBrowser && workspace.network === 'proxy' && (
            <>
              <div className="workspace-actions">
                <button
                  type="button"
                  className="button primary"
                  disabled={starting || !connected}
                  onClick={() => void launchBrowser()}
                >
                  <ExternalLink />
                  {t('account:setup.browser')}
                </button>
                <span
                  role="status"
                  className={started && !['opened', 'busy'].includes(started) ? 'setup-bad' : ''}
                >
                  {starting
                    ? t('account:setup.starting')
                    : started && t(`account:setup.browserResult.${started}`)}
                </span>
              </div>
              <p>{t('account:setup.browserPages')}</p>
              <p className="muted">{t('account:setup.browserKeep')}</p>
            </>
          )}
          <label>
            <input
              type="checkbox"
              disabled={!connected}
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            {t('account:setup.confirm')}
          </label>
        </li>
        <li>
          <strong>
            {badge(!!network && !failed, failed)}
            {t('account:setup.continue')}
          </strong>
          <p>
            {workspace.network === 'proxy' ? t('account:setup.proxy') : t('account:setup.direct')}
          </p>
          {probe ? (
            <>
              <div className="workspace-actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={probing || !connected}
                  onClick={() => void testNetwork()}
                >
                  <Globe />
                  {probing ? t('account:setup.waiting') : t('account:setup.probe')}
                </button>
                <span role="status" className={failed ? 'setup-bad' : ''}>
                  {network && connected && (
                    <>
                      {network.status === 'failed'
                        ? network.stage === 'proxy-auth'
                          ? t('account:setup.proxyAuth')
                          : t(`account:setup.error.${network.stage}`)
                        : network.http === 407
                          ? t('account:setup.proxyAuth')
                          : t('account:setup.http', { code: network.http })}
                      {' · '}
                      {new Date(network.checkedAt).toLocaleTimeString(localeOf(t))}
                    </>
                  )}
                </span>
              </div>
              <p className="muted">{t('account:setup.probeHelp')}</p>
            </>
          ) : (
            <p>{t('account:setup.askAdmin')}</p>
          )}
        </li>
        <li>
          <strong>
            {badge(!!authorized)}
            {t('account:setup.signIn')}
          </strong>
          <>
            <p>{t('account:setup.instructions')}</p>
            {openTerminal && (
              <button
                type="button"
                className="button secondary"
                disabled={busy || !connected}
                onClick={() => void perform(openTerminal, t('account:setup.terminalFailed'))}
              >
                <SquareTerminal />
                {t('account:setup.openTerminal')}
              </button>
            )}
            <TerminalLoginGuide />
            <details>
              <summary>{t('account:setup.verify')}</summary>
              <p>{t('account:setup.finish')}</p>
            </details>
          </>
        </li>
      </ol>
      <div className="workspace-check">
        <span role="status">
          {!connected || unknown || !account
            ? t('account:setup.unknown')
            : usingKey
              ? t('account:setup.configured')
              : signedIn
                ? t('account:setup.signedIn', {
                    name: account.organization || account.email || 'Claude Code',
                  })
                : account.loggedIn
                  ? t('account:setup.unknown')
                  : t('account:setup.pending')}
        </span>
        <button
          type="button"
          className="button primary"
          disabled={busy || !connected}
          onClick={() => void perform(check, t('account:setup.failed'), true)}
        >
          <RefreshCw />
          {t('account:setup.check')}
        </button>
      </div>
      {failure && (
        <p role="alert" className="error-text">
          {failure}
        </p>
      )}
    </section>
  );
}
