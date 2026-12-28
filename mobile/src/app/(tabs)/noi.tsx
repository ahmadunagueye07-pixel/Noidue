// Noi — la météo à deux et les projets d'une vie. D'abord ce que les deux
// partagent : leurs visages et leur histoire, la météo, la semaine, les projets
// et leurs économies, les dates, les souvenirs. À la fin, ce qui n'appartient
// qu'à soi : le jardin et le cycle. Un projet s'ouvre d'un toucher : fermé, il
// dit sa prochaine étape. L'écran rend ; les règles vivent dans lib/noi.ts,
// lib/noi-forms.ts et lib/couple-dates.ts.
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, RefreshControl, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import {
  coupleKey,
  useAddDate,
  useAddProject,
  useAddStep,
  useClearMyCycle,
  useDeleteDate,
  useDeleteProject,
  useDeleteStep,
  useMyCycle,
  useSaveMyCycle,
  useSaveStory,
  useSetBirthday,
  useShareCycle,
  useUnshareCycle,
  useUpdateDate,
  useUpdateProject,
  useUpdateStep,
  type ProjectPatch,
} from '../../api/couple-hooks';
import { todayKey, useGiochi, useSetMood, useToday } from '../../api/hooks';
import { gardenKey, memoriesKey, useMemories } from '../../api/memory-hooks';
import type {
  AlbumEntryDTO,
  CoupleDateDTO,
  LifeProjectDTO,
  Mood,
  ProjectStepDTO,
} from '../../api/types';
import { HeartsDrift, lastTouch, playHearts } from '../../components/cuori';
import { GardenModal } from '../../components/giardino';
import { PillButton, SectionHead } from '../../components/header';
import { Feather, Heart, HouseLine, Plus, WifiSlash } from '../../components/icons';
import { useToast } from '../../components/inizio';
import {
  CycleCard,
  FinanceCard,
  MeteoNoi,
  NoiHeader,
  ProjectCard,
  SettingsGear,
  useFold,
  WeekCard,
} from '../../components/noi';
import { BirthdaySheet, DateSheet, DatesCard } from '../../components/noi-dates';
import {
  CycleSheet,
  FundSheet,
  ProjectSheet,
  ShareCycleSheet,
  StepSheet,
  StorySheet,
} from '../../components/noi-sheets';
import { SweetSheet } from '../../components/oggi';
import {
  DailyPhotos,
  GardenCard,
  MemoriesRow,
  MemoriesSkeleton,
  ProjectPhotos,
} from '../../components/ricordi';
import { DailyPhotoSheet, MemorySheet } from '../../components/ricordi-sheets';
import { Row, RowCard } from '../../components/rows';
import { NoiSkeleton } from '../../components/skeleton';
import { OfflineState } from '../../components/states';
import { Monogram, Notice } from '../../components/ui';
import { WaitingPartner } from '../../components/waiting';
import { scanLine } from '../../lib/biometrics';
import { countdownLabel } from '../../lib/countdown';
import { dateRows, DATES_MAX, type DateRow } from '../../lib/couple-dates';
import { localDay } from '../../lib/dates';
import { connectionLead, messageFor } from '../../lib/errors.it';
import { formatEuro } from '../../lib/money';
import {
  cycleView,
  eveningsLine,
  financeView,
  gestureBox,
  projectProgress,
  storyLine,
  storyNumbers,
} from '../../lib/noi';
import { changed } from '../../lib/noi-forms';
import { useLock } from '../../lock/LockGate';
import { useFreshOnFocus, usePull, useShownError } from '../../state/live';
import { useCouple, useSession } from '../../state/session';
import { useSendTiPenso } from '../../state/ti-penso';
import { colors } from '../../theme/colors';

type Open =
  | { kind: 'project'; project: LifeProjectDTO | null }
  | { kind: 'step'; projectId: string; step: ProjectStepDTO | null }
  | { kind: 'fund'; projectId: string; shown: LifeProjectDTO }
  | { kind: 'story' }
  | { kind: 'date'; date: CoupleDateDTO | null }
  | { kind: 'birthday' }
  | { kind: 'cycle' }
  | { kind: 'share' }
  | { kind: 'sweet' }
  | { kind: 'daily' }
  | { kind: 'memory'; projectId: string | null }
  | null;

type Garden = 'locked' | 'checking' | 'open';

const MAX_PROJECTS = 12;
const MAX_STEPS = 30;

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'UNKNOWN');

export default function Noi() {
  const insets = useSafeAreaInsets();
  const { queue } = useSession();
  const qc = useQueryClient();
  const couple = useCouple();
  const today = useToday();
  const house = useGiochi().data?.ultime.casa?.id;
  const myCycle = useMyCycle();
  const toast = useToast({ tabs: true });
  const fold = useFold();
  const lock = useLock();

  const setMood = useSetMood();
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
  const addDate = useAddDate();
  const updateDate = useUpdateDate();
  const deleteDate = useDeleteDate();
  const setBirthday = useSetBirthday();

  const [sheet, setSheet] = useState<Open>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [justPicked, setJustPicked] = useState(false);
  const [garden, setGarden] = useState<Garden>('locked');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gardenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (gardenTimer.current) clearTimeout(gardenTimer.current);
    },
    [],
  );

  const c = couple.data;
  const t = today.data;
  const day = t?.day ?? localDay();
  const me = c?.me ?? { id: '', firstName: null };
  const partner = c?.partner ?? null;
  const myName = me.firstName || 'Tu';
  const partnerName = partner?.firstName || 'il tuo partner';
  const projects = c?.projects ?? [];
  // `?? []`: a state cached before « Le vostre date » has no dates yet.
  const dates = c?.dates ?? [];
  const shown = useShownError(couple);
  useFreshOnFocus();
  const err = shown ?? today.error;
  const offline = codeOf(err) === 'OFFLINE' && !!err;
  const together = !!c && c.status !== 'WAITING' && !!partner;
  const memories = useMemories({ enabled: together, watching: useIsFocused() });
  const album = memories.data?.enabled ? memories.data : null;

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
      qc.invalidateQueries({ queryKey: memoriesKey }),
    ]);
  };
  const pull = usePull(refresh);

  // ── Ricordi ──
  const openMemory = (id: string) => router.push({ pathname: '/ricordi/[id]', params: { id } });
  const openEntry = (e: AlbumEntryDTO) => {
    const first = e.type === 'memory' ? e.memory : e.photos[0];
    if (first) openMemory(first.id);
  };
  const done = (message: string) => {
    close();
    success();
    toast.show(message);
  };

  // ── Giardino segreto ──
  // Face ID or the code every time; with the lock off, a tap turns it on first.
  const openGarden = async () => {
    if (garden !== 'locked') return;
    setGarden('checking');
    const ok = lock.enabled
      ? await lock.verify('Apri il tuo giardino')
      : await lock.setEnabled(true);
    if (!ok) return setGarden('locked');
    // The lock's own screen may still be closing: the garden comes right after,
    // unless the app has left the screen meanwhile (then it stays locked).
    if (gardenTimer.current) clearTimeout(gardenTimer.current);
    gardenTimer.current = setTimeout(() => {
      const away = AppState.currentState === 'background';
      setGarden((g) => (g !== 'checking' ? g : away ? 'locked' : 'open'));
    }, 350);
  };
  const lockGarden = (quiet: boolean) => {
    setGarden('locked');
    qc.removeQueries({ queryKey: gardenKey });
    if (!quiet) toast.show('Giardino chiuso a chiave.');
  };

  // ── Météo ──
  const pickMood = (m: Mood) => {
    if (t?.mood?.mine === m) return;
    setMood.mutate(m, { onError: fail });
    setJustPicked(true);
    setSelectedDay(null);
  };
  const tiPenso = useSendTiPenso(partnerName, toast.show);

  // ── Projets ──
  const toggle = (id: string) => {
    fold();
    setOpenId(openId === id ? null : id);
  };
  const celebrateFor = (projectId: string) => {
    if (timer.current) clearTimeout(timer.current);
    setCelebrate(projectId);
    timer.current = setTimeout(() => setCelebrate(null), 3000);
    playHearts({ kind: 'burst', from: lastTouch() });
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
      { id, patch, ...(sheet?.kind === 'fund' ? { shown: sheet.shown.savedCents } : {}) },
      {
        onSuccess: () => {
          close();
          toast.show(message);
        },
        onError: fail,
      },
    );

  // ── Le vostre date ──
  // The anniversary opens « La vostra storia »; my birthday and our dates their sheet.
  const openDate = (r: DateRow) => {
    if (r.kind === 'ANNIVERSARIO') return setSheet({ kind: 'story' });
    if (r.kind === 'MIO_COMPLEANNO') return setSheet({ kind: 'birthday' });
    const date = r.kind === 'DATA' ? dates.find((x) => x.id === r.id) : undefined;
    if (date) setSheet({ kind: 'date', date });
  };
  const saveDate = (v: { title: string; date: string }) => {
    if (sheet?.kind !== 'date') return;
    const editing = sheet.date;
    const handlers = {
      onSuccess: () => {
        close();
        success();
        toast.show(editing ? 'Data aggiornata.' : `Data aggiunta. La vede anche ${partnerName}.`);
      },
      onError: fail,
    };
    if (!editing) return addDate.mutate(v, handlers);
    const { title, monthDay, year } = editing;
    const patch = changed({ title, date: year ? `${year}-${monthDay}` : monthDay }, v);
    if (patch) updateDate.mutate({ id: editing.id, ...patch }, handlers);
    else close();
  };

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
      ) : offline ? (
        <OfflineState onRetry={refresh} />
      ) : (
        <NoiSkeleton />
      );
  } else if (c.status === 'WAITING' || !partner) {
    body = (
      <View>
        <View style={{ alignItems: 'flex-end' }}>
          <SettingsGear onPress={() => router.push('/impostazioni')} />
        </View>
        <WaitingPartner />
      </View>
    );
  } else {
    const gestures = gestureBox(t?.mood ?? null);
    body = (
      <>
        <NoiHeader
          me={myName}
          partner={partner.firstName || '…'}
          line={storyLine(c.since, c.city, day)}
          numbers={t ? storyNumbers(t, c.since) : []}
          onStory={() => setSheet({ kind: 'story' })}
          onSettings={() => router.push('/impostazioni')}
        />
        {t ? (
          <>
            <MeteoNoi
              mood={t.mood}
              me={myName}
              partner={partnerName}
              gestures={gestures}
              justPicked={justPicked}
              onPick={pickMood}
              onTiPenso={tiPenso.send}
              onGame={() => router.push('/(tabs)/giochi')}
              onSweet={() => setSheet({ kind: 'sweet' })}
            />
            {t.mood?.week.length ? (
              <WeekCard
                week={t.mood.week}
                selected={selectedDay}
                onSelect={(d) => setSelectedDay(d === selectedDay ? null : d)}
                me={myName}
                partner={partnerName}
              />
            ) : null}
          </>
        ) : today.error && !offline ? (
          <View style={{ marginTop: 22 }}>
            <Notice text={messageFor(codeOf(today.error))} action="Riprova" onAction={refresh} />
          </View>
        ) : null}

        <SectionHead title="I vostri progetti">
          {projects.length > 0 && projects.length < MAX_PROJECTS ? (
            <PillButton
              icon={Plus}
              label="Aggiungi"
              a11y="Aggiungi un progetto"
              onPress={() => setSheet({ kind: 'project', project: null })}
            />
          ) : null}
        </SectionHead>
        {projects.length === 0 ? (
          <RowCard style={{ marginTop: 10 }}>
            <Row
              icon={HouseLine}
              tint="gold"
              title="Il vostro primo progetto"
              line="Una casa, un viaggio, un cane: una tappa alla volta, in due."
              hint="Aggiungi un progetto"
              onPress={() => setSheet({ kind: 'project', project: null })}
            />
          </RowCard>
        ) : null}
        <View style={{ marginTop: projects.length ? 10 : 0, gap: 12 }}>
          {projects.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              open={openId === p.id}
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
              onFund={() => setSheet({ kind: 'fund', projectId: p.id, shown: p })}
              onEdit={() => setSheet({ kind: 'project', project: p })}
              onHouse={
                p.type === 'CASA' && house
                  ? () => router.push(`/gioco/${house}?rivedi=1`)
                  : undefined
              }
              photos={
                album ? (
                  <ProjectPhotos
                    photos={album.projects[p.id]}
                    onOpen={openMemory}
                    onMore={() => router.push({ pathname: '/ricordi', params: { progetto: p.id } })}
                    onAdd={() => setSheet({ kind: 'memory', projectId: p.id })}
                  />
                ) : null
              }
            />
          ))}
        </View>

        {projects.length > 0 ? <FinanceCard {...financeView(projects)} /> : null}

        <DatesCard
          rows={dateRows(c, day)}
          canAdd={dates.length < DATES_MAX}
          askBirthday={!c.me.birthday}
          partnerName={partnerName}
          onAdd={() => setSheet({ kind: 'date', date: null })}
          onOpen={openDate}
          onBirthday={() => setSheet({ kind: 'birthday' })}
        />

        <SectionHead title="I vostri ricordi" />
        {t ? (
          <RowCard style={{ marginTop: 10 }}>
            <Row
              icon={Heart}
              title="I vostri cuori"
              line="Uno per settimana, tessuto a due."
              hint="Apre tutti i vostri cuori"
              onPress={() => router.push('/cuori')}
            />
            {t.couple.evenings > 0 ? (
              <Row
                icon={Feather}
                title="Le vostre serate"
                line={eveningsLine(t.couple.evenings)}
                hint="Apre le vostre risposte passate"
                onPress={() => router.push('/domanda/archivio')}
              />
            ) : null}
          </RowCard>
        ) : null}
        {album ? (
          <>
            <DailyPhotos
              daily={album.daily}
              partnerName={partnerName}
              onAdd={() => setSheet({ kind: 'daily' })}
              onOpen={(m) => openMemory(m.id)}
            />
            <MemoriesRow
              items={album.items}
              today={album.today}
              onOpen={openEntry}
              onAll={() => router.push('/ricordi')}
              onAdd={() => setSheet({ kind: 'memory', projectId: null })}
            />
          </>
        ) : memories.data ? (
          <View style={{ marginTop: 12 }}>
            <Notice text={messageFor('STORAGE_NOT_CONFIGURED')} />
          </View>
        ) : memories.error ? (
          codeOf(memories.error) === 'OFFLINE' ? null : (
            <View style={{ marginTop: 12 }}>
              <Notice
                text={messageFor(codeOf(memories.error))}
                action="Riprova"
                onAction={() => void memories.refetch()}
              />
            </View>
          )
        ) : (
          <MemoriesSkeleton />
        )}

        <SectionHead title="Uno spazio tutto tuo" />
        <GardenCard
          partnerName={partnerName}
          lockOn={lock.enabled}
          checking={garden === 'checking'}
          checkingLine={scanLine(lock.kind, Platform.OS)}
          onPress={() => void openGarden()}
        />
        <CycleCard
          cycle={cycle}
          onAction={cycleAction}
          onEdit={mine ? () => setSheet({ kind: 'cycle' }) : null}
        />

        <View style={{ marginTop: 36, alignItems: 'center' }}>
          <Monogram width={64} />
        </View>
      </>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <HeartsDrift />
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
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={colors.terracotta}
          />
        }
      >
        {offline && c ? (
          <View style={{ marginBottom: 14 }}>
            <Notice
              icon={WifiSlash}
              text={`${connectionLead(err)} · Vedete l'ultima versione salvata. Si aggiorna appena torna la rete.`}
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
        onUpdate={(patch) => {
          if (sheet?.kind !== 'step' || !sheet.step) return;
          updateStep.mutate(
            { projectId: sheet.projectId, stepId: sheet.step.id, patch },
            {
              onSuccess: () => {
                close();
                toast.show('Tappa aggiornata.');
              },
              onError: fail,
            },
          );
        }}
        onAdd={(input) => {
          if (sheet?.kind !== 'step') return;
          const first = sheetProject?.steps.length === 0;
          addStep.mutate(
            { projectId: sheet.projectId, step: input },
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
        shown={sheet?.kind === 'fund' ? sheet.shown : null}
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
              toast.show('Salvato: lo trovate in cima a Noi.');
            },
            onError: fail,
          })
        }
      />

      <DateSheet
        open={sheet?.kind === 'date'}
        onClose={close}
        date={sheet?.kind === 'date' ? sheet.date : null}
        today={day}
        busy={addDate.isPending || updateDate.isPending || deleteDate.isPending}
        onSave={saveDate}
        onDelete={(id) =>
          deleteDate.mutate(id, {
            onSuccess: () => {
              close();
              toast.show('Data eliminata.');
            },
            onError: fail,
          })
        }
      />

      <BirthdaySheet
        open={sheet?.kind === 'birthday'}
        onClose={close}
        birthday={c?.me.birthday ?? null}
        partnerName={partnerName}
        busy={setBirthday.isPending}
        onSave={(md) =>
          setBirthday.mutate(md, {
            onSuccess: () => {
              close();
              success();
              toast.show(`Compleanno salvato. Lo vede anche ${partnerName}.`);
            },
            onError: fail,
          })
        }
        onRemove={() =>
          setBirthday.mutate(null, {
            onSuccess: () => {
              close();
              toast.show('Compleanno rimosso.');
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
              toast.show('Date eliminate da questo telefono.');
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

      <DailyPhotoSheet
        open={sheet?.kind === 'daily'}
        onClose={close}
        partnerName={partnerName}
        partnerShared={!!album?.daily.partner}
        onDone={done}
      />

      <MemorySheet
        open={sheet?.kind === 'memory'}
        onClose={close}
        projects={projects}
        projectId={sheet?.kind === 'memory' ? sheet.projectId : null}
        today={album?.today ?? day}
        onDone={done}
      />

      <GardenModal open={garden === 'open'} partnerName={partnerName} onLock={lockGarden} />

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
