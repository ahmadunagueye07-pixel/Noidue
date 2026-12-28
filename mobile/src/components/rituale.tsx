// Le rituel du soir, au centre d'Oggi : la carte bordeaux avec la question, le
// cœur de la semaine et sa seule chose à faire ; puis, sur Domanda, l'invitation
// à ouvrir et la fin de la soirée. Les règles et les textes sont dans
// lib/rituale.ts, le cœur dans filo.tsx.
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TodayDTO } from '../api/types';
import { eNome } from '../lib/italian';
import {
  eveningMilestone,
  flameLine,
  flameShort,
  tomorrowLine,
  type RitualStep,
  type RitualView,
} from '../lib/rituale';
import { homeHeartWidth, homeSpacing, questionSize } from '../lib/settimana';
import type { WeekHeart } from '../state/fili';
import { colors } from '../theme/colors';
import { font, initial, type } from '../theme/type';
import { FaceImage, useProfilePhoto, type Who } from './avatar';
import { HeartsEmbers } from './cuori';
import { Cuore } from './filo';
import { Flame } from './icons';
import { Press } from './press';
import { RitualSteps } from './steps';
import { PrimaryButton } from './ui';

// ── Les pièces de la carte ─────────────────────────────────────────────────

/** The height that the phone leaves to the app, tab bar included. */
function useRoom(): number {
  const insets = useSafeAreaInsets();
  return useWindowDimensions().height - insets.top - insets.bottom;
}

/** The air of Oggi on this phone. */
export const useHomeSpacing = () => homeSpacing(useWindowDimensions().width, useRoom());

/** Someone's round: full once they are here today, dashed and faded until then. */
function Face({
  name,
  who,
  here,
  size = 40,
}: {
  name: string;
  who: Who;
  here: boolean;
  size?: number;
}) {
  const photo = useProfilePhoto(who);
  return (
    <View
      style={[
        styles.face,
        { width: size, height: size, borderRadius: size / 2 },
        here
          ? {
              borderColor: colors.cream,
              backgroundColor: who === 'me' ? colors.terracottaText : colors.bordeaux,
            }
          : { borderColor: colors.gold, borderStyle: 'dashed' },
      ]}
    >
      <Text allowFontScaling={false} style={[initial(size), { color: colors.cream }]}>
        {(name.charAt(0) || '·').toUpperCase()}
      </Text>
      <FaceImage photo={photo} dim={!here} />
    </View>
  );
}

/** The week's heart in its arch, the two of you beside your own threads. */
function HeartArch({
  heart,
  me,
  partner,
  here,
  onOpen,
}: {
  heart: WeekHeart;
  me: string;
  partner: string;
  here: { me: boolean; partner: boolean };
  onOpen: () => void;
}) {
  const width = homeHeartWidth(useWindowDimensions().width, useRoom());
  const arch = Math.round(width * 1.2);
  const mine = <Face name={me} who="me" here={here.me} />;
  const theirs = <Face name={partner} who="partner" here={here.partner} />;
  const present =
    here.me && here.partner
      ? `Oggi ci siete, tu ${eNome(partner)}.`
      : here.me
        ? `Oggi manca solo ${partner}.`
        : here.partner
          ? `${partner} è già qui.`
          : '';
  return (
    <View style={styles.heartRow}>
      {heart.mine === 'left' ? mine : theirs}
      <Press
        accessibilityRole="button"
        accessibilityLabel={['Il cuore della settimana.', present, heart.said]
          .filter(Boolean)
          .join(' ')}
        accessibilityHint="Apre il cuore della settimana"
        onPress={onOpen}
        style={[
          styles.heartArch,
          { width: arch, borderTopLeftRadius: arch / 2, borderTopRightRadius: arch / 2 },
        ]}
      >
        <Cuore weave={heart.weave} width={width} live />
      </Press>
      {heart.mine === 'left' ? theirs : mine}
    </View>
  );
}

/** What can be done on the card, without being asked for. */
function QuietButton({
  label,
  busy,
  onPress,
}: {
  label: string;
  busy?: boolean | undefined;
  onPress: () => void;
}) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ busy: !!busy, disabled: !!busy }}
      disabled={busy}
      onPress={onPress}
      style={styles.quiet}
    >
      <Text style={styles.quietText}>{label}</Text>
    </Press>
  );
}

/** « 3 giorni », beside a title; nothing until it is lit. `dark`: on the bordeaux card. */
export function FlameCount({ today, dark }: { today: Pick<TodayDTO, 'flame'>; dark?: boolean }) {
  const days = flameShort(today);
  return days ? (
    <View accessible accessibilityLabel={`Fiamma: ${flameLine(today)}`} style={styles.flame}>
      <Flame size={18} color={dark ? colors.goldLight : colors.terracotta} weight="fill" />
      <Text style={[styles.flameCount, dark && { color: colors.cream }]}>{days}</Text>
    </View>
  ) : null;
}

// ── La carte du soir ───────────────────────────────────────────────────────

export function RitualHero({
  view,
  heart,
  me,
  partner,
  here,
  busy,
  onHeart,
  onAction,
  onStep,
}: {
  view: RitualView;
  heart: WeekHeart;
  me: string;
  partner: string;
  here: { me: boolean; partner: boolean };
  busy?: boolean;
  onHeart: () => void;
  onAction: (action: NonNullable<RitualView['cta']>['action']) => void;
  onStep: (step: RitualStep) => void;
}) {
  const { cta } = view;
  const { gap, tight } = useHomeSpacing();
  return (
    <View style={[styles.hero, { marginTop: gap }, tight && styles.heroTight]}>
      {view.meta ? <Text style={styles.heroMeta}>{view.meta}</Text> : null}
      <Text
        accessibilityRole="header"
        style={[
          styles.heroTitle,
          questionSize(view.title, tight),
          view.question && { fontFamily: font.said },
        ]}
      >
        {view.title}
      </Text>
      <Text style={styles.heroLine}>{view.line}</Text>
      <View style={[styles.band, { marginTop: gap }]}>
        <HeartsEmbers />
        <HeartArch heart={heart} me={me} partner={partner} here={here} onOpen={onHeart} />
      </View>
      <View style={{ marginTop: gap - 4 }}>
        <RitualSteps steps={view.steps} tone="dark" onStep={onStep} />
      </View>
      {cta ? (
        cta.quiet ? (
          <QuietButton label={cta.label} busy={busy} onPress={() => onAction(cta.action)} />
        ) : (
          <PrimaryButton
            label={cta.label}
            onPress={() => onAction(cta.action)}
            style={styles.heroButton}
          />
        )
      ) : null}
    </View>
  );
}

// ── La découverte et la fin de soirée (Domanda) ────────────────────────────

/** Both have answered: nothing opens on its own, the two of them open it. */
export function DiscoverCard({
  question,
  me,
  partner,
  onOpen,
}: {
  question: string;
  me: string;
  partner: string;
  onOpen: () => void;
}) {
  return (
    <View style={[styles.hero, { marginTop: 16 }]}>
      <View style={[styles.band, styles.faces]}>
        <HeartsEmbers />
        <Face name={me} who="me" here size={68} />
        <View style={{ marginLeft: -14 }}>
          <Face name={partner} who="partner" here size={68} />
        </View>
      </View>
      <Text
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={[styles.heroTitle, styles.centered, type.page]}
      >
        {'Le vostre risposte\nsono pronte.'}
      </Text>
      <Text style={styles.asked}>{question}</Text>
      <Text style={[styles.heroLine, styles.centered, { marginTop: 12 }]}>
        Prendetevi un momento, poi apritele insieme.
      </Text>
      <PrimaryButton label="Scoprite le risposte" onPress={onOpen} style={styles.heroButton} />
    </View>
  );
}

/**
 * The evening is done: its two threads have crossed, and nothing more is asked.
 * `onHeart` on Sunday: the heart of the week is finished. Otherwise `sentence`,
 * when the one of the week waits for me: one button, never both.
 */
export function EveningDone({
  today,
  tomorrow,
  played,
  onGame,
  onHeart,
  sentence,
  onSentence,
}: {
  today: TodayDTO;
  /** Tomorrow's hour. */
  tomorrow: string;
  played: boolean;
  onGame: () => void;
  onHeart?: (() => void) | undefined;
  sentence: { line: string; button: string } | null;
  onSentence: () => void;
}) {
  const said = eveningMilestone(today.couple.evenings);
  const next = onHeart
    ? { line: null, button: 'Guardate il vostro cuore', onPress: onHeart }
    : sentence && { ...sentence, onPress: onSentence };
  return (
    <View style={[styles.hero, { marginTop: 22 }]}>
      <View style={styles.heroHead}>
        <Text style={styles.heroLabel}>Stasera, insieme</Text>
        <FlameCount today={today} dark />
      </View>
      <Text style={[styles.heroTitle, type.title]}>
        {said ??
          (onHeart
            ? 'Il cuore di questa settimana è pronto.'
            : 'Un altro filo, nel cuore di questa settimana.')}
      </Text>
      {next?.line ? <Text style={styles.heroLine}>{next.line}</Text> : null}
      {next ? (
        <PrimaryButton label={next.button} onPress={next.onPress} style={styles.heroButton} />
      ) : null}
      {played ? null : <QuietButton label="Un gioco, se vi va" onPress={onGame} />}
      <Text style={styles.tomorrow}>{tomorrowLine(tomorrow)}</Text>
    </View>
  );
}

const PAD = 20;

const styles = StyleSheet.create({
  hero: {
    padding: PAD,
    borderRadius: 28,
    backgroundColor: colors.bordeaux,
    shadowColor: colors.bordeaux,
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  heroTight: { paddingVertical: 16 },
  // From one edge of the card to the other: the hearts rise all along it.
  band: { marginHorizontal: -PAD, paddingHorizontal: PAD },
  heartRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  heartArch: {
    paddingTop: '9%',
    paddingBottom: 8,
    alignItems: 'center',
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    backgroundColor: colors.cream,
  },
  faces: { paddingVertical: 14, flexDirection: 'row', justifyContent: 'center' },
  heroHead: {
    minHeight: 32,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroLabel: { ...type.smallStrong, flexShrink: 1, color: colors.rose },
  heroMeta: { ...type.smallStrong, marginBottom: 4, color: colors.rose },
  heroTitle: { fontFamily: font.title, fontVariant: ['lining-nums'], color: colors.cream },
  heroLine: { ...type.body, marginTop: 8, color: colors.cream },
  heroButton: { marginTop: 14, shadowColor: '#000', shadowOpacity: 0.18 },
  centered: { textAlign: 'center' },
  asked: { ...type.quote, marginTop: 10, textAlign: 'center', color: colors.rose },
  tomorrow: { ...type.text, marginTop: 16, textAlign: 'center', color: colors.rose },
  face: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  quiet: {
    marginTop: 14,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(233,195,192,.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietText: { ...type.bodyBold, textAlign: 'center', color: colors.cream },
  flame: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  flameCount: { ...type.textBold, color: colors.bordeaux },
});
