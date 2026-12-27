// Passo 4 · Privacy e via — trois promesses, Face ID, avis du soir (avec un
// exemple de notification), résumé et « Insieme dal » (facultatif).
// Pour le partenaire invité (passo 3 di 3) : l'heure est celle choisie par
// l'autre, et le résumé dit ce qui est « insieme » ou « da parlarne ».
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Icon } from 'phosphor-react-native';
import { ApiError } from '../../api/client';
import { settle } from '../../api/settle';
import type { CoupleState } from '../../api/types';
import { BellSimple, CheckCircle, EyeSlash, Users, WifiSlash } from '../../components/icons';
import { StepHeader } from '../../components/inizio';
import {
  Eyebrow,
  Field,
  H1,
  IconBubble,
  Monogram,
  Notice,
  PrimaryButton,
  Toggle,
} from '../../components/ui';
import { localDay, longItalianDate } from '../../lib/dates';
import { messageFor } from '../../lib/errors.it';
import { eNome } from '../../lib/italian';
import { storyInput } from '../../lib/noi-forms';
import { useLock } from '../../lock/LockGate';
import { kindIcon } from '../../lock/LockScreen';
import { registerPush } from '../../lib/push';
import { pushPreview } from '../../lib/push-preview';
import { projectsLine } from '../../lib/projects';
import { prefs } from '../../lib/storage';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';

const RITUALS = ['20:00', '20:30', '21:00', '21:30'];

export default function Privacy() {
  const insets = useSafeAreaInsets();
  const { api, me, setOnboardingDone } = useSession();
  const qc = useQueryClient();
  const couple = useCouple().data;
  const lock = useLock();
  const [faceId, setFaceId] = useState(true);
  const [notif, setNotif] = useState(true);
  const [ritual, setRitual] = useState('20:30');
  const [ritualOpen, setRitualOpen] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [sinceOpen, setSinceOpen] = useState(false);
  const [sinceText, setSinceText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (couple?.ritualTime) setRitual(couple.ritualTime);
  }, [couple?.ritualTime]);
  useEffect(() => {
    void prefs.get('partnerName', '').then(setPartnerName);
  }, []);

  const myName = couple?.me.firstName ?? me?.firstName ?? '';
  const knownPartner = couple?.partner?.firstName || partnerName.trim() || null;
  const partner = knownPartner ?? 'il tuo partner';
  const joined = couple?.status === 'COMPLETE';
  const joiner = couple?.me.role === 'JOINER';
  const names = couple?.projects.map((p) => p.title) ?? [];
  const talk = couple?.projects.filter((p) => p.discuss).length ?? 0;

  const since = couple?.since ?? null;

  async function start() {
    setErr(null);
    setOffline(false);
    // « Insieme dal » is optional, but what is typed must be a real past day.
    const typed = !since && sinceText.trim() ? storyInput(sinceText, '', localDay()) : null;
    if (typed && !typed.ok) return setErr(typed.error);
    const together = typed?.ok && typed.value.since ? { since: typed.value.since } : null;
    setBusy(true);
    try {
      // The time and time zone are the couple's, set by who opened the space:
      // the invited partner changes them together, in Impostazioni.
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const patch = {
        ...(joiner ? {} : { ritualTime: ritual, ...(timezone ? { timezone } : {}) }),
        ...together,
      };
      if (Object.keys(patch).length)
        await settle(qc, ['couple'], await api.patch<CoupleState>('/api/couple/settings', patch));
      // Turning the lock on opens the code setup; « Annulla » there comes back
      // here, with the lock off, so the choice stays the person's.
      if (!(await lock.setEnabled(faceId)) && faceId) {
        setFaceId(false);
        return;
      }
      if (notif) await registerPush(api);
      await setOnboardingDone(true);
      router.replace('/inizio/benvenuti');
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'UNKNOWN';
      setOffline(code === 'OFFLINE');
      setErr(messageFor(code));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior="padding">
      <StepHeader step={joiner ? 3 : 4} of={joiner ? 3 : 4} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <H1>Tutto resta tra voi due.</H1>
        <View style={{ marginTop: 14 }}>
          <Pledge
            icon={Users}
            title="Solo voi due"
            text={`Risposte, progetti e foto li vedete soltanto tu ${eNome(partner)}.`}
          />
          <Pledge
            icon={kindIcon(lock.kind)}
            title={lock.copy.title}
            text={
              joiner
                ? 'Le risposte restano chiuse, anche se il telefono passa di mano.'
                : 'Risposte e giardini segreti restano chiusi, anche se il telefono passa di mano.'
            }
            toggle={{ on: faceId, set: setFaceId }}
          />
          <Pledge
            icon={BellSimple}
            title={`Un avviso alle ${ritual}`}
            text={
              joiner
                ? `L'ora l'ha scelta ${partner}: potete cambiarla insieme, in Impostazioni.`
                : `Solo per la domanda della sera e per ${partner}. Mai pubblicità.`
            }
            toggle={{ on: notif, set: setNotif, label: 'Avvisi' }}
            last={joiner}
          >
            {notif ? <PushExample {...pushPreview(knownPartner)} /> : null}
          </Pledge>
          {joiner ? null : (
            <Pledge
              icon={EyeSlash}
              title="Niente viene condiviso"
              text="Nessuna pubblicità, nessun dato venduto. Mai."
              last
            />
          )}
        </View>

        <View style={styles.summary}>
          <Eyebrow>Il vostro inizio</Eyebrow>
          <Row
            label="Coppia"
            value={joined ? `${myName} & ${partner}` : `${myName} · ${partner} in arrivo`}
          />
          {since ? (
            <Row label="Insieme dal" value={longItalianDate(since)} />
          ) : sinceOpen ? (
            <View style={styles.sinceField}>
              <Field
                label="Insieme dal"
                value={sinceText}
                onChangeText={(v) => {
                  setSinceText(v);
                  setErr(null);
                }}
                placeholder="Es. 14/02/2024"
                keyboardType="numbers-and-punctuation"
                maxLength={10}
                autoFocus
              />
            </View>
          ) : (
            <View style={[styles.row, { minHeight: 48 }]}>
              <Text style={styles.rowLabel}>Insieme dal</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Aggiungi da quando state insieme"
                onPress={() => setSinceOpen(true)}
                style={styles.change}
              >
                <Text style={styles.changeText}>Aggiungi</Text>
              </Pressable>
            </View>
          )}
          {joiner ? (
            <Row label="Progetti" value={projectsLine(names.length, talk)} last />
          ) : (
            <Row label="Progetti" value={names.length ? names.join(', ') : 'Più avanti, in Noi'} />
          )}
          {joiner ? null : (
            <>
              <View style={[styles.row, { minHeight: 48, borderBottomWidth: 0 }]}>
                <Text style={styles.rowLabel}>Domanda della sera</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <Text style={styles.rowValue}>{ritual}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: ritualOpen }}
                    onPress={() => setRitualOpen((o) => !o)}
                    style={styles.change}
                  >
                    <Text style={styles.changeText}>Cambia</Text>
                  </Pressable>
                </View>
              </View>
              {ritualOpen ? (
                <View style={styles.options}>
                  {RITUALS.map((t) => {
                    const a = t === ritual;
                    return (
                      <Pressable
                        key={t}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: a }}
                        onPress={() => {
                          setRitual(t);
                          setRitualOpen(false);
                        }}
                        style={[styles.option, a ? styles.optionOn : styles.optionOff]}
                      >
                        <Text
                          style={[styles.optionText, { color: a ? colors.cream : colors.bordeaux }]}
                        >
                          {t}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              <View style={styles.success}>
                <CheckCircle size={22} color={colors.sage} />
                <Text style={styles.successText}>
                  {names.length
                    ? 'I vostri progetti sono già in Noi, con tappe e conti alla rovescia.'
                    : 'I vostri progetti vi aspettano in Noi, quando vorrete.'}
                </Text>
              </View>
            </>
          )}
        </View>
      </ScrollView>
      <View
        style={{
          paddingTop: 12,
          paddingHorizontal: 24,
          paddingBottom: insets.bottom + 28,
          gap: 10,
        }}
      >
        {err ? <Notice icon={offline ? WifiSlash : undefined} text={err} /> : null}
        <PrimaryButton label="Iniziamo" busy={busy} onPress={start} />
      </View>
    </KeyboardAvoidingView>
  );
}

function Pledge(props: {
  icon: Icon;
  title: string;
  text: string;
  toggle?: { on: boolean; set: (v: boolean) => void; label?: string };
  last?: boolean;
  /** Under the text, e.g. the example of a notification. */
  children?: ReactNode;
}) {
  return (
    <View style={[styles.promise, !props.last && styles.promiseLine]}>
      <View style={styles.promiseRow}>
        <IconBubble icon={props.icon} />
        <View style={{ flex: 1, paddingTop: 2 }}>
          <Text style={styles.promiseTitle}>{props.title}</Text>
          <Text style={styles.promiseText}>{props.text}</Text>
        </View>
        {props.toggle ? (
          <Toggle
            on={props.toggle.on}
            onChange={props.toggle.set}
            label={props.toggle.label ?? props.title}
          />
        ) : null}
      </View>
      {props.children}
    </View>
  );
}

/** What will really arrive on the phone, before the phone asks for the permission. */
function PushExample({ title, body }: { title: string; body: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`Un esempio di avviso. ${title}. ${body}`}
      style={styles.push}
    >
      <View style={styles.pushIcon}>
        <Monogram width={26} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.pushTitle}>{title}</Text>
        <Text style={styles.pushBody}>{body}</Text>
      </View>
    </View>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, { flexShrink: 1, textAlign: 'right' }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingTop: 20, paddingHorizontal: 24, paddingBottom: 16 },
  promise: { paddingVertical: 14 },
  promiseRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  promiseLine: { borderBottomWidth: 1, borderBottomColor: 'rgba(201,168,106,.35)' },
  promiseTitle: { fontFamily: 'Nunito_700Bold', fontSize: 16, color: colors.ink },
  promiseText: {
    marginTop: 3,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.soft,
  },
  push: {
    marginTop: 12,
    // Under the text, past the icon.
    marginLeft: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.45)',
  },
  pushIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cream,
  },
  pushTitle: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, lineHeight: 19, color: colors.ink },
  pushBody: { fontFamily: 'Nunito_400Regular', fontSize: 13, lineHeight: 18, color: colors.ink },
  sinceField: {
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(201,168,106,.25)',
  },
  summary: {
    marginTop: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.4)',
    borderRadius: 20,
    paddingTop: 16,
    paddingHorizontal: 18,
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  },
  row: {
    marginTop: 4,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(201,168,106,.25)',
  },
  rowLabel: { fontFamily: 'Nunito_400Regular', fontSize: 14, color: colors.soft },
  rowValue: { fontFamily: 'Nunito_700Bold', fontSize: 15, color: colors.ink },
  change: { height: 48, paddingLeft: 10, paddingRight: 4, justifyContent: 'center' },
  changeText: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 14,
    color: colors.bordeaux,
    textDecorationLine: 'underline',
  },
  options: { flexDirection: 'row', gap: 8, paddingBottom: 12 },
  option: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionOn: { backgroundColor: colors.terracottaText, borderColor: colors.terracottaText },
  optionOff: { backgroundColor: colors.white, borderColor: 'rgba(201,168,106,.55)' },
  optionText: { fontFamily: 'Nunito_700Bold', fontSize: 15 },
  success: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(201,168,106,.25)',
  },
  successText: {
    flex: 1,
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
});
