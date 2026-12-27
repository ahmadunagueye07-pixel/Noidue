import type { Metadata } from 'next';
import { dashboardView } from '@/lib/admin/dashboard-view';
import { alertRow } from '@/lib/admin/supervision-view';
import { T } from '@/lib/admin/texts';
import { listAlerts } from '@/lib/server/noidue/admin/alerts';
import { dashboardData } from '@/lib/server/noidue/admin/dashboard';
import { pageLang, pageStage, requireAdmin } from '@/lib/server/noidue/admin/page';
import { OpenAlerts } from '../_ui/alerts';
import { Chart } from '../_ui/chart';
import { Accounts, Goals, Kpis, Review, Ritual } from '../_ui/parts';
import { Page } from '../_ui/shell';

export async function generateMetadata(): Promise<Metadata> {
  return { title: T[await pageLang()].dash };
}

export default async function DashboardPage() {
  await requireAdmin('/admin');
  const [lang, { stage }] = await Promise.all([pageLang(), pageStage()]);
  const now = new Date();
  const [data, alerts] = await Promise.all([dashboardData(stage, now), listAlerts()]);
  const view = dashboardView(data, lang, now);
  const t = T[lang];
  return (
    <Page subtitle={view.subtitle} couples={data.couples}>
      <Kpis items={view.kpis} />
      {view.goals.length > 0 && <Goals goals={view.goals} t={t} />}
      <div className="nd-pair">
        <Accounts accounts={view.accounts} t={t} />
        <Ritual
          facts={view.facts}
          terms={stage === 'beta' ? t.board.howBeta : t.board.howProduction}
          t={t}
        />
      </div>
      <Chart chart={view.chart} />
      {view.review && <Review months={view.review} t={t} />}
      <OpenAlerts alerts={alerts.open.map((a) => alertRow(a, lang, now))} />
    </Page>
  );
}
