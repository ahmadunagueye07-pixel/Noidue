// Feuilles de Noi : projet, tappa, fondo, histoire du couple, cycle et
// consentement au partage. Les règles de saisie vivent dans lib/noi-forms.ts.
// Hint, Chip, ConfirmDelete et leurs styles servent aussi aux feuilles des dates.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NewProject, ProjectPatch, StepInput, StoryPatch } from '../api/couple-hooks';
import type { LifeProjectDTO, Partner, ProjectStepDTO, ProjectType } from '../api/types';
import { CYCLE_DEFAULT, CYCLE_MAX, CYCLE_MIN, type CycleData } from '../lib/cycle';
import { toDateInput } from '../lib/dates';
import { formatEuro } from '../lib/money';
import { fundLine, hasFund, quandoText, targetFromQuando } from '../lib/noi';
import {
  amountText,
  changed,
  cycleInput,
  fundPatch,
  projectPatch,
  storyInput,
} from '../lib/noi-forms';
import { PROJECTS } from '../lib/projects';
import { colors } from '../theme/colors';
import { Minus, Plus, Trash } from './icons';
import { PROJECT_ICON } from './noi';
import { Sheet, sheet } from './sheet';
import { Field, PrimaryButton, TextButton } from './ui';

export function Hint({ text }: { text: string }) {
  return text ? (
    <Text accessibilityRole="alert" style={f.hint}>
      {text}
    </Text>
  ) : null;
}

export function Chip({
  label,
  on,
  onPress,
  dot,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  dot?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[f.chip, on && f.chipOn]}
    >
      {dot ? <View style={[f.chipDot, { backgroundColor: on ? colors.cream : dot }]} /> : null}
      <Text style={[f.chipText, on && { color: colors.cream }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A destructive action that asks once, inside the sheet. */
export function ConfirmDelete({
  label,
  question,
  onConfirm,
}: {
  label: string;
  question: string;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <TextButton label={label} icon={Trash} onPress={() => setAsking(true)} style={f.delete} />
    );
  return (
    <View style={f.confirm}>
      <Text style={f.confirmText}>{question}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
        <Pressable accessibilityRole="button" onPress={onConfirm} style={f.confirmYes}>
          <Text style={f.confirmYesText}>Elimina</Text>
        </Pressable>
        <TextButton label="Annulla" onPress={() => setAsking(false)} />
      </View>
    </View>
  );
}

// ── Projet ─────────────────────────────────────────────────────────────────

const NAME: Record<ProjectType, string> = Object.fromEntries(
  PROJECTS.map((p) => [p.type, p.name]),
) as Record<ProjectType, string>;

export function ProjectSheet({
  open,
  onClose,
  project,
  busy,
  onCreate,
  onUpdate,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  /** null = a new project. */
  project: LifeProjectDTO | null;
  busy: boolean;
  onCreate: (p: NewProject) => void;
  onUpdate: (id: string, patch: ProjectPatch) => void;
  onDelete: (id: string) => void;
}) {
  const [type, setType] = useState<ProjectType>('VIAGGIO');
  const [title, setTitle] = useState('');
  const [quando, setQuando] = useState('');
  const [first, setFirst] = useState('');
  const [hint, setHint] = useState('');
  useEffect(() => {
    if (!open) return;
    setType(project?.type ?? 'VIAGGIO');
    setTitle(project?.title ?? NAME.VIAGGIO);
    setQuando(project ? quandoText(project) : '');
    setFirst('');
    setHint('');
  }, [open, project]);
  const def = PROJECTS.find((p) => p.type === type)!;

  const pick = (t: ProjectType) => {
    // The name follows the type until it is typed by hand.
    if (!title.trim() || title === NAME[type]) setTitle(t === 'ALTRO' ? '' : NAME[t]);
    setType(t);
  };

  const save = () => {
    const name = title.trim();
    if (!name) return setHint('Dategli un nome.');
    if (!project)
      return onCreate({
        type,
        title: name,
        ...targetFromQuando(quando),
        firstStep: first.trim() || null,
      });
    const patch = projectPatch({ title: name, quando }, project);
    if (patch) onUpdate(project.id, patch);
    else onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={project ? 'Il progetto' : 'Un nuovo progetto'}>
      {!project ? (
        <View style={f.chips}>
          {PROJECTS.map((p) => {
            const I = PROJECT_ICON[p.type];
            const on = p.type === type;
            return (
              <Pressable
                key={p.type}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => pick(p.type)}
                style={[f.chip, on && f.chipOn]}
              >
                <I size={16} color={on ? colors.cream : colors.bordeaux} />
                <Text style={[f.chipText, on && { color: colors.cream }]}>{p.name}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <View style={f.fields}>
        <Field
          label="Nome"
          value={title}
          onChangeText={(v) => {
            setTitle(v.slice(0, 60));
            setHint('');
          }}
          placeholder={type === 'ALTRO' ? 'Es. un cane' : NAME[type]}
          maxLength={60}
        />
        <Field
          label="Quando"
          value={quando}
          onChangeText={(v) => setQuando(v.slice(0, 60))}
          placeholder={def.phQ}
          maxLength={60}
        />
        <Text style={f.note}>Con una data precisa (14/02/2027) parte il conto alla rovescia.</Text>
        {!project ? (
          <Field
            label="Il primo passo (facoltativo)"
            value={first}
            onChangeText={(v) => setFirst(v.slice(0, 120))}
            placeholder={def.phP}
            maxLength={120}
          />
        ) : null}
      </View>
      <Hint text={hint} />
      <PrimaryButton
        label={project ? 'Salva' : 'Aggiungi il progetto'}
        onPress={save}
        busy={busy}
        style={{ marginTop: 18 }}
      />
      {project ? (
        <ConfirmDelete
          label="Elimina il progetto"
          question={`Eliminare «${project.title}»? Tappe e fondo spariscono da entrambi i telefoni.`}
          onConfirm={() => onDelete(project.id)}
        />
      ) : null}
    </Sheet>
  );
}

// ── Tappa ──────────────────────────────────────────────────────────────────

export function StepSheet({
  open,
  onClose,
  step,
  me,
  partner,
  busy,
  onAdd,
  onUpdate,
  onToggleDone,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  /** null = a new step. */
  step: ProjectStepDTO | null;
  me: Partner;
  partner: Partner | null;
  busy: boolean;
  onAdd: (input: StepInput) => void;
  onUpdate: (patch: Partial<StepInput>) => void;
  onToggleDone: (done: boolean) => void;
  onDelete: () => void;
}) {
  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState<string | null>(null);
  const [due, setDue] = useState('');
  const [hint, setHint] = useState('');
  useEffect(() => {
    if (!open) return;
    setTitle(step?.title ?? '');
    setOwner(step?.ownerId ?? null);
    setDue(step?.dueLabel ?? '');
    setHint('');
  }, [open, step]);

  const save = () => {
    const t = title.trim();
    if (!t) return setHint('Scrivi la tappa, anche in due parole.');
    const input: StepInput = { title: t, ownerId: owner, dueLabel: due.trim() || null };
    if (!step) return onAdd(input);
    const { title: was, ownerId, dueLabel } = step;
    const patch = changed<StepInput>({ title: was, ownerId, dueLabel }, input);
    if (patch) onUpdate(patch);
    else onClose();
  };

  const people: { id: string | null; label: string; dot: string }[] = [
    { id: null, label: 'Insieme', dot: colors.sage },
    { id: me.id, label: me.firstName || 'Tu', dot: colors.terracotta },
    ...(partner
      ? [{ id: partner.id, label: partner.firstName || 'Partner', dot: colors.bordeaux }]
      : []),
  ];

  return (
    <Sheet open={open} onClose={onClose} title={step ? 'La tappa' : 'Una nuova tappa'}>
      <View style={f.fields}>
        <Field
          label="Che cosa"
          value={title}
          onChangeText={(v) => {
            setTitle(v.slice(0, 120));
            setHint('');
          }}
          placeholder="Es. scegliere il fotografo"
          maxLength={120}
        />
        <View style={{ gap: 6 }}>
          <Text style={f.label}>Chi se ne occupa</Text>
          <View style={f.chips}>
            {people.map((p) => (
              <Chip
                key={p.id ?? 'insieme'}
                label={p.label}
                dot={p.dot}
                on={owner === p.id}
                onPress={() => setOwner(p.id)}
              />
            ))}
          </View>
        </View>
        <Field
          label="Entro quando (facoltativo)"
          value={due}
          onChangeText={(v) => setDue(v.slice(0, 30))}
          placeholder="Es. gennaio"
          maxLength={30}
        />
      </View>
      <Hint text={hint} />
      <PrimaryButton
        label={step ? 'Salva' : 'Aggiungi la tappa'}
        onPress={save}
        busy={busy}
        style={{ marginTop: 18 }}
      />
      {step ? (
        <>
          <TextButton
            label={step.done ? 'Segna come da fare' : 'Segna come fatto'}
            onPress={() => onToggleDone(!step.done)}
            style={{ marginTop: 4 }}
          />
          <ConfirmDelete
            label="Elimina la tappa"
            question={`Eliminare «${step.title}»?`}
            onConfirm={onDelete}
          />
        </>
      ) : null}
    </Sheet>
  );
}

// ── Fondo ──────────────────────────────────────────────────────────────────

export function FundSheet({
  open,
  onClose,
  project,
  shown,
  busy,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  project: LifeProjectDTO | null;
  /** The project as it was when the sheet opened: the fields are filled from it. */
  shown: LifeProjectDTO | null;
  busy: boolean;
  onSave: (patch: ProjectPatch | null) => void;
}) {
  const [add, setAdd] = useState('');
  const [goal, setGoal] = useState('');
  const [total, setTotal] = useState('');
  const [correcting, setCorrecting] = useState(false);
  const [hint, setHint] = useState('');
  // Filled when it opens, not each time my partner touches the project: what is
  // being typed stays.
  useEffect(() => {
    if (!open || !shown) return;
    setAdd('');
    setGoal(amountText(shown.goalCents));
    setTotal(amountText(shown.savedCents));
    setCorrecting(false);
    setHint('');
  }, [open, shown]);
  if (!project) return null;
  const exists = hasFund(project);

  const save = () => {
    const r = fundPatch({ add, goal, total, correcting }, shown ?? project);
    if (!r.ok) return setHint(r.error);
    onSave(r.value);
  };

  return (
    <Sheet open={open} onClose={onClose} title={exists ? 'Il vostro fondo' : 'Apri un fondo'}>
      <Text style={sheet.sub}>
        {exists ? fundLine(project) : "Mettete da parte, un po' alla volta. Il fondo è di voi due."}
      </Text>
      <View style={f.fields}>
        {correcting ? (
          <Field
            label="Totale messo da parte (€)"
            value={total}
            onChangeText={(v) => {
              setTotal(v);
              setHint('');
            }}
            keyboardType="decimal-pad"
            placeholder="Es. 2.400"
          />
        ) : (
          <Field
            label="Da aggiungere (€)"
            value={add}
            onChangeText={(v) => {
              setAdd(v);
              setHint('');
            }}
            keyboardType="decimal-pad"
            placeholder="Es. 150"
          />
        )}
        <Field
          label="Obiettivo (€, facoltativo)"
          value={goal}
          onChangeText={(v) => {
            setGoal(v);
            setHint('');
          }}
          keyboardType="decimal-pad"
          placeholder="Es. 8.000"
        />
      </View>
      <Hint text={hint} />
      <PrimaryButton label="Salva" onPress={save} busy={busy} style={{ marginTop: 18 }} />
      {exists && !correcting ? (
        <TextButton
          label="Correggi il totale"
          onPress={() => setCorrecting(true)}
          style={{ marginTop: 4 }}
        />
      ) : null}
      {exists ? (
        <ConfirmDelete
          label="Chiudi il fondo"
          question={`Chiudere il fondo? Il totale (${formatEuro(project.savedCents)}) e l'obiettivo si azzerano.`}
          onConfirm={() => onSave({ goalCents: null, savedCents: 0 })}
        />
      ) : null}
    </Sheet>
  );
}

// ── Histoire du couple ─────────────────────────────────────────────────────

export function StorySheet({
  open,
  onClose,
  since,
  city,
  today,
  busy,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  since: string | null;
  city: string | null;
  today: string;
  busy: boolean;
  onSave: (v: StoryPatch) => void;
}) {
  const [shown, setShown] = useState({ since, city });
  const [sinceText, setSince] = useState('');
  const [cityText, setCity] = useState('');
  const [hint, setHint] = useState('');
  useEffect(() => {
    if (!open) return;
    setShown({ since, city });
    setSince(since ? toDateInput(since) : '');
    setCity(city ?? '');
    setHint('');
    // When it opens only: what is being typed stays, even if my partner saves theirs.
  }, [open]);

  const save = () => {
    const r = storyInput(sinceText, cityText, today);
    if (!r.ok) return setHint(r.error);
    const patch = changed(shown, r.value);
    if (patch) onSave(patch);
    else onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="La vostra storia">
      <Text style={sheet.sub}>In cima a Noi, per voi due.</Text>
      <View style={f.fields}>
        <Field
          label="Insieme dal"
          value={sinceText}
          onChangeText={(v) => {
            setSince(v);
            setHint('');
          }}
          placeholder="Es. 14/02/2024"
          keyboardType="numbers-and-punctuation"
          maxLength={10}
        />
        <Field
          label="La vostra città (facoltativo)"
          value={cityText}
          onChangeText={(v) => setCity(v.slice(0, 40))}
          placeholder="Es. Firenze"
          maxLength={40}
        />
      </View>
      <Hint text={hint} />
      <PrimaryButton label="Salva" onPress={save} busy={busy} style={{ marginTop: 18 }} />
    </Sheet>
  );
}

// ── Cycle ──────────────────────────────────────────────────────────────────

export function CycleSheet({
  open,
  onClose,
  initial,
  today,
  busy,
  onSave,
  onClear,
}: {
  open: boolean;
  onClose: () => void;
  initial: CycleData | null;
  today: string;
  busy: boolean;
  onSave: (c: CycleData) => void;
  onClear: () => void;
}) {
  const [start, setStart] = useState('');
  const [length, setLength] = useState(CYCLE_DEFAULT);
  const [hint, setHint] = useState('');
  useEffect(() => {
    if (!open) return;
    setStart(initial ? toDateInput(initial.lastStart) : '');
    setLength(initial?.length ?? CYCLE_DEFAULT);
    setHint('');
  }, [open, initial]);

  const save = () => {
    const r = cycleInput(start, length, today);
    if (!r.ok) return setHint(r.error);
    onSave(r.value);
  };
  const step = (d: number) => setLength((n) => Math.min(CYCLE_MAX, Math.max(CYCLE_MIN, n + d)));

  return (
    <Sheet open={open} onClose={onClose} title="Il tuo ciclo">
      <Text style={sheet.sub}>Le date restano su questo telefono. Le condividi solo se vuoi.</Text>
      <View style={f.fields}>
        <Field
          label="Primo giorno dell'ultimo ciclo"
          value={start}
          onChangeText={(v) => {
            setStart(v);
            setHint('');
          }}
          placeholder="Es. 21/11/2026"
          keyboardType="numbers-and-punctuation"
          maxLength={10}
        />
        <View style={{ gap: 6 }}>
          <Text style={f.label}>Durata media</Text>
          <View style={f.stepper}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Un giorno in meno"
              disabled={length <= CYCLE_MIN}
              onPress={() => step(-1)}
              style={[f.stepBtn, length <= CYCLE_MIN && { opacity: 0.4 }]}
            >
              <Minus size={18} color={colors.bordeaux} />
            </Pressable>
            <Text style={f.stepValue} accessibilityLiveRegion="polite">{`${length} giorni`}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Un giorno in più"
              disabled={length >= CYCLE_MAX}
              onPress={() => step(1)}
              style={[f.stepBtn, length >= CYCLE_MAX && { opacity: 0.4 }]}
            >
              <Plus size={18} color={colors.bordeaux} />
            </Pressable>
          </View>
        </View>
      </View>
      <Hint text={hint} />
      <PrimaryButton label="Salva" onPress={save} busy={busy} style={{ marginTop: 18 }} />
      {initial ? (
        <ConfirmDelete
          label="Cancella le date"
          question="Cancellare le date del ciclo da questo telefono? Se le condividi, smetti anche di condividerle."
          onConfirm={onClear}
        />
      ) : null}
    </Sheet>
  );
}

export function ShareCycleSheet({
  open,
  onClose,
  partner,
  busy,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  partner: string;
  busy: boolean;
  onConfirm: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={`Condividere con ${partner}?`}>
      <Text style={[sheet.sub, { fontSize: 15, lineHeight: 22, color: colors.ink }]}>
        {`${partner} vedrà solo il giorno del prossimo inizio, non le altre date. Puoi smettere quando vuoi: tutto torna solo tuo.`}
      </Text>
      <PrimaryButton
        label={`Condividi con ${partner}`}
        onPress={onConfirm}
        busy={busy}
        style={{ marginTop: 20 }}
      />
      <TextButton label="Non ora" onPress={onClose} style={{ marginTop: 4 }} />
    </Sheet>
  );
}

export const sheetForm = StyleSheet.create({
  fields: { marginTop: 14, gap: 14 },
  label: { fontFamily: 'Nunito_700Bold', fontSize: 14, color: colors.ink },
  note: {
    marginTop: -6,
    fontFamily: 'Nunito_400Regular',
    fontSize: 12,
    lineHeight: 17,
    color: colors.soft,
  },
  hint: {
    marginTop: 12,
    fontFamily: 'Nunito_700Bold',
    fontSize: 14,
    lineHeight: 20,
    color: colors.bordeaux,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipOn: { backgroundColor: colors.bordeaux, borderColor: colors.bordeaux },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontFamily: 'Nunito_700Bold', fontSize: 14, color: colors.bordeaux },
  delete: { marginTop: 8, alignSelf: 'center' },
  confirm: {
    marginTop: 16,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.creamWarm,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
  },
  confirmText: { fontFamily: 'Nunito_700Bold', fontSize: 14, lineHeight: 20, color: colors.ink },
  confirmYes: {
    height: 48,
    paddingHorizontal: 22,
    borderRadius: 24,
    backgroundColor: colors.bordeaux,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmYesText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: colors.cream },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  stepBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.55)',
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    minWidth: 96,
    textAlign: 'center',
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 17,
    color: colors.ink,
  },
});

const f = sheetForm;
