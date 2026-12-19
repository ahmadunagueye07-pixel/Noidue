// Connexion sans mot de passe (Apple, Google ; accès de prova en dev),
// partagée par Accedi et l'invitation. L'ordre suit le téléphone : Apple
// d'abord sur iPhone, Google sur Android.
import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import type { Icon } from 'phosphor-react-native';
import { ApiError } from '../api/client';
import { googleAvailable, googleIdToken } from '../auth/google';
import { appleSignInBody } from '../lib/apple';
import { DEV_LOGIN, DEV_LOGIN_CODE } from '../lib/config';
import { messageFor } from '../lib/errors.it';
import { openLegal } from '../lib/legal';
import { useSession } from '../state/session';
import { colors } from '../theme/colors';
import { AppleLogo, GoogleLogo, WifiSlash } from './icons';
import { Field, Notice, PrimaryButton, SocialButton, TextButton } from './ui';

type Busy = 'google' | 'apple' | 'dev' | null;

export function SignInButtons({
  onSignedIn,
  offlineText,
  notice,
}: {
  /** Once signed in: the next step belongs to the screen (home, or the invitation). */
  onSignedIn: () => void;
  /** The offline line (the invitation reassures: it stays valid). */
  offlineText?: string;
  /** Shown while there is no error (the lock signed this phone out…). */
  notice?: { icon?: Icon; text: string } | null;
}) {
  const { signIn } = useSession();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<{ code: string; retry: () => void } | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [devName, setDevName] = useState('');
  const [devCode, setDevCode] = useState('');

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    void AppleAuthentication.isAvailableAsync()
      .then(setAppleAvailable)
      .catch(() => setAppleAvailable(false));
  }, []);

  async function finish(path: string, body: unknown, which: Busy) {
    setBusy(which);
    setError(null);
    try {
      await signIn(path, body);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'UNKNOWN';
      setError({ code, retry: () => void finish(path, body, which) });
      setBusy(null);
      return;
    }
    setBusy(null);
    onSignedIn();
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
    let cred: AppleAuthentication.AppleAuthenticationCredential;
    try {
      cred = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
    } catch {
      // Annulé par la personne : rien à dire.
      return;
    }
    const body = appleSignInBody(cred);
    if (!body) return;
    await finish('/api/mobile/auth/apple', body, 'apple');
  }

  const devReady = !!devName.trim() && (!DEV_LOGIN_CODE || !!devCode.trim());
  const dev = () =>
    devReady &&
    finish(
      '/api/mobile/auth/dev',
      { firstName: devName.trim(), ...(DEV_LOGIN_CODE ? { code: devCode.trim() } : {}) },
      'dev',
    );

  const appleButton = appleAvailable ? (
    <SocialButton
      key="apple"
      label="Continua con Apple"
      icon={AppleLogo}
      busy={busy === 'apple'}
      disabled={!!busy}
      onPress={apple}
    />
  ) : null;
  const googleButton = googleAvailable ? (
    <SocialButton
      key="google"
      label="Continua con Google"
      icon={GoogleLogo}
      busy={busy === 'google'}
      disabled={!!busy}
      onPress={google}
    />
  ) : null;

  return (
    <View style={{ gap: 12 }}>
      {error ? (
        <Notice
          icon={error.code === 'OFFLINE' ? WifiSlash : undefined}
          text={error.code === 'OFFLINE' && offlineText ? offlineText : messageFor(error.code)}
          // A wrong test code is fixed in the field, not by sending it again.
          {...(error.code === 'TEST_CODE_INVALID'
            ? {}
            : { action: 'Riprova', onAction: error.retry })}
        />
      ) : notice ? (
        <Notice icon={notice.icon} text={notice.text} />
      ) : null}
      {Platform.OS === 'ios' ? [appleButton, googleButton] : [googleButton, appleButton]}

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
              onSubmitEditing={() => void dev()}
            />
            {DEV_LOGIN_CODE ? (
              <Field
                label="Codice di prova"
                value={devCode}
                onChangeText={setDevCode}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={32}
                onSubmitEditing={() => void dev()}
              />
            ) : null}
            <PrimaryButton
              label="Entra"
              busy={busy === 'dev'}
              dimmed={!devReady}
              onPress={() => void dev()}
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
    </View>
  );
}

/** « Nessuna password… Continuando accetti i Termini e l'Informativa privacy. » */
export function LegalLine({ lead }: { lead: string }) {
  return (
    <Text style={styles.legal}>
      {lead}
      {'\n'}Continuando accetti i{' '}
      <Text style={styles.link} accessibilityRole="link" onPress={() => openLegal('termini')}>
        Termini
      </Text>{' '}
      e l'
      <Text style={styles.link} accessibilityRole="link" onPress={() => openLegal('privacy')}>
        Informativa privacy
      </Text>
      .
    </Text>
  );
}

const styles = StyleSheet.create({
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
