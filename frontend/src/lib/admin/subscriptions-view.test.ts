import { describe, expect, it } from 'vitest';
import type { CouponView } from '@/lib/server/noidue/admin/coupons';
import type { CodeView } from '@/lib/server/noidue/admin/premium-codes';
import type { SubscriptionsData } from '@/lib/server/noidue/admin/subscriptions';
import { previewLines, subscriptionsView } from './subscriptions-view';

const plain = <V>(v: V): V => JSON.parse(JSON.stringify(v).replace(/[\u00A0\u202F]/g, ' ')) as V;

const coupon = (code: string, over: Partial<CouponView> = {}): CouponView => ({
  code,
  percent: 20,
  plan: 'MONTHLY',
  months: 3,
  lastDay: '2027-02-14',
  maxUses: 500,
  uses: 0,
  active: true,
  status: 'on',
  ...over,
});
const code = (name: string, over: Partial<CodeView> = {}): CodeView => ({
  code: name,
  months: 3,
  lastDay: '2027-01-10',
  status: 'available',
  premiumUntil: null,
  ...over,
});

const BETA: SubscriptionsData = {
  stage: 'beta',
  today: '2026-12-27',
  premium: 6,
  trial: 0,
  premiumBefore: null,
  trials: { started: 0, running: 0, ended: 0 },
  coupons: [],
  codes: [],
};
const LIVE: SubscriptionsData = {
  ...BETA,
  stage: 'production',
  premium: 732,
  trial: 412,
  premiumBefore: 674,
  trials: { started: 1120, running: 140, ended: 980 },
};
const fr = (d: SubscriptionsData) => plain(subscriptionsView(d, 'fr'));
const itx = (d: SubscriptionsData) => plain(subscriptionsView(d, 'it'));
const kpis = (v: ReturnType<typeof fr>) => v.kpis.map((k) => [k.label, k.value, k.sub]);

describe('the four numbers', () => {
  it('during the beta: no payment at all', () => {
    expect(kpis(fr(BETA))).toEqual([
      ['Couples Premium', '6', 'Grâce aux codes bêta'],
      ['Couples en essai', '0', 'Essai gratuit de 7 jours'],
      ["Chiffre d'affaires du mois", '0 €', 'Paiements désactivés en bêta'],
      ['Désabonnements (30 jours)', '0', 'Aucun pendant la bêta'],
    ]);
  });

  it('in production: what exists, and what is still to come', () => {
    const v = fr(LIVE);
    expect(kpis(v)).toEqual([
      ['Couples Premium', '732', 'Mensuels et annuels : à venir avec les stores'],
      ['Couples en essai', '412', 'Essai gratuit de 7 jours'],
      ["Chiffre d'affaires du mois", '—', 'À venir avec les abonnements des stores'],
      ['Désabonnements (30 jours)', '—', 'À venir avec les abonnements des stores'],
    ]);
    expect(v.kpis.map((k) => k.trend)).toEqual([
      { up: true, text: '+58 sur 30 jours' },
      undefined,
      undefined,
      undefined,
    ]);
    expect(fr({ ...LIVE, premiumBefore: 740 }).kpis[0]!.trend).toEqual({
      up: false,
      text: '−8 sur 30 jours',
    });
    expect(fr({ ...LIVE, premiumBefore: null }).kpis[0]!.trend).toBeUndefined();
  });
});

describe('the trials', () => {
  it('each bar is a part of those that began', () => {
    expect(fr(LIVE).funnel).toEqual([
      { label: 'Essais démarrés', value: '1 120', size: 100 },
      { label: 'Essais terminés', value: '980', size: 87.5 },
      { label: 'Convertis en Premium', value: '—', size: 0 },
    ]);
    expect(fr(LIVE).trialsNote).toBe('La conversion se mesurera avec les abonnements des stores.');
    expect(fr({ ...BETA, trials: { started: 4, running: 3, ended: 1 } })).toMatchObject({
      funnel: [
        { label: 'Essais démarrés', value: '4', size: 100 },
        { label: 'Essais en cours', value: '3', size: 75 },
      ],
      trialsNote: 'Pendant la bêta, les essais ne mènent à aucun paiement.',
    });
  });

  it('when nobody ever tried, says when it will come', () => {
    for (const d of [BETA, { ...LIVE, trials: BETA.trials }]) {
      const v = fr(d);
      expect(v.funnel.map((r) => [r.value, r.size])).toEqual(
        v.funnel.map((r) => [r.label === 'Convertis en Premium' ? '—' : '0', 0]),
      );
      expect(v.trialsNote).toBe(
        "L'essai gratuit de 7 jours arrive avec les abonnements des stores.",
      );
    }
  });
});

describe('the revenue', () => {
  it('is zero during the beta and not invented afterwards', () => {
    expect(fr(BETA)).toMatchObject({
      revenue: [{ label: 'Brut (TTC)', value: '0 €' }],
      revenueNote: 'Les paiements sont désactivés pendant la bêta.',
    });
    expect(itx(LIVE).revenue).toEqual([
      { label: 'Lordo (IVA inclusa)', value: '—' },
      { label: 'IVA (22%)', value: '—' },
      { label: 'Commissione degli store (15%)', value: '—' },
      { label: 'Netto', value: '—' },
    ]);
    // The prices decided for the couple, not those of the mockup.
    expect(fr(LIVE).revenueNote).toContain('7,99 € par mois ou 39,99 € par an, pour le couple');
    expect(itx(LIVE).revenueNote).toContain("7,99 € al mese o 39,99 € all'anno, per la coppia");
  });
});

describe('the coupons', () => {
  const FOUR = [
    coupon('AMORE20', { uses: 148 }),
    coupon('SANVALENTINO', {
      percent: 30,
      plan: 'YEARLY',
      months: 1,
      maxUses: null,
      lastDay: '2027-02-08',
    }),
    coupon('BENVENUTI10', {
      percent: 10,
      plan: 'BOTH',
      months: 1,
      maxUses: null,
      uses: 37,
      active: false,
      status: 'off',
      lastDay: '2027-06-30',
    }),
    coupon('ESTATE15', {
      percent: 15,
      plan: 'BOTH',
      months: 1,
      maxUses: 1000,
      uses: 612,
      status: 'expired',
      lastDay: '2026-09-30',
    }),
  ];

  it('are told in one line', () => {
    const v = fr({ ...LIVE, coupons: FOUR });
    expect(v.coupons.map((c) => c.meta)).toEqual([
      "Mensuel · 3 premiers mois · jusqu'au 14 févr. 2027",
      "Annuel · première année · jusqu'au 8 févr. 2027",
      "Mensuel et annuel · premier paiement · jusqu'au 30 juin 2027",
      'Mensuel et annuel · premier paiement · expiré le 30 sept. 2026',
    ]);
    expect(v.coupons[0]).toMatchObject({
      code: 'AMORE20',
      percent: '−20 %',
      uses: '148 / 500 utilisations',
      status: 'on',
      statusName: 'Actif',
    });
    expect(v.coupons.map((c) => [c.uses, c.statusName]).slice(1)).toEqual([
      ['0 / ∞ utilisations', 'Actif'],
      ['37 / ∞ utilisations', 'Désactivé'],
      ['612 / 1 000 utilisations', 'Expiré'],
    ]);
    // What the form needs to change it.
    expect(v.coupons[0]!.terms).toEqual({
      code: 'AMORE20',
      percent: 20,
      plan: 'MONTHLY',
      months: 3,
      lastDay: '2027-02-14',
      maxUses: 500,
      active: true,
    });
    expect(itx({ ...LIVE, coupons: FOUR }).coupons.map((c) => c.meta)).toEqual([
      'Mensile · primi 3 mesi · fino al 14 feb 2027',
      "Annuale · primo anno · fino all'8 feb 2027",
      'Mensile e annuale · primo pagamento · fino al 30 giu 2027',
      'Mensile e annuale · primo pagamento · scaduto il 30 set 2026',
    ]);
  });

  it('add up, with what they cost', () => {
    const v = fr({ ...LIVE, coupons: FOUR });
    expect(v.couponStats).toEqual([
      { label: 'Coupons actifs', value: '2', sub: 'sur 4' },
      { label: 'Utilisations', value: '797', sub: 'depuis la création' },
      // 148 × 3 × 1,60 € + 37 × 0,80 € + 612 × 1,20 €
      { label: 'Réduction accordée', value: '1 474 €', sub: 'estimation TTC' },
    ]);
    expect(fr(LIVE)).toMatchObject({ coupons: [] });
  });
});

describe('the Premium codes of the beta', () => {
  it('say until when, or why not', () => {
    const codes = [
      code('ND-BETA-7K2Q', { status: 'used', premiumUntil: '2027-03-02' }),
      code('ND-BETA-C8LS'),
      code('ND-BETA-R5GZ', { status: 'new', months: 1, lastDay: '2027-01-08' }),
      code('ND-BETA-W7EA', { status: 'off' }),
      code('ND-BETA-K4UN', { status: 'expired', lastDay: '2026-12-20' }),
      code('ND-BETA-GONE', { status: 'used', premiumUntil: null }),
    ];
    const v = fr({ ...BETA, codes });
    expect(v.codes.map((c) => [c.meta, c.statusName, c.length])).toEqual([
      ["Premium jusqu'au 2 mars 2027", 'Utilisé', '3 mois'],
      ["À utiliser jusqu'au 10 janv. 2027", 'Disponible', '3 mois'],
      ["À utiliser jusqu'au 8 janv. 2027", 'Nouveau', '1 mois'],
      ['Ne peut plus être utilisé', 'Désactivé', '3 mois'],
      ['Expiré le 20 déc.', 'Expiré', '3 mois'],
      // The couple has closed its space since.
      ['Ne peut plus être utilisé', 'Utilisé', '3 mois'],
    ]);
    expect(v.codes.map((c) => [c.canCopy, c.toggle])).toEqual([
      [false, null],
      [true, 'off'],
      [true, 'off'],
      [false, 'on'],
      [false, null],
      [false, null],
    ]);
    expect(v.codesSummary).toBe('2 disponibles · 2 utilisés');
    expect(itx({ ...BETA, codes }).codes.map((c) => c.meta)).toEqual([
      'Premium fino al 2 mar 2027',
      'Da usare entro il 10 gen 2027',
      "Da usare entro l'8 gen 2027",
      'Non più utilizzabile',
      'Scaduto il 20 dic',
      'Non più utilizzabile',
    ]);
  });
});

describe('the price while the coupon is being written', () => {
  const lines = (percent: number, plan: 'MONTHLY' | 'YEARLY' | 'BOTH', months: number) =>
    plain([
      previewLines({ percent, plan, months }, 'fr'),
      previewLines({ percent, plan, months }, 'it'),
    ]);

  it('shows what the couple will pay', () => {
    expect(lines(25, 'MONTHLY', 3)).toEqual([
      ['Mensuel : 7,99 € → 5,99 € pendant 3 mois'],
      ['Mensile: 7,99 € → 5,99 € per 3 mesi'],
    ]);
    expect(lines(20, 'BOTH', 1)[0]).toEqual([
      'Mensuel : 7,99 € → 6,39 € le premier mois',
      'Annuel : 39,99 € → 31,99 € la première année',
    ]);
    expect(lines(50, 'YEARLY', 1)[1]).toEqual(['Annuale: 39,99 € → 20,00 € il primo anno']);
  });
});
