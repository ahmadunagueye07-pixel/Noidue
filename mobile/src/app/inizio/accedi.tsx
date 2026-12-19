// Passo 1 · Accedi — Apple ou Google, sans mot de passe.
import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../api/client';
import { googleAvailable, googleIdToken } from '../../auth/google';
import { AppleLogo, GoogleLogo, LockSimple, WifiSlash } from '../../components/icons';
import { StepHeader } from '../../components/inizio';
import { Arch, Field, Notice, PrimaryButton, SocialButton, TextButton } from '../../components/ui';
import { DEV_LOGIN } from '../../lib/config';
import { messageFor } from '../../lib/errors.it';
import { openLegal } from '../../lib/legal';
import { prefs } from '../../lib/storage';
import { useSession } from '../../state/session';
import { colors } from '../../theme/colors';

type Busy = 'google' | 'apple' | 'dev' | null;

export default function Accedi() {
  const insets = useSafeAreaInsets();
  const { signIn } = useSession();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<{ code: string; retry: () => void } | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [devName, setDevName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS === 'ios') void AppleAuthentication.isAvailableAsync().then(setAppleAvailable);
  }, []);

  // The lock signed this phone out (too many wrong codes, or a forgotten one): say why, once.
  useEffect(() => {
    void (async () => {
      const code = await prefs.get<string | null>('signInNotice', null);
      if (code !== 'LOCK_SIGNED_OUT' && code !== 'PIN_RESET') return;
      await prefs.remove('signInNotice');
      setNotice(code);
    })().catch(() => undefined);
  }, []);

  async function finish(path: string, body: unknown, which: Busy) {
    setBusy(which);
    setError(null);
    try {
      await signIn(path, body);
      const pending = await prefs.get<string | null>('pendingInvite', null);
      router.replace(pending ? '/inizio/codice' : '/');
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'UNKNOWN';
      setError({ code, retry: () => void finish(path, body, which) });
    } finally {
      setBusy(null);
    }
  }

  async function google() {
    setBusy('google');
    setError(null);
    const res = await googleIdToken();
    setBusy(null);
    if (res.kind === 'token') {
      await finish('/api/mobile/auth/google', { idToken: res.idToken }, 'google');
    } else if (res.kind === 'error') {
      setError({ code: res.code, retry: () => void google() });
    }
  }

  async function apple() {
    try {
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!cred.identityToken) return;
      const firstName = cred.fullName?.givenName?.trim();
      await finish(
        '/api/mobile/auth/apple',
        { idToken: cred.identityToken, ...(firstName ? { firstName } : {}) },
        'apple',
      );
    } catch {
      // Annulé par la personne : rien à dire.
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <StepHeader step={1} back={false} />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 28 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <Arch />
          <Text style={styles.brand}>Noidue</Text>
          <Text style={styles.tagline}>Noi due, una storia</Text>
          <Text style={styles.promise}>Il vostro spazio, solo per voi due.</Text>
        </View>

        <View style={{ gap: 12 }}>
          {error ? (
            <Notice
              icon={error.code === 'OFFLINE' ? WifiSlash : undefined}
              text={messageFor(error.code)}
              action="Riprova"
              onAction={error.retry}
            />
          ) : notice ? (
            <Notice icon={LockSimple} text={messageFor(notice)} />
          ) : null}
          {googleAvailable ? (
            <SocialButton
              label="Continua con Google"
              icon={GoogleLogo}
              busy={busy === 'google'}
              disabled={!!busy}
              onPress={google}
            />
          ) : null}
          {appleAvailable ? (
            <SocialButton
              label="Continua con Apple"
              icon={AppleLogo}
              busy={busy === 'apple'}
              disabled={!!busy}
              onPress={apple}
            />
          ) : null}

          {DEV_LOGIN ? (
            devOpen ? (
              <View style={styles.dev}>
                <Field
                  label="Accesso di prova · il tuo nome"
                  value={devName}
                  onChangeText={setDevName}
                  autoCapitalize="words"
                  autoFocus
                  maxLength={40}
                  onSubmitEditing={() =>
                    devName.trim() &&
                    finish('/api/mobile/auth/dev', { firstName: devName.trim() }, 'dev')
                  }
                />
                <PrimaryButton
                  label="Entra"
                  busy={busy === 'dev'}
                  dimmed={!devName.trim()}
                  onPress={() =>
                    devName.trim() &&
                    finish('/api/mobile/auth/dev', { firstName: devName.trim() }, 'dev')
                  }
                />
              </View>
            ) : (
              <TextButton
                label="Accesso di prova"
                onPress={() => setDevOpen(true)}
                style={{ alignSelf: 'center' }}
              />
            )
          ) : null}

          <Text style={styles.legal}>
            Nessuna password da inventare né da ricordare.{'\n'}Continuando accetti i{' '}
            <Text style={styles.link} accessibilityRole="link" onPress={() => openLegal('termini')}>
              Termini
            </Text>{' '}
            e l'
            <Text style={styles.link} accessibilityRole="link" onPress={() => openLegal('privacy')}>
              Informativa privacy
            </Text>
            .
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 8 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  brand: {
    marginTop: 22,
    fontFamily: 'CormorantGaramond_600SemiBold',
    fontSize: 46,
    lineHeight: 50,
    color: colors.bordeaux,
  },
  tagline: {
    marginTop: 8,
    fontFamily: 'CormorantGaramond_600SemiBold_Italic',
    fontSize: 21,
    letterSpacing: 0.6,
    color: colors.terracotta,
  },
  promise: {
    marginTop: 18,
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    lineHeight: 24,
    color: colors.ink,
  },
  legal: {
    marginTop: 4,
    textAlign: 'center',
    fontFamily: 'Nunito_400Regular',
    fontSize: 13,
    lineHeight: 20,
    color: colors.soft,
  },
  link: { color: colors.bordeaux, textDecorationLine: 'underline' },
  dev: {
    gap: 12,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(201,168,106,.6)',
  },
});
