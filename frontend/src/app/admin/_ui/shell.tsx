'use client';
// Le cadre des trois pages : le menu, l'en-tête, la session qui se ferme sans
// activité, les nombres relus chaque minute.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { errorText, reachable, send } from '@/lib/admin/browser';
import { bandOf } from '@/lib/admin/view';
import type { Stage } from '@/lib/server/noidue/admin/entry';
import { leave, useConsole } from './console';
import { Button, Segmented } from './controls';
import { Icon, type IconName } from './icons';
import { ENTERED, recall } from './tab';

const MINUTE = 60_000;

export function Shell({
  badge,
  children,
}: {
  /** The number of open alerts, which arrives after the rest. */
  badge: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="nd-app">
      <Watch />
      <aside className="nd-side">
        <Brand />
        <Menu badge={badge} />
        <div className="nd-side-foot">
          <Privacy />
          <SignOut look="text" />
        </div>
      </aside>
      <div className="nd-body">{children}</div>
    </div>
  );
}

/** Nothing to see: what goes on while a page is open. */
function Watch() {
  const { t, say } = useConsole();
  const router = useRouter();

  useEffect(() => {
    if (recall(ENTERED)) say(t.twoSteps.done);
  }, [say, t]);

  // The numbers follow. This is not an activity: the session closes all the
  // same after 30 minutes without a gesture.
  useEffect(() => {
    let last = Date.now();
    const due = async () => {
      if (document.hidden || Date.now() - last < MINUTE) return;
      // Something is being typed, or read in a window: it stays as it is.
      if (document.querySelector('.nd form, .nd dialog[open]')) return;
      last = Date.now();
      if (await reachable()) router.refresh();
    };
    const timer = setInterval(due, 10_000);
    document.addEventListener('visibilitychange', due);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', due);
    };
  }, [router]);

  // A gesture keeps the session open; one word a minute to the server is enough.
  useEffect(() => {
    let last = 0;
    const gesture = async () => {
      if (Date.now() - last < MINUTE) return;
      last = Date.now();
      const answer = await send('POST', 'session/touch');
      if (!answer.ok && answer.error === 'SIGNED_OUT') leave();
    };
    const kinds = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    for (const kind of kinds) window.addEventListener(kind, gesture, { passive: true });
    return () => {
      for (const kind of kinds) window.removeEventListener(kind, gesture);
    };
  }, []);

  return null;
}

export function Brand() {
  const { t } = useConsole();
  return (
    <div className="nd-brand">
      <img src="/noidue/icon-96.png" alt="" width={48} height={48} />
      <div>
        <div className="nd-brand-name">Noidue</div>
        <div className="nd-brand-place">{t.admin}</div>
      </div>
    </div>
  );
}

const PAGES: { href: string; icon: IconName }[] = [
  { href: '/admin', icon: 'chart-bar' },
  { href: '/admin/abonnements', icon: 'coins' },
  { href: '/admin/supervision', icon: 'pulse' },
];

function Menu({ badge }: { badge: ReactNode }) {
  const { t } = useConsole();
  const here = usePathname();
  const names = [t.dash, t.subs, t.sup.title];
  return (
    <nav className="nd-nav" aria-label={t.pages}>
      {PAGES.map(({ href, icon }, i) => (
        <Link key={href} href={href} aria-current={here === href ? 'page' : undefined}>
          <Icon name={icon} size={24} />
          <span>{names[i]}</span>
          {i === 2 && badge}
        </Link>
      ))}
    </nav>
  );
}

export function Privacy({ text }: { text?: string }) {
  const { t } = useConsole();
  return (
    <p className="nd-privacy">
      <Icon name="shield-check" className="nd-sage" />
      {text ?? t.privacy}
    </p>
  );
}

function SignOut({ look }: { look: 'text' | 'second' }) {
  const { t, lang, say } = useConsole();
  const [waiting, setWaiting] = useState(false);
  return (
    <Button
      look={look}
      icon="sign-out"
      waiting={waiting}
      onClick={async () => {
        setWaiting(true);
        const answer = await send('DELETE', 'session');
        if (answer.ok) return window.location.replace('/admin/connexion');
        setWaiting(false);
        say(errorText(answer.error, lang));
      }}
    >
      {t.signOut}
    </Button>
  );
}

export function LanguageSwitch() {
  const { t, chosen, show } = useConsole();
  return (
    <Segmented
      className="nd-language"
      label={t.language}
      value={chosen.lang}
      choices={[
        { value: 'fr', label: 'FR', name: 'Français' },
        { value: 'it', label: 'IT', name: 'Italiano' },
      ]}
      onPick={(lang) => show({ lang })}
    />
  );
}

/**
 * How to see the other environment. A test server shows both, on the same
 * accounts; the real ones are two servers, each with its own address.
 */
export function useStages() {
  const { t, info, show, say } = useConsole();
  return {
    addressOf: (stage: Stage) => (stage === info.stage ? null : info.otherUrl),
    go: (stage: Stage) => (info.trial ? show({ stage }) : say(t.stageMissing[stage])),
  };
}

function StageSwitch() {
  const { t, chosen } = useConsole();
  const { addressOf, go } = useStages();
  const stages: Stage[] = ['beta', 'production'];
  return (
    <div role="group" aria-label={t.stage} className="nd-seg nd-stage">
      {stages.map((stage) => {
        const address = addressOf(stage);
        const mine = chosen.stage === stage;
        return address ? (
          <a key={stage} href={address}>
            {t[stage]}
          </a>
        ) : (
          <button
            key={stage}
            type="button"
            aria-pressed={mine}
            onClick={() => {
              if (!mine) go(stage);
            }}
          >
            {t[stage]}
          </button>
        );
      })}
    </div>
  );
}

/** What stands around the content of a page, even while it loads or fails. */
export function Page({
  subtitle,
  couples,
  children,
}: {
  subtitle?: string;
  /** The couples behind the numbers, when they are known. */
  couples: number | null;
  children: ReactNode;
}) {
  const { t, lang, info, following } = useConsole();
  const here = usePathname();
  const [title, line] =
    here === '/admin/abonnements'
      ? [t.subs, t.plans.subtitle]
      : here === '/admin/supervision'
        ? [t.sup.title, t.sup.subtitle]
        : [t.dash, '\u00A0'];
  const band = bandOf(info, couples, lang);
  return (
    <>
      <header className="nd-top">
        <Brand />
        <div className="nd-title">
          <h1>{title}</h1>
          <p>{subtitle ?? line}</p>
        </div>
        <StageSwitch />
        <LanguageSwitch />
      </header>
      <main className="nd-main" aria-busy={following}>
        {band && (
          <p className="nd-band">
            <Icon name="flask" className="nd-bordeaux" />
            {band}
          </p>
        )}
        {children}
        <div className="nd-end">
          <SignOut look="second" />
          <Privacy />
        </div>
      </main>
    </>
  );
}

export function Skeleton() {
  const { t } = useConsole();
  return (
    <div role="status" aria-label={t.loading} className="nd-wait">
      <div className="nd-kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="nd-kpi">
            <i />
            <i />
            <i />
          </div>
        ))}
      </div>
      <div className="nd-card" />
    </div>
  );
}
