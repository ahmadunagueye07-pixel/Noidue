'use client';
// « Recevoir les alertes » : sur cet appareil, par e-mail, et lesquelles.
import { useEffect, useOptimistic, useState } from 'react';
import type { NotifyLevel } from '@/lib/admin/alerts';
import { send, type PushSupport } from '@/lib/admin/browser';
import { subscribe, thisDevice, unsubscribe } from '@/lib/admin/device';
import { useConsole } from './console';
import { Button, Segmented, Switch } from './controls';

const LEVELS: NotifyLevel[] = ['CRIT', 'WARN', 'ALL'];

export function Notify({
  serverKey,
  devices,
  mail,
  mailReady,
  level,
}: {
  /** Public: what a browser asks for to receive our messages. */
  serverKey: string;
  /** How many devices of this person receive the alerts. */
  devices: number;
  mail: boolean;
  mailReady: boolean;
  level: NotifyLevel;
}) {
  const { t, act } = useConsole();
  const n = t.notify;
  const [mailOn, flipMail] = useOptimistic(mail);
  const [picked, pick] = useOptimistic(level);
  const [testing, setTesting] = useState(false);

  return (
    <section className="nd-card" aria-labelledby="notify">
      <h2 id="notify">{n.title}</h2>
      <p className="nd-note">{n.note}</p>
      <div className="nd-rows">
        <Phone serverKey={serverKey} devices={devices} />
        <div className="nd-channel">
          <div>
            <strong>{n.mail}</strong>
            <small>{mailReady ? n.mailSub : n.mailOff}</small>
          </div>
          <Switch
            label={n.mail}
            on={mailOn && mailReady}
            off={!mailReady}
            onFlip={(on) =>
              act(() => {
                flipMail(on);
                return send('PUT', 'notify', { mail: on });
              })
            }
          />
        </div>
        <div className="nd-level">
          <div className="nd-label">{n.which}</div>
          <Segmented
            className="nd-seg-small"
            label={n.which}
            value={picked}
            choices={LEVELS.map((value) => ({ value, label: n.levels[value][0] }))}
            onPick={(value) =>
              act(() => {
                pick(value);
                return send('PUT', 'notify', { level: value });
              })
            }
          />
          <p className="nd-form-note">{n.levels[picked][1]}</p>
        </div>
      </div>
      <Button
        look="second"
        className="nd-button-wide"
        waiting={testing}
        onClick={async () => {
          setTesting(true);
          await act(() => send('POST', 'notify/test'), { said: n.tested });
          setTesting(false);
        }}
      >
        {n.test}
      </Button>
    </section>
  );
}

function Phone({ serverKey, devices }: { serverKey: string; devices: number }) {
  const { t, act, say } = useConsole();
  const n = t.notify;
  /** null: the browser has not said yet. */
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [on, setOn] = useState(false);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    let here = true;
    const look = async () => {
      if (document.hidden) return;
      const { support, device } = await thisDevice(serverKey);
      if (!here) return;
      setSupport(support);
      setOn(device !== null);
      // The server may have forgotten it: a word at each visit is enough.
      if (device) void send('PUT', 'notify/device', device);
    };
    void look();
    // Back from the settings of the browser, where it was allowed or blocked.
    document.addEventListener('visibilitychange', look);
    return () => {
      here = false;
      document.removeEventListener('visibilitychange', look);
    };
  }, [serverKey]);

  async function turnOn() {
    const device = await subscribe(serverKey);
    if (typeof device === 'string') {
      if (device === 'blocked') setSupport('blocked');
      return say(n[device]);
    }
    setOn(true);
    const kept = await act(() => send('PUT', 'notify/device', device), { said: n.phoneOn });
    if (kept) return;
    await unsubscribe();
    setOn(false);
  }

  async function turnOff() {
    const endpoint = await unsubscribe();
    setOn(false);
    if (endpoint)
      await act(() => send('DELETE', 'notify/device', { endpoint }), { said: n.phoneOff });
  }

  const others = Math.max(0, devices - (on ? 1 : 0));
  const why =
    support === null || support === 'ready'
      ? others > 0
        ? `${n.phoneSub} · ${n.others(others)}`
        : n.phoneSub
      : n[support];
  return (
    <div className="nd-channel">
      <div>
        <strong>{n.phone}</strong>
        <small>{why}</small>
      </div>
      <Switch
        label={n.phone}
        on={on}
        off={support !== 'ready' || moving}
        onFlip={async (to) => {
          setMoving(true);
          await (to ? turnOn() : turnOff());
          setMoving(false);
        }}
      />
    </div>
  );
}
