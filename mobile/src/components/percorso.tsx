// Il vostro percorso (maquette 03 Oggi) : la feuille avec les sept soirs,
// « Fatta stasera, insieme » et le riepilogo. Sa ligne est dans oggi.tsx.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { JourneyDTO } from '../api/types';
import { JOURNEY_PHRASE_MAX, journeyView } from '../lib/journey';
import { colors } from '../theme/colors';
import { font, type } from '../theme/type';
import { form } from './form';
import { Check, HouseLine } from './icons';
import { Sheet } from './sheet';
import { PrimaryButton } from './ui';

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
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={[styles.numText, r.state === 'tonight' && { color: colors.cream }]}
                >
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
          <Text style={form.label}>Una frase da portare con voi (facoltativo)</Text>
          <TextInput
            value={phrase}
            onChangeText={(t) => setPhrase(t.slice(0, JOURNEY_PHRASE_MAX))}
            placeholder="Es. Mi è piaciuto quando abbiamo riso in cucina."
            placeholderTextColor={colors.soft}
            multiline
            maxLength={JOURNEY_PHRASE_MAX}
            style={styles.field}
            accessibilityLabel="Una frase da portare con voi"
          />
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {v.canMark ? (
        <PrimaryButton
          label="Fatta stasera, insieme"
          busy={busy}
          onPress={() => onMark(v.lastEvening && phrase.trim() ? phrase.trim() : undefined)}
          style={{ marginTop: 14 }}
        />
      ) : null}
      <View style={styles.next}>
        <HouseLine size={20} color={colors.bordeaux} />
        <Text style={styles.nextText}>
          {`Il prossimo percorso, dal ${v.next.date}: `}
          <Text style={{ fontFamily: font.bold }}>{v.next.title}</Text>
          {`.${v.next.why ? ` ${v.next.why}` : ''}`}
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lead: { ...type.text, marginTop: 6, color: colors.soft },
  recap: {
    marginTop: 16,
    padding: 20,
    borderRadius: 20,
    backgroundColor: colors.bordeaux,
  },
  recapLabel: { ...type.label, color: colors.rose },
  recapLine: { ...type.title, marginTop: 8, color: colors.cream },
  recapSmall: { ...type.smallStrong, marginTop: 12, color: colors.rose },
  recapPhrase: { ...type.quote, marginTop: 4, color: colors.cream },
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
  numText: { ...type.label, color: colors.soft },
  rowTitle: { ...type.bodyBold, color: colors.ink },
  rowText: { ...type.text, marginTop: 2, color: colors.soft },
  badge: {
    ...type.label,
    marginTop: 3,
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(196,102,59,.14)',
    color: colors.bordeaux,
  },
  field: {
    ...type.body,
    marginTop: 6,
    minHeight: 72,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    backgroundColor: colors.white,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  error: { ...type.textStrong, marginTop: 10, color: colors.bordeaux },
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
  nextText: { ...type.text, flex: 1, color: colors.ink },
});
