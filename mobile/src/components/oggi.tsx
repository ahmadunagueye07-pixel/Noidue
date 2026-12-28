// Oggi, autour du rituel : les portes du jour, les petits gestes quand l'autre
// va mal, et les feuilles du météo et de la domanda dolce.
import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Icon } from 'phosphor-react-native';
import { LOW_MOODS, MOOD_LABEL } from '../api/hooks';
import type { JourneyDTO, Mood, MoodBlock } from '../api/types';
import { MOODS } from '../api/types';
import type { CountdownIcon } from '../lib/countdown';
import { localDay } from '../lib/dates';
import { sweetQuestion } from '../lib/dolci';
import { journeyView } from '../lib/journey';
import type { PillarRow } from '../lib/pilastri';
import { colors } from '../theme/colors';
import { type } from '../theme/type';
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
  Footprints,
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
import { SectionHead } from './header';
import { Press } from './press';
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

/** « Domanda » in a tile, the longest word of the three, at the usual text size. */
const LONGEST = 64;
const TILE_GAP = 8;

/**
 * Three small things to do for my partner: side by side while their words fit,
 * one under the other on a narrow card or with larger text.
 */
export function GestureTiles({
  room,
  onTiPenso,
  onGame,
  onSweet,
}: {
  /** The width left to the three of them. */
  room: number;
  onTiPenso: () => void;
  onGame: () => void;
  onSweet: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  const items: { label: string; icon: Icon; bg: string; onPress: () => void }[] = [
    { label: 'Ti penso', icon: Heart, bg: 'rgba(233,195,192,.4)', onPress: onTiPenso },
    { label: 'Gioco dolce', icon: PuzzlePiece, bg: 'rgba(126,143,110,.17)', onPress: onGame },
    { label: 'Domanda dolce', icon: Feather, bg: 'rgba(233,195,192,.4)', onPress: onSweet },
  ];
  // A tile's own padding (5) and edge, on each side.
  const beside = (room - 2 * TILE_GAP) / 3 - 12 >= LONGEST * fontScale;
  return (
    <View style={[styles.actions, !beside && { flexDirection: 'column' }]}>
      {items.map(({ label, icon: I, bg, onPress }) => (
        <Press
          key={label}
          accessibilityRole="button"
          onPress={onPress}
          style={beside ? styles.action : styles.actionRow}
        >
          <View style={[styles.actionBubble, { backgroundColor: bg }]}>
            <I size={20} color={colors.bordeaux} />
          </View>
          <Text style={[styles.actionText, beside && { textAlign: 'center' }]}>{label}</Text>
        </Press>
      ))}
    </View>
  );
}

/** Only while my partner's weather is low. */
export function GentleActions({
  partner,
  ...on
}: {
  partner: string;
  onTiPenso: () => void;
  onGame: () => void;
  onSweet: () => void;
}) {
  const { width } = useWindowDimensions();
  return (
    <>
      <SectionHead title={`Un gesto per ${partner}`} />
      <View style={{ marginTop: 6 }}>
        <GestureTiles room={Math.min(width, 640) - 40} {...on} />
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

// ── Per voi, oggi ──────────────────────────────────────────────────────────

/** This week's path, then ascoltarsi, giocare, costruire: a line each. */
export function TodayCard({
  journey,
  listen,
  play,
  build,
  onJourney,
  onListen,
  onPlay,
  onBuild,
}: {
  journey: JourneyDTO;
  listen: PillarRow;
  play: PillarRow;
  build: PillarRow;
  onJourney: () => void;
  onListen: () => void;
  onPlay: () => void;
  onBuild: () => void;
}) {
  const { label, title } = journeyView(journey).row;
  return (
    <RowCard style={{ marginTop: 6 }}>
      <Row
        label={label}
        title={title}
        icon={Footprints}
        hint="Apre il percorso"
        onPress={onJourney}
      />
      <Row
        {...listen}
        icon={iconOf(listen, CloudSun)}
        tint="gold"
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
      <Row {...build} icon={iconOf(build, HouseLine)} hint="Apre Noi" onPress={onBuild} />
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
            <Press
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
            </Press>
          );
        })}
      </View>
    </Sheet>
  );
}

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
  const [more, setMore] = useState(0);
  const q = sweetQuestion(localDay(), more);
  return (
    <Sheet open={open} onClose={onClose} title="Una domanda dolce">
      <Text style={styles.sheetSub}>{`Per ${partner}, a voce o con un messaggio.`}</Text>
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
        onPress={() => setMore((n) => n + 1)}
        style={{ marginTop: 4 }}
      />
    </Sheet>
  );
}

export function isPartnerLow(mood: MoodBlock | null): boolean {
  return !!mood?.partner && LOW_MOODS.includes(mood.partner);
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: TILE_GAP },
  action: {
    flex: 1,
    minWidth: 0,
    minHeight: 96,
    paddingVertical: 12,
    paddingHorizontal: 5,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    backgroundColor: colors.white,
    alignItems: 'center',
    gap: 8,
    ...CARD_SHADOW,
  },
  actionRow: {
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...CARD_SHADOW,
  },
  actionBubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { ...type.smallStrong, flexShrink: 1, color: colors.ink },
  sheetSub: { ...type.text, color: colors.soft },
  moodOpt: {
    minHeight: 56,
    paddingHorizontal: 18,
    borderRadius: 28,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  moodText: { ...type.bodyBold, flex: 1 },
  partnerTag: {
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.bordeaux,
    justifyContent: 'center',
  },
  partnerTagText: { ...type.label, color: colors.bordeaux },
  sweetCard: {
    marginTop: 16,
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
  },
  sweetText: { ...type.quoteBig, textAlign: 'center', color: colors.bordeaux },
});
