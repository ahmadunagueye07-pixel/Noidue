// Les morceaux sans mouvement : cartes de chiffres, lignes, tableau de la
// revue mensuelle. Les nombres arrivent déjà écrits (src/lib/admin/*-view.ts).
import type { ReactNode } from 'react';
import type { DashboardView, Threshold } from '@/lib/admin/dashboard-view';
import type { SubscriptionsView } from '@/lib/admin/subscriptions-view';
import type { SupervisionView } from '@/lib/admin/supervision-view';
import type { Texts } from '@/lib/admin/texts';
import { stackOf, type Fact, type Kpi } from '@/lib/admin/view';
import { Icon, type IconName } from './icons';

export function Kpis({ items }: { items: Kpi[] }) {
  return (
    <dl className="nd-kpis">
      {items.map(({ label, value, sub, trend }) => (
        <div key={label} className="nd-kpi">
          <dt>{label}</dt>
          <dd className="nd-kpi-value">{value}</dd>
          <dd className="nd-kpi-sub">{sub}</dd>
          {trend && (
            <dd className="nd-trend">
              {trend.up !== null && (
                <Icon
                  name={trend.up ? 'trend-up' : 'trend-down'}
                  size={16}
                  className={trend.up ? 'nd-sage' : 'nd-bordeaux'}
                />
              )}
              {trend.text}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

const GOAL: Record<Threshold['state'], { pill: string; icon: IconName; color: string }> = {
  reached: { pill: 'nd-pill-good', icon: 'check-circle', color: 'nd-sage' },
  notYet: { pill: 'nd-pill-care', icon: 'hourglass-medium', color: 'nd-terracotta' },
  waiting: { pill: '', icon: 'hourglass-medium', color: '' },
};

export function Goals({ goals, t }: { goals: Threshold[]; t: Texts }) {
  return (
    <section className="nd-card" aria-labelledby="goals">
      <div className="nd-head">
        <h2 id="goals">{t.board.goals}</h2>
        <p className="nd-note">{t.board.goalsNote}</p>
      </div>
      <ul className="nd-rows">
        {goals.map((goal) => {
          const { pill, icon, color } = GOAL[goal.state];
          return (
            <li key={goal.label} className="nd-goal">
              <div>
                <strong>{goal.label}</strong>
                <small>{goal.target}</small>
              </div>
              <span className="nd-goal-now">{goal.now}</span>
              <span className={`nd-pill ${pill}`}>
                <Icon name={icon} size={16} className={color} />
                {goal.status}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Accounts({ accounts, t }: { accounts: DashboardView['accounts']; t: Texts }) {
  const parts = stackOf(accounts.map((a) => a.size));
  return (
    <section className="nd-card" aria-labelledby="accounts">
      <h2 id="accounts">{t.board.accounts}</h2>
      <p className="nd-note">{t.board.accountsNote}</p>
      <svg className="nd-stack" aria-hidden="true">
        {accounts.map(({ id }, i) => {
          const { from, size } = parts[i]!;
          return (
            size > 0 && (
              <g key={id}>
                <rect className={`nd-${id}`} x={`${from}%`} width={`${size}%`} height="100%" />
                {from > 0 && <rect className="nd-gap" x={`${from}%`} width="2" height="100%" />}
              </g>
            )
          );
        })}
      </svg>
      <dl className="nd-rows nd-accounts">
        {accounts.map(({ id, label, sub, value, percent }) => (
          <div key={id} className="nd-account">
            <svg className="nd-swatch" width="10" height="10" aria-hidden="true">
              <rect className={`nd-${id}`} width="10" height="10" rx="3" />
            </svg>
            <dt>
              {label}
              <small>{sub}</small>
            </dt>
            <dd>
              {value}
              <small>{percent}</small>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** How the words of the page are counted, for whoever wants to know. */
function How({ t, terms }: { t: Texts; terms: string[][] }) {
  return (
    <Disclosure title={t.board.howTitle}>
      <dl className="nd-how">
        {terms.map(([term, meaning]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
    </Disclosure>
  );
}

export function Ritual({ facts, terms, t }: { facts: Fact[]; terms: string[][]; t: Texts }) {
  return (
    <section className="nd-card" aria-labelledby="ritual">
      <h2 id="ritual">{t.board.ritual}</h2>
      <dl className="nd-rows">
        {facts.map(({ label, value, why }) => (
          <div key={label} className="nd-row">
            <dt>
              {label}
              {why && <small>{why}</small>}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <How t={t} terms={terms} />
    </section>
  );
}

export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="nd-more">
      <summary>
        <Icon name="caret-right" size={14} />
        {title}
      </summary>
      {children}
    </details>
  );
}

export function Review({ months, t }: { months: NonNullable<DashboardView['review']>; t: Texts }) {
  const b = t.board;
  return (
    <section className="nd-card" aria-labelledby="review">
      <div className="nd-head">
        <h2 id="review">{b.review}</h2>
        <p className="nd-note">{b.reviewNote}</p>
      </div>
      {months.length === 0 ? (
        <p className="nd-empty">{b.reviewLater}</p>
      ) : (
        <>
          <div className="nd-scroll" role="region" aria-labelledby="review" tabIndex={0}>
            <table className="nd-table nd-review">
              <thead>
                <tr>
                  {b.reviewHead.map((name) => (
                    <th key={name} scope="col">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {months.map(({ month, range, note, current, cells }) => (
                  <tr key={month} data-current={current}>
                    <th scope="row">
                      {month}
                      <small>{range}</small>
                      {note && <span className="nd-decision">{note}</span>}
                    </th>
                    {cells.map((cell, i) => (
                      <td key={i}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="nd-note">{b.reviewSoon}</p>
        </>
      )}
    </section>
  );
}

export function Trials({ view, t }: { view: SubscriptionsView; t: Texts }) {
  return (
    <section className="nd-card" aria-labelledby="trials">
      <h2 id="trials">{t.plans.trials}</h2>
      <dl className="nd-funnel">
        {view.funnel.map(({ label, value, size }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
            <svg className="nd-track" aria-hidden="true">
              {size > 0 && <rect width={`${size}%`} height="100%" rx="4" />}
            </svg>
          </div>
        ))}
      </dl>
      <p className="nd-note">{view.trialsNote}</p>
    </section>
  );
}

export function Revenue({ view, t }: { view: SubscriptionsView; t: Texts }) {
  return (
    <section className="nd-card" aria-labelledby="revenue">
      <h2 id="revenue">{t.board.revenue}</h2>
      <dl className="nd-rows nd-money">
        {view.revenue.map(({ label, value }) => (
          <div key={label} className="nd-row">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="nd-note">{view.revenueNote}</p>
    </section>
  );
}

export function Status({ status }: { status: SupervisionView['status'] }) {
  return (
    <div className={`nd-status ${status.fine ? 'nd-status-fine' : ''}`}>
      <Icon
        name={status.fine ? 'check-circle' : 'warning-circle'}
        size={22}
        className={status.fine ? 'nd-sage' : 'nd-terracotta'}
      />
      <strong>{status.text}</strong>
      <small>{status.updated}</small>
    </div>
  );
}

export function Services({ services, t }: { services: SupervisionView['services']; t: Texts }) {
  return (
    <section className="nd-card" aria-labelledby="services">
      <h2 id="services">{t.sup.services}</h2>
      <ul className="nd-rows">
        {services.map(({ name, state, label }) => (
          <li key={name} className="nd-service" data-state={state}>
            <span>{name}</span>
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
