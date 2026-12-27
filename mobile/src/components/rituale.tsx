// Le rituel du soir, au centre d'Oggi : la carte bordeaux avec le cœur de la
// semaine et sa seule chose à faire, puis la fin de soirée de Domanda. Les
// règles et les textes sont dans lib/rituale.ts, le cœur dans filo.tsx.
import type { Icon } from 'phosphor-react-native';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Mood, TodayDTO } from '../api/types';
import {
  eveningMilestone,
  flameLine,
  type RitualStep,
  type RitualStepState,
  type RitualView,
} from '../lib/rituale';
import { eNome } from '../lib/italian';
import { homeHeartWidth } from '../lib/settimana';
import type { WeekHeart } from '../state/fili';
import { colors } from '../theme/colors';
import { FaceImage, useProfilePhoto, type Who } from './avatar';
import { HeartsEmbers } from './cuori';
import { Cuore } from './filo';
import { Check, CloudSun, Feather, Flame, LockSimple, PuzzlePiece } from './icons';
import { MOOD_ICON } from './oggi';
import { PrimaryButton } from './ui';

// ── La carte du soir ───────────────────────────────────────────────────────

/** The height that the phone leaves to the app, tab bar included. */
function useRoom(): number {
  const insets = useSafeAreaInsets();
  return useWindowDimensions().height - insets.top - insets.bottom;
}

const HERO_RADIUS = 28;

/** Someone's round: full once they are here today, dashed and faded until then. */
function Face({ name, who, here }: { name: string; who: Who; here: boolean }) {
  const photo = useProfilePhoto(who);
  return (
    <View
      style={[
        styles.face,
        { backgroundColor: who === 'me' ? colors.terracottaText : colors.bordeaux },
        here
          ? { borderColor: colors.cream }
          : {
              borderColor: colors.gold,
              borderStyle: 'dashed',
              backgroundColor: 'transparent',
            },
      ]}
    >
      <Text style={styles.faceText}>{(name.charAt(0) || '·').toUpperCase()}</Text>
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={['Il cuore della settimana.', present, heart.said]
          .filter(Boolean)
          .join(' ')}
        accessibilityHint="Apre il cuore della settimana"
        onPress={onOpen}
        style={({ pressed }) => [
          styles.heartArch,
          { width: arch, borderTopLeftRadius: arch / 2, borderTopRightRadius: arch / 2 },
          pressed && { opacity: 0.9 },
        ]}
      >
        <Cuore weave={heart.weave} width={width} live />
      </Pressable>
      {heart.mine === 'left' ? theirs : mine}
    </View>
  );
}

const STEP_SAID: Record<RitualStepState, string> = {
  done: 'fatto',
  now: 'adesso',
  sealed: 'sigillata',
  next: 'dopo',
};

function StepArch({
  label,
  state,
  icon: I,
  onPress,
}: {
  label: string;
  state: RitualStepState;
  icon: Icon;
  onPress: () => void;
}) {
  const done = state === 'done';
  const Shown = state === 'sealed' ? LockSimple : I;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${STEP_SAID[state]}`}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && { opacity: 0.8 }]}
    >
      <View
        style={[
          styles.stepArch,
          done
            ? { backgroundColor: '#EBCB8B', borderColor: '#EBCB8B' }
            : state === 'next'
              ? { borderColor: 'rgba(233,195,192,.45)' }
              : { borderColor: '#EBCB8B', backgroundColor: '#7C3947' },
        ]}
      >
        <Shown
          size={20}
          color={done ? colors.bordeaux : state === 'next' ? colors.rose : colors.cream}
        />
      </View>
      <View style={styles.stepText}>
        {done ? <Check size={12} color="#EBCB8B" weight="bold" /> : null}
        <Text style={[styles.stepLabel, state === 'now' && styles.stepNow]}>{label}</Text>
      </View>
    </Pressable>
  );
}

/** Smaller for a long question: the button below stays on a small screen. */
function titleSize(text: string): { fontSize: number; lineHeight: number } {
  if (text.length > 84) return { fontSize: 23, lineHeight: 28 };
  if (text.length > 58) return { fontSize: 26, lineHeight: 31 };
  return { fontSize: 29, lineHeight: 34 };
}

export function RitualHero({
  view,
  heart,
  me,
  partner,
  here,
  mood,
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
  /** My weather, shown in the first step once chosen. */
  mood: Mood | null;
  busy?: boolean;
  onHeart: () => void;
  onAction: (action: NonNullable<RitualView['cta']>['action']) => void;
  onStep: (step: RitualStep) => void;
}) {
  const icons: Record<RitualStep, Icon> = {
    meteo: mood ? MOOD_ICON[mood] : CloudSun,
    domanda: Feather,
    gioco: PuzzlePiece,
  };
  const { cta } = view;
  // On a small phone the card is a little tighter: its button stays on the first screen.
  const gap = useRoom() < 720 ? 14 : 18;
  return (
    <View style={[styles.hero, { marginTop: gap }]}>
      <HeartsEmbers radius={HERO_RADIUS} />
      <HeartArch heart={heart} me={me} partner={partner} here={here} onOpen={onHeart} />
      {view.meta ? <Text style={styles.heroMeta}>{view.meta}</Text> : null}
      <Text
        accessibilityRole="header"
        style={[
          styles.heroTitle,
          titleSize(view.title),
          view.question && { fontFamily: 'CormorantGaramond_500Medium_Italic' },
          view.meta ? { marginTop: 4 } : null,
        ]}
      >
        {view.title}
      </Text>
      <Text style={styles.heroLine}>{view.line}</Text>
      <View style={[styles.steps, { marginTop: gap }]}>
        <View style={styles.stepRule} />
        {view.steps.map((s) => (
          <StepArch
            key={s.key}
            label={s.label}
            state={s.state}
            icon={icons[s.key]}
            onPress={() => onStep(s.key)}
          />
        ))}
      </View>
      {cta ? (
        cta.quiet ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: !!busy, disabled: !!busy }}
            disabled={busy}
            onPress={() => onAction(cta.action)}
            style={({ pressed }) => [styles.quiet, (pressed || busy) && { opacity: 0.75 }]}
          >
            <Text style={styles.quietText}>{cta.label}</Text>
          </Pressable>
        ) : (
          <PrimaryButton
            label={cta.label}
            onPress={() => onAction(cta.action)}
            style={{ marginTop: gap, shadowColor: '#000', shadowOpacity: 0.18 }}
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
    <View style={[styles.hero, { alignItems: 'center', marginTop: 14 }]}>
      <HeartsEmbers radius={HERO_RADIUS} />
      <View style={{ flexDirection: 'row' }}>
        <Face name={me} who="me" here />
        <View style={{ marginLeft: -7 }}>
          <Face name={partner} who="partner" here />
        </View>
      </View>
      <Text
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={[styles.heroTitle, styles.centered, { fontSize: 29, lineHeight: 34 }]}
      >
        {'Le vostre risposte\nsono pronte.'}
      </Text>
      <Text style={styles.asked}>{`«${question}»`}</Text>
      <Text style={[styles.heroLine, styles.centered]}>
        Prendetevi un momento, poi apritele insieme.
      </Text>
      <PrimaryButton
        label="Scoprite le risposte"
        onPress={onOpen}
        style={{ marginTop: 18, alignSelf: 'stretch', shadowColor: '#000', shadowOpacity: 0.18 }}
      />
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
  played,
  onGame,
  onHeart,
  sentence,
  onSentence,
}: {
  today: TodayDTO;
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
    <View style={[styles.hero, { marginTop: 18 }]}>
      <HeartsEmbers radius={HERO_RADIUS} />
      <View style={styles.heroHead}>
        <Text style={styles.heroLabel}>Stasera, insieme</Text>
        <View style={styles.flame}>
          <Flame size={16} color="#EBCB8B" weight="fill" />
          <Text style={styles.flameText}>{flameLine(today)}</Text>
        </View>
      </View>
      <Text style={[styles.heroTitle, { fontSize: 26, lineHeight: 31 }]}>
        {said ??
          (onHeart
            ? 'Il cuore di questa settimana è pronto.'
            : 'Un altro filo, nel cuore di questa settimana.')}
      </Text>
      {next?.line ? <Text style={styles.heroLine}>{next.line}</Text> : null}
      {next ? (
        <PrimaryButton
          label={next.button}
          onPress={next.onPress}
          style={{ marginTop: 18, shadowColor: '#000', shadowOpacity: 0.18 }}
        />
      ) : null}
      {played ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={onGame}
          style={({ pressed }) => [styles.quiet, pressed && { opacity: 0.75 }]}
        >
          <Text style={styles.quietText}>Un gioco, se vi va</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    marginTop: 18,
    padding: 20,
    borderRadius: HERO_RADIUS,
    backgroundColor: colors.bordeaux,
    shadowColor: colors.bordeaux,
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  heartRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  heartArch: {
    paddingTop: '9%',
    paddingBottom: 8,
    alignItems: 'center',
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    backgroundColor: colors.cream,
  },
  heroHead: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroLabel: {
    flexShrink: 1,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.rose,
  },
  heroMeta: { marginTop: 8, fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.rose },
  heroTitle: {
    marginTop: 12,
    fontFamily: 'CormorantGaramond_600SemiBold',
    color: colors.cream,
  },
  heroLine: {
    marginTop: 8,
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    lineHeight: 21,
    color: colors.cream,
  },
  centered: { textAlign: 'center' },
  asked: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 20,
    lineHeight: 25,
    color: colors.rose,
  },
  face: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceText: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 16, color: colors.cream },
  steps: { flexDirection: 'row', justifyContent: 'space-between' },
  // The line that joins the three steps, behind them.
  stepRule: {
    position: 'absolute',
    left: '16%',
    right: '16%',
    top: 26,
    height: 1,
    backgroundColor: 'rgba(233,195,192,.35)',
  },
  step: { flex: 1, minHeight: 66, alignItems: 'center', gap: 6 },
  stepArch: {
    width: 44,
    height: 48,
    borderWidth: 1.5,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: colors.bordeaux,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepLabel: { fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.rose },
  stepNow: { fontFamily: 'Nunito_800ExtraBold', color: colors.cream },
  quiet: {
    marginTop: 18,
    alignSelf: 'stretch',
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(233,195,192,.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 16, color: colors.cream },
  flame: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  flameText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, color: colors.cream },
});
