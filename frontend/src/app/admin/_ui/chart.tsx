'use client';
// « Couples actifs chaque jour » : une barre par jour. Le nombre du jour se lit
// au survol, au doigt ou avec les flèches du clavier ; le tableau dessous les
// donne tous.
import { useRef, useState, type KeyboardEvent } from 'react';
import type { Chart as ChartView } from '@/lib/admin/dashboard-view';
import { useConsole } from './console';
import { Disclosure } from './parts';

export function Chart({ chart }: { chart: ChartView | { why: string } }) {
  const { t } = useConsole();
  const b = t.board;
  return (
    <section className="nd-card" aria-labelledby="chart">
      <div className="nd-head">
        <h2 id="chart">{b.chart}</h2>
        {'now' in chart && <strong className="nd-num">{chart.now}</strong>}
      </div>
      {'why' in chart ? (
        <p className="nd-empty nd-empty-chart">{chart.why}</p>
      ) : (
        <Bars {...chart} />
      )}
    </section>
  );
}

function Bars({ from, threshold, bars }: ChartView) {
  const { t } = useConsole();
  const b = t.board;
  const [shown, setShown] = useState<number | null>(null);
  /** One stop for the Tab key; the arrows go from day to day. */
  const [stop, setStop] = useState(bars.length - 1);
  const row = useRef<HTMLDivElement>(null);
  const reach = Math.min(stop, bars.length - 1);
  const bar = shown === null ? undefined : bars[shown];
  // From 0 % at the first day to 100 % at the last: never out of the card.
  const across = shown === null || bars.length < 2 ? 0 : (shown / (bars.length - 1)) * 100;

  function move(e: KeyboardEvent) {
    const to = {
      ArrowLeft: reach - 1,
      ArrowRight: reach + 1,
      Home: 0,
      End: bars.length - 1,
    }[e.key];
    if (to === undefined || !bars[to]) return;
    e.preventDefault();
    setStop(to);
    row.current?.querySelectorAll('button')[to]?.focus();
  }

  return (
    <>
      <div className="nd-plot" onPointerLeave={() => setShown(null)}>
        <div
          ref={row}
          role="group"
          aria-labelledby="chart"
          className={`nd-columns ${bars.length > 14 ? 'nd-columns-many' : 'nd-columns-few'}`}
          onKeyDown={move}
        >
          {bars.map(({ label, date, value, size }, i) => (
            <button
              key={date}
              type="button"
              tabIndex={i === reach ? 0 : -1}
              aria-label={`${value}, ${label}, ${date}`}
              onPointerEnter={() => setShown(i)}
              onFocus={() => {
                setStop(i);
                setShown(i);
              }}
              onBlur={() => setShown(null)}
            >
              <svg aria-hidden="true">
                {/* Taller than the frame: only the top is rounded. */}
                {size > 0 && <rect y={`${100 - size}%`} width="100%" height="110%" rx="3" />}
              </svg>
            </button>
          ))}
        </div>
        {threshold !== null && (
          <div className="nd-threshold">
            <span>{b.threshold}</span>
            <i />
            <svg width="1" height={`${threshold}%`} aria-hidden="true" />
          </div>
        )}
        {bar && (
          <div
            className="nd-tip"
            aria-hidden="true"
            style={{
              left: `${across}%`,
              bottom: `min(calc(${bar.size}% + 8px), calc(100% - 24px))`,
              transform: `translateX(-${across}%)`,
            }}
          >
            <strong>{bar.value}</strong>
            {bar.label} · {bar.date}
          </div>
        )}
      </div>
      <div className="nd-axis">
        <span>{from}</span>
        <span>{b.axisToday}</span>
      </div>
      <Disclosure title={b.numbers}>
        <table className="nd-table nd-numbers">
          <thead>
            <tr>
              {b.columns.map((name) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bars.toReversed().map(({ label, date, value }) => (
              <tr key={date}>
                <th scope="row">
                  {label} · {date}
                </th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Disclosure>
    </>
  );
}
