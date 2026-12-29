import { useState } from 'react';
import type { FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { CopyButton } from './copy.tsx';
import { useT } from './i18n.ts';

type Setup = { seed: string; recovery: string; qr: string };

// Two-step verification of the website's account, set up from the sign-in window: the password, then the
// authenticator app and a first code of it.
export default function AccountSecurity({
  enabled,
  changed,
  expired,
}: {
  enabled: boolean;
  changed: () => void;
  // The website ended the session meanwhile.
  expired: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  function close() {
    setOpen(false);
    setPassword('');
    setSetup(null);
    setCode('');
    setError(null);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const answer = await window
      .desktop!.website!.secure(
        setup ? { kind: 'confirm', otp: code } : { kind: 'begin', password },
      )
      .catch(() => ({ error: 'failed' }) as { error: string; enabled?: boolean } & Partial<Setup>);
    setBusy(false);
    setCode('');
    if (answer.error === 'expired') return expired();
    if (answer.enabled) {
      close();
      return changed();
    }
    const { seed, recovery, qr } = answer;
    if (!answer.error && seed && recovery && qr) {
      setPassword('');
      return setSetup({ seed, recovery, qr });
    }
    setError(
      t(
        answer.error === 'verification'
          ? setup
            ? 'connection:account.security.wrongCode'
            : 'connection:account.security.wrongPassword'
          : answer.error === 'limited'
            ? 'connection:account.error.limited'
            : answer.error === 'unreachable'
              ? 'connection:account.error.unreachable'
              : 'connection:account.error.failed',
      ),
    );
  }
  if (!open)
    return (
      <div className="account-security">
        <ShieldCheck aria-hidden="true" />
        <span>
          {t(enabled ? 'connection:account.security.on' : 'connection:account.security.off')}
        </span>
        {!enabled && (
          <button className="button" type="button" onClick={() => setOpen(true)}>
            {t('connection:account.security.setUp')}
          </button>
        )}
      </div>
    );
  return (
    <form
      className="connection-form account-security-form"
      onSubmit={(event) => void submit(event)}
    >
      <p className="muted">
        {t(setup ? 'connection:account.security.scan' : 'connection:account.security.intro')}
      </p>
      {setup ? (
        <>
          <img src={setup.qr} width="180" height="180" alt={t('connection:account.security.qr')} />
          <div className="account-security-secret">
            <span>{t('connection:account.security.key')}</span>
            <code>{setup.seed}</code>
            <CopyButton text={setup.seed} label={t('common:copy.copy')} />
          </div>
          <div className="account-security-secret">
            <span>{t('connection:account.security.recovery')}</span>
            <code>{setup.recovery}</code>
            <CopyButton text={setup.recovery} label={t('common:copy.copy')} />
          </div>
          <label>
            {t('connection:account.security.code')}
            <input
              autoFocus
              value={code}
              onChange={(event) => setCode(event.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
            />
          </label>
        </>
      ) : (
        <label>
          {t('connection:account.password')}
          <input
            autoFocus
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
      )}
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <div className="account-security-actions">
        <button className="button" type="button" disabled={busy} onClick={close}>
          {t('common:cancel')}
        </button>
        <button className="button primary" disabled={busy}>
          {t(setup ? 'connection:account.security.confirm' : 'connection:account.security.next')}
        </button>
      </div>
    </form>
  );
}
