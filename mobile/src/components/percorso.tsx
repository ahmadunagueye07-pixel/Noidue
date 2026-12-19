// Il vostro percorso (maquette 03 Oggi) : la carte sous les petits gestes, et
// la feuille avec les sept soirs, « Fatta stasera, insieme » et le riepilogo.
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { JourneyDTO } from '../api/types';
import { JOURNEY_PHRASE_MAX, journeyView, type StepState } from '../lib/journey';
import { colors } from '../theme/colors';
import { CaretRight, Check, Footprints, HouseLine } from './icons';
import { Sheet } from './sheet';

const DOT: Record<StepState, string> = {
  done: colors.sage,
  tonight: colors.terracottaText,
  todo: 'rgba(107,94,87,.16)',
};

export function JourneyCard({ journey, onOpen }: { journey: JourneyDTO; onOpen: () => void }) {
  const v = journeyView(journey);
  return (
    <>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionLabel}>Il vostro percorso</Text>
        <Text style={styles.sectionDay}>{v.dayLabel}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Il vostro percorso: ${journey.title}, ${v.dayLabel}. ${v.todayLabel}: ${v.todayText}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        <View style={styles.cardHead}>
          <View style={styles.bubble}>
            <Footprints size={20} color={colors.bordeaux} />
          </View>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {journey.title}
          </Text>
          <CaretRight size={16} color={colors.bordeaux} />
        </View>
        <View style={styles.dots}>
          {v.dots.map((d, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: DOT[d] }]} />
          ))}
        </View>
        <Text style={styles.todayLabel}>{v.todayLabel}</Text>
        <Text style={styles.todayText}>{v.todayText}</Text>
      </Pressable>
    </>
  );
}

export function JourneySheet({
  open,
  onClose,
  journey,
  busy,
  error,
  onMark,
}: {
  open: boolean;
  onClose: () => void;
  journey: JourneyDTO;
  busy: boolean;
  error: string | null;
  onMark: (phrase?: string) => void;
}) {
  const v = journeyView(journey);
  const [phrase, setPhrase] = useState('');
  return (
    <Sheet
      open={open}
      onClose={onClose}
      label={`Il vostro percorso · ${v.dayLabel}`}
      title={journey.title}
    >
      <Text style={styles.lead}>
        Una tappa ogni sera, accanto alla domanda. Bastano cinque minuti, in due.
      </Text>
      {v.recap ? (
        <View style={styles.recap}>
          <Text style={styles.recapLabel}>Il vostro riepilogo</Text>
          <Text style={styles.recapLine}>{v.recap.line}</Text>
          {v.recap.phrase ? (
            <>
              <Text style={styles.recapSmall}>La frase che avete salvato</Text>
              <Text style={styles.recapPhrase}>{`«${v.recap.phrase}»`}</Text>
            </>
          ) : null}
        </View>
      ) : null}
      <View style={{ marginTop: 14 }}>
        {v.rows.map((r) => (
          <View key={r.n} style={styles.row}>
            <View
              style={[
                styles.num,
                r.state === 'done' && { backgroundColor: colors.sage, borderWidth: 0 },
                r.state === 'tonight' && { backgroundColor: colors.terracottaText, borderWidth: 0 },
              ]}
              accessibilityLabel={r.state === 'done' ? 'Fatta' : `Sera ${r.n}`}
            >
              {r.state === 'done' ? (
                <Check size={14} color={colors.cream} weight="bold" />
              ) : (
                <Text style={[styles.numText, r.state === 'tonight' && { color: colors.cream }]}>
                  {r.n}
                </Text>
              )}
            </View>
            <View style={{ flex: 1, paddingTop: 3 }}>
              <Text style={styles.rowTitle}>{r.t}</Text>
              <Text style={styles.rowText}>{r.d}</Text>
            </View>
            {r.state === 'tonight' ? <Text style={styles.badge}>Stasera</Text> : null}
          </View>
        ))}
      </View>
      {v.canMark && v.lastEvening ? (
        <View style={{ marginTop: 10 }}>
          <Text style={styles.fieldLabel}>La frase che vi portate (facoltativo)</Text>
          <TextInput
            value={phrase}
            onChangeText={(t) => setPhrase(t.slice(0, JOURNEY_PHRASE_MAX))}
            placeholder="Es. Mi è piaciuto quando mi hai aspettata sveglio."
            placeholderTextColor="rgba(107,94,87,.7)"
            multiline
            maxLength={JOURNEY_PHRASE_MAX}
            style={styles.field}
            accessibilityLabel="La frase che vi portate"
          />
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {v.canMark ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy, disabled: busy }}
          disabled={busy}
          onPress={() => onMark(v.lastEvening && phrase.trim() ? phrase.trim() : undefined)}
          style={({ pressed }) => [styles.mark, (pressed || busy) && { opacity: 0.88 }]}
        >
          {busy ? (
            <ActivityIndicator color={colors.cream} />
          ) : (
            <Text style={styles.markText}>Fatta stasera, insieme</Text>
          )}
        </Pressable>
      ) : null}
      <View style={styles.next}>
        <HouseLine size={20} color={colors.bordeaux} />
        <Text style={styles.nextText}>
          {`Il prossimo percorso, dal ${v.next.date}: `}
          <Text style={{ fontFamily: 'Nunito_800ExtraBold' }}>{v.next.title}</Text>
          {`.${v.next.why ? ` ${v.next.why}` : ''}`}
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sectionHead: {
    marginTop: 22,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionLabel: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.soft,
  },
  sectionDay: { fontFamily: 'Nunito_700Bold', fontSize: 12, color: colors.soft },
  card: {
    marginTop: 10,
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 18,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  pressed: { backgroundColor: 'rgba(196,102,59,.08)' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(233,195,192,.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    flex: 1,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 26,
    lineHeight: 29,
    color: colors.bordeaux,
  },
  dots: { marginTop: 14, flexDirection: 'row', gap: 5 },
  dot: { flex: 1, height: 6, borderRadius: 3 },
  todayLabel: { marginTop: 12, fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.soft },
  todayText: {
    marginTop: 2,
    fontFamily: 'Nunito_700Bold',
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  lead: {
    marginTop: 6,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 21,
    color: colors.soft,
  },
  recap: {
    marginTop: 16,
    padding: 20,
    borderRadius: 20,
    backgroundColor: colors.bordeaux,
  },
  recapLabel: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.rose,
  },
  recapLine: {
    marginTop: 8,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 28,
    lineHeight: 31,
    color: colors.cream,
  },
  recapSmall: { marginTop: 12, fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.rose },
  recapPhrase: {
    marginTop: 4,
    fontFamily: 'CormorantGaramond_500Medium_Italic',
    fontSize: 21,
    lineHeight: 27,
    color: colors.cream,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(201,168,106,.3)',
  },
  num: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(107,94,87,.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  numText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 13, color: colors.soft },
  rowTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20, color: colors.ink },
  rowText: {
    marginTop: 2,
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 19,
    color: colors.soft,
  },
  badge: {
    marginTop: 3,
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(196,102,59,.14)',
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 12,
    lineHeight: 24,
    color: colors.bordeaux,
  },
  fieldLabel: { fontFamily: 'Nunito_700Bold', fontSize: 13, color: colors.soft },
  field: {
    marginTop: 6,
    minHeight: 72,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    backgroundColor: colors.white,
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  error: {
    marginTop: 10,
    fontFamily: 'Nunito_700Bold',
    fontSize: 14,
    lineHeight: 20,
    color: colors.bordeaux,
  },
  mark: {
    marginTop: 12,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.terracottaText,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.terracotta,
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
  },
  markText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 17, color: colors.cream },
  next: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(126,143,110,.14)',
  },
  nextText: {
    flex: 1,
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink,
  },
});
