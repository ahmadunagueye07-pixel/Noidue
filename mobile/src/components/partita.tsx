// Une partie à deux, en plein écran (maquette 06 « Partita ») : le cadre et
// les pièces que tous les jeux partagent.
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, TOUCH } from '../theme/colors';
import { type } from '../theme/type';
import { Avatar } from './avatar';
import { PageFooter, RoundButton } from './header';
import { ChatCircle, CheckCircle, X } from './icons';
import { useReducedMotion } from './motion';
import { Bone, Pulse } from './skeleton';

export interface Names {
  me: string;
  partner: string;
}

/** A cross, where I am, a thin gold line, the content, and one button below. */
export function GameFrame({
  label,
  progress = 0,
  onClose,
  scroll = true,
  footer,
  children,
}: {
  label: string;
  /** 0 to 1. */
  progress?: number;
  onClose: () => void;
  /** False while a finger draws: the page must not move under it. */
  scroll?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  // Another question, or the result: it starts at the top.
  useEffect(() => page.current?.scrollTo({ y: 0, animated: false }), [label]);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior="padding">
      <View style={[st.top, { paddingTop: insets.top + 8 }]}>
        <RoundButton icon={X} label="Chiudi" onPress={onClose} />
        <Text style={st.topLabel} numberOfLines={1}>
          {label}
        </Text>
        <View style={{ width: TOUCH }} />
      </View>
      <View style={st.track}>
        <View style={[st.fill, { width: `${Math.round(Math.min(1, progress) * 100)}%` }]} />
      </View>
      <ScrollView
        ref={page}
        scrollEnabled={scroll}
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[st.scroll, { paddingBottom: footer ? 24 : insets.bottom + 32 }]}
      >
        {children}
      </ScrollView>
      {footer ? <PageFooter>{footer}</PageFooter> : null}
    </KeyboardAvoidingView>
  );
}

export function PartitaSkeleton() {
  return (
    <Pulse style={{ gap: 14 }}>
      <Bone h={14} w={96} />
      <Bone h={34} w="86%" />
      <Bone h={34} w="58%" style={{ marginBottom: 8 }} />
      {[0, 1, 2].map((i) => (
        <Bone key={i} h={64} r={20} />
      ))}
    </Pulse>
  );
}

/** Appears softly; a new `key` plays it again. */
export function FadeIn({ children, ms = 220 }: { children: ReactNode; ms?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const reduce = useReducedMotion();
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: ms, useNativeDriver: true }).start();
  }, [v, ms]);
  return (
    <Animated.View
      style={{
        opacity: v,
        transform: reduce
          ? []
          : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** One answer among others. */
export function Option({
  mark,
  text,
  on,
  onPress,
}: {
  /** What the round bubble holds: a letter, or nothing. */
  mark: string;
  text: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={text}
      onPress={onPress}
      style={({ pressed }) => [st.opt, pressed && st.pressed, on && st.optOn]}
    >
      <View style={[st.mark, on && st.markOn]}>
        <Text style={[st.markText, on && { color: colors.cream }]}>{mark}</Text>
      </View>
      <Text style={st.optText}>{text}</Text>
    </Pressable>
  );
}

/** A small round, a name, and what this person answered. */
export function AnswerBox({
  who,
  me,
  title,
  children,
}: {
  who: string;
  me: boolean;
  /** « La tua risposta », « Marco ha pensato »; the name alone otherwise. */
  title?: string;
  children: ReactNode;
}) {
  return (
    <View style={st.answer}>
      <View style={st.answerHead}>
        <Avatar name={who} who={me ? 'me' : 'partner'} />
        <Text style={st.answerName}>{title ?? who}</Text>
      </View>
      {children}
    </View>
  );
}

/** One of my choices, in a list: the question in small, my answer below. */
export function ChoiceRow({
  question,
  answer,
  children,
}: {
  question: string;
  answer: string;
  /** What the row can do, on the right. */
  children?: ReactNode;
}) {
  return (
    <View style={st.row}>
      <View style={{ flex: 1 }}>
        <Text style={st.rowQuestion}>{question}</Text>
        <Text style={st.rowAnswer}>{answer}</Text>
      </View>
      {children}
    </View>
  );
}

export function MatchStrip({ same, text }: { same: boolean; text: string }) {
  return (
    <View
      style={[
        st.match,
        { backgroundColor: same ? 'rgba(126,143,110,.14)' : 'rgba(233,195,192,.35)' },
      ]}
    >
      {same ? (
        <CheckCircle size={20} color={colors.sage} />
      ) : (
        <ChatCircle size={20} color={colors.bordeaux} />
      )}
      <Text style={st.matchText}>{text}</Text>
    </View>
  );
}

export const partitaText = StyleSheet.create({
  h1: { ...type.hero, color: colors.bordeaux },
  question: { ...type.page, color: colors.bordeaux },
  over: { ...type.label, marginBottom: 6, color: colors.bordeaux },
  lead: { ...type.body, marginTop: 10, color: colors.ink },
  hint: { ...type.text, marginTop: 16, color: colors.soft },
  said: { ...type.quote, marginTop: 10, color: colors.ink },
  small: { ...type.body, color: colors.ink },
  strong: { ...type.textBold, color: colors.ink },
});

const st = StyleSheet.create({
  top: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topLabel: { ...type.label, flex: 1, textAlign: 'center', color: colors.soft },
  track: {
    marginTop: 12,
    marginHorizontal: 20,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(201,168,106,.3)',
  },
  fill: { height: 3, borderRadius: 2, backgroundColor: colors.gold },
  scroll: { flexGrow: 1, paddingTop: 24, paddingHorizontal: 20 },
  opt: {
    marginTop: 12,
    minHeight: 64,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.5)',
    backgroundColor: colors.white,
  },
  pressed: { backgroundColor: 'rgba(196,102,59,.08)' },
  optOn: { borderColor: colors.terracottaText, backgroundColor: 'rgba(196,102,59,.08)' },
  mark: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(110,36,52,.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markOn: { borderColor: colors.terracottaText, backgroundColor: colors.terracottaText },
  markText: { ...type.textBold, color: colors.bordeaux },
  optText: { ...type.bodyBold, flex: 1, color: colors.ink },
  answer: {
    marginTop: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
  },
  answerHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  answerName: { ...type.textBold, flex: 1, color: colors.ink },
  row: {
    minHeight: 64,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(201,168,106,.3)',
  },
  rowQuestion: { ...type.text, color: colors.soft },
  rowAnswer: { ...type.textBold, marginTop: 2, color: colors.ink },
  match: {
    marginTop: 14,
    padding: 14,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  matchText: { ...type.textBold, flex: 1, color: colors.ink },
});
