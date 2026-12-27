'use client';
// Les codes Premium de la bêta : en créer, les copier, les couper.
import { useOptimistic, useRef, useState, type FormEvent } from 'react';
import { send } from '@/lib/admin/browser';
import type { CodeStatus } from '@/lib/admin/coupon-rules';
import type { CodeRow } from '@/lib/admin/subscriptions-view';
import { useConsole } from './console';
import { Button, Chips, CopyButton } from './controls';
import { Elsewhere } from './elsewhere';

const PILL: Record<CodeStatus, string> = {
  new: 'nd-pill-new',
  available: 'nd-pill-good',
  used: '',
  off: '',
  expired: '',
};

export function Codes({ codes, summary }: { codes: CodeRow[]; summary: string }) {
  const { t, info } = useConsole();
  const k = t.codes;
  const beta = info.stage === 'beta';
  const title = useRef<HTMLHeadingElement>(null);
  const [creating, setCreating] = useState(false);

  return (
    <section className="nd-card" aria-labelledby="codes">
      <div className="nd-head nd-head-center">
        <div>
          <h2 id="codes" ref={title} tabIndex={-1}>
            {k.title}
          </h2>
          <p className="nd-note">{k.note}</p>
        </div>
        {beta && !creating && (
          <Button icon="plus" onClick={() => setCreating(true)}>
            {k.open}
          </Button>
        )}
      </div>
      {!beta ? (
        <Elsewhere stage="beta" text={k.onlyBeta} action={k.toBeta} />
      ) : (
        <>
          {creating && (
            <Form
              onClose={() => {
                setCreating(false);
                title.current?.focus();
              }}
            />
          )}
          {codes.length === 0 ? (
            <p className="nd-empty">{k.empty}</p>
          ) : (
            <>
              <p className="nd-summary">{summary}</p>
              <Rows codes={codes} />
            </>
          )}
        </>
      )}
    </section>
  );
}

function Rows({ codes }: { codes: CodeRow[] }) {
  const { t, act } = useConsole();
  const k = t.codes;
  const [moving, move] = useOptimistic<string | null>(null);
  return (
    <ul className="nd-rows">
      {codes.map((x) => (
        <li key={x.code} className="nd-premium-code">
          <div>
            <strong className="nd-code">{x.code}</strong>
            <p>{x.meta}</p>
          </div>
          <span className="nd-length">{x.length}</span>
          {x.toggle && (
            <Button
              look="text"
              waiting={moving === x.code}
              onClick={() => {
                const on = x.toggle === 'on';
                void act(
                  () => {
                    move(x.code);
                    return send('PATCH', `codes/${x.code}`, { on });
                  },
                  { said: on ? k.turnedOn : k.turnedOff },
                );
              }}
            >
              {x.toggle === 'on' ? k.turnOn : k.turnOff}
              <span className="nd-sr"> {x.code}</span>
            </Button>
          )}
          <span className={`nd-pill nd-pill-state ${PILL[x.status]}`}>{x.statusName}</span>
          <span className="nd-copy-place">
            {x.canCopy && <CopyButton text={x.code} label={k.copy(x.code)} />}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Form({ onClose }: { onClose: () => void }) {
  const { t, act } = useConsole();
  const k = t.codes;
  const [count, setCount] = useState(5);
  const [months, setMonths] = useState(3);
  const [waiting, setWaiting] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (waiting) return;
    setWaiting(true);
    const done = await act(() => send('POST', 'codes', { count, months }), { said: k.made(count) });
    setWaiting(false);
    if (done) onClose();
  }

  return (
    <form className="nd-form nd-form-line" onSubmit={submit} aria-label={k.open}>
      <div className="nd-field">
        <div className="nd-label">{k.count}</div>
        <Chips
          label={k.count}
          value={count}
          choices={[1, 5, 10].map((n) => ({ value: n, label: String(n) }))}
          onPick={setCount}
        />
      </div>
      <div className="nd-field">
        <div className="nd-label">{k.length}</div>
        <Chips
          label={k.length}
          value={months}
          choices={[1, 3, 6].map((n) => ({ value: n, label: t.months(n) }))}
          onPick={setMonths}
        />
      </div>
      <div className="nd-actions">
        <Button look="text" onClick={onClose}>
          {t.cancel}
        </Button>
        <Button type="submit" waiting={waiting}>
          {k.create(count)}
        </Button>
      </div>
    </form>
  );
}
