import { useRef, useState } from 'react';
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

// Use the same redacted images as the offline guide. Server-only builds omit the
// desktop toolkit, so the instructions must also work without these assets.
const loginImages = import.meta.glob<string>(
  '../../../deploy/enterprise/client-guides/roxy/images/login-*.png',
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
          loginImages[`../../../deploy/enterprise/client-guides/roxy/images/login-${name}.png`];
        return (
          <figure key={name}>
            <figcaption>
              {index + 1}. {text}
            </figcaption>
            {src && <img src={src} alt={text} loading="lazy" />}
          </figure>
        );
      })}
    </details>
  );
}

type LocalRoxy = NonNullable<Window['desktop']>['roxyLocal'];

// The employee selects the port and any existing profile. New profiles use the workspace
// alias only after native confirmation. Roxy credentials never go to the workspace.
function RoxyLocal({
  run,
  reset,
  demo,
  workspace,
}: {
  workspace: Workspace;
  run: LocalRoxy;
  reset: () => void;
  demo: boolean;
}) {
  const t = useT();
  const [port, setPort] = useState('50000');
  const keyField = useRef<HTMLInputElement>(null);
  const [hasKey, setHasKey] = useState(false);
  const [team, setTeam] = useState('');
  const [profile, setProfile] = useState('');
  const [result, setResult] = useState<Awaited<ReturnType<LocalRoxy>>>();
  const [pending, setPending] = useState(false);
  const valid = /^\d{4,5}$/.test(port) && Number(port) >= 1024 && Number(port) <= 65535;
  const complete = valid && /^[1-9]\d{0,15}$/.test(team) && /^[A-Za-z0-9_-]{1,100}$/.test(profile);
  function clearKey() {
    if (keyField.current) keyField.current.value = '';
    setHasKey(false);
  }
  function change(set: (value: string) => void, value: string) {
    clearKey();
    set(value.trim());
    setResult(undefined);
    reset();
  }
  async function act(action: 'health' | 'create' | 'open') {
    if (pending) return;
    const token = demo ? 'demo-only' : keyField.current?.value.trim();
    clearKey();
    if (!token) return;
    setPending(true);
    setResult(undefined);
    if (action !== 'health') reset();
    try {
      setResult(
        await run(
          action === 'create'
            ? {
                action,
                token,
                port: Number(port),
                id: workspace.id,
                alias: workspace.browserProxy ?? '',
                workspaceId: team,
              }
            : action === 'open'
              ? { action: 'open', token, port: Number(port), workspaceId: team, dirId: profile }
              : { action: 'health', token, port: Number(port) },
        ),
      );
    } catch {
      setResult(action === 'create' ? 'createUnknown' : 'unavailable');
    } finally {
      setPending(false);
    }
  }
  const creatable = !!workspace.browserProxy && workspace.network === 'proxy';
  return (
    <div className="roxy-create">
      <p>{t('account:setup.copyKey')}</p>
      <label className="workspace-key">
        {t('account:setup.localKey')}
        <input
          type="password"
          autoComplete="off"
          maxLength={512}
          ref={keyField}
          disabled={pending || demo}
          placeholder={demo ? '••••••••••••' : undefined}
          onChange={(e) => setHasKey(!!e.target.value.trim())}
        />
      </label>
      {creatable ? (
        <div className="workspace-actions">
          <button
            type="button"
            className="button primary"
            disabled={
              pending ||
              (!demo && !hasKey) ||
              !valid ||
              (!!team && !/^[1-9]\d{0,15}$/.test(team)) ||
              result === 'created' ||
              result === 'createUnknown' ||
              result === 'checkList'
            }
            onClick={() => void act('create')}
          >
            {t('account:setup.create')}
          </button>
          <span>
            {t('account:setup.target', {
              name: `CCTUN-${workspace.id}`,
              alias: workspace.browserProxy!,
            })}
          </span>
        </div>
      ) : (
        <p>{t('account:setup.noAlias')}</p>
      )}
      <p role="status">
        {pending ? t('account:setup.waiting') : result ? t(`account:setup.roxy.${result}`) : null}
      </p>
      <details
        className="workspace-local"
        onToggle={(event) => {
          if (!event.currentTarget.open) clearKey();
        }}
      >
        <summary>{t('account:setup.local')}</summary>
        <p>{t('account:setup.localHint')}</p>
        <div className="workspace-fields">
          <label>
            {t('account:setup.port')}
            <input
              inputMode="numeric"
              maxLength={5}
              autoComplete="off"
              value={port}
              disabled={pending}
              onChange={(e) => change(setPort, e.target.value)}
            />
          </label>
          <label>
            {t('account:setup.team')}
            <input
              inputMode="numeric"
              maxLength={16}
              autoComplete="off"
              value={team}
              placeholder="workspaceId"
              disabled={pending}
              onChange={(e) => change(setTeam, e.target.value)}
            />
          </label>
          <label>
            {t('account:setup.profile')}
            <input
              maxLength={100}
              autoComplete="off"
              value={profile}
              placeholder="dirId"
              disabled={pending}
              onChange={(e) => change(setProfile, e.target.value)}
            />
          </label>
        </div>
        <div className="workspace-actions">
          <button
            type="button"
            className="button secondary"
            disabled={pending || !valid || (!demo && !hasKey)}
            onClick={() => void act('health')}
          >
            {t('account:setup.localCheck')}
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={
              pending ||
              (!demo && !hasKey) ||
              !complete ||
              result === 'opened' ||
              result === 'uncertain'
            }
            onClick={() => void act('open')}
          >
            {t('account:setup.openProfile')}
          </button>
        </div>
      </details>
    </div>
  );
}

// A successful network check or an open browser is independent of the official CLI's sign-in.
export function WorkspaceSetup({
  workspace,
  account,
  connected,
  openTerminal,
  check,
  probe,
  roxy = window.desktop?.roxyLocal,
  demo = false,
  launch = window.desktop?.openRoxy,
}: {
  workspace: Workspace;
  account: AccountState | null;
  connected: boolean;
  openTerminal?: () => Promise<void>;
  check: () => Promise<unknown>;
  probe?: () => Promise<WorkspaceNetwork>;
  roxy?: LocalRoxy;
  demo?: boolean;
  launch?: () => Promise<void>;
}) {
  const t = useT();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [unknown, setUnknown] = useState(false);
  const [network, setNetwork] = useState<WorkspaceNetwork>();
  const [probing, setProbing] = useState(false);
  const api = workspace.mode === 'api-key';
  const signedIn = !!(
    connected &&
    !unknown &&
    account?.loggedIn &&
    account.authMethod === 'claude.ai' &&
    (!account.loginExpiresAt || Date.parse(account.loginExpiresAt) > Date.now())
  );
  const authorized = api ? connected && !unknown && account?.use === 'api-key' : signedIn;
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
        {!api && (
          <li>
            <strong>
              {badge(confirmed)}
              {t('account:setup.prepare')}
            </strong>
            <p>
              {workspace.browserProxy
                ? t('account:setup.alias', { alias: workspace.browserProxy })
                : workspace.network === 'proxy'
                  ? t('account:setup.proxy')
                  : t('account:setup.browserDirect')}
            </p>
            {launch && (
              <button
                type="button"
                className="button secondary"
                disabled={busy || !connected}
                onClick={() => void perform(launch, t('account:setup.roxyFailed'))}
              >
                <ExternalLink />
                {t('account:setup.openRoxy')}
              </button>
            )}
            {roxy && connected && (
              <RoxyLocal
                workspace={workspace}
                demo={demo}
                run={roxy}
                reset={() => setConfirmed(false)}
              />
            )}
            <p className="roxy-next">{t('account:setup.loginFirst')}</p>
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
        )}
        <li>
          <strong>
            {badge(!!network && !failed, failed)}
            {api ? t('account:setup.network') : t('account:setup.continue')}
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
            {api ? t('account:setup.apiTitle') : t('account:setup.signIn')}
          </strong>
          {api ? (
            <p>{t('account:setup.api')}</p>
          ) : (
            <>
              <p>{t('account:setup.instructions')}</p>
              {openTerminal && (
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy || !connected || (!confirmed && !signedIn)}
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
                <p>{t('service:account.terminalOnly')}</p>
              </details>
            </>
          )}
        </li>
      </ol>
      <div className="workspace-check">
        <span role="status">
          {!connected || unknown || !account
            ? t('account:setup.unknown')
            : api
              ? authorized
                ? t('account:setup.configured')
                : t('account:setup.unknown')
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
