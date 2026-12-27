import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { signInPath } from '@/lib/admin/next-page';
import { qrPath } from '@/lib/admin/qr';
import { T } from '@/lib/admin/texts';
import { currentSession, pageLang, sessionToken } from '@/lib/server/noidue/admin/page';
import { proposedSecret } from '@/lib/server/noidue/admin/session';
import { otpauthUrl, spacedSecret } from '@/lib/server/noidue/admin/totp';
import { TwoSteps, type FirstKey } from '../_ui/two-steps';

export async function generateMetadata(): Promise<Metadata> {
  return { title: T[await pageLang()].twoSteps.title };
}

/** Shown to the one session that will confirm it, and only until then. */
async function firstKey(email: string): Promise<FirstKey | null> {
  const secret = await proposedSecret(await sessionToken());
  if (!secret) return null;
  const link = otpauthUrl(secret, email);
  return { qr: qrPath(link), link, spaced: spacedSecret(secret) };
}

export default async function TwoStepsPage() {
  const session = await currentSession();
  if (!session) redirect(signInPath('/admin', 'ferme'));
  if (session.step === 'in') redirect('/admin');
  return <TwoSteps first={session.step === 'setup' ? await firstKey(session.email) : null} />;
}
