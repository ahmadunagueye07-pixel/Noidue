'use client';
// La colonne des pages d'avant l'entrée, et la connexion elle-même.
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { errorText, send } from '@/lib/admin/browser';
import type { SignInReason } from '@/lib/admin/next-page';
import { useConsole } from './console';
import { Button } from './controls';
import { Icon } from './icons';
import { Brand, LanguageSwitch, Privacy } from './shell';
import { NEXT, remember } from './tab';

export function Door({ children }: { children: ReactNode }) {
  const { t } = useConsole();
  return (
    <div className="nd-door">
      <LanguageSwitch />
      <main>
        <Brand />
        {children}
        <Privacy text={t.signIn.note} />
      </main>
    </div>
  );
}

export function SignIn({
  reason,
  next,
  google,
  trial,
}: {
  /** Why this page shows up, when it was not asked for. */
  reason: SignInReason | null;
  /** The page to open afterwards, when it is not the first one. */
  next: string | null;
  /** Google is configured on this server. */
  google: boolean;
  /** The way in of a test server. */
  trial: 'off' | 'open' | 'code';
}) {
  const { t } = useConsole();
  const s = t.signIn;
  useEffect(() => {
    if (next) remember(NEXT, next);
  }, [next]);

  if (reason === 'refus')
    return (
      <Door>
        <span className="nd-round">
          <Icon name="lock-simple" size={22} className="nd-bordeaux" />
        </span>
        <h1>{s.deniedTitle}</h1>
        <p>{s.denied}</p>
        <div className="nd-door-actions">
          <a className="nd-button nd-button-second nd-button-tall" href="/admin/connexion">
            {s.otherAccount}
          </a>
        </div>
      </Door>
    );

  const why = reason && { expire: s.retry, panne: s.down, ferme: s.closed }[reason];
  const onlyTrial = trial === 'code' && !google;
  return (
    <Door>
      <h1>{s.title}</h1>
      <p>{onlyTrial ? s.trialText : s.text}</p>
      {why && (
        <p role="alert" className="nd-error">
          {why}
        </p>
      )}
      {google && (
        <div className="nd-door-actions">
          <a
            className="nd-button nd-button-second nd-button-tall nd-door-google"
            href="/api/console/google/start"
          >
            <Icon name="google-logo" />
            {s.google}
          </a>
        </div>
      )}
      {trial === 'code' && !onlyTrial && <p className="nd-door-code">{s.trialText}</p>}
      {trial !== 'off' && <Trial asksCode={trial === 'code'} />}
      {!google && trial === 'off' && <p className="nd-empty">{s.notReady}</p>}
    </Door>
  );
}

function Trial({ asksCode }: { asksCode: boolean }) {
  const { t, lang } = useConsole();
  const s = t.signIn;
  const id = useId();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setWaiting(true);
    const answer = await send('POST', 'session/test', asksCode ? { code } : {});
    if (answer.ok) return window.location.assign('/admin/verification');
    setWaiting(false);
    const wrong = answer.error === 'WRONG_CODE' || answer.error === 'REFUSED';
    setError(wrong ? s.trialWrong : errorText(answer.error, lang));
  }

  return (
    <form onSubmit={submit} noValidate>
      {asksCode && (
        <div className="nd-field nd-door-code">
          <label className="nd-label" htmlFor={id}>
            {s.trialLabel}
          </label>
          <input
            id={id}
            className="nd-input"
            value={code}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={error !== null}
            aria-describedby={error === null ? undefined : `${id}-error`}
            onChange={(e) => {
              setCode(e.target.value);
              setError(null);
            }}
          />
        </div>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="nd-error">
          {error}
        </p>
      )}
      <Button
        type="submit"
        className="nd-button-tall"
        waiting={waiting || (asksCode && code.trim() === '')}
      >
        {s.enter}
      </Button>
    </form>
  );
}
