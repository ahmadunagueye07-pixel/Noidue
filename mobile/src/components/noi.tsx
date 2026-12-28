// Cartes de l'écran Noi : les deux visages et leur histoire, la météo de chacun
// et le ciel qu'elles font ensemble, la semaine, les projets, les cartes
// pratiques. Une chose à la fois : le reste s'ouvre d'un toucher.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  LayoutAnimation,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { Icon } from 'phosphor-react-native';
import type {
  LifeProjectDTO,
  Mood,
  MoodBlock,
  Partner,
  ProjectStepDTO,
  ProjectType,
  WeekDay,
} from '../api/types';
import { MOODS } from '../api/types';
import { MOOD_LABEL } from '../lib/moods';
import {
  celebrationText,
  dayDetail,
  fundLine,
  fundPct,
  hasFund,
  moodRow,
  nextStepLine,
  ownerBadge,
  skyView,
  weekHint,
  weekLetter,
  type CycleView,
  type OwnerTone,
  type Progress,
  type StoryNumber,
} from '../lib/noi';
import { colors, TOUCH } from '../theme/colors';
import { font, type } from '../theme/type';
import { Avatar, type Who } from './avatar';
import { RoundButton } from './header';
import {
  AirplaneTilt,
  BabyCarriage,
  CaretDown,
  Champagne,
  Check,
  CheckCircle,
  CloudSun,
  Coins,
  Drop,
  GearSix,
  GraduationCap,
  HouseLine,
  LockSimple,
  PencilSimple,
  PiggyBank,
  Plant,
  Plus,
  Sparkle,
  Users,
} from './icons';
import { useReducedMotion } from './motion';
import { GestureTiles, MOOD_ICON, SKY_ICON } from './oggi';
import { Press } from './press';
import { PrimaryButton, TextButton } from './ui';

/** Page margin 20, a card's padding 16 and its edge, on each side. */
const CARD_EDGES = 74;
const RULE = 'rgba(201,168,106,.4)';
const PRESSED = { backgroundColor: 'rgba(110,36,52,.05)' } as const;
const SHADOW = {
  shadowColor: colors.ink,
  shadowOpacity: 0.06,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 4 },
  elevation: 1,
} as const;

export const PROJECT_ICON: Record<ProjectType, Icon> = {
  MATRIMONIO: Champagne,
  VIAGGIO: AirplaneTilt,
  CASA: HouseLine,
  BEBE: BabyCarriage,
  STUDI: GraduationCap,
  NUOVA_VITA: Plant,
  ALTRO: Sparkle,
};

const TONE: Record<OwnerTone, { bg: string; dot: string }> = {
  me: { bg: 'rgba(196,102,59,.1)', dot: colors.terracotta },
  partner: { bg: 'rgba(110,36,52,.08)', dot: colors.bordeaux },
  together: { bg: 'rgba(126,143,110,.17)', dot: colors.sage },
};

/** Opacity that eases in (300 ms) each time `k` changes: the sky « en fondu ». */
function useFadeIn(k: string) {
  const o = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    o.setValue(0.2);
    Animated.timing(o, { toValue: 1, duration: 300, useNativeDriver: true }).start();
  }, [k, o]);
  return o;
}

/** What opens or folds in place slides, unless the phone asks for less movement. */
export function useFold() {
  const still = useReducedMotion();
  return () => {
    if (!still) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  };
}

/** A caret that turns over when what is under it opens. */
function Caret({ open }: { open: boolean }) {
  const rot = useRef(new Animated.Value(open ? 1 : 0)).current;
  const still = useReducedMotion();
  useEffect(() => {
    Animated.timing(rot, {
      toValue: open ? 1 : 0,
      duration: still ? 0 : 240,
      useNativeDriver: true,
    }).start();
  }, [open, rot, still]);
  const rotate = rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <CaretDown size={18} color={colors.bordeaux} />
    </Animated.View>
  );
}

// ── En-tête ────────────────────────────────────────────────────────────────

/** The way to Impostazioni, top right; also while the partner is awaited. */
export function SettingsGear({ onPress }: { onPress: () => void }) {
  return <RoundButton icon={GearSix} label="Impostazioni" onPress={onPress} />;
}

export function NoiHeader({
  me,
  partner,
  line,
  numbers,
  onStory,
  onSettings,
}: {
  me: string;
  partner: string;
  line: string | null;
  /** Days, evenings, flame; empty on the first days. */
  numbers: StoryNumber[];
  onStory: () => void;
  onSettings: () => void;
}) {
  return (
    <View>
      <View style={st.top}>
        <View style={st.faces}>
          <Avatar name={me} who="me" size={60} style={st.face} />
          <Avatar name={partner} who="partner" size={60} style={[st.face, st.second]} />
        </View>
        <SettingsGear onPress={onSettings} />
      </View>
      <Text style={st.names} accessibilityRole="header">
        {`${me} & ${partner}`}
      </Text>
      <Press
        accessibilityRole="button"
        accessibilityHint="Modifica la vostra storia"
        onPress={onStory}
        style={st.storyBtn}
      >
        <Text style={line ? st.story : st.storyAdd}>
          {/* The dot stays with what it follows, never first on a line. */}
          {line?.replace(' · ', '\u00a0· ') ?? 'Aggiungete la data del vostro inizio'}
        </Text>
        <PencilSimple size={15} color={line ? colors.soft : colors.bordeaux} />
      </Press>
      {numbers.length ? (
        <View
          accessible
          accessibilityLabel={numbers.map((x) => `${x.n} ${x.label}`).join(', ')}
          style={st.numbers}
        >
          {numbers.map((x, i) => (
            <View key={x.label} style={[st.number, i > 0 && st.numberRule]}>
              <Text style={st.numberValue}>{x.n}</Text>
              {/* Two short lines each, the same on every phone. */}
              <Text style={st.numberLabel}>{x.label.replace(' ', '\n')}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ── Meteo di noi ───────────────────────────────────────────────────────────

/** One of the two and their weather of today. Mine opens the choice again. */
function MoodRow({
  name,
  who,
  mood,
  open,
  lined,
  onPress,
}: {
  name: string;
  who: Who;
  mood: Mood | null;
  open?: boolean;
  /** Keep the caret's room: the two moods line up, one above the other. */
  lined?: boolean;
  onPress?: () => void;
}) {
  const { text, a11y } = moodRow(name, mood);
  const I = mood ? MOOD_ICON[mood] : null;
  const inside = (
    <>
      <Avatar name={name} who={who} size={36} />
      {/* A long name in large text: the mood goes under it, never through it. */}
      <View style={st.personWords}>
        <Text style={st.personName}>{name}</Text>
        <View style={st.personSky}>
          {I ? <I size={20} color={colors.bordeaux} /> : null}
          <Text style={[st.personMood, !mood && st.personWaits]}>{text}</Text>
        </View>
      </View>
      {onPress ? <Caret open={!!open} /> : lined ? <View style={st.caret} /> : null}
    </>
  );
  return onPress ? (
    <Press
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint="Cambia il tuo meteo"
      accessibilityState={{ expanded: !!open }}
      onPress={onPress}
      style={st.person}
    >
      {inside}
    </Press>
  ) : (
    <View accessible accessibilityLabel={a11y} style={st.person}>
      {inside}
    </View>
  );
}

/** The five words side by side, with their gaps, at the phone's usual text size. */
const FIVE_MOODS = 275;

/** The five weathers, to choose mine: on one line where they fit, else three and two. */
function MoodPills({ value, onPick }: { value: Mood | null; onPick: (m: Mood) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const oneLine = FIVE_MOODS * fontScale <= Math.min(width, 640) - CARD_EDGES;
  return (
    <View style={st.pills}>
      {MOODS.map((m) => {
        const on = value === m;
        const I = MOOD_ICON[m];
        return (
          <Press
            key={m}
            accessibilityRole="button"
            accessibilityLabel={MOOD_LABEL[m]}
            accessibilityState={{ selected: on }}
            onPress={() => onPick(m)}
            style={[st.pillCell, !oneLine && { width: '31%' }]}
          >
            <View style={[st.pill, on && st.pillOn]}>
              <I size={24} color={on ? colors.cream : colors.bordeaux} />
            </View>
            <Text style={[st.pillText, on && st.pillTextOn]}>{MOOD_LABEL[m]}</Text>
          </Press>
        );
      })}
    </View>
  );
}

function Gestures({
  partner,
  both,
  ...on
}: {
  partner: string;
  /** The two of you are low: a word about it, before anything else. */
  both: boolean;
  onTiPenso: () => void;
  onGame: () => void;
  onSweet: () => void;
}) {
  const { width } = useWindowDimensions();
  return (
    <View>
      <Text style={st.gestureTitle}>{`Un gesto per ${partner}`}</Text>
      {both ? (
        <Text style={st.gestureSub}>
          Oggi è una giornata così, per voi due. Basta poco, e niente fretta.
        </Text>
      ) : null}
      <View style={{ marginTop: 10 }}>
        <GestureTiles room={Math.min(width, 640) - CARD_EDGES} {...on} />
      </View>
    </View>
  );
}

export function MeteoNoi({
  mood,
  me,
  partner,
  gestures,
  justPicked,
  onPick,
  onTiPenso,
  onGame,
  onSweet,
}: {
  mood: MoodBlock | null;
  me: string;
  partner: string;
  gestures: 'hero' | 'normal' | null;
  /** I just chose my weather: say the partner will see it. */
  justPicked: boolean;
  onPick: (m: Mood) => void;
  onTiPenso: () => void;
  onGame: () => void;
  onSweet: () => void;
}) {
  const sky = skyView(mood);
  const fade = useFadeIn(sky.title);
  const fold = useFold();
  const [changing, setChanging] = useState(false);
  const mine = mood?.mine ?? null;
  const SkyIcon = SKY_ICON[sky.icon] ?? CloudSun;
  const skyColor = sky.dim ? colors.soft : colors.bordeaux;
  const g = { partner, onTiPenso, onGame, onSweet };
  const pick = (m: Mood) => {
    fold();
    setChanging(false);
    onPick(m);
  };
  return (
    <View style={st.meteoOuter}>
      <View style={st.meteo}>
        <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="noiMeteo" x1="0.45" y1="0" x2="0.55" y2="1">
              <Stop offset="0" stopColor={colors.rose} stopOpacity={0.5} />
              <Stop offset="0.45" stopColor={colors.rose} stopOpacity={0.28} />
              <Stop offset="1" stopColor={colors.cream} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#noiMeteo)" />
        </Svg>
        <Text accessibilityRole="header" style={st.cardName}>
          Meteo di noi
        </Text>
        {gestures === 'hero' ? (
          <View style={{ marginTop: 10, marginBottom: 6 }}>
            <Gestures {...g} both />
          </View>
        ) : null}

        <View style={{ marginTop: 6 }}>
          {mine ? (
            <MoodRow
              name={me}
              who="me"
              mood={mine}
              open={changing}
              onPress={() => {
                fold();
                setChanging(!changing);
              }}
            />
          ) : (
            <View style={st.person}>
              <Avatar name={me} who="me" size={36} />
              <Text style={st.askMood}>Come stai, oggi?</Text>
            </View>
          )}
          {!mine || changing ? <MoodPills value={mine} onPick={pick} /> : null}
          {justPicked && mine && !changing ? (
            <View accessibilityLiveRegion="polite" style={st.notified}>
              <Check size={16} color={colors.sage} weight="bold" />
              <Text style={st.notifiedText}>{`${partner} lo vedrà nel vostro cielo.`}</Text>
            </View>
          ) : null}
        </View>
        <View style={st.rule} />
        <MoodRow name={partner} who="partner" mood={mood?.partner ?? null} lined={!!mine} />

        <View style={[st.rule, { marginTop: 4 }]} />
        <View style={st.skyRow}>
          <View style={st.skyArch}>
            <SkyIcon size={38} color={skyColor} />
          </View>
          <View style={{ flex: 1 }}>
            <Animated.Text
              accessibilityLiveRegion="polite"
              style={[st.skyTitle, { opacity: fade, color: skyColor }]}
            >
              {sky.title}
            </Animated.Text>
            <Text style={st.skyCaption}>Il cielo di oggi nasce dai vostri due meteo.</Text>
          </View>
        </View>

        {gestures === 'normal' ? (
          <>
            <View style={[st.rule, { marginVertical: 14 }]} />
            <Gestures {...g} both={false} />
          </>
        ) : null}
      </View>
    </View>
  );
}

/** Seven days, and one of them again when it is touched. */
export function WeekCard({
  week,
  selected,
  onSelect,
  me,
  partner,
}: {
  week: WeekDay[];
  /** The day touched; null: none yet. */
  selected: string | null;
  onSelect: (day: string) => void;
  me: string;
  partner: string;
}) {
  const { width } = useWindowDimensions();
  const fold = useFold();
  const cell = Math.min(TOUCH, Math.floor((Math.min(width, 640) - CARD_EDGES) / 7));
  const todayIndex = week.findIndex((w) => w.isToday);
  const chosen = week.find((w) => w.day === selected) ?? null;
  const detail = chosen ? dayDetail(chosen, me, partner) : null;
  const hint = weekHint(week);
  return (
    <View style={st.week}>
      <Text style={st.wideTitle}>La vostra settimana</Text>
      <View style={st.weekRow}>
        {week.map((w, i) => {
          const future = todayIndex >= 0 && i > todayIndex;
          const on = w.day === chosen?.day;
          const I = w.sky ? SKY_ICON[w.sky.icona] : null;
          return (
            <Pressable
              key={w.day}
              disabled={future}
              accessibilityRole="button"
              accessibilityLabel={dayDetail(w, me, partner).title}
              accessibilityState={{ selected: on, disabled: future }}
              onPress={() => {
                fold();
                onSelect(w.day);
              }}
              style={st.weekCell}
            >
              <View
                style={[
                  st.todayRing,
                  { width: cell, height: cell, borderRadius: cell / 2 },
                  w.isToday && { borderColor: colors.gold },
                ]}
              >
                <View
                  style={[
                    st.weekDot,
                    { borderRadius: cell / 2 },
                    future ? st.weekAhead : on ? st.weekOn : null,
                  ]}
                >
                  {I ? <I size={18} color={on ? colors.cream : colors.bordeaux} /> : null}
                </View>
              </View>
              <Text style={[st.weekLetter, (on || w.isToday) && st.weekLetterOn]}>
                {weekLetter(w.label)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {detail ? (
        <View style={st.dayBox} accessibilityLiveRegion="polite">
          <Text style={st.dayTitle}>{detail.title}</Text>
          <Text style={st.dayLine}>{detail.line}</Text>
          <Text style={st.daySky}>{detail.sky}</Text>
        </View>
      ) : hint ? (
        <Text style={st.weekHint}>{hint}</Text>
      ) : null}
    </View>
  );
}

// ── Projets ────────────────────────────────────────────────────────────────

function Bar({ pct }: { pct: number }) {
  const w = useRef(new Animated.Value(pct)).current;
  const reduce = useReducedMotion();
  useEffect(() => {
    Animated.timing(w, {
      toValue: pct,
      duration: reduce ? 0 : 400,
      useNativeDriver: false,
    }).start();
  }, [pct, w, reduce]);
  return (
    <View style={st.bar}>
      <Animated.View
        style={[
          st.barFill,
          { width: w.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) },
        ]}
      />
    </View>
  );
}

function StepRow({
  step,
  current,
  last,
  me,
  partner,
  onPress,
  onMarkDone,
}: {
  step: ProjectStepDTO;
  current: boolean;
  last: boolean;
  me: Partner;
  partner: Partner | null;
  onPress: () => void;
  onMarkDone: () => void;
}) {
  const owner = ownerBadge(step.ownerId, me, partner);
  const tone = TONE[owner.tone];
  return (
    <View style={!last && st.stepSep}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${step.title}, ${owner.label}${step.dueLabel ? `, ${step.dueLabel}` : ''}, ${step.done ? 'fatto' : 'da fare'}`}
        accessibilityHint="Modifica la tappa"
        onPress={onPress}
        style={({ pressed }) => [st.stepRow, pressed && PRESSED]}
      >
        <View style={[st.stepDot, step.done ? st.stepDone : current ? st.stepNow : null]}>
          {step.done ? <Check size={14} color={colors.cream} weight="bold" /> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={[
              st.stepTitle,
              step.done
                ? { fontFamily: font.text, color: colors.soft }
                : current
                  ? { fontFamily: font.bold }
                  : null,
            ]}
          >
            {step.title}
          </Text>
          {step.dueLabel ? <Text style={st.stepDue}>{step.dueLabel}</Text> : null}
        </View>
        <View style={[st.badge, { backgroundColor: tone.bg }]}>
          <View style={[st.badgeDot, { backgroundColor: tone.dot }]} />
          <Text style={st.badgeText} numberOfLines={1}>
            {owner.label}
          </Text>
        </View>
      </Pressable>
      {current ? (
        <PrimaryButton
          label="Segna come fatto"
          a11y={`Segna come fatto: ${step.title}`}
          onPress={onMarkDone}
          style={st.markBtn}
        />
      ) : null}
    </View>
  );
}

function Celebration({ text }: { text: string }) {
  const o = useRef(new Animated.Value(0)).current;
  const reduce = useReducedMotion();
  useEffect(() => {
    Animated.timing(o, { toValue: 1, duration: 320, useNativeDriver: true }).start();
  }, [o]);
  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        st.celebration,
        {
          opacity: o,
          transform: reduce
            ? []
            : [{ translateY: o.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }],
        },
      ]}
    >
      <CheckCircle size={22} color={colors.sage} weight="fill" />
      <Text style={st.celebrationText}>{text}</Text>
    </Animated.View>
  );
}

export function ProjectCard({
  project,
  open,
  progress,
  countdown,
  celebrating,
  me,
  partner,
  canAddStep,
  onToggle,
  onMarkDone,
  onStep,
  onAddStep,
  onFund,
  onEdit,
  onHouse,
  photos,
}: {
  project: LifeProjectDTO;
  open: boolean;
  progress: Progress;
  countdown: string | null;
  celebrating: boolean;
  me: Partner;
  partner: Partner | null;
  canAddStep: boolean;
  onToggle: () => void;
  onMarkDone: (s: ProjectStepDTO) => void;
  onStep: (s: ProjectStepDTO) => void;
  onAddStep: () => void;
  onFund: () => void;
  onEdit: () => void;
  /** Casa: the couple has already imagined its house together (« Casa dei sogni »). */
  onHouse?: (() => void) | undefined;
  /** The project's memories (three tiles), under the fund as in the mockup. */
  photos?: ReactNode;
}) {
  const I = PROJECT_ICON[project.type];
  const next = nextStepLine(project);
  const allDone = progress.total > 0 && progress.current === -1;
  return (
    <View style={st.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={[project.title, countdown, progress.label, open ? null : next]
          .filter(Boolean)
          .join('. ')}
        onPress={onToggle}
        style={({ pressed }) => [st.cardHead, pressed && PRESSED]}
      >
        <View style={st.cardTop}>
          <View style={st.cardIcon}>
            <I size={20} color={colors.bordeaux} />
          </View>
          <Text style={st.cardTitle}>{project.title}</Text>
          <Caret open={open} />
        </View>
        <View style={st.cardMeta}>
          {countdown ? (
            <View style={st.countBadge}>
              <Text style={st.countText}>{countdown}</Text>
            </View>
          ) : null}
          <Text style={st.progressText}>{progress.label}</Text>
        </View>
        <Bar pct={progress.pct} />
        {/* Closed, it still says what comes next; open, the steps do. */}
        {!open && next ? <Text style={st.next}>{next}</Text> : null}
      </Pressable>

      {open ? (
        <View style={st.cardBody}>
          {celebrating ? <Celebration text={celebrationText(project.type)} /> : null}
          {progress.total === 0 ? (
            <View style={st.empty}>
              <Text style={st.emptyTitle}>Aggiungete la prima tappa insieme</Text>
              <Text style={st.emptySub}>Una tappa alla volta, con calma.</Text>
              <PrimaryButton
                label="Aggiungi una tappa"
                onPress={onAddStep}
                style={{ marginTop: 14, alignSelf: 'stretch', minHeight: 48 }}
              />
            </View>
          ) : (
            <View>
              {project.steps.map((s, i) => (
                <StepRow
                  key={s.id}
                  step={s}
                  current={i === progress.current}
                  last={i === project.steps.length - 1}
                  me={me}
                  partner={partner}
                  onPress={() => onStep(s)}
                  onMarkDone={() => onMarkDone(s)}
                />
              ))}
              {canAddStep ? (
                <TextButton
                  label="Aggiungi una tappa"
                  icon={Plus}
                  onPress={onAddStep}
                  style={{ alignSelf: 'flex-start', marginLeft: -16, marginTop: 4 }}
                />
              ) : null}
            </View>
          )}
          {allDone ? <Text style={st.allDone}>Tutte le tappe sono fatte. Che bello.</Text> : null}

          {hasFund(project) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Aggiungi al fondo"
              onPress={onFund}
              style={({ pressed }) => [st.fund, pressed && { opacity: 0.75 }]}
            >
              <View style={st.fundRow}>
                <PiggyBank size={18} color={colors.sage} />
                <Text style={st.fundText}>{fundLine(project)}</Text>
              </View>
              {project.goalCents ? (
                <View style={{ marginTop: 8 }}>
                  <Bar pct={fundPct(project)} />
                </View>
              ) : null}
            </Pressable>
          ) : null}

          {photos}

          {onHouse ? (
            <TextButton
              label="La vostra casa dei sogni"
              icon={HouseLine}
              onPress={onHouse}
              style={{ alignSelf: 'flex-start', marginLeft: -16 }}
            />
          ) : null}

          <View style={st.cardActions}>
            {!hasFund(project) ? (
              <TextButton
                label="Apri un fondo"
                icon={PiggyBank}
                onPress={onFund}
                style={st.smallBtn}
              />
            ) : null}
            <TextButton label="Modifica" icon={PencilSimple} onPress={onEdit} style={st.smallBtn} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

// ── Cartes pratiques ───────────────────────────────────────────────────────

/** The savings of all the projects together, under them. */
export function FinanceCard({ amount, line }: { amount: string | null; line: string }) {
  return (
    <View
      accessible
      accessibilityLabel={['Finanze insieme', amount, line].filter(Boolean).join(', ')}
      style={[st.wide, { marginTop: 12, alignItems: 'center' }]}
    >
      <View style={[st.wideIcon, { backgroundColor: 'rgba(233,195,192,.35)' }]}>
        <Coins size={22} color={colors.bordeaux} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.wideTitle}>Finanze insieme</Text>
        <Text style={st.wideLine}>{line}</Text>
      </View>
      {amount ? <Text style={st.big}>{amount}</Text> : null}
    </View>
  );
}

export function CycleCard({
  cycle,
  onAction,
  onEdit,
}: {
  cycle: CycleView;
  onAction: () => void;
  onEdit: (() => void) | null;
}) {
  return (
    <View style={[st.wide, { marginTop: 12 }]}>
      <View style={[st.wideIcon, { backgroundColor: 'rgba(126,143,110,.17)' }]}>
        <Drop size={22} color={colors.bordeaux} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Pressable
          disabled={!onEdit}
          accessibilityRole={onEdit ? 'button' : 'text'}
          {...(onEdit ? { accessibilityHint: 'Modifica le date' } : {})}
          onPress={() => onEdit?.()}
          style={st.cycleHead}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.wideTitle}>Ciclo</Text>
            <Text style={st.wideLine}>{cycle.line}</Text>
            {cycle.partnerLine ? <Text style={st.wideLine}>{cycle.partnerLine}</Text> : null}
          </View>
          {cycle.date ? <Text style={st.big}>{cycle.date}</Text> : null}
        </Pressable>
        {cycle.status ? (
          <View style={st.cycleStatus}>
            {cycle.status.startsWith('Visibile') ? (
              <LockSimple size={14} color={colors.soft} />
            ) : (
              <Users size={14} color={colors.soft} />
            )}
            <Text style={st.cycleStatusText}>{cycle.status}</Text>
          </View>
        ) : null}
        <TextButton label={cycle.action} onPress={onAction} style={st.cycleLink} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  faces: { flexDirection: 'row' },
  // The page's own colour between the two rounds.
  face: { borderWidth: 2, borderColor: colors.cream },
  second: { marginLeft: -16 },
  names: { ...type.page, marginTop: 10, color: colors.bordeaux },
  storyBtn: {
    minHeight: TOUCH,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  story: { ...type.text, flexShrink: 1, color: colors.soft },
  storyAdd: { ...type.textBold, flexShrink: 1, color: colors.bordeaux },
  numbers: { marginTop: 8, flexDirection: 'row' },
  number: { flex: 1, minWidth: 0 },
  numberRule: { paddingLeft: 16, borderLeftWidth: 1, borderLeftColor: RULE },
  numberValue: { ...type.figure, color: colors.bordeaux },
  numberLabel: { ...type.meta, color: colors.soft },
  cardName: { ...type.card, color: colors.bordeaux },
  rule: { height: 1, backgroundColor: RULE },
  meteoOuter: { marginTop: 24, borderRadius: 28, backgroundColor: colors.cream, ...SHADOW },
  meteo: {
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 18,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    overflow: 'hidden',
  },
  person: {
    minHeight: 56,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  personWords: {
    flex: 1,
    minWidth: 0,
    marginLeft: 4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
  },
  personName: { ...type.bodyBold, flexGrow: 1, flexShrink: 1, color: colors.ink },
  personSky: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  personMood: { ...type.textStrong, color: colors.bordeaux },
  personWaits: { ...type.text, color: colors.soft },
  caret: { width: 18 },
  askMood: { ...type.quoteBig, flex: 1, marginLeft: 4, color: colors.bordeaux },
  pills: {
    paddingTop: 4,
    paddingBottom: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-evenly',
    columnGap: 4,
    rowGap: 10,
  },
  pillCell: { minWidth: TOUCH, alignItems: 'center', gap: 4 },
  pill: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillOn: { backgroundColor: colors.bordeaux, borderColor: colors.bordeaux },
  pillText: { ...type.meta, color: colors.soft, textAlign: 'center' },
  pillTextOn: { fontFamily: font.bold, color: colors.bordeaux },
  skyRow: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
  skyArch: {
    width: 72,
    height: 84,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.6)',
    backgroundColor: 'rgba(255,255,255,.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skyTitle: { ...type.card },
  skyCaption: { ...type.small, marginTop: 4, color: colors.soft },
  notified: { paddingBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  notifiedText: { ...type.text, flex: 1, color: colors.ink },
  gestureTitle: { ...type.bodyBold, color: colors.ink },
  gestureSub: { ...type.text, marginTop: 4, color: colors.soft },
  week: {
    marginTop: 12,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    ...SHADOW,
  },
  weekRow: { marginTop: 10, flexDirection: 'row', justifyContent: 'space-between' },
  weekCell: { alignItems: 'center', gap: 4 },
  todayRing: { padding: 1, borderWidth: 2, borderColor: 'transparent' },
  weekDot: {
    flex: 1,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
    backgroundColor: colors.creamWarm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekAhead: {
    backgroundColor: 'transparent',
    borderStyle: 'dashed',
    borderColor: 'rgba(201,168,106,.6)',
  },
  weekOn: { backgroundColor: colors.bordeaux, borderColor: colors.bordeaux },
  weekLetter: { ...type.meta, color: colors.soft },
  weekLetterOn: { fontFamily: font.bold, color: colors.bordeaux },
  weekHint: { ...type.text, marginTop: 10, color: colors.soft },
  dayBox: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: RULE },
  dayTitle: { ...type.textBold, color: colors.bordeaux },
  dayLine: { ...type.text, marginTop: 2, color: colors.ink },
  daySky: { ...type.quote, marginTop: 4, color: colors.bordeaux },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    backgroundColor: colors.white,
    ...SHADOW,
  },
  cardHead: { padding: 16, gap: 10, borderRadius: 20 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(233,195,192,.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { ...type.card, flex: 1, minWidth: 0, color: colors.bordeaux },
  cardMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  countBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: 'rgba(196,102,59,.08)',
    justifyContent: 'center',
  },
  countText: { ...type.label, color: colors.bordeaux },
  progressText: { ...type.smallStrong, color: colors.ink },
  next: { ...type.text, color: colors.soft },
  bar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(126,143,110,.2)',
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: colors.sage },
  cardBody: { paddingHorizontal: 16, paddingBottom: 12, gap: 14 },
  celebration: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(126,143,110,.14)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  celebrationText: { ...type.textBold, flex: 1, color: colors.ink },
  empty: {
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.creamWarm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(201,168,106,.75)',
    alignItems: 'center',
  },
  emptyTitle: { ...type.card, color: colors.bordeaux, textAlign: 'center' },
  emptySub: { ...type.text, marginTop: 6, color: colors.soft, textAlign: 'center' },
  stepSep: { borderBottomWidth: 1, borderBottomColor: 'rgba(201,168,106,.25)' },
  stepRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(201,168,106,.7)',
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDone: { backgroundColor: colors.sage, borderColor: colors.sage },
  stepNow: { borderColor: colors.terracotta, borderWidth: 2 },
  stepTitle: { ...type.textStrong, color: colors.ink },
  stepDue: { ...type.small, marginTop: 1, color: colors.soft },
  badge: {
    maxWidth: 112,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { ...type.meta, flexShrink: 1, color: colors.ink },
  markBtn: { minHeight: 48, marginTop: 2, marginBottom: 14 },
  allDone: { ...type.textStrong, color: colors.ink },
  fund: { minHeight: TOUCH, paddingVertical: 6, justifyContent: 'center' },
  fundRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fundText: { ...type.smallStrong, flex: 1, color: colors.ink },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', marginLeft: -16, marginTop: -6 },
  smallBtn: { minHeight: TOUCH },
  wide: {
    padding: 16,
    flexDirection: 'row',
    gap: 14,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    ...SHADOW,
  },
  wideIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wideTitle: { ...type.bodyBold, color: colors.ink },
  wideLine: { ...type.text, marginTop: 1, color: colors.soft },
  big: { ...type.title, color: colors.bordeaux },
  cycleHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cycleStatus: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  cycleStatusText: { ...type.meta, flex: 1, color: colors.soft },
  // Lined up with the text above: the button keeps its height and its padding.
  cycleLink: { alignSelf: 'flex-start', marginLeft: -16, marginBottom: -10 },
});
