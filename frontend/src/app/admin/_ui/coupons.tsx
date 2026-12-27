'use client';
// Les coupons de réduction : la liste, l'interrupteur, le formulaire avec le
// prix qu'il donne. Ils n'existent qu'en production.
import { useId, useOptimistic, useRef, useState, type FormEvent } from 'react';
import { errorText, send } from '@/lib/admin/browser';
import {
  couponBody,
  editCoupon,
  newCoupon,
  typedPercent,
  type CouponForm,
} from '@/lib/admin/coupon-form';
import { suggestCode, typedCode, type CouponStatus } from '@/lib/admin/coupon-rules';
import { formats } from '@/lib/admin/format';
import {
  previewLines,
  type CouponRow,
  type SubscriptionsView,
} from '@/lib/admin/subscriptions-view';
import { useConsole } from './console';
import { Button, Chips, CopyButton, Segmented, Switch } from './controls';
import { Elsewhere } from './elsewhere';

const PILL: Record<CouponStatus, string> = {
  on: 'nd-pill-good',
  full: 'nd-pill-care',
  off: '',
  expired: '',
};

export function Coupons({
  coupons,
  stats,
}: {
  coupons: CouponRow[];
  stats: SubscriptionsView['couponStats'];
}) {
  const { t, info } = useConsole();
  const c = t.coupons;
  const real = info.stage === 'production';
  const title = useRef<HTMLHeadingElement>(null);
  /** The coupon being changed, « new », or nothing. */
  const [editing, setEditing] = useState<CouponRow | 'new' | null>(null);
  const close = () => {
    setEditing(null);
    title.current?.focus();
  };

  return (
    <section className="nd-card" aria-labelledby="coupons">
      <div className="nd-head nd-head-center">
        <div>
          <h2 id="coupons" ref={title} tabIndex={-1}>
            {c.title}
          </h2>
          <p className="nd-note">{c.note}</p>
          {real && <p className="nd-note">{c.soon}</p>}
        </div>
        {real && !editing && (
          <Button icon="plus" onClick={() => setEditing('new')}>
            {c.create}
          </Button>
        )}
      </div>
      {!real ? (
        <Elsewhere stage="production" text={c.onlyProduction} action={c.toProduction} />
      ) : (
        <>
          {editing && (
            <Form
              key={editing === 'new' ? '' : editing.code}
              coupon={editing === 'new' ? null : editing}
              taken={coupons.map((x) => x.code)}
              onClose={close}
            />
          )}
          <dl className="nd-stats">
            {stats.map(({ label, value, sub }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
                <dd>{sub}</dd>
              </div>
            ))}
          </dl>
          {coupons.length === 0 ? (
            <p className="nd-empty">{c.empty}</p>
          ) : (
            <Rows coupons={coupons} onEdit={setEditing} />
          )}
        </>
      )}
    </section>
  );
}

function Rows({ coupons, onEdit }: { coupons: CouponRow[]; onEdit: (c: CouponRow) => void }) {
  const { t, act } = useConsole();
  const c = t.coupons;
  const [flipped, flip] = useOptimistic<Record<string, boolean>>({});
  return (
    <ul className="nd-rows">
      {coupons.map((x) => (
        <li key={x.code} className="nd-coupon">
          <div>
            <span className="nd-inline">
              <strong className="nd-code">{x.code}</strong>
              <span className="nd-pill nd-pill-percent">{x.percent}</span>
            </span>
            <p>{x.meta}</p>
          </div>
          <span className="nd-uses">{x.uses}</span>
          <span className={`nd-pill nd-pill-state ${PILL[x.status]}`}>{x.statusName}</span>
          <Button look="text" onClick={() => onEdit(x)}>
            {c.edit}
            <span className="nd-sr"> {x.code}</span>
          </Button>
          <CopyButton text={x.code} label={t.codes.copy(x.code)} />
          <span className="nd-switch-place">
            {x.status !== 'expired' && (
              <Switch
                label={c.switch(x.code)}
                on={flipped[x.code] ?? x.terms.active}
                onFlip={(active) =>
                  act(
                    () => {
                      flip((all) => ({ ...all, [x.code]: active }));
                      return send('PATCH', `coupons/${x.code}`, { active });
                    },
                    { said: active ? c.turnedOn : c.turnedOff },
                  )
                }
              />
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Form({
  coupon,
  taken,
  onClose,
}: {
  /** null: a new one. */
  coupon: CouponRow | null;
  taken: string[];
  onClose: () => void;
}) {
  const { t, lang, act } = useConsole();
  const c = t.coupons;
  const id = useId();
  const [form, setForm] = useState<CouponForm>(() => (coupon ? editCoupon(coupon) : newCoupon()));
  const [error, setError] = useState<{ on: 'code' | 'percent' | null; text: string } | null>(null);
  const [waiting, setWaiting] = useState(false);

  const set = (change: Partial<CouponForm>) => {
    setForm((f) => ({ ...f, ...change }));
    setError(null);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (waiting) return;
    const ready = couponBody(form);
    if (!ready.ok)
      return setError({
        on: ready.error === 'tooShort' ? 'code' : 'percent',
        text: c[ready.error],
      });
    const { code, body } = ready;
    if (!coupon && taken.includes(code)) return setError({ on: 'code', text: c.taken });
    setWaiting(true);
    const done = await act(
      () =>
        coupon
          ? send('PATCH', `coupons/${code}`, body)
          : send('POST', 'coupons', { code, ...body }),
      {
        said: coupon ? c.saved(code) : c.made(code),
        onError: (why) =>
          setError({ on: why === 'CODE_TAKEN' ? 'code' : null, text: errorText(why, lang) }),
      },
    );
    setWaiting(false);
    if (done) onClose();
  }

  const f = formats(lang);
  const percents = [10, 20, 30, 50].map((n) => ({
    value: String(n),
    label: f.percent({ n, of: 100 }),
  }));
  const days = [7, 30, 90].map((n) => ({ value: n as number | null, label: t.days(n) }));
  const errorId = `${id}-error`;
  const about = (field: 'code' | 'percent') =>
    error?.on === field ? { 'aria-invalid': true, 'aria-describedby': errorId } : {};

  return (
    <form className="nd-form" onSubmit={submit} noValidate aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{coupon ? c.editTitle(coupon.code) : c.create}</h3>
      <div className="nd-form-pair">
        <div className="nd-field">
          <label className="nd-label" htmlFor={`${id}-code`}>
            {c.code}
          </label>
          <div className="nd-inline nd-inline-tight">
            <input
              id={`${id}-code`}
              className="nd-input nd-code-input"
              value={form.code}
              readOnly={coupon !== null}
              autoFocus={coupon === null}
              placeholder="AMORE25"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(e) => set({ code: typedCode(e.target.value) })}
              {...about('code')}
            />
            {!coupon && (
              <Button
                look="second"
                onClick={() => set({ code: suggestCode(Number(form.percent), taken) })}
              >
                {c.generate}
              </Button>
            )}
          </div>
        </div>
        <div className="nd-field">
          <label className="nd-label" htmlFor={`${id}-percent`}>
            {c.percent}
          </label>
          <div className="nd-inline">
            <span className="nd-percent" data-invalid={error?.on === 'percent'}>
              <input
                id={`${id}-percent`}
                value={form.percent}
                autoFocus={coupon !== null}
                inputMode="numeric"
                autoComplete="off"
                onChange={(e) => set({ percent: typedPercent(e.target.value) })}
                {...about('percent')}
              />
              <span>%</span>
            </span>
            <Chips
              label={c.percent}
              value={form.percent}
              choices={percents}
              onPick={(percent) => set({ percent })}
            />
          </div>
        </div>
      </div>
      <div className="nd-form-pair">
        <div className="nd-field">
          <div className="nd-label">{c.plan}</div>
          <Segmented
            className="nd-seg-small"
            label={c.plan}
            value={form.plan}
            choices={(['MONTHLY', 'YEARLY', 'BOTH'] as const).map((value) => ({
              value,
              label: c.plans[value],
            }))}
            onPick={(plan) => set({ plan })}
          />
        </div>
        <div className="nd-field">
          <div className="nd-label">{c.length}</div>
          <Segmented
            className="nd-seg-small"
            label={c.length}
            value={form.months}
            choices={[
              { value: 1, label: c.once },
              { value: 3, label: c.three },
            ]}
            onPick={(months) => set({ months })}
          />
          {form.plan !== 'MONTHLY' && <p className="nd-form-note">{c.yearlyNote}</p>}
        </div>
      </div>
      <div className="nd-form-pair">
        <div className="nd-field">
          <div className="nd-label">{c.valid}</div>
          <Chips
            label={c.valid}
            value={form.days}
            choices={coupon ? [{ value: null, label: c.keep }, ...days] : days}
            onPick={(n) => set({ days: n })}
          />
        </div>
        <div className="nd-field">
          <div className="nd-label">{c.limit}</div>
          <Chips
            label={c.limit}
            value={form.maxUses}
            choices={[
              { value: 100, label: '100' },
              { value: 500, label: '500' },
              { value: null, label: c.noLimit },
            ]}
            onPick={(maxUses) => set({ maxUses })}
          />
        </div>
      </div>
      <div className="nd-preview">
        <h4>{c.preview}</h4>
        {previewLines({ ...form, percent: Number(form.percent) }, lang).map((line) => (
          <span key={line}>{line}</span>
        ))}
      </div>
      {error && (
        <p id={errorId} role="alert" className="nd-error">
          {error.text}
        </p>
      )}
      <div className="nd-actions">
        <Button look="text" onClick={onClose}>
          {t.cancel}
        </Button>
        <Button type="submit" waiting={waiting}>
          {coupon ? c.save : c.submit}
        </Button>
      </div>
    </form>
  );
}
