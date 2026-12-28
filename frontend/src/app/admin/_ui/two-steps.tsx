'use client';
// Le deuxième pas : les 6 chiffres de l'application d'authentification. La
// première fois, la page donne d'abord la clé à y mettre.
import { useId, useState, type FormEvent } from 'react';
import { CODE_LENGTH, digits, errorText, send } from '@/lib/admin/browser';
import { safeNext } from '@/lib/admin/next-page';
import { leave, useConsole } from './console';
import { Button, copied } from './controls';
import { Door } from './door';
import { ENTERED, NEXT, recall, remember } from './tab';

export interface FirstKey {
  qr: { path: string; size: number };
  /** Opens the authenticator app of this very phone. */
  link: string;
  /** In groups of four, to be typed by hand. */
  spaced: string;
}

export function TwoSteps({ first }: { first: FirstKey | null }) {
  const { t, lang } = useConsole();
  const s = t.twoSteps;
  const id = useId();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (waiting || code.length < CODE_LENGTH) return;
    setWaiting(true);
    const answer = await send('POST', 'session/verify', { code, lang });
    if (answer.ok) {
      remember(ENTERED, 'yes');
      return window.location.replace(safeNext(recall(NEXT)));
    }
    if (answer.error === 'SIGNED_OUT') return leave();
    setWaiting(false);
    const wrong = answer.error === 'WRONG_CODE';
    if (wrong || answer.error === 'SPENT_CODE') setCode('');
    setError(wrong ? s.wrong : errorText(answer.error, lang));
  }

  async function other() {
    setWaiting(true);
    const answer = await send('DELETE', 'session');
    if (answer.ok) return window.location.replace('/admin/connexion');
    setWaiting(false);
    setError(errorText(answer.error, lang));
  }

  return (
    <Door>
      <h1>{s.title}</h1>
      <p>{first ? s.firstText : s.text}</p>
      {first && <Key {...first} />}
      {first && <p>{s.then}</p>}
      <form onSubmit={submit} noValidate>
        <label className="nd-sr" htmlFor={id}>
          {s.label}
        </label>
        <div className="nd-cells" data-wrong={error !== null}>
          {Array.from({ length: CODE_LENGTH }, (_, i) => (
            <span key={i} aria-hidden="true" data-next={i === code.length}>
              {code[i]}
            </span>
          ))}
          <input
            id={id}
            value={code}
            inputMode="numeric"
            autoComplete="one-time-code"
            // The first time, the key comes first.
            autoFocus={first === null}
            aria-invalid={error !== null}
            aria-describedby={error === null ? undefined : `${id}-error`}
            onChange={(e) => {
              setCode(digits(e.target.value));
              setError(null);
            }}
          />
        </div>
        {error && (
          <p id={`${id}-error`} role="alert" className="nd-error">
            {error}
          </p>
        )}
        <Button
          type="submit"
          className="nd-button-tall"
          waiting={waiting || code.length < CODE_LENGTH}
        >
          {s.verify}
        </Button>
        <Button look="text" waiting={waiting} onClick={other}>
          {t.signIn.otherAccount}
        </Button>
      </form>
    </Door>
  );
}

/** The quiet border a QR code needs around it, in modules. */
const QUIET = 4;

function Key({ qr, link, spaced }: FirstKey) {
  const { t, say } = useConsole();
  const s = t.twoSteps;
  const side = qr.size + 2 * QUIET;
  return (
    <div className="nd-first">
      <p>{s.scan}</p>
      <svg
        className="nd-qr"
        role="img"
        aria-label={s.qr}
        viewBox={`-${QUIET} -${QUIET} ${side} ${side}`}
        shapeRendering="crispEdges"
      >
        <path d={qr.path} />
      </svg>
      <div className="nd-elsewhere">
        <p>{s.onPhone}</p>
        <a className="nd-button nd-button-second" href={link}>
          {s.openApp}
        </a>
      </div>
      <div>
        <p className="nd-label">{s.byHand}</p>
        <code className="nd-key">{spaced}</code>
      </div>
      <Button
        look="second"
        icon="copy"
        onClick={async () =>
          say((await copied(spaced.replaceAll(' ', ''))) ? s.keyCopied : t.notCopied)
        }
      >
        {s.copyKey}
      </Button>
    </div>
  );
}
