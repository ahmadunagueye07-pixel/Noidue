// Passo 2 · « Hai già un codice? » — saisie en 6 cases, ou code reçu par lien.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import type { CoupleState } from '../../api/types';
import { ClipboardText, Users } from '../../components/icons';
import { CodeInput, StepHeader } from '../../components/inizio';
import { H1, IconBubble, Lead, PrimaryButton, TextButton } from '../../components/ui';
import { messageFor } from '../../lib/errors.it';
import { normalizeCodeInput } from '../../lib/invite';
import { prefs } from '../../lib/storage';
import { useSession } from '../../state/session';
import { colors } from '../../theme/colors';

export default function Codice() {
  const insets = useSafeAreaInsets();
  const { api, signedIn } = useSession();
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const join = useMutation({
    mutationFn: (c: string) => api.post<CoupleState>('/api/couple/join', { code: c }),
    onSuccess: async (state) => {
      await prefs.remove('pendingInvite');
      qc.setQueryData(['couple'], state);
      router.replace('/inizio/collega');
    },
    onError: async (err) => {
      await prefs.remove('pendingInvite');
      setErrorCode(err instanceof ApiError ? err.code : 'UNKNOWN');
    },
  });

  // Code arrivé par lien d'invitation : on rejoint sans rien demander.
  const tried = useRef(false);
  useEffect(() => {
    if (!signedIn || tried.current) return;
    tried.current = true;
    void prefs.get<string | null>('pendingInvite', null).then((p) => {
      if (p && p.length === 6) {
        setCode(p);
        join.mutate(p);
      }
    });
  }, [signedIn, join]);

  if (!signedIn) return <Redirect href="/inizio/accedi" />;

  const submit = () => {
    if (code.length === 6 && !join.isPending) {
      setErrorCode(null);
      join.mutate(code);
    }
  };

  if (errorCode === 'COUPLE_FULL') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.cream }}>
        <StepHeader step={2} />
        <View style={[styles.body, { paddingBottom: insets.bottom + 28 }]}>
          <View style={{ flex: 1 }}>
            <IconBubble icon={Users} size={56} bg="rgba(233,195,192,.4)" />
            <H1 style={{ marginTop: 20 }}>Questo spazio è già al completo</H1>
            <Lead>
              Ogni spazio di Noidue è per due persone soltanto. Controlla il codice con chi te l'ha
              mandato, oppure torna al tuo.
            </Lead>
          </View>
          <PrimaryButton
            label="Torna al tuo spazio"
            onPress={() => router.replace('/inizio/collega')}
          />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.cream }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StepHeader step={2} />
      <View style={[styles.body, { paddingBottom: insets.bottom + 28 }]}>
        <View style={{ flex: 1 }}>
          <H1>Hai già un codice?</H1>
          <Lead>Scrivi il codice che ti ha mandato il tuo partner: vi colleghiamo subito.</Lead>
          <CodeInput
            value={code}
            onChange={(v) => {
              setCode(v);
              setErrorCode(null);
            }}
            error={!!errorCode}
            onSubmit={submit}
          />
          {errorCode ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {messageFor(errorCode)}
            </Text>
          ) : null}
          <View style={{ alignItems: 'center', marginTop: 10 }}>
            <TextButton
              label="Incolla il codice"
              icon={ClipboardText}
              onPress={async () => {
                const t = normalizeCodeInput(await Clipboard.getStringAsync());
                if (t) {
                  setCode(t);
                  setErrorCode(null);
                }
              }}
            />
          </View>
        </View>
        <View style={{ gap: 4 }}>
          <PrimaryButton
            label="Collegati"
            busy={join.isPending}
            dimmed={code.length < 6}
            onPress={submit}
          />
          <TextButton
            label="Torna all'invito"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/inizio/collega'))}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: 24, paddingTop: 20 },
  error: {
    marginTop: 14,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.bordeaux,
  },
});
