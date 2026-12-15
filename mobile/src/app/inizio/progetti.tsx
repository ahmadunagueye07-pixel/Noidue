// Passo 3 · I vostri progetti di vita.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Icon } from 'phosphor-react-native';
import { ApiError } from '../../api/client';
import type { CoupleState, ProjectType } from '../../api/types';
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
import { StepHeader } from '../../components/inizio';
import { Field, H1, Knob, Lead, Notice, PrimaryButton, TextButton } from '../../components/ui';
import { messageFor } from '../../lib/errors.it';
import {
  checkProjects,
  emptyDrafts,
  fromState,
  PROJECTS,
  toPayload,
  type Draft,
  type Drafts,
} from '../../lib/projects';
import { useCouple, useSession } from '../../state/session';
import { colors } from '../../theme/colors';

const ICONS: Record<ProjectType, Icon> = {
  MATRIMONIO: Champagne,
  VIAGGIO: AirplaneTilt,
  CASA: HouseLine,
  BEBE: BabyCarriage,
  STUDI: GraduationCap,
  NUOVA_VITA: Plant,
  ALTRO: Sparkle,
};

export default function Progetti() {
  const insets = useSafeAreaInsets();
  const { api } = useSession();
  const qc = useQueryClient();
  const couple = useCouple();
  const [drafts, setDrafts] = useState<Drafts>(emptyDrafts);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!loaded && couple.data) {
      if (couple.data.projects.length) setDrafts(fromState(couple.data.projects));
      setLoaded(true);
    }
  }, [couple.data, loaded]);

  const save = useMutation({
    mutationFn: () => api.put<CoupleState>('/api/couple/projects', { projects: toPayload(drafts) }),
    onSuccess: (state) => {
      qc.setQueryData(['couple'], state);
      router.push('/inizio/privacy');
    },
  });

  const check = checkProjects(drafts);
  const update = (type: ProjectType, patch: Partial<Draft>) =>
    setDrafts((d) => ({ ...d, [type]: { ...d[type], ...patch } }));

  const err = save.error instanceof ApiError ? save.error.code : save.error ? 'UNKNOWN' : null;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.cream }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StepHeader step={3} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ paddingHorizontal: 4 }}>
          <H1>I vostri progetti di vita</H1>
          <Lead style={{ marginTop: 8 }}>Raccontateci dove state andando, insieme.</Lead>
        </View>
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
                      label="Quando?"
                      placeholder={p.phQ}
                      value={v.quando}
                      maxLength={60}
                      onChangeText={(t) => update(p.type, { quando: t })}
                    />
                    <Field
                      label="Primo passo"
                      placeholder={p.phP}
                      value={v.passo}
                      maxLength={200}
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
      <View style={[styles.footer, { paddingBottom: insets.bottom + 24 }]}>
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
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingTop: 20, paddingHorizontal: 20, paddingBottom: 22 },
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
  cardName: { flex: 1, fontFamily: 'Nunito_700Bold', fontSize: 16, color: colors.ink },
  fields: { paddingTop: 2, paddingHorizontal: 14, paddingBottom: 16, gap: 12 },
  note: {
    marginTop: 18,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 21,
    color: colors.soft,
  },
  footer: {
    paddingTop: 10,
    paddingHorizontal: 24,
    borderTopWidth: 1,
    borderTopColor: 'rgba(201,168,106,.3)',
    backgroundColor: colors.cream,
  },
  hint: {
    paddingBottom: 10,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.soft,
  },
});
