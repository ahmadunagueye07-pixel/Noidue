'use client';
// Les alertes : la liste, le détail dans une fenêtre, « Marquer comme
// traitée » avec une note. Tout est déjà dans la page : rien à recharger.
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { errorText, send } from '@/lib/admin/browser';
import type { AlertRow } from '@/lib/admin/supervision-view';
import { useConsole } from './console';
import { Button, Dialog, Segmented } from './controls';
import { Icon } from './icons';

const NOTE_LENGTH = 200;
/** On the dashboard; the rest is one touch away. */
const FEW = 5;

/** What both lists do with an alert. */
function useAlerts(open: AlertRow[]) {
  const { t, act } = useConsole();
  const title = useRef<HTMLHeadingElement>(null);
  const [shown, setShown] = useState<AlertRow | null>(null);
  const [gone, setGone] = useState<readonly string[]>([]);
  const [sending, setSending] = useState<readonly string[]>([]);

  const finish = async (id: string, note = '', onError?: (error: string) => void) => {
    if (sending.includes(id)) return;
    setSending((ids) => [...ids, id]);
    const done = await act(() => send('POST', `alerts/${id}`, note.trim() ? { note } : {}), {
      said: t.sup.marked,
      ...(onError && { onError }),
    });
    setSending((ids) => ids.filter((x) => x !== id));
    if (!done) return;
    setGone((ids) => [...ids, id]);
    setShown((alert) => (alert?.id === id ? null : alert));
  };

  // The button is gone with its row, and the window with it: the reading goes
  // on from the list.
  useEffect(() => {
    if (gone.length > 0) title.current?.focus();
  }, [gone]);

  return {
    title,
    open: open.filter(({ id }) => !gone.includes(id)),
    show: setShown,
    finish,
    sending,
    detail: shown && (
      <Detail
        key={shown.id}
        alert={shown}
        waiting={sending.includes(shown.id)}
        onClose={() => setShown(null)}
        onDone={(note, onError) => finish(shown.id, note, onError)}
      />
    ),
  };
}

type Actions = Pick<ReturnType<typeof useAlerts>, 'show' | 'finish' | 'sending'>;

function Rows({ alerts, show, finish, sending }: { alerts: AlertRow[] } & Actions) {
  const { t } = useConsole();
  return (
    <ul className="nd-rows">
      {alerts.map((a) => (
        <li key={a.id} className="nd-alert">
          <Severity alert={a} />
          <div>
            <button type="button" className="nd-alert-title" onClick={() => show(a)}>
              {a.title}
            </button>
            <p>
              {a.meta}
              {a.note && ` · ${t.sup.noteIs(a.note)}`}
            </p>
          </div>
          {a.done ? (
            <Done text={a.done} />
          ) : (
            <Button look="second" waiting={sending.includes(a.id)} onClick={() => finish(a.id)}>
              {t.sup.markDone}
              <span className="nd-sr">, {a.title}</span>
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

const Severity = ({ alert }: { alert: AlertRow }) => (
  <span className={`nd-pill nd-pill-${alert.severity}`}>{alert.severityName}</span>
);

const Done = ({ text }: { text: string }) => (
  <span className="nd-alert-done">
    <Icon name="check-circle" size={18} className="nd-sage" />
    {text}
  </span>
);

const Calm = ({ text }: { text: string }) => (
  <p className="nd-calm">
    <Icon name="check-circle" className="nd-sage" />
    {text}
  </p>
);

function Detail({
  alert: a,
  waiting,
  onClose,
  onDone,
}: {
  alert: AlertRow;
  waiting: boolean;
  onClose: () => void;
  onDone: (note: string, onError: (error: string) => void) => void;
}) {
  const { t, lang } = useConsole();
  const id = useId();
  const [note, setNote] = useState('');
  // Said here: the rest of the page is out of reach behind the window.
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog titleId={`${id}-title`} onClose={onClose}>
      <div className="nd-dialog-head">
        <Severity alert={a} />
        <Button
          look="text"
          icon="x"
          className="nd-button-icon"
          aria-label={t.close}
          onClick={onClose}
        />
      </div>
      <h2 id={`${id}-title`}>{a.title}</h2>
      <dl className="nd-facts">
        {a.facts.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="nd-hint">{a.hint}</p>
      {a.done ? (
        <>
          <Done text={a.done} />
          {a.note && <p>{t.sup.noteIs(a.note)}</p>}
        </>
      ) : (
        <>
          <label className="nd-label" htmlFor={`${id}-note`}>
            {t.sup.noteLabel}
          </label>
          <textarea
            id={`${id}-note`}
            className="nd-input"
            rows={2}
            maxLength={NOTE_LENGTH}
            placeholder={t.sup.noteHint}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {error && (
            <p role="alert" className="nd-error">
              {errorText(error, lang)}
            </p>
          )}
          <div className="nd-actions">
            <Button look="text" onClick={onClose}>
              {t.close}
            </Button>
            <Button
              waiting={waiting}
              onClick={() => {
                setError(null);
                onDone(note, setError);
              }}
            >
              {t.sup.markDone}
            </Button>
          </div>
        </>
      )}
    </Dialog>
  );
}

/** On the dashboard. */
export function OpenAlerts({ alerts }: { alerts: AlertRow[] }) {
  const { t } = useConsole();
  const { title, open, detail, ...actions } = useAlerts(alerts);
  const others = open.length - FEW;
  return (
    <section className="nd-card" aria-labelledby="alerts">
      <div className="nd-head nd-head-center">
        <h2 id="alerts" ref={title} tabIndex={-1}>
          {t.sup.openAlerts}
        </h2>
        <Link className="nd-button nd-button-text" href="/admin/supervision">
          {t.sup.all}
          <Icon name="caret-right" size={14} />
        </Link>
      </div>
      {open.length === 0 ? (
        <Calm text={t.sup.none} />
      ) : (
        <Rows alerts={open.slice(0, FEW)} {...actions} />
      )}
      {others > 0 && <p className="nd-note nd-others">{t.sup.more(others)}</p>}
      {detail}
    </section>
  );
}

/** On the supervision page, where a notification leads too (`?alerte=`). */
export function Alerts({ open: all, done }: { open: AlertRow[]; done: AlertRow[] }) {
  const { t, say } = useConsole();
  const { title, open, detail, ...actions } = useAlerts(all);
  const [filter, setFilter] = useState<'open' | 'done'>('open');
  const asked = useSearchParams().get('alerte');
  const { show } = actions;

  const answered = useRef<string | null>(null);
  useEffect(() => {
    if (!asked || answered.current === asked) return;
    answered.current = asked;
    const alert = [...all, ...done].find(({ id }) => id === asked);
    if (alert) show(alert);
    else say(t.sup.missing);
    // Closed, it does not open again when the page is read again.
    window.history.replaceState(null, '', window.location.pathname);
  }, [asked, all, done, show, say, t]);

  const listed = filter === 'open' ? open : done;
  return (
    <section className="nd-card" aria-labelledby="alerts">
      <div className="nd-head nd-head-center">
        <h2 id="alerts" ref={title} tabIndex={-1}>
          {t.sup.alerts}
        </h2>
        <Segmented
          label={t.sup.alerts}
          value={filter}
          choices={[
            { value: 'open', label: t.sup.filterOpen(open.length) },
            { value: 'done', label: t.sup.filterDone(done.length) },
          ]}
          onPick={setFilter}
        />
      </div>
      {listed.length === 0 ? (
        <Calm text={filter === 'open' ? t.sup.none : t.sup.noneDone} />
      ) : (
        <Rows alerts={listed} {...actions} />
      )}
      {detail}
    </section>
  );
}
