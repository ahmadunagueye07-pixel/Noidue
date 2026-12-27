// La page d'un cœur : on touche un fil, ou son jour, et la soirée revient. Une
// fois la semaine finie, son bulletin. Les règles et les textes sont dans
// lib/collezione.ts, le dessin dans filo.tsx.
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BulletinDTO } from '../api/types';
import { bulletinLines, type DayButton, type EveningView } from '../lib/collezione';
import { messageFor } from '../lib/errors.it';
import { HEART_BOX, threadAt, type Weave } from '../lib/filo';
import { colors } from '../theme/colors';
import { Cuore, cuoreHeight } from './filo';
import { TextButton } from './ui';

/** The heart under the finger: `onTouch` gets the evening (0 = Monday), or null beside its threads. */
export function TouchHeart({
  weave,
  width,
  lit,
  onTouch,
}: {
  weave: Weave;
  width: number;
  lit: number | null;
  onTouch: (evening: number | null) => void;
}) {
  const unit = HEART_BOX.width / width;
  return (
    // For the eyes and the finger: a screen reader has the seven days below.
    <View
      style={{ width, height: cuoreHeight(width), alignSelf: 'center' }}
      onStartShouldSetResponder={() => true}
      onResponderRelease={({ nativeEvent: { locationX, locationY } }) =>
        onTouch(
          threadAt(HEART_BOX.x + locationX * unit, HEART_BOX.y + locationY * unit, weave)?.index ??
            null,
        )
      }
    >
      <Cuore weave={weave} width={width} live lit={lit} />
    </View>
  );
}

export function WeekDays({
  days,
  selected,
  onSelect,
}: {
  days: readonly DayButton[];
  selected: string | null;
  onSelect: (day: string) => void;
}) {
  return (
    <View style={styles.days}>
      {days.map((d) => {
        const on = d.day === selected;
        return (
          <Pressable
            key={d.day}
            accessibilityRole="button"
            accessibilityLabel={d.said}
            accessibilityState={{ selected: on, disabled: !d.open }}
            disabled={!d.open}
            onPress={() => onSelect(d.day)}
            style={({ pressed }) => [styles.day, (on || pressed) && styles.dayOn]}
          >
            <Text
              style={[styles.letter, !d.open && styles.letterOff, on && { color: colors.bordeaux }]}
            >
              {d.letter}
            </Text>
            <View style={styles.dots}>
              {d.dots.map((color, i) => (
                <View key={i} style={[styles.dot, color ? { backgroundColor: color } : null]} />
              ))}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function PinkCard({ children }: { children: ReactNode }) {
  return (
    <View accessibilityLiveRegion="polite" style={styles.evening}>
      {children}
    </View>
  );
}

/** The evening a thread brings back; tonight's leads to Domanda. */
export function EveningCard({ view, onDomanda }: { view: EveningView; onDomanda: () => void }) {
  return (
    <PinkCard>
      <Text accessibilityRole="header" style={styles.date}>
        {view.title}
      </Text>
      {view.weather ? <Text style={styles.weather}>{view.weather}</Text> : null}
      {view.question ? <Text style={styles.question}>{view.question}</Text> : null}
      {view.answers.map((a) => (
        <Text key={a.name} style={styles.answer}>
          {`${a.name}: «${a.text}»`}
        </Text>
      ))}
      {view.note ? <Text style={styles.note}>{view.note}</Text> : null}
      {view.tonight ? (
        <TextButton label="Apri la domanda" onPress={onDomanda} style={styles.open} />
      ) : null}
    </PinkCard>
  );
}

/** The evening is still on its way from the server, or cannot come. */
export function EveningOnItsWay({
  title,
  problem,
  onRetry,
}: {
  title: string;
  /** Code of the error. */
  problem: string | null;
  onRetry: () => void;
}) {
  return (
    <PinkCard>
      <Text accessibilityRole="header" style={styles.date}>
        {title}
      </Text>
      {problem ? (
        <>
          <Text style={styles.note}>
            {problem === 'OFFLINE'
              ? 'Per rileggere quella sera serve la rete. Le risposte sono al sicuro.'
              : messageFor(problem)}
          </Text>
          <TextButton label="Riprova" onPress={onRetry} style={styles.open} />
        </>
      ) : (
        <ActivityIndicator color={colors.terracotta} style={{ marginTop: 14, marginBottom: 6 }} />
      )}
    </PinkCard>
  );
}

export function BulletinCard({
  bulletin,
  week,
  today,
}: {
  bulletin: BulletinDTO;
  week: string;
  today: string;
}) {
  return (
    <View style={styles.bulletin}>
      <Text accessibilityRole="header" style={styles.date}>
        Il bollettino della domenica
      </Text>
      <Text style={styles.told}>{bulletin.text}</Text>
      {bulletinLines(bulletin, week, today).map((line) => (
        <Text key={line} style={styles.line}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const BLUSH = '#f3d9d3';

const styles = StyleSheet.create({
  days: {
    marginTop: 10,
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
    flexDirection: 'row',
  },
  day: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  dayOn: { backgroundColor: BLUSH },
  letter: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 18, color: colors.soft },
  letterOff: { color: '#a99a8f' },
  dots: { flexDirection: 'row', gap: 3 },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1,
    borderColor: 'rgba(80,35,30,.28)',
  },
  evening: { marginTop: 12, padding: 16, borderRadius: 20, backgroundColor: BLUSH },
  date: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20, color: colors.ink },
  weather: {
    marginTop: 2,
    fontFamily: 'Nunito_600SemiBold',
    fontSize: 14,
    lineHeight: 19,
    color: colors.inkSoft,
  },
  question: {
    marginTop: 8,
    marginBottom: 4,
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 22,
    lineHeight: 26,
    color: colors.bordeaux,
  },
  answer: {
    marginTop: 4,
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  note: {
    marginTop: 6,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkSoft,
  },
  // Its own height is for the finger: the card keeps the same space around it.
  open: { marginTop: 2, marginBottom: -10, marginLeft: -16, alignSelf: 'flex-start' },
  bulletin: {
    marginTop: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.creamWarm,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.4)',
  },
  told: {
    marginTop: 4,
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 23,
    lineHeight: 27,
    color: colors.bordeaux,
  },
  line: {
    marginTop: 8,
    fontFamily: 'Nunito_400Regular',
    fontSize: 15,
    lineHeight: 21,
    color: colors.inkSoft,
  },
});
