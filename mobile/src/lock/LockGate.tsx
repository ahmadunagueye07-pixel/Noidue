// Verrou de Noidue (décision n° 7) : à l'ouverture et au retour après plus de
// 5 minutes en arrière-plan ; Face ID ou l'empreinte, et un code à 4 chiffres
// propre au téléphone. L'écran passe au-dessus de tout, feuilles comprises
// (une Modal), et l'aperçu du sélecteur d'apps ne montre qu'une page crème.
import * as LocalAuthentication from 'expo-local-authentication';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Keyboard, Modal, Platform, StyleSheet, View } from 'react-native';
import { Monogram } from '../components/ui';
import {
  biometricCopy,
  biometricKind,
  type BiometricCopy,
  type BiometricKind,
} from '../lib/biometrics';
import { backToStart } from '../lib/nav';
import { prefs } from '../lib/storage';
import { useCouple, useSession } from '../state/session';
import { colors } from '../theme/colors';
import { LockScreen, type SignOutReason } from './LockScreen';
import { PinSetup } from './PinSetup';
import { clearPin, hasPin, resetFailures, savePin } from './pin-store';
import { shouldLock } from './shouldLock';

interface LockValue {
  /** The lock is on, on this phone. */
  enabled: boolean;
  /** Nothing of the lock covers the app right now. */
  open: boolean;
  /**
   * On: the person chooses a code. Off: they prove it is them first.
   * Resolves to the lock's state afterwards (unchanged when they cancel).
   */
  setEnabled(v: boolean): Promise<boolean>;
  /** « Blocca subito ». */
  lockNow(): void;
  /**
   * Proves it is the owner before a private place opens (the garden): Face ID
   * or the fingerprint first, then the code. False when they give up, or when
   * the lock is off (the caller offers to turn it on).
   */
  verify(reason: string): Promise<boolean>;
  /** The sensor the phone will ask for; 'none': the code alone. */
  kind: BiometricKind;
  /** How this phone names it (« Blocco con Face ID »). */
  copy: BiometricCopy;
}

type Request =
  | { kind: 'unlock'; auto: boolean; id: number }
  | { kind: 'disable'; id: number }
  | { kind: 'garden'; id: number }
  | { kind: 'setup'; id: number };

/** The person closed the system prompt: nothing failed, nothing else to ask. */
const GAVE_UP = new Set(['user_cancel', 'system_cancel', 'app_cancel']);

const LockCtx = createContext<LockValue | null>(null);

export function useLock(): LockValue {
  const v = useContext(LockCtx);
  if (!v) throw new Error('useLock outside LockGate');
  return v;
}

async function readKind(): Promise<BiometricKind> {
  if (Platform.OS === 'web') return 'none';
  try {
    // Android: only a « strong » sensor counts (a weak face unlock can open
    // with a photo). iOS reports every Face ID / Touch ID as strong.
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if (level < LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG) return 'none';
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    return biometricKind(types, Platform.OS);
  } catch {
    return 'none';
  }
}

export function LockGate({ children }: { children: ReactNode }) {
  const session = useSession();
  const { signedIn, api } = session;
  const partner = useCouple().data?.partner?.firstName ?? null;
  const [enabled, setEnabledState] = useState(false);
  const [kind, setKind] = useState<BiometricKind>('none');
  const [request, setRequestState] = useState<Request | null>(null);
  const [checked, setChecked] = useState(false);
  const [away, setAway] = useState(false);
  const enabledRef = useRef(false);
  const requestRef = useRef<Request | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const verifier = useRef<((v: boolean) => void) | null>(null);
  const kindRef = useRef<BiometricKind>('none');
  const background = useRef<number | null>(null);
  const prompting = useRef(false);
  const booted = useRef(false);
  const ids = useRef(0);
  const signOutRef = useRef(session.signOut);

  useEffect(() => {
    signOutRef.current = session.signOut;
  });

  const setRequest = useCallback((r: Request | null) => {
    requestRef.current = r;
    setRequestState(r);
  }, []);

  const markEnabled = useCallback((v: boolean) => {
    enabledRef.current = v;
    setEnabledState(v);
  }, []);

  /** Ends a « turn on / turn off » in progress, with the lock as it stands. */
  const settle = useCallback((v: boolean) => {
    const resolve = resolver.current;
    resolver.current = null;
    resolve?.(v);
  }, []);

  /** Ends a « prove it is you » in progress (the garden). */
  const endVerify = useCallback((v: boolean) => {
    const resolve = verifier.current;
    verifier.current = null;
    resolve?.(v);
  }, []);

  const signOutFor = useCallback(async (reason: SignOutReason) => {
    // Written first: the sign-in page may open before the sign-out is over.
    await prefs.set('signInNotice', reason).catch(() => undefined);
    try {
      await signOutRef.current();
    } catch {
      // The keychain refused: still signed in, so the lock stays.
      await prefs.remove('signInNotice').catch(() => undefined);
      throw new Error('SIGN_OUT_FAILED');
    }
    backToStart();
  }, []);

  const lockUp = useCallback(
    (auto: boolean) => {
      Keyboard.dismiss();
      // A « turn the lock off » in progress gives way: the lock stays on.
      settle(enabledRef.current);
      endVerify(false);
      setRequest({ kind: 'unlock', auto, id: ++ids.current });
      // A lock without its code (a backup restored on another phone): the
      // code was the proof, so the account signs in again, then picks a new one.
      void hasPin().then(
        (ok) => {
          if (!ok) void signOutFor('PIN_RESET').catch(() => undefined);
        },
        () => undefined, // keychain unreadable for now: stay locked
      );
    },
    [settle, endVerify, setRequest, signOutFor],
  );

  const updateKind = useCallback((k: BiometricKind) => {
    kindRef.current = k;
    setKind(k);
  }, []);

  useEffect(() => {
    void readKind().then(updateKind);
  }, [updateKind]);

  useEffect(() => {
    if (!signedIn) {
      booted.current = true;
      background.current = null;
      settle(false);
      endVerify(false);
      setRequest(null);
      markEnabled(false);
      setChecked(true);
      return;
    }
    let alive = true;
    void (async () => {
      let on: boolean;
      try {
        on = await prefs.get('lockEnabled', false);
      } catch {
        // Settings unreadable: a code on this phone means the lock was on.
        on = await hasPin().catch(() => true);
      }
      if (!alive) return;
      // Marked here, not before the read: an effect run twice (React's dev
      // checks) must still lock the app when it opens.
      const first = !booted.current;
      booted.current = true;
      markEnabled(on);
      // Only when the app opens: someone who has just signed in proved who they are.
      if (on && first) lockUp(true);
      setChecked(true);
    })();
    return () => {
      alive = false;
    };
  }, [signedIn, settle, endVerify, setRequest, markEnabled, lockUp]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      // The system prompt itself makes the app « inactive »: not a departure.
      if (prompting.current) return;
      if (state !== 'active') {
        setAway(true);
        if (state === 'background' && background.current == null) background.current = Date.now();
        return;
      }
      const at = background.current;
      background.current = null;
      void readKind().then(updateKind);
      if (
        at != null &&
        enabledRef.current &&
        requestRef.current?.kind !== 'unlock' &&
        shouldLock(at, Date.now(), true)
      )
        lockUp(true);
      setAway(false);
    });
    return () => sub.remove();
  }, [lockUp, updateKind]);

  const authenticate = useCallback(async (reason: string) => {
    prompting.current = true;
    try {
      return await LocalAuthentication.authenticateAsync({
        promptMessage: reason,
        cancelLabel: 'Annulla',
        fallbackLabel: 'Usa il codice',
        // The phone's own passcode never opens Noidue: the code here is ours.
        disableDeviceFallback: true,
        biometricsSecurityLevel: 'strong',
      });
    } catch {
      return { success: false as const, error: 'unknown' as const };
    } finally {
      prompting.current = false;
    }
  }, []);

  const finish = useCallback(
    (v: boolean) => {
      markEnabled(v);
      setRequest(null);
      settle(v);
    },
    [markEnabled, setRequest, settle],
  );

  const cancel = useCallback(() => {
    if (requestRef.current?.kind === 'garden') {
      setRequest(null);
      endVerify(false);
      return;
    }
    finish(enabledRef.current);
  }, [finish, setRequest, endVerify]);

  const onSetupDone = useCallback(
    async (pin: string) => {
      await savePin(pin); // a failure keeps the setup open, with a calm line
      await prefs.set('lockEnabled', true);
      // The server keeps a copy for the export; the phone stays the authority.
      void api.patch('/api/me/profile', { lockEnabled: true }).catch(() => undefined);
      finish(true);
    },
    [api, finish],
  );

  const onVerified = useCallback(async () => {
    const r = requestRef.current;
    if (r?.kind === 'garden') {
      setRequest(null);
      endVerify(true);
      return;
    }
    if (r?.kind !== 'disable') {
      setRequest(null);
      return;
    }
    await prefs.set('lockEnabled', false).catch(() => undefined);
    await clearPin().catch(() => undefined);
    void api.patch('/api/me/profile', { lockEnabled: false }).catch(() => undefined);
    finish(false);
  }, [api, finish, setRequest, endVerify]);

  // Under the lock's Modal while it opens or closes, and in the app switcher.
  const covered = !checked || request != null || (away && enabled);

  const value = useMemo<LockValue>(
    () => ({
      enabled,
      open: !covered,
      kind,
      copy: biometricCopy(kind, Platform.OS),
      setEnabled(v) {
        return new Promise<boolean>((resolve) => {
          if (v === enabledRef.current) {
            resolve(v);
            return;
          }
          settle(enabledRef.current);
          resolver.current = resolve;
          Keyboard.dismiss();
          setRequest(
            v ? { kind: 'setup', id: ++ids.current } : { kind: 'disable', id: ++ids.current },
          );
        });
      },
      lockNow() {
        if (enabledRef.current) lockUp(false);
      },
      async verify(reason) {
        // Never while the lock, or another question, is already on screen.
        if (!enabledRef.current || requestRef.current) return false;
        endVerify(false);
        if (kindRef.current !== 'none') {
          const r = await authenticate(reason);
          if (r.success) {
            await resetFailures().catch(() => undefined);
            return true;
          }
          if (GAVE_UP.has(r.error)) return false;
          // Locked out, « Usa il codice », or the sensor is gone: the code.
          if (!enabledRef.current || requestRef.current) return false;
        }
        return new Promise<boolean>((resolve) => {
          verifier.current = resolve;
          Keyboard.dismiss();
          setRequest({ kind: 'garden', id: ++ids.current });
        });
      },
    }),
    [enabled, covered, kind, lockUp, setRequest, settle, endVerify, authenticate],
  );

  return (
    <LockCtx.Provider value={value}>
      <View style={{ flex: 1 }}>
        {children}
        {covered ? (
          <View style={[StyleSheet.absoluteFill, st.cover]}>
            {away ? <Monogram width={120} /> : null}
          </View>
        ) : null}
      </View>
      <Modal
        visible={request != null}
        animationType="none"
        statusBarTranslucent
        navigationBarTranslucent
        // Android's back button: a way out of setup, never out of the lock.
        onRequestClose={() => {
          if (requestRef.current && requestRef.current.kind !== 'unlock') cancel();
        }}
      >
        <View style={st.modal}>
          {/* On a tablet, the lock keeps a phone's width, in the middle. */}
          <View style={st.modalColumn}>
            {request?.kind === 'setup' ? (
              <PinSetup
                key={request.id}
                biometrics={kind !== 'none'}
                onDone={onSetupDone}
                onCancel={cancel}
              />
            ) : request ? (
              <LockScreen
                key={request.id}
                purpose={request.kind}
                // The garden asked the sensor already: the code comes first there.
                auto={request.kind === 'unlock' ? request.auto : request.kind === 'disable'}
                kind={kind}
                copy={biometricCopy(kind, Platform.OS)}
                partner={partner}
                authenticate={authenticate}
                onSuccess={() => void onVerified()}
                {...(request.kind !== 'unlock' ? { onCancel: cancel } : {})}
                onSignOut={signOutFor}
              />
            ) : null}
          </View>
        </View>
      </Modal>
    </LockCtx.Provider>
  );
}

const st = StyleSheet.create({
  cover: { backgroundColor: colors.cream, alignItems: 'center', justifyContent: 'center' },
  modal: { flex: 1, alignItems: 'center', backgroundColor: colors.cream },
  modalColumn: { flex: 1, width: '100%', maxWidth: 640 },
});
