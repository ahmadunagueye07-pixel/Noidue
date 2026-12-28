import { Suspense, type ReactNode } from 'react';
import { T } from '@/lib/admin/texts';
import { openAlertCount } from '@/lib/server/noidue/admin/alerts';
import { currentSession, pageLang, sessionToken } from '@/lib/server/noidue/admin/page';
import { log } from '@/lib/server/observability/log';
import { Shell } from '../_ui/shell';

const MOST = 99;

/** The number beside « Supervision ». It never holds the page back. */
async function Badge() {
  const lang = await pageLang();
  await sessionToken();
  let open = 0;
  try {
    if ((await currentSession())?.step === 'in') open = await openAlertCount();
  } catch (error) {
    log.warn('console: the open alerts could not be counted', { error: String(error) });
  }
  if (open === 0) return null;
  return (
    <span className="nd-badge">
      <span aria-hidden="true">{open > MOST ? `${MOST}+` : open}</span>
      <span className="nd-sr">{T[lang].sup.open(open)}</span>
    </span>
  );
}

export default function SpaceLayout({ children }: { children: ReactNode }) {
  return (
    <Shell
      badge={
        <Suspense fallback={null}>
          <Badge />
        </Suspense>
      }
    >
      {children}
    </Shell>
  );
}
