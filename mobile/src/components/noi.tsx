// Cartes de l'écran Noi (maquette « La météo à deux et les projets d'une vie ») :
// en-tête, météo à deux, semaine, projets, cartes pratiques.
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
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
  ownerBadge,
  skyView,
  weekLetter,
  type CycleView,
  type OwnerTone,
  type Progress,
  type StoryNumber,
} from '../lib/noi';
import { colors } from '../theme/colors';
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
  Feather,
  GearSix,
  GraduationCap,
  Heart,
  HouseLine,
  LockSimple,
  PencilSimple,
  PiggyBank,
  Plant,
  Plus,
  PuzzlePiece,
  Sparkle,
  Users,
} from './icons';
import { FaceImage, useProfilePhoto, type Who } from './avatar';
import { MOOD_ICON, SKY_ICON } from './oggi';
import { useReducedMotion } from './motion';
import { Monogram, TextButton } from './ui';

const GOLD = 'rgba(201,168,106,.55)';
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

// ── En-tête ────────────────────────────────────────────────────────────────

/** The way to Impostazioni, top right; also while the partner is awaited. */
export function SettingsGear({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Impostazioni"
      onPress={onPress}
      style={({ pressed }) => [st.gear, pressed && { backgroundColor: 'rgba(110,36,52,.06)' }]}
    >
      <GearSix size={22} color={colors.bordeaux} />
    </Pressable>
  );
}

export function NoiHeader({
  names,
  line,
  numbers,
  onStory,
  onSettings,
}: {
  names: string;
  line: string | null;
  /** Days, evenings, flame; empty on the first days. */
  numbers: StoryNumber[];
  onStory: () => void;
  onSettings: () => void;
}) {
  return (
    <View style={st.header}>
      <SettingsGear onPress={onSettings} />
      <Monogram width={64} />
      <View style={st.goldRule} />
      <Text style={st.names} accessibilityRole="header">
        {names}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Modifica la vostra storia"
        onPress={onStory}
        style={st.storyBtn}
      >
        {line ? (
          <Text style={st.story}>{line}</Text>
        ) : (
          <Text style={st.storyAdd}>Aggiungete la data del vostro inizio</Text>
        )}
      </Pressable>
      {numbers.length ? (
        <View
          accessible
          accessibilityLabel={numbers.map((x) => `${x.n} ${x.label}`).join(', ')}
          style={st.numbers}
        >
          {numbers.map((x, i) => (
            <View key={x.label} style={[st.number, i > 0 && st.numberRule]}>
              <Text style={st.numberValue}>{x.n}</Text>
              <Text style={st.numberLabel}>{x.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ── Meteo di noi ───────────────────────────────────────────────────────────

function Avatar({ name, bg, who }: { name: string; bg: string; who: Who }) {
  const photo = useProfilePhoto(who);
  return (
    <View style={[st.avatar, { backgroundColor: bg }]}>
      <Text style={st.avatarText}>{(name.charAt(0) || '·').toUpperCase()}</Text>
      <FaceImage photo={photo} />
    </View>
  );
}

function MoodPills({
  value,
  onPick,
  partnerOf,
}: {
  value: Mood | null;
  onPick?: (m: Mood) => void;
  /** Read-only row: chosen by this person on their phone. */
  partnerOf?: string;
}) {
  const readOnly = partnerOf !== undefined;
  // On the narrowest phones « Piovoso » and « Tempestoso » would touch.
  const small = useWindowDimensions().width < 350;
  return (
    <View
      style={st.pills}
      {...(readOnly
        ? {
            accessible: true,
            accessibilityLabel: `Meteo di ${partnerOf}: ${value ? MOOD_LABEL[value] : 'non ancora'}`,
          }
        : {})}
    >
      {MOODS.map((m) => {
        const on = value === m;
        const I = MOOD_ICON[m];
        const circle = readOnly
          ? on
            ? { backgroundColor: colors.bordeaux, borderColor: colors.bordeaux }
            : {
                backgroundColor: 'rgba(255,255,255,.45)',
                borderColor: 'rgba(201,168,106,.6)',
                borderStyle: 'dashed' as const,
              }
          : on
            ? { backgroundColor: colors.terracotta, borderColor: colors.terracotta }
            : { backgroundColor: colors.white, borderColor: GOLD };
        const label = (
          <>
            <View style={[st.pill, circle]}>
              <I
                size={22}
                color={on ? colors.cream : colors.bordeaux}
                style={{ opacity: readOnly && !on ? 0.4 : 1 }}
              />
            </View>
            <Text
              numberOfLines={1}
              style={[
                st.pillText,
                small && { fontSize: 10 },
                on
                  ? { fontFamily: 'Nunito_800ExtraBold', color: colors.bordeaux }
                  : { fontFamily: readOnly ? 'Nunito_600SemiBold' : 'Nunito_700Bold' },
              ]}
            >
              {MOOD_LABEL[m]}
            </Text>
          </>
        );
        return readOnly ? (
          <View key={m} style={st.pillCell}>
            {label}
          </View>
        ) : (
          <Pressable
            key={m}
            accessibilityRole="button"
            accessibilityLabel={MOOD_LABEL[m]}
            accessibilityState={{ selected: on }}
            onPress={() => onPick?.(m)}
            style={({ pressed }) => [st.pillCell, pressed && { opacity: 0.8 }]}
          >
            {label}
          </Pressable>
        );
      })}
    </View>
  );
}

function Gestures({
  partner,
  hero,
  onTiPenso,
  onGame,
  onSweet,
}: {
  partner: string;
  hero: boolean;
  onTiPenso: () => void;
  onGame: () => void;
  onSweet: () => void;
}) {
  const items: { label: string; icon: Icon; onPress: () => void }[] = [
    { label: 'Ti penso', icon: Heart, onPress: onTiPenso },
    { label: 'Un gioco dolce', icon: PuzzlePiece, onPress: onGame },
    { label: 'Una domanda dolce', icon: Feather, onPress: onSweet },
  ];
  if (hero)
    return (
      <View
        style={[st.gestureBox, { marginTop: 12, padding: 16, borderColor: 'rgba(201,168,106,.5)' }]}
      >
        <Text style={st.gestureHero}>{`Un piccolo gesto per ${partner}:`}</Text>
        <Text style={st.gestureSub}>
          Oggi è una giornata così, per voi due. Basta poco, e niente fretta.
        </Text>
        <View style={{ marginTop: 12, gap: 8 }}>
          {items.map(({ label, icon: I, onPress }) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              onPress={onPress}
              style={({ pressed }) => [st.gestureWide, pressed && { opacity: 0.85 }]}
            >
              <I size={20} color={colors.bordeaux} />
              <Text style={st.gestureWideText}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  return (
    <View style={[st.gestureBox, { marginTop: 12, padding: 14 }]}>
      <Text style={st.gestureTitle}>{`Un piccolo gesto per ${partner}:`}</Text>
      <View style={st.gestureRow}>
        {items.map(({ label, icon: I, onPress }) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            onPress={onPress}
            style={({ pressed }) => [st.gestureTile, pressed && { opacity: 0.85 }]}
          >
            <I size={20} color={colors.bordeaux} />
            <Text style={st.gestureTileText}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function WeekStrip({
  week,
  selected,
  onSelect,
  me,
  partner,
}: {
  week: WeekDay[];
  selected: string;
  onSelect: (day: string) => void;
  me: string;
  partner: string;
}) {
  const todayIndex = week.findIndex((w) => w.isToday);
  const chosen = week.find((w) => w.day === selected) ?? week[todayIndex] ?? week[0];
  const detail = chosen ? dayDetail(chosen, me, partner) : null;
  return (
    <View style={st.weekBlock}>
      <Text style={st.labelSoft}>La vostra settimana</Text>
      <View style={st.weekRow}>
        {week.map((w, i) => {
          const future = todayIndex >= 0 && i > todayIndex;
          const on = w.day === chosen?.day;
          const I = w.sky ? SKY_ICON[w.sky.icona] : null;
          const title = dayDetail(w, me, partner).title;
          return (
            <Pressable
              key={w.day}
              disabled={future}
              accessibilityRole="button"
              accessibilityLabel={title}
              accessibilityState={{ selected: on, disabled: future }}
              onPress={() => onSelect(w.day)}
              style={st.weekCell}
            >
              <View style={[st.todayRing, w.isToday && { borderColor: colors.gold }]}>
                <View
                  style={[
                    st.weekDot,
                    future
                      ? {
                          backgroundColor: 'transparent',
                          borderStyle: 'dashed',
                          borderColor: 'rgba(201,168,106,.6)',
                        }
                      : on
                        ? { backgroundColor: colors.white, borderColor: colors.gold }
                        : {
                            backgroundColor: 'rgba(255,255,255,.55)',
                            borderColor: 'rgba(201,168,106,.3)',
                          },
                  ]}
                >
                  {I ? <I size={18} color={colors.bordeaux} /> : null}
                </View>
              </View>
              <Text
                style={[
                  st.weekLetter,
                  on && { fontFamily: 'Nunito_800ExtraBold', color: colors.bordeaux },
                ]}
              >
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
      ) : null}
    </View>
  );
}

export function MeteoNoi({
  mood,
  me,
  partner,
  gestures,
  justPicked,
  selectedDay,
  onSelectDay,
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
  selectedDay: string;
  onSelectDay: (day: string) => void;
  onPick: (m: Mood) => void;
  onTiPenso: () => void;
  onGame: () => void;
  onSweet: () => void;
}) {
  const sky = skyView(mood);
  const fade = useFadeIn(sky.title);
  const SkyIcon = SKY_ICON[sky.icon] ?? CloudSun;
  const g = { partner, onTiPenso, onGame, onSweet };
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
        <Text style={st.labelBordeaux}>Meteo di noi</Text>
        {gestures === 'hero' ? <Gestures {...g} hero /> : null}

        <View style={{ marginTop: 14 }}>
          <View style={st.personRow}>
            <Avatar name={me} bg={colors.terracottaText} who="me" />
            <Text style={st.personName}>{me}</Text>
          </View>
          {!mood?.mine ? <Text style={st.askMood}>Come stai, oggi?</Text> : null}
          <MoodPills value={mood?.mine ?? null} onPick={onPick} />
        </View>

        <View style={{ marginTop: 8 }}>
          <View style={st.personRow}>
            <Avatar name={partner} bg={colors.bordeaux} who="partner" />
            <Text style={[st.personName, { flex: 1 }]}>{partner}</Text>
            <Text style={st.chosenBy}>{`Lo sceglie ${partner}`}</Text>
          </View>
          <MoodPills value={mood?.partner ?? null} partnerOf={partner} />
        </View>

        <View style={st.skyRow}>
          <View style={st.skyArch}>
            <SkyIcon size={38} color={colors.bordeaux} style={{ opacity: sky.dim ? 0.38 : 1 }} />
          </View>
          <View style={{ flex: 1 }}>
            <Animated.Text
              accessibilityLiveRegion="polite"
              style={[
                st.skyTitle,
                { opacity: fade, color: sky.dim ? colors.soft : colors.bordeaux },
              ]}
            >
              {sky.title}
            </Animated.Text>
            <Text style={st.skyCaption}>Il cielo di oggi nasce dai vostri due meteo.</Text>
          </View>
        </View>

        {justPicked && mood?.mine ? (
          <View style={st.notified}>
            <Check size={16} color={colors.sage} weight="bold" />
            <Text style={st.notifiedText}>{`${partner} lo vedrà nel vostro cielo.`}</Text>
          </View>
        ) : null}

        {gestures === 'normal' ? <Gestures {...g} hero={false} /> : null}

        {mood?.week.length ? (
          <WeekStrip
            week={mood.week}
            selected={selectedDay}
            onSelect={onSelectDay}
            me={me}
            partner={partner}
          />
        ) : null}
      </View>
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
        style={({ pressed }) => [st.stepRow, pressed && { opacity: 0.75 }]}
      >
        <View
          style={[
            st.stepDot,
            step.done
              ? { backgroundColor: colors.sage, borderColor: colors.sage, borderWidth: 1.5 }
              : current
                ? { borderColor: colors.terracotta, borderWidth: 2 }
                : { borderColor: 'rgba(201,168,106,.7)', borderWidth: 1.5 },
          ]}
        >
          {step.done ? <Check size={14} color={colors.cream} weight="bold" /> : null}
        </View>
        <Text
          style={[
            st.stepTitle,
            step.done
              ? { fontFamily: 'Nunito_600SemiBold', color: colors.soft }
              : current
                ? { fontFamily: 'Nunito_800ExtraBold' }
                : null,
          ]}
        >
          {step.title}
        </Text>
        <View style={[st.badge, { backgroundColor: tone.bg }]}>
          <View style={[st.badgeDot, { backgroundColor: tone.dot }]} />
          <Text style={st.badgeText} numberOfLines={1}>
            {owner.label}
          </Text>
        </View>
        <Text style={st.stepDue} numberOfLines={2}>
          {step.dueLabel ?? ''}
        </Text>
      </Pressable>
      {current ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Segna come fatto: ${step.title}`}
          onPress={onMarkDone}
          style={({ pressed }) => [st.markBtn, pressed && { opacity: 0.88 }]}
        >
          <Text style={st.markText}>Segna come fatto</Text>
        </Pressable>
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
  const rot = useRef(new Animated.Value(open ? 1 : 0)).current;
  const reduce = useReducedMotion();
  useEffect(() => {
    Animated.timing(rot, {
      toValue: open ? 1 : 0,
      duration: reduce ? 0 : 300,
      useNativeDriver: true,
    }).start();
  }, [open, rot, reduce]);
  const allDone = progress.total > 0 && progress.current === -1;
  return (
    <View
      style={[st.card, { borderColor: open ? 'rgba(201,168,106,.75)' : 'rgba(201,168,106,.35)' }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${project.title}. ${countdown ? `${countdown}. ` : ''}${progress.label}`}
        onPress={onToggle}
        style={st.cardHead}
      >
        <View style={st.cardTop}>
          <View style={st.cardIcon}>
            <I size={20} color={colors.bordeaux} />
          </View>
          <Text style={st.cardTitle}>{project.title}</Text>
          <Animated.View
            style={{
              transform: [
                {
                  rotate: rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }),
                },
              ],
            }}
          >
            <CaretDown size={18} color={colors.bordeaux} />
          </Animated.View>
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
      </Pressable>

      {open ? (
        <View style={st.cardBody}>
          {celebrating ? <Celebration text={celebrationText(project.type)} /> : null}
          {progress.total === 0 ? (
            <View style={st.empty}>
              <Text style={st.emptyTitle}>Aggiungete la prima tappa insieme</Text>
              <Text style={st.emptySub}>Una tappa alla volta, con calma.</Text>
              <Pressable
                accessibilityRole="button"
                onPress={onAddStep}
                style={({ pressed }) => [st.emptyBtn, pressed && { opacity: 0.88 }]}
              >
                <Text style={st.markText}>Aggiungi una tappa</Text>
              </Pressable>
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
              style={({ pressed }) => [{ paddingVertical: 6 }, pressed && { opacity: 0.75 }]}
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

/** A section of Noi: its title, and « Aggiungi » while there is room. */
export function SectionHead({
  title,
  addLabel,
  onAdd,
}: {
  title: string;
  /** What a screen reader says for « Aggiungi ». */
  addLabel?: string;
  /** null: nothing to add, or no room left; no button. */
  onAdd?: (() => void) | null;
}) {
  return (
    <View style={st.sectionHead}>
      <Text style={st.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {onAdd ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={addLabel ?? 'Aggiungi'}
          onPress={onAdd}
          style={({ pressed }) => [
            st.addBtn,
            pressed && { backgroundColor: 'rgba(110,36,52,.06)' },
          ]}
        >
          <Plus size={18} color={colors.bordeaux} />
          <Text style={st.addText}>Aggiungi</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ProjectsHeader({ onAdd, canAdd }: { onAdd: () => void; canAdd: boolean }) {
  return (
    <SectionHead
      title="I vostri progetti"
      addLabel="Aggiungi un progetto"
      onAdd={canAdd ? onAdd : null}
    />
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
        <Drop size={22} color={colors.sage} />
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
        <Pressable accessibilityRole="button" onPress={onAction} style={st.cycleLink}>
          <Text style={st.cycleLinkText}>{cycle.action}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  header: { alignItems: 'center', paddingTop: 6 },
  gear: {
    position: 'absolute',
    right: -10,
    top: -4,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  goldRule: { width: 96, height: 1, marginTop: 6, backgroundColor: 'rgba(201,168,106,.7)' },
  names: {
    marginTop: 10,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    lineHeight: 31,
    color: colors.bordeaux,
    textAlign: 'center',
  },
  // 44 to touch, the same 32 on screen: the margins give the extra back.
  storyBtn: { minHeight: 44, marginVertical: -6, justifyContent: 'center', paddingHorizontal: 8 },
  story: { fontFamily: 'Nunito_400Regular', fontSize: 14, color: colors.soft, textAlign: 'center' },
  storyAdd: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 14,
    color: colors.bordeaux,
    textDecorationLine: 'underline',
    textAlign: 'center',
  },
  numbers: { marginTop: 14, alignSelf: 'stretch', flexDirection: 'row' },
  number: { flex: 1, paddingHorizontal: 6, alignItems: 'center' },
  numberRule: { borderLeftWidth: 1, borderLeftColor: 'rgba(201,168,106,.45)' },
  numberValue: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 30,
    lineHeight: 34,
    color: colors.bordeaux,
  },
  numberLabel: {
    fontFamily: 'Nunito_600SemiBold',
    fontSize: 12,
    lineHeight: 16,
    color: colors.soft,
    textAlign: 'center',
  },
  labelBordeaux: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.bordeaux,
  },
  labelSoft: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.soft,
  },
  meteoOuter: { marginTop: 22, borderRadius: 28, backgroundColor: colors.cream, ...SHADOW },
  meteo: {
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    overflow: 'hidden',
  },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 15, color: colors.cream },
  personName: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.ink },
  chosenBy: { fontFamily: 'Nunito_600SemiBold', fontSize: 12, color: colors.soft },
  askMood: {
    marginTop: 6,
    fontFamily: 'CormorantGaramond_600SemiBold_Italic',
    fontSize: 23,
    color: colors.bordeaux,
  },
  pills: { marginTop: 8, flexDirection: 'row', gap: 4 },
  pillCell: { flex: 1, minWidth: 0, height: 70, alignItems: 'center', gap: 4 },
  pill: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // « Tempestoso » is wider than a fifth of the row: it overflows its cell, centred.
  pillText: {
    width: 72,
    maxWidth: 72,
    flexShrink: 0,
    textAlign: 'center',
    fontSize: 11,
    color: colors.soft,
  },
  skyRow: {
    marginTop: 6,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(201,168,106,.45)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  skyArch: {
    width: 72,
    height: 84,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(201,168,106,.6)',
    backgroundColor: 'rgba(255,255,255,.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skyTitle: { fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 23, lineHeight: 26 },
  skyCaption: {
    marginTop: 4,
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.soft,
  },
  notified: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  notifiedText: { flex: 1, fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.ink },
  gestureBox: {
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
  },
  gestureHero: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 25,
    lineHeight: 29,
    color: colors.bordeaux,
  },
  gestureSub: {
    marginTop: 4,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.soft,
  },
  gestureWide: {
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: GOLD,
    backgroundColor: colors.creamWarm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  gestureWideText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
  gestureTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.ink },
  gestureRow: { marginTop: 10, flexDirection: 'row', gap: 8 },
  gestureTile: {
    flex: 1,
    minHeight: 72,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
    backgroundColor: colors.creamWarm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  gestureTileText: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 12,
    lineHeight: 15,
    color: colors.bordeaux,
    textAlign: 'center',
  },
  weekBlock: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(201,168,106,.45)',
  },
  weekRow: { marginTop: 8, flexDirection: 'row' },
  weekCell: { flex: 1, minWidth: 0, height: 64, alignItems: 'center', gap: 4 },
  todayRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekLetter: { fontFamily: 'Nunito_700Bold', fontSize: 11, color: colors.soft },
  dayBox: {
    marginTop: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,.72)',
  },
  dayTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 12, color: colors.bordeaux },
  dayLine: { marginTop: 2, fontFamily: 'Nunito_400Regular', fontSize: 13, color: colors.ink },
  daySky: {
    marginTop: 2,
    fontFamily: 'CormorantGaramond_600SemiBold_Italic',
    fontSize: 18,
    lineHeight: 23,
    color: colors.bordeaux,
  },
  sectionHead: {
    marginTop: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionTitle: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    lineHeight: 31,
    color: colors.bordeaux,
  },
  addBtn: {
    height: 48,
    paddingHorizontal: 10,
    marginRight: -10,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    backgroundColor: colors.white,
    ...SHADOW,
  },
  cardHead: { padding: 16, gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(233,195,192,.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 23,
    lineHeight: 26,
    color: colors.bordeaux,
  },
  cardMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  countBadge: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: 'rgba(196,102,59,.08)',
    justifyContent: 'center',
  },
  countText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 12, color: colors.bordeaux },
  progressText: { fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.ink },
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
  celebrationText: {
    flex: 1,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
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
  emptyTitle: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 22,
    lineHeight: 26,
    color: colors.bordeaux,
    textAlign: 'center',
  },
  emptySub: {
    marginTop: 6,
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 19,
    color: colors.soft,
    textAlign: 'center',
  },
  emptyBtn: {
    marginTop: 14,
    alignSelf: 'stretch',
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.terracottaText,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepSep: { borderBottomWidth: 1, borderBottomColor: 'rgba(201,168,106,.25)' },
  stepRow: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: 'Nunito_700Bold',
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  badge: {
    maxWidth: 96,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { flexShrink: 1, fontFamily: 'Nunito_700Bold', fontSize: 12, color: colors.ink },
  stepDue: {
    width: 66,
    textAlign: 'right',
    fontFamily: 'Nunito_400Regular',
    fontSize: 12,
    lineHeight: 15,
    color: colors.soft,
  },
  markBtn: {
    marginTop: 2,
    marginBottom: 12,
    marginLeft: 34,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.terracottaText,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.terracotta,
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  markText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 16, color: colors.cream },
  allDone: { fontFamily: 'Nunito_700Bold', fontSize: 14, color: colors.ink },
  fundRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fundText: { flex: 1, fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.ink },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', marginLeft: -16, marginTop: -6 },
  smallBtn: { minHeight: 44 },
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
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wideTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.ink },
  wideLine: {
    marginTop: 2,
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.soft,
  },
  big: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 26,
    lineHeight: 30,
    color: colors.bordeaux,
  },
  cycleHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cycleStatus: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  cycleStatusText: {
    flex: 1,
    fontFamily: 'Nunito_700Bold',
    fontSize: 12,
    color: colors.soft,
  },
  cycleLink: {
    marginLeft: -10,
    marginBottom: -10,
    minHeight: 48,
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  cycleLinkText: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 13,
    color: colors.bordeaux,
    textDecorationLine: 'underline',
  },
});
