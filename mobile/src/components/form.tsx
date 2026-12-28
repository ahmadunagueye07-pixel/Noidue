// Les petites pièces des feuilles à remplir et des filtres : un rappel, un choix,
// une suppression qui se confirme. Une seule de chaque, partout.
import type { Icon } from 'phosphor-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, TOUCH } from '../theme/colors';
import { type } from '../theme/type';
import { Trash } from './icons';
import { Press } from './press';
import { TextButton } from './ui';

/** What is missing, said under the fields. */
export function Hint({ text }: { text: string }) {
  return text ? (
    <Text accessibilityRole="alert" style={form.hint}>
      {text}
    </Text>
  ) : null;
}

/** A choice among a few. Bordeaux once chosen: terracotta is for the one thing to do. */
export function Chip({
  label,
  on,
  onPress,
  icon: I,
  dot,
  a11y,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  icon?: Icon;
  dot?: string;
  /** Said in full, when the label alone is not enough. */
  a11y?: string;
}) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[form.chip, on && form.chipOn]}
    >
      {I ? <I size={18} color={on ? colors.cream : colors.bordeaux} /> : null}
      {dot ? <View style={[form.dot, { backgroundColor: on ? colors.cream : dot }]} /> : null}
      <Text style={[form.chipText, on && { color: colors.cream }]} numberOfLines={1}>
        {label}
      </Text>
    </Press>
  );
}

/** Asked in place: what goes away, a way to do it, a way back. */
export function ConfirmBox({
  question,
  yes = 'Elimina',
  busy,
  onConfirm,
  onCancel,
}: {
  question: string;
  /** The verb of the question, said again on the button. */
  yes?: string | undefined;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <View style={form.confirm}>
      <Text style={form.confirmText}>{question}</Text>
      <View style={form.confirmRow}>
        <Press
          accessibilityRole="button"
          accessibilityState={{ busy: !!busy }}
          disabled={busy}
          onPress={onConfirm}
          style={form.confirmYes}
        >
          <Text style={form.confirmYesText}>{busy ? 'Un attimo…' : yes}</Text>
        </Press>
        <TextButton label="Annulla" onPress={onCancel} />
      </View>
    </View>
  );
}

/** A destructive action that asks once, inside the sheet. */
export function ConfirmDelete({
  label,
  question,
  yes,
  onConfirm,
}: {
  label: string;
  question: string;
  yes?: string;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  return asking ? (
    <ConfirmBox
      question={question}
      yes={yes}
      onConfirm={onConfirm}
      onCancel={() => setAsking(false)}
    />
  ) : (
    <TextButton label={label} icon={Trash} onPress={() => setAsking(true)} style={form.delete} />
  );
}

export const form = StyleSheet.create({
  fields: { marginTop: 14, gap: 16 },
  label: { ...type.smallStrong, color: colors.inkSoft },
  note: { ...type.small, marginTop: -8, color: colors.soft },
  hint: { ...type.textStrong, marginTop: 14, color: colors.bordeaux },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: {
    minHeight: TOUCH,
    maxWidth: '100%',
    paddingHorizontal: 16,
    borderRadius: TOUCH / 2,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipOn: { backgroundColor: colors.bordeaux, borderColor: colors.bordeaux },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { ...type.textStrong, flexShrink: 1, color: colors.bordeaux },
  delete: { marginTop: 8, alignSelf: 'center' },
  confirm: {
    marginTop: 16,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.creamWarm,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
  },
  confirmText: { ...type.textStrong, color: colors.ink },
  confirmRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  confirmYes: {
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: 24,
    backgroundColor: colors.bordeaux,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmYesText: { ...type.textBold, color: colors.cream },
});
