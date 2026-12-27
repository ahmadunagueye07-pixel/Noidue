'use client';
// Ce que les pages de l'administration partagent dans le navigateur : la
// langue, l'environnement montré, le message du bas, l'écriture au serveur.
import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import type { Lang } from '@/lib/admin/alert-texts';
import { errorText, send, type Answer } from '@/lib/admin/browser';
import { signInPath } from '@/lib/admin/next-page';
import { T, type Texts } from '@/lib/admin/texts';
import type { Stage, StageInfo } from '@/lib/server/noidue/admin/entry';

interface View {
  lang: Lang;
  stage: Stage;
}

interface Act<R> {
  /** Said once it is done. */
  said?: string | ((data: R) => string);
  /** A form shows its own errors; the others are said at the bottom. */
  onError?: (error: string) => void;
}

interface Console {
  lang: Lang;
  t: Texts;
  info: StageInfo;
  /** What the person has chosen, before the page has followed. */
  chosen: View;
  following: boolean;
  show: (change: Partial<View>) => void;
  say: (text: string) => void;
  /** Writes, says how it went, reads the page again. Resolves to « done ». */
  act: <R>(write: () => Promise<Answer<R>>, how?: Act<R>) => Promise<boolean>;
}

const Context = createContext<Console | null>(null);

export function useConsole(): Console {
  const value = useContext(Context);
  if (!value) throw new Error('useConsole outside of ConsoleProvider');
  return value;
}

/** The session is over: back to the door, and then to this very page. */
export function leave(): void {
  const { pathname, search } = window.location;
  window.location.assign(signInPath(pathname + search, 'ferme'));
}

const SHORTEST_MS = 2_200;
/** Time to read a longer sentence. */
const MS_PER_LETTER = 65;
/** As long as the transition in admin.css. */
const FADE_MS = 220;

export function ConsoleProvider({
  lang,
  info,
  children,
}: {
  lang: Lang;
  info: StageInfo;
  children: ReactNode;
}) {
  const router = useRouter();
  const t = T[lang];
  const [toast, setToast] = useState({ text: '', on: false, turn: 0 });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [chosen, choose] = useOptimistic<View>({ lang, stage: info.stage });
  const [following, startView] = useTransition();
  const [, startAct] = useTransition();

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const say = useCallback((text: string) => {
    clearTimeout(timer.current);
    setToast(({ turn }) => ({ text, on: true, turn: turn + 1 }));
    timer.current = setTimeout(
      () => {
        setToast((now) => ({ ...now, on: false }));
        timer.current = setTimeout(() => setToast((now) => ({ ...now, text: '' })), FADE_MS);
      },
      Math.max(SHORTEST_MS, text.length * MS_PER_LETTER),
    );
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = useCallback(
    (change: Partial<View>) =>
      startView(async () => {
        choose((view) => ({ ...view, ...change }));
        const answer = await send('POST', 'view', change);
        if (answer.ok) router.refresh();
        else say(errorText(answer.error, lang));
      }),
    [choose, lang, router, say],
  );

  const act = useCallback(
    <R,>(write: () => Promise<Answer<R>>, { said, onError }: Act<R> = {}) =>
      new Promise<boolean>((resolve) => {
        startAct(async () => {
          const answer = await write();
          resolve(answer.ok);
          if (answer.ok) {
            if (said) say(typeof said === 'string' ? said : said(answer.data));
          } else if (answer.error === 'SIGNED_OUT') {
            leave();
            return;
          } else {
            (onError ?? ((error) => say(errorText(error, lang))))(answer.error);
            // Without a network, reading again would lose the page.
            if (answer.error === 'NETWORK') return;
          }
          router.refresh();
        });
      }),
    [lang, router, say],
  );

  const value = useMemo(
    () => ({ lang, t, info, chosen, following, show, say, act }),
    [lang, t, info, chosen, following, show, say, act],
  );

  return (
    <Context value={value}>
      {children}
      <div role="status" className="nd-toast" data-on={toast.on}>
        {/* A new element each time: the same sentence twice is said twice. */}
        <span key={toast.turn}>{toast.text}</span>
      </div>
    </Context>
  );
}
