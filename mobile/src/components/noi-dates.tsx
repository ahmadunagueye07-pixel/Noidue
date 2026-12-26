// « Le vostre date » dans Noi : la carte (l'anniversaire, les compleanni, les
// dates du couple et les fêtes italiennes, les plus proches d'abord) et ses deux
// feuilles. Les calculs et les saisies vivent dans lib/couple-dates.ts.
import { useEffect, useState } from 'react';
import { LayoutAnimation, Pressable, StyleSheet, Text, View } from 'react-native';
import type { DateBody } from '../api/couple-hooks';
import type { CoupleDateDTO } from '../api/types';
import { tileText } from '../lib/countdown';
import {
  birthdayInput,
  DATE_IDEAS,
  DATE_TITLE_MAX,
  dateInput,
  daysText,
  isEditable,
  toDayMonthInput,
  type DateKind,
  type DateRow,
} from '../lib/couple-dates';
import { colors } from '../theme/colors';
import { Cake, CaretRight, Trash } from './icons';
import { useReducedMotion } from './motion';
import { SectionHead } from './noi';
import { Chip, ConfirmDelete, Hint, sheetForm as f } from './noi-sheets';
import { COUNT_ICONS } from './oggi';
import { Sheet, sheet } from './sheet';
import { Field, PrimaryButton, TextButton } from './ui';

/** Rows shown before « Mostra tutte ». */
export const DATES_FIRST = 5;

const SHADOW = {
  shadowColor: colors.ink,
  shadowOpacity: 0.06,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 4 },
  elevation: 1,
} as const;

const ICON_BG: Record<DateKind, string> = {
  ANNIVERSARIO: 'rgba(233,195,192,.35)',
  MIO_COMPLEANNO: 'rgba(201,168,106,.2)',
  COMPLEANNO: 'rgba(201,168,106,.2)',
  DATA: 'rgba(233,195,192,.35)',
  FESTA: 'rgba(126,143,110,.17)',
};

function DateLine({
  row,
  first,
  onPress,
}: {
  row: DateRow;
  first: boolean;
  onPress: (() => void) | null;
}) {
  const I = COUNT_ICONS[row.icon];
  // The big number and its unit, as on Oggi's tiles.
  const count = tileText(row);
  const a11y = `${row.label}, ${row.when}. ${daysText(row.days)}`;
  const content = (
    <>
      <View style={[d.icon, { backgroundColor: ICON_BG[row.kind] }]}>
        <I size={18} color={row.kind === 'FESTA' ? colors.sage : colors.bordeaux} />
      </View>
      <View style={d.text}>
        <Text style={d.label} numberOfLines={2}>
          {row.label}
        </Text>
        <Text style={d.when}>{row.when}</Text>
      </View>
      <View style={d.count}>
        <Text style={[d.countBig, row.days <= 1 && { color: colors.terracottaText }]}>
          {count.big}
        </Text>
        {count.unit ? <Text style={d.countUnit}>{count.unit}</Text> : null}
      </View>
      {/* Only what can change has a caret; the others keep its room, aligned. */}
      <View style={d.caret}>{onPress ? <CaretRight size={14} color={colors.soft} /> : null}</View>
    </>
  );
  if (!onPress)
    return (
      <View accessible accessibilityLabel={a11y} style={[d.row, !first && d.sep]}>
        {content}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint={row.kind === 'ANNIVERSARIO' ? 'Modifica la vostra storia' : 'Modifica'}
      onPress={onPress}
      style={({ pressed }) => [
        d.row,
        !first && d.sep,
        pressed && { backgroundColor: 'rgba(110,36,52,.05)' },
      ]}
    >
      {content}
    </Pressable>
  );
}

export function DatesCard({
  rows,
  canAdd,
  askBirthday,
  partnerName,
  onAdd,
  onOpen,
  onBirthday,
}: {
  rows: DateRow[];
  /** Room for one more date of the couple (20 at most). */
  canAdd: boolean;
  /** My birthday is missing: a soft row offers to add it. */
  askBirthday: boolean;
  partnerName: string;
  onAdd: () => void;
  /** A row that can change (isEditable) was touched. */
  onOpen: (row: DateRow) => void;
  onBirthday: () => void;
}) {
  const [all, setAll] = useState(false);
  const reduceMotion = useReducedMotion();
  const shown = all ? rows : rows.slice(0, DATES_FIRST);
  const toggle = () => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setAll(!all);
  };
  return (
    <>
      <SectionHead
        title="Le vostre date"
        addLabel="Aggiungi una data"
        onAdd={canAdd ? onAdd : null}
      />
      <View style={d.card}>
        <View style={d.inner}>
          {shown.map((r, i) => (
            <DateLine
              key={r.key}
              row={r}
              first={i === 0}
              onPress={isEditable(r) ? () => onOpen(r) : null}
            />
          ))}
          {askBirthday ? (
            <Pressable
              accessibilityRole="button"
              onPress={onBirthday}
              style={({ pressed }) => [
                d.row,
                shown.length > 0 && d.sep,
                pressed && { backgroundColor: 'rgba(110,36,52,.05)' },
              ]}
            >
              <View style={[d.icon, d.askIcon]}>
                <Cake size={18} color={colors.bordeaux} />
              </View>
              <View style={d.text}>
                <Text style={d.askLabel}>Aggiungi il tuo compleanno</Text>
                <Text style={d.when}>{`Solo giorno e mese. Lo vedrà anche ${partnerName}.`}</Text>
              </View>
              <View style={d.caret}>
                <CaretRight size={14} color={colors.soft} />
              </View>
            </Pressable>
          ) : null}
          {rows.length > DATES_FIRST ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: all }}
              onPress={toggle}
              style={({ pressed }) => [
                d.more,
                d.sep,
                pressed && { backgroundColor: 'rgba(110,36,52,.05)' },
              ]}
            >
              <Text style={d.moreText}>
                {all ? 'Mostra meno' : `Mostra tutte (${rows.length})`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </>
  );
}

// ── Une date du couple ─────────────────────────────────────────────────────

export function DateSheet({
  open,
  onClose,
  date,
  today,
  busy,
  onSave,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  /** null = a new date. */
  date: CoupleDateDTO | null;
  today: string;
  busy: boolean;
  onSave: (v: DateBody) => void;
  onDelete: (id: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState('');
  const [hint, setHint] = useState('');
  useEffect(() => {
    if (!open) return;
    setTitle(date?.title ?? '');
    setWhen(date ? toDayMonthInput(date.monthDay, date.year) : '');
    setHint('');
  }, [open, date]);

  const save = () => {
    const r = dateInput(title, when, today);
    if (!r.ok) return setHint(r.error);
    onSave(r.value);
  };

  return (
    <Sheet open={open} onClose={onClose} title={date ? 'La vostra data' : 'Una data da ricordare'}>
      <Text style={sheet.sub}>
        {date ? 'Solo per voi due.' : 'Solo per voi due, con un promemoria il giorno prima.'}
      </Text>
      {!date ? (
        <View style={f.chips}>
          {DATE_IDEAS.map((idea) => (
            <Chip
              key={idea}
              label={idea}
              on={title === idea}
              onPress={() => {
                setTitle(idea);
                setHint('');
              }}
            />
          ))}
        </View>
      ) : null}
      <View style={f.fields}>
        <Field
          label="Che cosa festeggiate"
          value={title}
          onChangeText={(v) => {
            setTitle(v.slice(0, DATE_TITLE_MAX));
            setHint('');
          }}
          placeholder="Es. Il primo bacio"
          maxLength={DATE_TITLE_MAX}
        />
        <Field
          label="Il giorno"
          value={when}
          onChangeText={(v) => {
            setWhen(v);
            setHint('');
          }}
          placeholder="Es. 14/02 o 14/02/2019"
          keyboardType="numbers-and-punctuation"
          maxLength={10}
        />
        <Text style={f.note}>{"L'anno è facoltativo."}</Text>
      </View>
      <Hint text={hint} />
      <PrimaryButton
        label={date ? 'Salva' : 'Aggiungi la data'}
        onPress={save}
        busy={busy}
        style={{ marginTop: 18 }}
      />
      {date ? (
        <ConfirmDelete
          label="Elimina la data"
          question={`Eliminare «${date.title}»? Sparisce da entrambi i telefoni.`}
          onConfirm={() => onDelete(date.id)}
        />
      ) : null}
    </Sheet>
  );
}

// ── Mon compleanno ─────────────────────────────────────────────────────────

export function BirthdaySheet({
  open,
  onClose,
  birthday,
  partnerName,
  busy,
  onSave,
  onRemove,
}: {
  open: boolean;
  onClose: () => void;
  /** `MM-DD`, or null when not given. */
  birthday: string | null;
  partnerName: string;
  busy: boolean;
  onSave: (monthDay: string) => void;
  onRemove: () => void;
}) {
  const [text, setText] = useState('');
  const [hint, setHint] = useState('');
  useEffect(() => {
    if (!open) return;
    setText(birthday ? toDayMonthInput(birthday) : '');
    setHint('');
  }, [open, birthday]);

  const save = () => {
    const r = birthdayInput(text);
    if (!r.ok) return setHint(r.error);
    onSave(r.value);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Il tuo compleanno">
      <Text style={sheet.sub}>
        {`Solo giorno e mese, mai l'anno. Lo vede anche ${partnerName}, con un promemoria il giorno prima.`}
      </Text>
      <View style={f.fields}>
        <Field
          label="Giorno e mese"
          value={text}
          onChangeText={(v) => {
            setText(v);
            setHint('');
          }}
          placeholder="Es. 07/03"
          keyboardType="numbers-and-punctuation"
          maxLength={10}
        />
      </View>
      <Hint text={hint} />
      <PrimaryButton label="Salva" onPress={save} busy={busy} style={{ marginTop: 18 }} />
      {birthday ? (
        <TextButton
          label="Rimuovi il compleanno"
          icon={Trash}
          onPress={onRemove}
          style={f.delete}
        />
      ) : null}
    </Sheet>
  );
}

const d = StyleSheet.create({
  card: {
    marginTop: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.35)',
    backgroundColor: colors.white,
    ...SHADOW,
  },
  // The rows' pressed colour stays inside the rounded corners (the shadow stays outside).
  inner: { borderRadius: 19, overflow: 'hidden' },
  row: {
    minHeight: 60,
    paddingVertical: 10,
    paddingLeft: 16,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sep: { borderTopWidth: 1, borderTopColor: 'rgba(201,168,106,.25)' },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askIcon: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(201,168,106,.75)',
    backgroundColor: colors.creamWarm,
  },
  text: { flex: 1, minWidth: 0 },
  label: { fontFamily: 'Nunito_700Bold', fontSize: 15, lineHeight: 20, color: colors.ink },
  askLabel: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 15,
    lineHeight: 20,
    color: colors.bordeaux,
  },
  when: {
    marginTop: 1,
    fontFamily: 'Nunito_400Regular',
    fontSize: 12,
    lineHeight: 17,
    color: colors.soft,
  },
  count: { minWidth: 44, alignItems: 'flex-end' },
  countBig: {
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 26,
    lineHeight: 28,
    color: colors.bordeaux,
  },
  countUnit: { fontFamily: 'Nunito_700Bold', fontSize: 12, lineHeight: 15, color: colors.soft },
  caret: { width: 14, alignItems: 'center' },
  more: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, color: colors.bordeaux },
});
