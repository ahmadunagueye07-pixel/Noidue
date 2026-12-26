// Impostazioni — ouvert depuis l'en-tête de Noi (maquette 08). Peu de réglages,
// groupés par intention : le rituel, la vie privée, le couple, le compte.
// L'écran rend ; les textes et les choix vivent dans lib/impostazioni.ts.
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../api/client';
import { usePhotos } from '../api/photo-hooks';
import {
  useDeleteAccount,
  useExportMemories,
  useLeaveCouple,
  useProfile,
  useSetRitualTime,
  useUpdateProfile,
} from '../api/settings-hooks';
import {
  BellSimple,
  Clock,
  CloudSun,
  DoorOpen,
  DownloadSimple,
  LockSimple,
  SignOut,
  Trash,
  Users,
  WifiSlash,
} from '../components/icons';
import {
  BackLink,
  Checkbox,
  CoupleCard,
  PageTitle,
  SectionLabel,
  SettingsCard,
  SettingsFooter,
  SettingsRow,
  SheetLink,
  TimeChips,
} from '../components/impostazioni';
import { useToast } from '../components/inizio';
import { ProfilePhotoSheet } from '../components/profile-photo';
import { ConfirmSheet } from '../components/sheet';
import { Notice } from '../components/ui';
import { DEV_LOGIN } from '../lib/config';
import { localDay } from '../lib/dates';
import { messageFor } from '../lib/errors.it';
import {
  DEFAULT_MORNING,
  MORNING_TIMES,
  RITUAL_TIMES,
  avvisiSub,
  deleteText,
  leaveCopy,
  morningSub,
  ritualSub,
  ritualTimeSoon,
  ritualToast,
  timeChoices,
  togetherSince,
} from '../lib/impostazioni';
import { diPartner } from '../lib/italian';
import { openLegal } from '../lib/legal';
import { backToStart } from '../lib/nav';
import { storyLine } from '../lib/noi';
import { registerPush } from '../lib/push';
import { useLock } from '../lock/LockGate';
import { kindIcon } from '../lock/LockScreen';
import { useCouple, useSession } from '../state/session';
import { colors } from '../theme/colors';

type Open = 'leave' | 'delete' | 'signout' | null;

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'UNKNOWN');

/** « 1.0.0 » → « 1.0 », as on the mockup. */
const VERSION = (Constants.expoConfig?.version ?? '1.0.0').replace(/\.0$/, '');

export default function Impostazioni() {
  const insets = useSafeAreaInsets();
  const { api, me, signOut, forget } = useSession();
  const couple = useCouple();
  const profile = useProfile();
  const lock = useLock();
  const toast = useToast();
  const updateProfile = useUpdateProfile();
  const setRitual = useSetRitualTime();
  const leave = useLeaveCouple();
  const deleteAccount = useDeleteAccount();
  const exportMemories = useExportMemories();
  const photos = usePhotos();

  const [timeOpen, setTimeOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [understood, setUnderstood] = useState(false);
  const [phoneMuted, setPhoneMuted] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const c = couple.data ?? null;
  const p = profile.data;
  const closed = !!c?.closed;
  const complete = !!c && !closed && c.status === 'COMPLETE' && !!c.partner;
  const waiting = !!c && !closed && !complete;
  const partnerName = complete ? c.partner?.firstName?.trim() || null : null;
  const myName = c?.me.firstName || me?.firstName || 'Tu';
  const notificationsOn = p?.notificationsEnabled ?? true;
  const morning = p?.morningMoodTime ?? null;
  const ritual = (setRitual.isPending ? setRitual.variables : null) ?? c?.ritualTime ?? null;
  const offline = codeOf(couple.error ?? profile.error) === 'OFFLINE';
  const leaving = leaveCopy(complete, partnerName);
  // Each one chooses their own photo, once the space is there (not once closed).
  const canPhoto = !!c && !closed && !!photos.data?.enabled;

  const fail = (e: unknown) => toast.show(messageFor(codeOf(e)));
  const close = () => setOpen(null);

  // Avvisi on in Noidue but off in the phone's settings: say it where it matters.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web') return;
      void Notifications.getPermissionsAsync()
        .then((r) => setPhoneMuted(r.status === 'denied'))
        .catch(() => undefined);
    }, []),
  );

  // The space is gone while I was asking to leave it: my departure went
  // through, only its answer was lost. Same end as if it had arrived.
  const alreadyOut = open === 'leave' && couple.data === null;
  useEffect(() => {
    if (!alreadyOut) return;
    setOpen(null);
    backToStart();
  }, [alreadyOut]);

  // Opened from Noi, or from the closed space (the tabs are gone then).
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace(closed ? '/' : '/(tabs)/noi');

  const pickRitual = (t: string) => {
    setTimeOpen(false);
    if (!c || t === c.ritualTime) return;
    setRitual.mutate(t, {
      onSuccess: (s) => toast.show(ritualToast(t, s.ritualTimeFromTomorrow, partnerName)),
      onError: fail,
    });
  };

  const toggleAvvisi = () => {
    const next = !notificationsOn;
    updateProfile.mutate(
      { notificationsEnabled: next },
      {
        onSuccess: async () => {
          if (!next) return;
          // Turned back on: the phone must allow them too (and know its token).
          setPhoneMuted((await registerPush(api)) === 'denied');
        },
        onError: fail,
      },
    );
  };

  const toggleMorning = () =>
    updateProfile.mutate({ morningMoodTime: morning ? null : DEFAULT_MORNING }, { onError: fail });

  const pickMorning = (t: string) => {
    if (t !== morning) updateProfile.mutate({ morningMoodTime: t }, { onError: fail });
  };

  // On: choose a code. Off: prove it is you. The lock screen does both.
  const toggleLock = () => void lock.setEnabled(!lock.enabled);

  const doExport = () =>
    exportMemories.mutate(undefined, {
      onSuccess: (how) => {
        if (how === 'downloaded') toast.show('File scaricato.');
      },
      onError: fail,
    });

  const doLeave = () =>
    leave.mutate(undefined, {
      onSuccess: () => {
        close();
        backToStart();
      },
      onError: fail,
    });

  const doDelete = () => {
    const hadPartner = complete;
    const name = partnerName ?? '';
    deleteAccount.mutate(undefined, {
      onSuccess: async () => {
        close();
        await forget();
        router.replace({
          pathname: '/account-eliminato',
          params: { p: name, hp: hadPartner ? '1' : '0' },
        });
      },
      onError: fail,
    });
  };

  const doSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      close();
      backToStart();
    } catch (e) {
      fail(e);
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 6,
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 40,
        }}
        showsVerticalScrollIndicator={false}
      >
        {closed ? (
          <BackLink label="Indietro" a11y="Indietro" onPress={goBack} />
        ) : (
          <BackLink label="Noi" onPress={goBack} />
        )}
        <PageTitle>Impostazioni</PageTitle>

        {offline ? (
          <View style={{ marginTop: 16 }}>
            <Notice
              icon={WifiSlash}
              text="Connessione assente · Potrai cambiare le impostazioni appena torna la rete."
            />
          </View>
        ) : null}

        {c ? (
          <CoupleCard
            me={myName}
            partner={complete ? partnerName || 'Il tuo partner' : null}
            line={
              complete
                ? storyLine(c.since, c.city, localDay())
                : waiting
                  ? `In attesa ${diPartner(null)}…`
                  : 'Lo spazio di coppia è chiuso'
            }
            {...(canPhoto ? { onPhoto: () => setPhotoOpen(true) } : {})}
          />
        ) : null}

        {complete && c ? (
          <>
            <SectionLabel>Il rituale</SectionLabel>
            <SettingsCard>
              <SettingsRow
                icon={Clock}
                title="Domanda della sera"
                sub={ritualSub(c.ritualTimeFromTomorrow)}
                {...(ritual ? { value: ritual } : {})}
                caret
                expanded={timeOpen}
                onPress={() => setTimeOpen((o) => !o)}
              />
              {timeOpen && ritual ? (
                <TimeChips
                  label="Domanda della sera"
                  times={timeChoices(RITUAL_TIMES, ritual)}
                  current={ritual}
                  disabled={setRitual.isPending}
                  onPick={pickRitual}
                />
              ) : null}
              {timeOpen && DEV_LOGIN && ritualTimeSoon(new Date(), c.timezone) ? (
                <View style={st.muted}>
                  <Text style={st.mutedText}>
                    Versione di prova: per provare subito, senza aspettare la sera.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={setRitual.isPending}
                    onPress={() => {
                      // The time is taken on tap, so it is always 2 minutes ahead.
                      const soon = ritualTimeSoon(new Date(), c.timezone);
                      if (soon) pickRitual(soon);
                    }}
                    style={st.mutedLink}
                  >
                    <Text style={st.mutedLinkText}>La domanda tra 2 minuti</Text>
                  </Pressable>
                </View>
              ) : null}
              <SettingsRow
                divider
                icon={BellSimple}
                title="Avvisi"
                sub={avvisiSub(partnerName)}
                switchOn={notificationsOn}
                disabled={!p}
                onPress={toggleAvvisi}
              />
              {phoneMuted && notificationsOn ? (
                <View style={st.muted}>
                  <Text style={st.mutedText}>
                    Gli avvisi di Noidue sono disattivati sul telefono.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void Linking.openSettings()}
                    style={st.mutedLink}
                  >
                    <Text style={st.mutedLinkText}>Apri le impostazioni del telefono</Text>
                  </Pressable>
                </View>
              ) : null}
              <SettingsRow
                divider
                icon={CloudSun}
                title="Meteo del mattino"
                sub={morningSub(morning, notificationsOn)}
                switchOn={!!morning && notificationsOn}
                disabled={!p || !notificationsOn}
                onPress={toggleMorning}
              />
              {morning && notificationsOn ? (
                <TimeChips
                  label="Meteo del mattino"
                  times={timeChoices(MORNING_TIMES, morning)}
                  current={morning}
                  onPick={pickMorning}
                />
              ) : null}
            </SettingsCard>
          </>
        ) : null}

        <SectionLabel>Privacy e sicurezza</SectionLabel>
        <SettingsCard>
          <SettingsRow
            icon={kindIcon(lock.kind)}
            title={lock.copy.title}
            sub={
              lock.copy.unlock
                ? 'Con un codice di riserva'
                : 'Un codice di 4 cifre, solo su questo telefono'
            }
            switchOn={lock.enabled}
            onPress={toggleLock}
          />
          {lock.enabled ? (
            <SettingsRow
              divider
              icon={LockSimple}
              title="Blocca subito"
              caret
              onPress={lock.lockNow}
            />
          ) : null}
          {/* A closed space keeps its answers for 30 days: they can still leave with you. */}
          {c ? (
            <SettingsRow
              divider
              icon={DownloadSimple}
              title="Scarica i vostri ricordi"
              sub={
                exportMemories.isPending
                  ? 'Un attimo…'
                  : 'Risposte, meteo e progetti, in un unico file'
              }
              caret
              disabled={exportMemories.isPending}
              onPress={doExport}
            />
          ) : null}
        </SettingsCard>

        {c && !closed ? (
          <>
            <SectionLabel>Spazio di coppia</SectionLabel>
            <SettingsCard>
              {complete ? (
                <SettingsRow
                  icon={Users}
                  title={`Con ${partnerName || 'il tuo partner'} su Noidue`}
                  sub={togetherSince(c.startedAt)}
                />
              ) : null}
              <SettingsRow
                divider={complete}
                icon={DoorOpen}
                title={leaving.row}
                tone="bordeaux"
                onPress={() => setOpen('leave')}
              />
            </SettingsCard>
          </>
        ) : null}

        <SectionLabel>Account</SectionLabel>
        <SettingsCard>
          <SettingsRow
            icon={SignOut}
            title="Esci dall'account"
            onPress={() => setOpen('signout')}
          />
          <SettingsRow
            divider
            icon={Trash}
            title="Elimina il mio account"
            tone="bordeaux"
            onPress={() => {
              setUnderstood(false);
              setOpen('delete');
            }}
          />
        </SettingsCard>

        <SettingsFooter
          version={VERSION}
          onPrivacy={() => openLegal('privacy')}
          onTerms={() => openLegal('termini')}
        />
      </ScrollView>

      <ConfirmSheet
        open={open === 'leave'}
        onClose={close}
        title={leaving.title}
        text={leaving.text}
        confirm={leaving.confirm}
        cancel={leaving.cancel}
        busy={leave.isPending}
        onConfirm={doLeave}
      />

      <ConfirmSheet
        open={open === 'delete'}
        onClose={close}
        title="Eliminare il tuo account?"
        text={deleteText(complete, partnerName)}
        confirm="Elimina definitivamente"
        cancel="Annulla"
        disabled={!understood}
        busy={deleteAccount.isPending}
        onConfirm={doDelete}
      >
        {c ? (
          <SheetLink
            icon={DownloadSimple}
            label="Prima, scarica i vostri ricordi"
            busy={exportMemories.isPending}
            onPress={doExport}
          />
        ) : null}
        <Checkbox
          checked={understood}
          onChange={setUnderstood}
          label="Ho capito: non si può annullare."
        />
      </ConfirmSheet>

      <ConfirmSheet
        open={open === 'signout'}
        onClose={close}
        title="Uscire dall'account?"
        text="Su questo telefono non arriveranno più avvisi. Le vostre risposte restano al sicuro: rientri quando vuoi, con lo stesso accesso."
        confirm="Esci"
        cancel="Annulla"
        busy={signingOut}
        onConfirm={() => void doSignOut()}
      />

      <ProfilePhotoSheet
        open={photoOpen && canPhoto}
        onClose={() => setPhotoOpen(false)}
        myName={myName}
        partnerName={partnerName}
        onDone={toast.show}
      />
      {toast.node}
    </View>
  );
}

const st = StyleSheet.create({
  muted: { paddingBottom: 12, paddingLeft: 36 },
  mutedText: { fontFamily: 'Nunito_400Regular', fontSize: 13, lineHeight: 18, color: colors.ink },
  mutedLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  mutedLinkText: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 14,
    color: colors.bordeaux,
    textDecorationLine: 'underline',
  },
});
