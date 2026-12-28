// Passo 2 · « Hai già un codice? » — saisie en 6 cases (un lien reçu passe par /invito).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { ApiError } from '../../api/client';
import { settle } from '../../api/settle';
import type { CoupleState } from '../../api/types';
import { PageFooter, useOverflow } from '../../components/header';
import { ClipboardText, Users } from '../../components/icons';
import { CodeInput, StateView, StepHeader } from '../../components/inizio';
import { useTyping } from '../../components/typing';
import { H1, Lead, PrimaryButton, TextButton } from '../../components/ui';
import { messageFor } from '../../lib/errors.it';
import { normalizeCodeInput } from '../../lib/invite';
import { useSession } from '../../state/session';
import { colors } from '../../theme/colors';
import { type } from '../../theme/type';

/** Under this height, the keyboard leaves room for the title and the cells only. */
const SHORT = 700;

export default function Codice() {
  const { height } = useWindowDimensions();
  const { api, signedIn } = useSession();
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const { typing, onFocus, onBlur } = useTyping(true);
  const { over, ...fit } = useOverflow();

  const joined = async (state: CoupleState) => {
    await settle(qc, ['couple'], state);
    router.replace('/inizio/collega');
  };
  const join = useMutation({
    mutationFn: (c: string) => api.post<CoupleState>('/api/couple/join', { code: c }),
    onSuccess: joined,
    onError: async (err, c) => {
      const e = err instanceof ApiError ? err.code : 'UNKNOWN';
      // One account, one space: explained on its own screen (maquette Marco).
      if (e === 'ALREADY_IN_COUPLE')
        return router.replace({ pathname: '/inizio/gia-in-coppia', params: { codice: c } });
      // The code of my own space: mine, or the one just joined when the first
      // answer was lost on the way and the button was touched again.
      if (e === 'OWN_INVITE') {
        const mine = await api.get<CoupleState>('/api/couple').catch(() => null);
        if (mine?.partner) return joined(mine);
      }
      setErrorCode(e);
    },
  });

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
        <StateView
          icon={Users}
          title="Questo spazio è già al completo"
          lead="Ogni spazio di Noidue è per due persone soltanto. Controlla il codice con chi te l'ha mandato, oppure torna al tuo."
        >
          <PrimaryButton
            label="Torna al tuo spazio"
            onPress={() => router.replace('/inizio/collega')}
          />
        </StateView>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior="padding">
      <StepHeader step={2} />
      <ScrollView
        {...fit}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <H1>Hai già un codice?</H1>
        {typing && height < SHORT ? null : (
          <Lead>Scrivi il codice che ti ha mandato il tuo partner: vi colleghiamo subito.</Lead>
        )}
        <CodeInput
          value={code}
          onChange={(v) => {
            setCode(v);
            setErrorCode(null);
          }}
          error={!!errorCode}
          onSubmit={submit}
          onFocus={onFocus}
          onBlur={onBlur}
        />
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
          style={{ marginTop: 12, alignSelf: 'center' }}
        />
      </ScrollView>
      <PageFooter plain={!over}>
        {/* Beside the button that can be touched again, above the keyboard. */}
        {errorCode ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {messageFor(errorCode)}
          </Text>
        ) : null}
        <PrimaryButton
          label="Collegati"
          busy={join.isPending}
          dimmed={code.length < 6}
          onPress={submit}
        />
        {typing ? null : (
          <TextButton
            label="Torna all'invito"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/inizio/collega'))}
            style={{ marginTop: 4 }}
          />
        )}
      </PageFooter>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 12 },
  error: { ...type.text, marginBottom: 12, textAlign: 'center', color: colors.bordeaux },
});
