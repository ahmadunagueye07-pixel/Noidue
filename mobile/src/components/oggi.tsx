// Oggi, autour du rituel : les trois piliers, les petits gestes quand l'autre
// va mal, et les feuilles du météo et de la domanda dolce.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Icon } from 'phosphor-react-native';
import { LOW_MOODS, MOOD_LABEL } from '../api/hooks';
import type { Mood, MoodBlock } from '../api/types';
import { MOODS } from '../api/types';
import type { CountdownIcon } from '../lib/countdown';
import type { PillarRow } from '../lib/pilastri';
import { colors } from '../theme/colors';
import {
  AirplaneTilt,
  ArrowsClockwise,
  BabyCarriage,
  Cake,
  CalendarHeart,
  Champagne,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Feather,
  FlowerTulip,
  GraduationCap,
  Heart,
  HouseLine,
  PaperPlaneTilt,
  Plant,
  PuzzlePiece,
  Rainbow,
  Sparkle,
  Sun,
  SunDim,
  TreeEvergreen,
} from './icons';
import { Row, RowCard } from './rows';
import { Sheet } from './sheet';
import { PrimaryButton, TextButton } from './ui';

const CARD_SHADOW = {
  shadowColor: colors.ink,
  shadowOpacity: 0.06,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 4 },
  elevation: 1,
} as const;

export const SKY_ICON: Record<string, Icon> = {
  sun: Sun,
  'cloud-sun': CloudSun,
  cloud: Cloud,
  'cloud-rain': CloudRain,
  'cloud-lightning': CloudLightning,
  rainbow: Rainbow,
};

export const MOOD_ICON: Record<Mood, Icon> = {
  SERENO: SunDim,
  FELICE: Sun,
  STANCO: Cloud,
  PIOVOSO: CloudRain,
  TEMPESTOSO: CloudLightning,
};

// ── Trois gestes doux ──────────────────────────────────────────────────────

/** Only while my partner's weather is low: three small things to do about it. */
export function GentleActions({
  partner,
  onTiPenso,
  onGame,
  onSweet,
}: {
  partner: string;
  onTiPenso: () => void;
  onGame: () => void;
  onSweet: () => void;
}) {
  const items: { label: string; icon: Icon; bg: string; onPress: () => void }[] = [
    { label: 'Ti penso', icon: Heart, bg: 'rgba(233,195,192,.4)', onPress: onTiPenso },
    { label: 'Un gioco dolce', icon: PuzzlePiece, bg: 'rgba(126,143,110,.17)', onPress: onGame },
    { label: 'Una domanda dolce', icon: Feather, bg: 'rgba(233,195,192,.4)', onPress: onSweet },
  ];
  return (
    <>
      <Text style={[styles.labelSoft, { marginTop: 20 }]}>{`Un piccolo gesto per ${partner}`}</Text>
      <View style={styles.actions}>
        {items.map(({ label, icon: I, bg, onPress }) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            onPress={onPress}
            style={({ pressed }) => [
              styles.action,
              pressed && { backgroundColor: 'rgba(196,102,59,.06)' },
            ]}
          >
            <View style={[styles.actionBubble, { backgroundColor: bg }]}>
              <I size={20} color={colors.bordeaux} />
            </View>
            <Text style={styles.actionText}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

/** The picture of each countdown, also used by « Le vostre date » in Noi. */
export const COUNT_ICONS: Record<CountdownIcon, Icon> = {
  MATRIMONIO: Champagne,
  VIAGGIO: AirplaneTilt,
  CASA: HouseLine,
  BEBE: BabyCarriage,
  STUDI: GraduationCap,
  NUOVA_VITA: Plant,
  ALTRO: Sparkle,
  ANNIVERSARIO: Heart,
  COMPLEANNO: Cake,
  DATA: CalendarHeart,
  SAN_VALENTINO: FlowerTulip,
  FERRAGOSTO: Sun,
  NATALE: TreeEvergreen,
};

// ── Les trois piliers ──────────────────────────────────────────────────────

/** Ascoltarsi, giocare, costruire: a line each, in the order of the tabs. */
export function PillarsCard({
  listen,
  play,
  build,
  onListen,
  onPlay,
  onBuild,
}: {
  listen: PillarRow;
  play: PillarRow;
  build: PillarRow;
  onListen: () => void;
  onPlay: () => void;
  onBuild: () => void;
}) {
  return (
    <RowCard style={{ marginTop: 14 }}>
      <Row
        {...listen}
        icon={iconOf(listen, CloudSun)}
        hint="Scegli il tuo meteo"
        onPress={onListen}
      />
      <Row
        {...play}
        icon={iconOf(play, PuzzlePiece)}
        tint="sage"
        hint="Apre Giochi"
        onPress={onPlay}
      />
      <Row
        {...build}
        icon={iconOf(build, HouseLine)}
        tint="gold"
        hint="Apre Noi"
        onPress={onBuild}
      />
    </RowCard>
  );
}

function iconOf({ icon }: PillarRow, fallback: Icon): Icon {
  if (!icon) return fallback;
  if ('sky' in icon) return SKY_ICON[icon.sky] ?? fallback;
  return 'mood' in icon ? MOOD_ICON[icon.mood] : COUNT_ICONS[icon.count];
}

// ── Feuilles ───────────────────────────────────────────────────────────────

export function MoodSheet({
  open,
  onClose,
  mood,
  partner,
  ritualStep,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  mood: MoodBlock | null;
  partner: string;
  ritualStep: boolean;
  onPick: (m: Mood) => void;
}) {
  const theirs = mood?.partner ? MOOD_LABEL[mood.partner] : null;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Come stai, oggi?"
      {...(ritualStep ? { label: 'Il rituale · 1 di 3' } : {})}
    >
      <Text style={styles.sheetSub}>
        {theirs ? `${partner}, oggi: ${theirs}.` : `${partner} non ha ancora scelto il suo meteo.`}
      </Text>
      <View style={{ marginTop: 14, gap: 8 }}>
        {MOODS.map((m) => {
          const on = mood?.mine === m;
          const isPartner = mood?.partner === m;
          const I = MOOD_ICON[m];
          return (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onPick(m)}
              style={[
                styles.moodOpt,
                on
                  ? { backgroundColor: colors.terracottaText, borderColor: colors.terracotta }
                  : {
                      backgroundColor: colors.white,
                      borderColor: isPartner ? colors.bordeaux : 'rgba(201,168,106,.55)',
                      borderWidth: isPartner ? 1.5 : 1,
                    },
              ]}
            >
              <I size={24} color={on ? colors.cream : colors.bordeaux} />
              <Text style={[styles.moodText, { color: on ? colors.cream : colors.bordeaux }]}>
                {MOOD_LABEL[m]}
              </Text>
              {isPartner ? (
                <View style={[styles.partnerTag, on && { borderColor: colors.cream }]}>
                  <Text style={[styles.partnerTagText, on && { color: colors.cream }]}>
                    {partner}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

export const SWEET_QUESTIONS = [
  "Cosa ti farebbe sentire coccolato stasera, anche solo un po'?",
  'Se potessi fermare un momento di oggi, quale sceglieresti?',
  'Di cosa hai voglia stasera: parlare, ridere o stare in silenzio insieme?',
];

export function SweetSheet({
  open,
  onClose,
  partner,
  onSend,
}: {
  open: boolean;
  onClose: () => void;
  partner: string;
  onSend: (q: string) => void;
}) {
  const [i, setI] = useState(0);
  const q = SWEET_QUESTIONS[i % SWEET_QUESTIONS.length]!;
  return (
    <Sheet open={open} onClose={onClose} title="Una domanda dolce">
      <Text style={styles.sheetSub}>{`Per ${partner}, da fargli a voce o da mandargli.`}</Text>
      <View style={styles.sweetCard}>
        <Text style={styles.sweetText}>{q}</Text>
      </View>
      <PrimaryButton
        label={`Mandala a ${partner}`}
        icon={PaperPlaneTilt}
        onPress={() => onSend(q)}
        style={{ marginTop: 18 }}
      />
      <TextButton
        label="Un'altra"
        icon={ArrowsClockwise}
        onPress={() => setI((n) => n + 1)}
        style={{ marginTop: 4 }}
      />
    </Sheet>
  );
}

export function isPartnerLow(mood: MoodBlock | null): boolean {
  return !!mood?.partner && LOW_MOODS.includes(mood.partner);
}

const styles = StyleSheet.create({
  labelSoft: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.soft,
  },
  actions: { marginTop: 10, flexDirection: 'row', gap: 10 },
  action: {
    flex: 1,
    minHeight: 100,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    justifyContent: 'space-between',
    gap: 10,
    ...CARD_SHADOW,
  },
  actionBubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 16, color: colors.ink },
  sheetSub: { fontFamily: 'Nunito_400Regular', fontSize: 14, color: colors.soft },
  moodOpt: {
    height: 56,
    paddingHorizontal: 18,
    borderRadius: 28,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  moodText: { flex: 1, fontFamily: 'Nunito_700Bold', fontSize: 16 },
  partnerTag: {
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.bordeaux,
    justifyContent: 'center',
  },
  partnerTagText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 12, color: colors.bordeaux },
  sweetCard: {
    marginTop: 16,
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
  },
  sweetText: {
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 25,
    lineHeight: 32,
    color: colors.bordeaux,
  },
});
