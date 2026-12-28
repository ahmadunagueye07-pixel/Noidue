// Passo 3 · I vostri progetti di vita (passo 2 di 3 pour le partenaire invité).
// - Aucun projet encore : le formulaire (Giulia, ou Marco si Giulia l'a passé).
// - Marco arrive par l'invitation : « Ci sto » / « Ne parliamo » sur ceux de
//   Giulia (maquette Marco) ; un doute devient une question du soir.
// - Sinon (retour sur un autre téléphone…) : un rappel, tout se change dans Noi.
// Le formulaire ne supprime jamais que ce qu'il a lui-même créé.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Icon } from 'phosphor-react-native';
import { ApiError } from '../../api/client';
import { settle } from '../../api/settle';
import type { CoupleState, LifeProjectDTO, ProjectType } from '../../api/types';
import {
  AirplaneTilt,
  BabyCarriage,
  Champagne,
  GraduationCap,
  HouseLine,
  Plant,
  Sparkle,
  WifiSlash,
} from '../../components/icons';
import { Chip } from '../../components/form';
import { PageFooter } from '../../components/header';
import { StepHeader } from '../../components/inizio';
import { Field, H1, Knob, Lead, Notice, PrimaryButton, TextButton } from '../../components/ui';
import { messageFor } from '../../lib/errors.it';
import {
  checkProjects,
  emptyDrafts,
  formIds,
  PROJECTS,
  projectWhen,
  removedIds,
  talkLine,
  toPayload,
  type Draft,
  type Drafts,
  type FormIds,
} from '../../lib/projects';
import { useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';
import { type } from '../../theme/type';

const ICONS: Record<ProjectType, Icon> = {
  MATRIMONIO: Champagne,
  VIAGGIO: AirplaneTilt,
  CASA: HouseLine,
  BEBE: BabyCarriage,
  STUDI: GraduationCap,
  NUOVA_VITA: Plant,
  ALTRO: Sparkle,
};

type Mode = 'form' | 'confirm' | 'review';

function codeOf(err: unknown): string | null {
  return err instanceof ApiError ? err.code : err ? 'UNKNOWN' : null;
}

export default function Progetti() {
  const params = useLocalSearchParams<{ nuovo?: string }>();
  const couple = useCouple();
  const c = couple.data;
  const shown = useShownError(couple);
  // Chosen once, from the projects found on arrival: it never flips while typing.
  const [mode, setMode] = useState<Mode | null>(null);
  useEffect(() => {
    if (mode || !c) return;
    if (!c.projects.length) setMode('form');
    else setMode(c.me.role === 'JOINER' && params.nuovo === '1' ? 'confirm' : 'review');
  }, [mode, c, params.nuovo]);

  if (c === null) return <Redirect href="/" />;
  const joiner = c?.me.role === 'JOINER';
  const header = <StepHeader step={joiner ? 2 : 3} of={joiner ? 3 : 4} />;

  if (!mode || !c) {
    const err = codeOf(shown);
    return (
      <View style={{ flex: 1, backgroundColor: colors.cream }}>
        {header}
        <View style={styles.center}>
          {err ? (
            <Notice
              icon={err === 'OFFLINE' ? WifiSlash : undefined}
              text={messageFor(err)}
              action="Riprova"
              onAction={() => couple.refetch()}
            />
          ) : (
            <ActivityIndicator color={colors.terracotta} />
          )}
        </View>
      </View>
    );
  }
  if (mode === 'form') return <ProjectsForm header={header} />;
  return <ProjectsList header={header} couple={c} confirm={mode === 'confirm'} />;
}

// ── Le formulaire (premier passage) ────────────────────────────────────────

function ProjectsForm({ header }: { header: ReactNode }) {
  const { api } = useSession();
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Drafts>(emptyDrafts);
  // What this form created, by type: back from Privacy, switching one off removes it.
  const mine = useRef<FormIds>({});

  const save = useMutation({
    mutationFn: async () => {
      const projects = toPayload(drafts);
      const { created = [], ...state } = await api.put<CoupleState & { created?: string[] }>(
        '/api/couple/projects',
        { projects, remove: removedIds(drafts, mine.current) },
      );
      return { state, created, sent: projects.map((p) => p.type) };
    },
    onSuccess: async ({ state, created, sent }) => {
      mine.current = formIds(mine.current, state.projects, sent, created);
      await settle(qc, ['couple'], state);
      router.push('/inizio/privacy');
    },
  });

  const check = checkProjects(drafts);
  const update = (type: ProjectType, patch: Partial<Draft>) =>
    setDrafts((d) => ({ ...d, [type]: { ...d[type], ...patch } }));
  const err = codeOf(save.error);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior="padding">
      {header}
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <H1>I vostri progetti di vita</H1>
        <Lead style={{ marginTop: 8 }}>Raccontateci dove state andando, insieme.</Lead>
        <View style={{ marginTop: 22, gap: 10 }}>
          {PROJECTS.map((p) => {
            const v = drafts[p.type];
            const I = ICONS[p.type];
            return (
              <View key={p.type} style={[styles.card, v.on ? styles.cardOn : styles.cardOff]}>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: v.on }}
                  accessibilityLabel={p.name}
                  onPress={() => update(p.type, { on: !v.on })}
                  style={styles.cardHead}
                >
                  <View
                    style={[
                      styles.iconBubble,
                      { backgroundColor: v.on ? colors.white : 'rgba(233,195,192,.35)' },
                    ]}
                  >
                    <I size={22} color={v.on ? colors.terracotta : colors.bordeaux} />
                  </View>
                  <Text style={styles.cardName}>{p.name}</Text>
                  <Knob on={v.on} />
                </Pressable>
                {v.on ? (
                  <View style={styles.fields}>
                    {p.type === 'ALTRO' ? (
                      <Field
                        label="Come lo chiamate?"
                        placeholder="Es. adottare un cane"
                        value={v.nome}
                        maxLength={60}
                        onChangeText={(t) => update(p.type, { nome: t })}
                      />
                    ) : null}
                    <Field
                      label="Quando? (facoltativo)"
                      placeholder={p.phQ}
                      value={v.quando}
                      maxLength={60}
                      onChangeText={(t) => update(p.type, { quando: t })}
                    />
                    <Field
                      label="Primo passo (facoltativo)"
                      placeholder={p.phP}
                      value={v.passo}
                      maxLength={120}
                      onChangeText={(t) => update(p.type, { passo: t })}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
        <Text style={styles.note}>Potete cambiarli quando volete, in Noi.</Text>
      </ScrollView>
      <PageFooter>
        {err ? (
          <View style={{ marginBottom: 10 }}>
            <Notice icon={err === 'OFFLINE' ? WifiSlash : undefined} text={messageFor(err)} />
          </View>
        ) : check.hint ? (
          <Text style={styles.hint}>{check.hint}</Text>
        ) : null}
        <PrimaryButton
          label="Continua"
          busy={save.isPending}
          dimmed={!check.ok}
          onPress={() => check.ok && save.mutate()}
        />
        <TextButton
          label="Lo facciamo dopo"
          onPress={() => router.push('/inizio/privacy')}
          style={{ marginTop: 2 }}
        />
      </PageFooter>
    </KeyboardAvoidingView>
  );
}

// ── La liste : « Ci sto / Ne parliamo », ou un simple rappel ───────────────

function ProjectsList({
  header,
  couple,
  confirm,
}: {
  header: ReactNode;
  couple: CoupleState;
  confirm: boolean;
}) {
  const { api } = useSession();
  const qc = useQueryClient();
  const projects = couple.projects;
  const partner = couple.partner?.firstName?.trim() || 'Il tuo partner';
  // « Ne parliamo » per project; starts from what the server already knows.
  const [talk, setTalk] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(couple.projects.map((p) => [p.id, p.discuss])),
  );
  const doubts = projects.filter((p) => talk[p.id]);

  const save = useMutation({
    mutationFn: async () => {
      const changed = projects.filter((p) => !!talk[p.id] !== p.discuss);
      const updated = await Promise.all(
        changed.map(async (p) => {
          try {
            return await api.patch<LifeProjectDTO>(`/api/couple/projects/${p.id}`, {
              discuss: !!talk[p.id],
            });
          } catch (err) {
            // Removed in Noi meanwhile: nothing left to talk about.
            if (err instanceof ApiError && err.code === 'NOT_FOUND') return null;
            throw err;
          }
        }),
      );
      return updated.filter((u): u is LifeProjectDTO => u !== null);
    },
    onSuccess: (updated) => {
      qc.setQueryData<CoupleState | null>(['couple'], (s) =>
        s ? { ...s, projects: s.projects.map((p) => updated.find((u) => u.id === p.id) ?? p) } : s,
      );
      void qc.invalidateQueries({ queryKey: ['couple'] });
      router.push('/inizio/privacy');
    },
  });
  const err = codeOf(save.error);

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      {header}
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <H1>I vostri progetti</H1>
        <Lead style={{ marginTop: 8 }}>
          {confirm
            ? `${partner} li ha già scritti. Ci sei anche tu?`
            : 'Li trovate in Noi, con tappe e conti alla rovescia.'}
        </Lead>
        <View style={{ marginTop: 20, gap: 10 }}>
          {projects.map((p) => (
            <ProjectRow
              key={p.id}
              project={p}
              talk={!!talk[p.id]}
              {...(confirm
                ? { onTalk: (on: boolean) => setTalk((t) => ({ ...t, [p.id]: on })) }
                : {})}
            />
          ))}
        </View>
        <Text style={styles.talk} accessibilityLiveRegion="polite">
          {confirm
            ? talkLine(doubts.map((p) => p.title))
            : 'Potete cambiarli quando volete, in Noi.'}
        </Text>
      </ScrollView>
      <PageFooter>
        {err ? (
          <View style={{ marginBottom: 10 }}>
            <Notice icon={err === 'OFFLINE' ? WifiSlash : undefined} text={messageFor(err)} />
          </View>
        ) : null}
        <PrimaryButton
          label="Continua"
          busy={save.isPending}
          onPress={() => (confirm ? save.mutate() : router.push('/inizio/privacy'))}
        />
      </PageFooter>
    </View>
  );
}

function ProjectRow({
  project: p,
  talk,
  onTalk,
}: {
  project: LifeProjectDTO;
  talk: boolean;
  onTalk?: (talk: boolean) => void;
}) {
  const I = ICONS[p.type];
  const when = projectWhen(p);
  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <View style={styles.rowIcon}>
          <I size={22} color={colors.bordeaux} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.rowTitle}>{p.title}</Text>
          {when ? <Text style={styles.rowWhen}>{when}</Text> : null}
        </View>
      </View>
      {/* Both answers in sight: the second one is not a no. */}
      {onTalk ? (
        <View style={styles.choice}>
          <Chip
            label="Ci sto"
            a11y={`${p.title}: ci sto`}
            on={!talk}
            onPress={() => onTalk(false)}
          />
          <Chip
            label="Ne parliamo"
            a11y={`${p.title}: ne parliamo`}
            on={talk}
            onPress={() => onTalk(true)}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  scroll: { paddingTop: 20, paddingHorizontal: 24, paddingBottom: 22 },
  card: { borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  cardOn: { backgroundColor: 'rgba(196,102,59,.08)', borderColor: colors.terracotta },
  cardOff: {
    backgroundColor: colors.white,
    borderColor: 'rgba(201,168,106,.4)',
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  cardHead: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 14,
  },
  iconBubble: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardName: { ...type.bodyBold, flex: 1, color: colors.ink },
  fields: { paddingTop: 2, paddingHorizontal: 14, paddingBottom: 16, gap: 12 },
  note: { ...type.text, marginTop: 18, textAlign: 'center', color: colors.soft },
  row: {
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.4)',
    backgroundColor: colors.white,
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  choice: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(233,195,192,.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { ...type.bodyBold, color: colors.ink },
  rowWhen: { ...type.small, marginTop: 2, color: colors.soft },
  talk: { ...type.text, marginTop: 16, textAlign: 'center', color: colors.soft },
  hint: { ...type.small, paddingBottom: 10, textAlign: 'center', color: colors.soft },
});
