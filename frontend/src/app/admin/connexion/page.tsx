import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { safeNext, type SignInReason } from '@/lib/admin/next-page';
import { T } from '@/lib/admin/texts';
import { adminReady, testDoor } from '@/lib/server/noidue/admin/entry';
import { googleReady } from '@/lib/server/noidue/admin/google';
import { currentSession, pageLang } from '@/lib/server/noidue/admin/page';
import { log } from '@/lib/server/observability/log';
import { SignIn } from '../_ui/door';

const REASONS: SignInReason[] = ['refus', 'expire', 'panne', 'ferme'];

export async function generateMetadata(): Promise<Metadata> {
  return { title: T[await pageLang()].signIn.title };
}

/** Already inside? The page must show up even when the database is down. */
async function inside(): Promise<boolean> {
  try {
    return (await currentSession())?.step === 'in';
  } catch (error) {
    log.warn('console: the session could not be read', { error: String(error) });
    return false;
  }
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { motif, suite } = await searchParams;
  const next = safeNext(typeof suite === 'string' ? suite : null);
  if (await inside()) redirect(next);
  const ready = adminReady();
  return (
    <SignIn
      reason={REASONS.find((reason) => reason === motif) ?? null}
      next={next === '/admin' ? null : next}
      google={ready && googleReady()}
      trial={ready ? testDoor().kind : 'off'}
    />
  );
}
