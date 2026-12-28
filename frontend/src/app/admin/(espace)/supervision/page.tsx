import type { Metadata } from 'next';
import { supervisionView } from '@/lib/admin/supervision-view';
import { T } from '@/lib/admin/texts';
import { mailReady } from '@/lib/server/noidue/admin/notify';
import {
  knownCouples,
  notifyChoices,
  pageLang,
  requireAdmin,
} from '@/lib/server/noidue/admin/page';
import { supervisionData } from '@/lib/server/noidue/admin/supervision';
import { vapidPublicKey } from '@/lib/server/noidue/admin/web-push';
import { Alerts } from '../../_ui/alerts';
import { Notify } from '../../_ui/notify';
import { Kpis, Services, Status } from '../../_ui/parts';
import { Page } from '../../_ui/shell';

export async function generateMetadata(): Promise<Metadata> {
  return { title: T[await pageLang()].sup.title };
}

export default async function SupervisionPage({
  searchParams,
}: {
  searchParams: Promise<{ alerte?: string | string[] }>;
}) {
  const { alerte } = await searchParams;
  const here = `/admin/supervision${typeof alerte === 'string' ? `?alerte=${alerte}` : ''}`;
  const { userId } = await requireAdmin(here);
  const lang = await pageLang();
  const now = new Date();
  const [data, couples, choices] = await Promise.all([
    supervisionData(now),
    knownCouples(),
    notifyChoices(userId),
  ]);
  const view = supervisionView(data, lang, now);
  const t = T[lang];
  return (
    <Page couples={couples}>
      <Status status={view.status} />
      <Kpis items={view.kpis} />
      <div className="nd-watch">
        <Alerts open={view.open} done={view.done} />
        <div>
          <Services services={view.services} t={t} />
          <Notify serverKey={vapidPublicKey()} mailReady={mailReady()} {...choices} />
        </div>
      </div>
    </Page>
  );
}
