import type { Metadata } from 'next';
import { subscriptionsView } from '@/lib/admin/subscriptions-view';
import { T } from '@/lib/admin/texts';
import { knownCouples, pageLang, pageStage, requireAdmin } from '@/lib/server/noidue/admin/page';
import { subscriptionsData } from '@/lib/server/noidue/admin/subscriptions';
import { Codes } from '../../_ui/codes';
import { Coupons } from '../../_ui/coupons';
import { Kpis, Revenue, Trials } from '../../_ui/parts';
import { Page } from '../../_ui/shell';

export async function generateMetadata(): Promise<Metadata> {
  return { title: T[await pageLang()].subs };
}

export default async function SubscriptionsPage() {
  await requireAdmin('/admin/abonnements');
  const [lang, { stage }] = await Promise.all([pageLang(), pageStage()]);
  const view = subscriptionsView(await subscriptionsData(stage), lang);
  const t = T[lang];
  return (
    <Page couples={await knownCouples()}>
      <Kpis items={view.kpis} />
      <div className="nd-pair">
        <Trials view={view} t={t} />
        <Revenue view={view} t={t} />
      </div>
      <Coupons coupons={view.coupons} stats={view.couponStats} />
      <Codes codes={view.codes} summary={view.codesSummary} />
    </Page>
  );
}
