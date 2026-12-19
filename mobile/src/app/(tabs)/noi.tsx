// Noi — la météo à deux et les projets d'une vie, dans l'ordre de la maquette :
// en-tête, météo, projets, cartes pratiques. L'écran rend ; les règles vivent
// dans lib/noi.ts et lib/noi-forms.ts.
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { LayoutAnimation, Platform, RefreshControl, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import {
  coupleKey,
  useAddProject,
  useAddStep,
  useClearMyCycle,
  useDeleteProject,
  useDeleteStep,
  useMyCycle,
  useSaveMyCycle,
  useSaveStory,
  useShareCycle,
  useUnshareCycle,
  useUpdateProject,
  useUpdateStep,
  type ProjectPatch,
} from '../../api/couple-hooks';
import { todayKey, useSetMood, useTiPenso, useToday } from '../../api/hooks';
import type { LifeProjectDTO, Mood, ProjectStepDTO } from '../../api/types';
import { WifiSlash } from '../../components/icons';
import { useToast } from '../../components/inizio';
import {
  MeteoNoi,
  NoiHeader,
  NoiSkeleton,
  PracticalCards,
  ProjectCard,
  ProjectsHeader,
  SettingsGear,
} from '../../components/noi';
import {
  CycleSheet,
  FundSheet,
  ProjectSheet,
  ShareCycleSheet,
  StepSheet,
  StorySheet,
} from '../../components/noi-sheets';
import { SweetSheet } from '../../components/oggi';
import { Notice } from '../../components/ui';
import { WaitingPartner } from '../../components/waiting';
import { countdownLabel } from '../../lib/countdown';
import { localDay } from '../../lib/dates';
import { messageFor } from '../../lib/errors.it';
import { formatEuro } from '../../lib/money';
import { cycleView, financeView, gestureBox, projectProgress, storyLine } from '../../lib/noi';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';

type Open =
  | { kind: 'project'; project: LifeProjectDTO | null }
  | { kind: 'step'; projectId: string; step: ProjectStepDTO | null }
  | { kind: 'fund'; projectId: string }
  | { kind: 'story' }
  | { kind: 'cycle' }
  | { kind: 'share' }
  | { kind: 'sweet' }
  | null;

const MAX_PROJECTS = 12;
const MAX_STEPS = 30;

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'UNKNOWN');

export default function Noi() {
  const insets = useSafeAreaInsets();
  const { queue } = useSession();
  const qc = useQueryClient();
  const couple = useCouple();
  const today = useToday();
  const myCycle = useMyCycle();
  const toast = useToast();

  const setMood = useSetMood();
  const tiPenso = useTiPenso();
  const addProject = useAddProject();
  const updateProject = useUpdateProject();
  const deleteProject = useDeleteProject();
  const addStep = useAddStep();
  const updateStep = useUpdateStep();
  const deleteStep = useDeleteStep();
  const saveStory = useSaveStory();
  const saveCycle = useSaveMyCycle();
  const clearCycle = useClearMyCycle();
  const shareCycle = useShareCycle();
  const unshareCycle = useUnshareCycle();

  const [sheet, setSheet] = useState<Open>(null);
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);
  const [celebrate, setCelebrate] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [justPicked, setJustPicked] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const c = couple.data;
  const t = today.data;
  const day = t?.day ?? localDay();
  const me = c?.me ?? { id: '', firstName: null };
  const partner = c?.partner ?? null;
  const myName = me.firstName || 'Tu';
  const partnerName = partner?.firstName || 'il tuo partner';
  const projects = c?.projects ?? [];
  const opened = openId === undefined ? (projects[0]?.id ?? null) : openId;
  const err = couple.error ?? today.error;
  const offline = codeOf(err) === 'OFFLINE' && !!err;

  const fail = (e: unknown) => toast.show(messageFor(codeOf(e)));
  const close = () => setSheet(null);
  const success = () => {
    if (Platform.OS !== 'web')
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const refresh = async () => {
    await queue.flush();
    await Promise.all([
      qc.invalidateQueries({ queryKey: todayKey }),
      qc.invalidateQueries({ queryKey: coupleKey }),
    ]);
  };

  // ── Météo ──
  const pickMood = (m: Mood) => {
    if (t?.mood?.mine === m) return;
    setMood.mutate(m, { onError: fail });
    setJustPicked(true);
    setSelectedDay(null);
  };
  const sendTiPenso = () =>
    tiPenso.mutate(undefined, {
      onSuccess: () => {
        success();
        toast.show(`«Ti penso» inviato a ${partnerName}`);
      },
      onError: fail,
    });

  // ── Projets ──
  const toggle = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenId(opened === id ? null : id);
  };
  const celebrateFor = (projectId: string) => {
    if (timer.current) clearTimeout(timer.current);
    setCelebrate(projectId);
    timer.current = setTimeout(() => setCelebrate(null), 3000);
    success();
  };
  const markDone = (projectId: string, step: ProjectStepDTO, done = true) => {
    updateStep.mutate(
      { projectId, stepId: step.id, patch: { done } },
      {
        onError: (e) => {
          setCelebrate(null);
          fail(e);
        },
      },
    );
    if (done) celebrateFor(projectId);
  };
  const sheetProject =
    sheet && 'projectId' in sheet ? (projects.find((p) => p.id === sheet.projectId) ?? null) : null;

  const savePatch = (id: string, patch: ProjectPatch, message: string) =>
    updateProject.mutate(
      { id, patch },
      {
        onSuccess: () => {
          close();
          toast.show(message);
        },
        onError: fail,
      },
    );

  // ── Cycle ──
  const mine = myCycle.data ?? null;
  const shared = !!c?.me.cycleShared;
  const cycle = cycleView(mine, shared, c?.partnerCycle?.nextStart ?? null, partnerName, day);
  const cycleAction = () => {
    if (!mine) return setSheet({ kind: 'cycle' });
    if (!shared) return setSheet({ kind: 'share' });
    unshareCycle.mutate(undefined, {
      onSuccess: () => toast.show('Il tuo ciclo è di nuovo solo tuo.'),
      onError: fail,
    });
  };

  let body: React.ReactNode;
  if (!c) {
    body =
      err && !offline ? (
        <Notice text={messageFor(codeOf(err))} action="Riprova" onAction={refresh} />
      ) : offline ? null : (
        <NoiSkeleton />
      );
  } else if (c.status === 'WAITING' || !partner) {
    body = (
      <View>
        <SettingsGear onPress={() => router.push('/impostazioni')} />
        <WaitingPartner />
      </View>
    );
  } else {
    const gestures = gestureBox(t?.mood ?? null);
    body = (
      <>
        <NoiHeader
          names={`${myName} & ${partner.firstName || '…'}`}
          line={storyLine(c.since, c.city, day)}
          onStory={() => setSheet({ kind: 'story' })}
          onSettings={() => router.push('/impostazioni')}
        />
        {t ? (
          <MeteoNoi
            mood={t.mood}
            me={myName}
            partner={partnerName}
            gestures={gestures}
            justPicked={justPicked}
            selectedDay={selectedDay ?? day}
            onSelectDay={setSelectedDay}
            onPick={pickMood}
            onTiPenso={sendTiPenso}
            onGame={() => router.push('/(tabs)/giochi')}
            onSweet={() => setSheet({ kind: 'sweet' })}
          />
        ) : today.error && !offline ? (
          <View style={{ marginTop: 22 }}>
            <Notice text={messageFor(codeOf(today.error))} action="Riprova" onAction={refresh} />
          </View>
        ) : null}

        <ProjectsHeader
          canAdd={projects.length < MAX_PROJECTS}
          onAdd={() => setSheet({ kind: 'project', project: null })}
        />
        <View style={{ marginTop: 8, gap: 12 }}>
          {projects.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              open={opened === p.id}
              progress={projectProgress(p)}
              countdown={countdownLabel(p, day)}
              celebrating={celebrate === p.id}
              me={me}
              partner={partner}
              canAddStep={p.steps.length < MAX_STEPS}
              onToggle={() => toggle(p.id)}
              onMarkDone={(s) => markDone(p.id, s)}
              onStep={(s) => setSheet({ kind: 'step', projectId: p.id, step: s })}
              onAddStep={() => setSheet({ kind: 'step', projectId: p.id, step: null })}
              onFund={() => setSheet({ kind: 'fund', projectId: p.id })}
              onEdit={() => setSheet({ kind: 'project', project: p })}
            />
          ))}
        </View>

        <PracticalCards
          finance={financeView(projects)}
          cycle={cycle}
          onCycleAction={cycleAction}
          onCycleEdit={mine ? () => setSheet({ kind: 'cycle' }) : null}
        />
      </>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingHorizontal: 20,
          paddingBottom: 32,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={couple.isRefetching && !couple.isLoading}
            onRefresh={refresh}
            tintColor={colors.terracotta}
          />
        }
      >
        {offline ? (
          <View style={{ marginBottom: 14 }}>
            <Notice
              icon={WifiSlash}
              text="Connessione assente · Vedete l'ultima versione salvata. Riprova tra un attimo."
              action="Riprova"
              onAction={refresh}
            />
          </View>
        ) : null}
        {body}
      </ScrollView>

      <ProjectSheet
        open={sheet?.kind === 'project'}
        onClose={close}
        project={sheet?.kind === 'project' ? sheet.project : null}
        busy={addProject.isPending || updateProject.isPending}
        onCreate={(input) =>
          addProject.mutate(input, {
            onSuccess: (p) => {
              close();
              setOpenId(p.id);
              toast.show(`Progetto aggiunto. Lo vede anche ${partnerName}.`);
            },
            onError: fail,
          })
        }
        onUpdate={(id, patch) => savePatch(id, patch, 'Progetto aggiornato.')}
        onDelete={(id) =>
          deleteProject.mutate(id, {
            onSuccess: () => {
              close();
              toast.show('Progetto eliminato.');
            },
            onError: fail,
          })
        }
      />

      <StepSheet
        open={sheet?.kind === 'step'}
        onClose={close}
        step={sheet?.kind === 'step' ? sheet.step : null}
        me={me}
        partner={partner}
        busy={addStep.isPending || updateStep.isPending}
        onSave={(input) => {
          if (sheet?.kind !== 'step') return;
          const { projectId, step } = sheet;
          if (step)
            return updateStep.mutate(
              { projectId, stepId: step.id, patch: input },
              {
                onSuccess: () => {
                  close();
                  toast.show('Tappa aggiornata.');
                },
                onError: fail,
              },
            );
          const first = sheetProject?.steps.length === 0;
          addStep.mutate(
            { projectId, step: input },
            {
              onSuccess: () => {
                close();
                toast.show(
                  `${first ? 'Prima tappa aggiunta' : 'Tappa aggiunta'}. La vede anche ${partnerName}.`,
                );
              },
              onError: fail,
            },
          );
        }}
        onToggleDone={(done) => {
          if (sheet?.kind !== 'step' || !sheet.step) return;
          markDone(sheet.projectId, sheet.step, done);
          close();
        }}
        onDelete={() => {
          if (sheet?.kind !== 'step' || !sheet.step) return;
          deleteStep.mutate(
            { projectId: sheet.projectId, stepId: sheet.step.id },
            {
              onSuccess: () => {
                close();
                toast.show('Tappa eliminata.');
              },
              onError: fail,
            },
          );
        }}
      />

      <FundSheet
        open={sheet?.kind === 'fund'}
        onClose={close}
        project={sheetProject}
        busy={updateProject.isPending}
        onSave={(patch) => {
          if (!patch || !sheetProject) return close();
          const message =
            patch.addCents !== undefined
              ? `Aggiunti ${formatEuro(patch.addCents)} al fondo.`
              : patch.goalCents === null && patch.savedCents === 0
                ? 'Fondo chiuso.'
                : 'Fondo aggiornato.';
          savePatch(sheetProject.id, patch, message);
        }}
      />

      <StorySheet
        open={sheet?.kind === 'story'}
        onClose={close}
        since={c?.since ?? null}
        city={c?.city ?? null}
        today={day}
        busy={saveStory.isPending}
        onSave={(v) =>
          saveStory.mutate(v, {
            onSuccess: () => {
              close();
              toast.show('Salvato. Lo vedete tutti e due.');
            },
            onError: fail,
          })
        }
      />

      <CycleSheet
        open={sheet?.kind === 'cycle'}
        onClose={close}
        initial={mine}
        today={day}
        busy={saveCycle.isPending || clearCycle.isPending}
        onSave={(data) =>
          saveCycle.mutate(
            { data, shared, today: day },
            {
              onSuccess: () => {
                close();
                toast.show(
                  shared
                    ? `Date aggiornate. ${partnerName} vede il nuovo inizio.`
                    : 'Date salvate su questo telefono.',
                );
              },
              onError: fail,
            },
          )
        }
        onClear={() =>
          clearCycle.mutate(shared, {
            onSuccess: () => {
              close();
              toast.show('Date cancellate da questo telefono.');
            },
            onError: fail,
          })
        }
      />

      <ShareCycleSheet
        open={sheet?.kind === 'share'}
        onClose={close}
        partner={partnerName}
        busy={shareCycle.isPending}
        onConfirm={() => {
          if (!mine) return close();
          shareCycle.mutate(
            { data: mine, today: day },
            {
              onSuccess: () => {
                close();
                toast.show(`${partnerName} ora vede il prossimo inizio del tuo ciclo.`);
              },
              onError: fail,
            },
          );
        }}
      />

      <SweetSheet
        open={sheet?.kind === 'sweet'}
        onClose={close}
        partner={partnerName}
        onSend={(q) => {
          close();
          void Share.share({ message: q });
        }}
      />
      {toast.node}
    </View>
  );
}
