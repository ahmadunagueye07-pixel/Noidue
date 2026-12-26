// Cartes de l'écran Oggi (maquette « L'accueil du soir »).
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { Icon } from 'phosphor-react-native';
import { LOW_MOODS, MOOD_LABEL } from '../api/hooks';
import type { Mood, MoodBlock, TodayDTO } from '../api/types';
import { MOODS } from '../api/types';
import { tileText, type CountdownIcon, type CountdownTile } from '../lib/countdown';
import { fitSize } from '../lib/fit';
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
  Flame,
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
import { FaceImage, useProfilePhoto, type Who } from './avatar';
import { Sheet } from './sheet';
import { useReducedMotion } from './motion';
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

// ── Météo du couple ────────────────────────────────────────────────────────

export function meteoCopy(mood: MoodBlock | null, me: string, partner: string) {
  const mine = mood?.mine ? MOOD_LABEL[mood.mine] : null;
  const theirs = mood?.partner ? MOOD_LABEL[mood.partner] : null;
  if (mood?.sky && mine && theirs)
    return {
      title: mood.sky.testo,
      line: `${me}: ${mine} · ${partner}: ${theirs}`,
      icon: SKY_ICON[mood.sky.icona] ?? CloudSun,
    };
  if (mine && mood?.mine)
    return {
      title: `${mine}, aspettando il meteo di ${partner}`,
      line: `${me}: ${mine} · ${partner}: non ancora`,
      icon: MOOD_ICON[mood.mine],
    };
  if (theirs && mood?.partner)
    return {
      title: `${partner}: ${theirs}. E tu?`,
      line: 'Tocca per scegliere il tuo meteo.',
      icon: MOOD_ICON[mood.partner],
    };
  // Nobody has chosen yet: a pale sky in the arch, never an empty frame.
  return {
    title: 'Raccontatevi come state',
    line: 'Tocca per scegliere il tuo meteo.',
    icon: CloudSun,
    pale: true,
  };
}

export function MeteoCard({
  mood,
  me,
  partner,
  onPress,
}: {
  mood: MoodBlock | null;
  me: string;
  partner: string;
  onPress: () => void;
}) {
  const c = meteoCopy(mood, me, partner);
  const I = c.icon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Scegli il tuo meteo"
      onPress={onPress}
      style={({ pressed }) => [styles.meteo, pressed && { opacity: 0.92 }]}
    >
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="meteo" x1="0" y1="0" x2="0.55" y2="1">
            <Stop offset="0" stopColor="#E9C3C0" stopOpacity={0.45} />
            <Stop offset="0.55" stopColor="#E9C3C0" stopOpacity={0.25} />
            <Stop offset="1" stopColor={colors.cream} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#meteo)" />
      </Svg>
      <View style={{ flex: 1, paddingBottom: 20 }}>
        <Text style={styles.labelBordeaux}>Meteo di noi</Text>
        <Text style={styles.meteoTitle}>{c.title}</Text>
        <Text style={styles.meteoLine}>{c.line}</Text>
      </View>
      <View style={styles.meteoArch}>
        <I size={52} color={'pale' in c ? 'rgba(110,36,52,.38)' : colors.bordeaux} weight="light" />
      </View>
    </Pressable>
  );
}

// ── Flamme ─────────────────────────────────────────────────────────────────

export function FlameCard({
  today,
  me,
  partner,
}: {
  today: TodayDTO;
  me: string;
  partner: string;
}) {
  const days = today.flame?.days ?? 0;
  // Présence d'aujourd'hui telle que la compte la flamme : une humeur suffit.
  const meHere = today.flame?.mePresent ?? false;
  const partnerHere = today.flame?.partnerPresent ?? today.partner.hasAnswered;
  const presence =
    meHere && partnerHere
      ? 'Ci siete tutti e due'
      : meHere
        ? `Manca solo ${partner}`
        : partnerHere
          ? 'Tocca a te'
          : 'La fiamma vi aspetta';
  return (
    <View style={styles.flame}>
      <View style={styles.flameBubble}>
        <Flame size={24} color={colors.terracotta} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.flameLabel}>Fiamma di oggi</Text>
        <Text style={styles.flameValue}>
          {days === 0
            ? 'Si accende stasera'
            : `${days} ${days === 1 ? 'giorno' : 'giorni'} insieme`}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 5 }}>
        <View style={{ flexDirection: 'row' }}>
          {meHere ? (
            <Avatar letter={me} who="me" bg={colors.terracottaText} />
          ) : (
            <Avatar letter={me} who="me" bg={colors.creamWarm} dashed />
          )}
          <View style={{ marginLeft: -6 }}>
            {partnerHere ? (
              <Avatar letter={partner} who="partner" bg={colors.bordeaux} ring />
            ) : (
              <Avatar letter={partner} who="partner" bg={colors.creamWarm} dashed />
            )}
          </View>
        </View>
        <Text style={styles.presence}>{presence}</Text>
      </View>
    </View>
  );
}

/** A round of the flame: solid when the person is here today, dashed (and faded) until then. */
function Avatar({
  letter,
  who,
  bg,
  ring,
  dashed,
}: {
  letter: string;
  who: Who;
  bg: string;
  ring?: boolean;
  dashed?: boolean;
}) {
  const photo = useProfilePhoto(who);
  return (
    <View
      style={[
        styles.avatar,
        { backgroundColor: bg },
        ring && { borderWidth: 2, borderColor: colors.white },
        dashed && { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.gold },
      ]}
    >
      <Text style={[styles.avatarText, { color: dashed ? colors.soft : colors.cream }]}>
        {(letter.charAt(0) || '·').toUpperCase()}
      </Text>
      <FaceImage photo={photo} dim={dashed} />
    </View>
  );
}

// ── Question du jour ───────────────────────────────────────────────────────

export function QuestionCard({ today, onOpen }: { today: TodayDTO; onOpen: () => void }) {
  const q = today.question;
  const revealed = !!today.mine && today.partner.text !== undefined;
  return (
    <View style={styles.question}>
      <Text style={styles.labelBordeaux}>
        {q ? `Domanda del giorno · N° ${q.numero}` : 'Domanda del giorno'}
      </Text>
      <Text style={styles.questionText} numberOfLines={3}>
        {q ? q.testo : `Arriva stasera, alle ${today.ritualTime}.`}
      </Text>
      {q ? (
        <Pressable accessibilityRole="button" onPress={onOpen} style={styles.questionCta}>
          <Text style={styles.questionCtaText}>
            {revealed ? 'Avete già risposto · Rivedi le risposte' : 'Rispondete insieme →'}
          </Text>
        </Pressable>
      ) : (
        <View style={{ height: 12 }} />
      )}
    </View>
  );
}

// ── Il vostro momento ──────────────────────────────────────────────────────

export function RitualCard({
  today,
  onStart,
  onPlay,
}: {
  today: TodayDTO;
  onStart: () => void;
  onPlay: () => void;
}) {
  const morning = today.phase === 'MORNING';
  const revealed = !!today.mine && today.partner.text !== undefined;
  return (
    <View style={styles.ritual}>
      <Text style={styles.ritualTitle}>Il vostro momento</Text>
      <Text style={styles.ritualLine}>
        {revealed
          ? 'Domanda fatta. Per chiudere, un gioco dolce.'
          : `Stasera, ${today.ritualTime} · 10 minuti per voi due`}
      </Text>
      {morning ? (
        <Text style={styles.ritualMorning}>{`Vi avvisiamo noi, alle ${today.ritualTime}.`}</Text>
      ) : (
        <PrimaryButton
          label={revealed ? 'Giocate ora' : 'Inizia il rituale'}
          onPress={revealed ? onPlay : onStart}
          style={{ marginTop: 16, shadowColor: '#000', shadowOpacity: 0.18 }}
        />
      )}
    </View>
  );
}

// ── Trois gestes doux ──────────────────────────────────────────────────────

export function GentleActions({
  partner,
  partnerLow,
  onTiPenso,
  onGame,
  onSweet,
}: {
  partner: string;
  partnerLow: boolean;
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
      <Text style={[styles.labelSoft, { marginTop: 22 }]}>
        {partnerLow ? `Un piccolo gesto per ${partner}` : 'Per voi due'}
      </Text>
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

// ── Conti alla rovescia (fonction 20) : les trois dates les plus proches ──

/** Between two tiles, and a tile's own padding and border (styles.actions, styles.count). */
const TILE_GAP = 10;
const TILE_INSET = 2 * (12 + 1);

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

/** Hidden when there is nothing to count; a touch opens Noi. */
export function CountdownCard({ tiles, onOpen }: { tiles: CountdownTile[]; onOpen: () => void }) {
  // Room for a tile's words, once measured: a long one gets a smaller size, never a cut.
  const [room, setRoom] = useState(0);
  if (!tiles.length) return null;
  return (
    <>
      <Text style={[styles.labelSoft, { marginTop: 22 }]}>Conti alla rovescia</Text>
      <View
        style={styles.actions}
        onLayout={(e) => setRoom((e.nativeEvent.layout.width - 2 * TILE_GAP) / 3 - TILE_INSET)}
      >
        {tiles.map((t) => {
          const I = COUNT_ICONS[t.icon];
          const text = tileText(t);
          const size = room > 0 ? fitSize(t.label, room) : 14;
          return (
            <Pressable
              key={t.key}
              accessibilityRole="button"
              accessibilityLabel={text.a11y}
              accessibilityHint="Apre Noi"
              onPress={onOpen}
              style={({ pressed }) => [
                styles.count,
                pressed && { backgroundColor: 'rgba(196,102,59,.08)' },
              ]}
            >
              <I size={20} color={colors.bordeaux} />
              <Text style={styles.countBig}>{text.big}</Text>
              {text.unit ? <Text style={styles.countUnit}>{text.unit}</Text> : null}
              <Text
                style={[styles.countLabel, { fontSize: size, lineHeight: Math.round(size * 1.3) }]}
                numberOfLines={2}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
        {/* Always three columns, as in the mockup, even with one or two dates:
            the spacers share the tiles' box, so each column gets the same width. */}
        {Array.from({ length: Math.max(0, 3 - tiles.length) }, (_, i) => (
          <View key={`empty-${i}`} style={[styles.count, styles.countGhost]} />
        ))}
      </View>
    </>
  );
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

// ── Squelette animé ────────────────────────────────────────────────────────

export function Skeleton() {
  const o = useRef(new Animated.Value(0.5)).current;
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) {
      o.setValue(0.75);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(o, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [o, reduce]);
  const bone = { backgroundColor: 'rgba(107,94,87,.14)' };
  return (
    <Animated.View
      accessibilityLabel="Caricamento"
      accessibilityRole="progressbar"
      style={{ gap: 12, opacity: o }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[bone, { width: 46, height: 46, borderRadius: 23 }]} />
        <View style={{ flex: 1, gap: 8 }}>
          <View style={[bone, { width: '62%', height: 22, borderRadius: 11 }]} />
          <View style={[bone, { width: '38%', height: 10, borderRadius: 5 }]} />
        </View>
      </View>
      <View style={[bone, { marginTop: 8, height: 168, borderRadius: 28 }]} />
      <View style={[bone, { height: 76, borderRadius: 20 }]} />
      <View style={[bone, { height: 138, borderRadius: 20 }]} />
      <View style={[bone, { height: 158, borderRadius: 20 }]} />
    </Animated.View>
  );
}

export function isPartnerLow(mood: MoodBlock | null): boolean {
  return !!mood?.partner && LOW_MOODS.includes(mood.partner);
}

const styles = StyleSheet.create({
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
  meteo: {
    marginTop: 20,
    minHeight: 168,
    paddingTop: 20,
    paddingHorizontal: 20,
    borderRadius: 28,
    flexDirection: 'row',
    gap: 14,
    overflow: 'hidden',
    backgroundColor: colors.cream,
    ...CARD_SHADOW,
  },
  meteoTitle: {
    marginTop: 10,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 26,
    lineHeight: 29,
    color: colors.bordeaux,
  },
  meteoLine: {
    marginTop: 'auto',
    paddingTop: 12,
    fontFamily: 'Nunito_700Bold',
    fontSize: 13,
    color: colors.ink,
  },
  meteoArch: {
    alignSelf: 'flex-end',
    width: 96,
    height: 122,
    borderTopLeftRadius: 48,
    borderTopRightRadius: 48,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(201,168,106,.6)',
    backgroundColor: 'rgba(255,255,255,.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flame: {
    marginTop: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    ...CARD_SHADOW,
  },
  flameBubble: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(196,102,59,.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flameLabel: { fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.soft },
  flameValue: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 22,
    lineHeight: 25,
    color: colors.bordeaux,
  },
  presence: { fontFamily: 'Nunito_600SemiBold', fontSize: 12, color: colors.soft },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 15 },
  question: {
    marginTop: 12,
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 6,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    ...CARD_SHADOW,
  },
  questionText: {
    marginTop: 8,
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 22,
    lineHeight: 28,
    color: colors.ink,
  },
  questionCta: { marginTop: 2, height: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  questionCtaText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.bordeaux },
  ritual: {
    marginTop: 12,
    padding: 20,
    borderRadius: 20,
    backgroundColor: colors.bordeaux,
    shadowColor: colors.bordeaux,
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  ritualTitle: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    lineHeight: 31,
    color: colors.cream,
  },
  ritualLine: {
    marginTop: 6,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.cream,
  },
  ritualMorning: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(233,195,192,.35)',
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    color: colors.cream,
  },
  actions: { marginTop: 10, flexDirection: 'row', gap: TILE_GAP },
  count: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    alignItems: 'flex-start',
    ...CARD_SHADOW,
  },
  countGhost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  countBig: {
    marginTop: 10,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 34,
    lineHeight: 36,
    color: colors.bordeaux,
  },
  countUnit: { marginTop: 2, fontFamily: 'Nunito_700Bold', fontSize: 12, color: colors.soft },
  countLabel: {
    marginTop: 8,
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 14,
    lineHeight: 18,
    color: colors.ink,
  },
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
