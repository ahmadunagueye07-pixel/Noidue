// Giochi (maquette 06) : icônes des jeux, fiche d'un jeu, page Premium.
import type { Icon } from 'phosphor-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { GameDTO, GiochiDTO } from '../api/types';
import { colors } from '../theme/colors';
import {
  Check,
  Feather,
  Flame,
  HandHeart,
  HouseLine,
  Images,
  LockSimple,
  MaskHappy,
  PencilSimpleLine,
  Question,
  Shuffle,
  Timer,
} from './icons';
import { Sheet } from './sheet';
import { Notice, PrimaryButton, TextButton } from './ui';

export const GAME_ICON: Record<string, Icon> = {
  question: Question,
  pencil: PencilSimpleLine,
  mask: MaskHappy,
  house: HouseLine,
  'hand-heart': HandHeart,
  images: Images,
  shuffle: Shuffle,
  feather: Feather,
  timer: Timer,
  flame: Flame,
};

export const TINT = { rose: 'rgba(233,195,192,.4)', sage: 'rgba(126,143,110,.17)' } as const;

/** The short card of a game: rule in two sentences, length, « Iniziamo ». */
export function GameSheet({
  game,
  ricordo,
  me,
  partner,
  busy,
  error,
  onStart,
  onClose,
}: {
  game: GameDTO | null;
  ricordo: GiochiDTO['ricordo'];
  me: string;
  partner: string;
  busy: boolean;
  error: string | null;
  onStart: () => void;
  onClose: () => void;
}) {
  const g = game;
  const noMemory = g?.id === 'ricordi' && !ricordo;
  return (
    <Sheet open={!!g} onClose={onClose} title={g?.name ?? ''}>
      {g ? (
        <>
          <Text style={styles.meta}>{`2 giocatori · ${g.min} min`}</Text>
          <Text style={styles.rule}>{g.rule}</Text>
          {g.id === 'ricordi' && ricordo ? (
            <View style={styles.memory}>
              <Text style={styles.memoryLabel}>{`N° ${ricordo.numero} · ${ricordo.tema}`}</Text>
              <Text style={styles.memoryQ}>{ricordo.testo}</Text>
              <Text style={styles.memoryA}>{`${me}: «${ricordo.mine}»`}</Text>
              <Text style={styles.memoryA}>{`${partner}: «${ricordo.partner}»`}</Text>
            </View>
          ) : null}
          {noMemory ? (
            <Text style={styles.note}>
              Il primo ricordo arriva dopo la vostra prima domanda insieme.
            </Text>
          ) : null}
          {error ? (
            <View style={{ marginTop: 12 }}>
              <Notice text={error} />
            </View>
          ) : null}
          {!noMemory ? (
            <PrimaryButton
              label="Iniziamo"
              busy={busy}
              onPress={onStart}
              style={{ marginTop: 18 }}
            />
          ) : null}
          <TextButton label="Non ora" onPress={onClose} style={{ marginTop: 4 }} />
        </>
      ) : null}
    </Sheet>
  );
}

const PLANS = [
  { id: 'mensile', name: 'Mensile', price: '7,99 €', per: 'al mese', then: 'Poi, al mese' },
  {
    id: 'annuale',
    name: 'Annuale',
    price: '44,99 €',
    per: "all'anno · 3,75 € al mese",
    then: "Poi, all'anno",
  },
] as const;

/**
 * « 1 abbonamento per due » : the offer, as in the mockup. Purchases go
 * through the stores and arrive with the subscription slice (tranche 7);
 * until then the page says so plainly, it never pretends to charge.
 */
export function PremiumSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [plan, setPlan] = useState<(typeof PLANS)[number]['id']>('mensile');
  const [asked, setAsked] = useState(false);
  const chosen = PLANS.find((p) => p.id === plan)!;
  const store = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
  return (
    <Sheet
      open={open}
      onClose={() => {
        setAsked(false);
        onClose();
      }}
      label="Premium"
      title="1 abbonamento per due"
    >
      {[
        'Tutti i 10 giochi, anche i Torridi',
        'Lo paga uno, vale per tutti e due',
        'Disdite quando volete',
      ].map((t) => (
        <View key={t} style={styles.perk}>
          <Check size={18} color={colors.soft} />
          <Text style={styles.perkText}>{t}</Text>
        </View>
      ))}
      <View style={styles.plans}>
        {PLANS.map((p) => {
          const on = p.id === plan;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${p.name}, ${p.price} ${p.per}`}
              onPress={() => setPlan(p.id)}
              style={[styles.plan, on && styles.planOn]}
            >
              <View style={styles.planHead}>
                <Text style={styles.planName}>{p.name}</Text>
                <View style={[styles.radio, on && styles.radioOn]} />
              </View>
              <Text style={styles.planPrice}>{p.price}</Text>
              <Text style={styles.planPer}>{p.per}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.summary}>
        <View style={styles.sumRow}>
          <Text style={styles.sumLabel}>Oggi</Text>
          <Text style={styles.sumBig}>0 €</Text>
        </View>
        <Text style={styles.sumNote}>Prova gratuita di 7 giorni</Text>
        <View style={styles.sumRule} />
        <View style={styles.sumRow}>
          <Text style={styles.sumLabel}>{chosen.then}</Text>
          <Text style={styles.sumPrice}>{chosen.price}</Text>
        </View>
      </View>
      {asked ? (
        <View style={{ marginTop: 14 }}>
          <Notice
            icon={LockSimple}
            text="L'abbonamento si attiva con la pubblicazione sui negozi. In questa versione di prova i giochi Torridi restano chiusi."
          />
        </View>
      ) : null}
      <PrimaryButton
        label="Inizia la prova gratuita"
        onPress={() => setAsked(true)}
        style={{ marginTop: 16 }}
      />
      <Text style={styles.legal}>
        {`Pagamento con ${store}. Disdite quando volete, anche durante la prova.`}
      </Text>
      <TextButton
        label="Non ora"
        onPress={() => {
          setAsked(false);
          onClose();
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  meta: { marginTop: 2, fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.soft },
  rule: {
    marginTop: 14,
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    lineHeight: 25,
    color: colors.ink,
  },
  note: {
    marginTop: 14,
    fontFamily: 'Nunito_700Bold',
    fontSize: 14,
    lineHeight: 20,
    color: colors.bordeaux,
  },
  memory: {
    marginTop: 16,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
  },
  memoryLabel: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.bordeaux,
  },
  memoryQ: {
    marginTop: 6,
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 20,
    lineHeight: 26,
    color: colors.bordeaux,
  },
  memoryA: {
    marginTop: 8,
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  perk: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  perkText: { fontFamily: 'Nunito_400Regular', fontSize: 16, color: colors.ink },
  plans: { marginTop: 18, flexDirection: 'row', gap: 12 },
  plan: {
    flex: 1,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.6)',
    backgroundColor: colors.white,
  },
  planOn: {
    borderWidth: 2,
    borderColor: colors.terracottaText,
    backgroundColor: 'rgba(196,102,59,.06)',
  },
  planHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planName: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.soft },
  radioOn: { borderWidth: 6, borderColor: colors.terracottaText },
  planPrice: {
    marginTop: 10,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    color: colors.bordeaux,
  },
  planPer: { fontFamily: 'Nunito_400Regular', fontSize: 13, color: colors.soft },
  summary: {
    marginTop: 14,
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
    backgroundColor: colors.white,
  },
  sumRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  sumLabel: { fontFamily: 'Nunito_400Regular', fontSize: 16, color: colors.ink },
  sumBig: { fontFamily: 'Nunito_800ExtraBold', fontSize: 18, color: colors.ink },
  sumNote: { marginTop: 4, fontFamily: 'Nunito_400Regular', fontSize: 14, color: colors.soft },
  sumRule: { marginVertical: 14, height: 1, backgroundColor: 'rgba(201,168,106,.35)' },
  sumPrice: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    color: colors.bordeaux,
  },
  legal: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 19,
    color: colors.soft,
  },
});
