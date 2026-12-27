// L'écran « Noidue è chiusa » (maquette Impostazioni, Blocco) : Face ID ou
// l'empreinte d'abord, le code à 4 chiffres en secours. 5 codes faux : une
// minute de pause ; 10 : on se reconnecte (décision n° 7). Les essais sont
// comptés au trousseau : fermer l'app ne les remet pas à zéro.
import type { LocalAuthenticationResult } from 'expo-local-authentication';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Icon } from 'phosphor-react-native';
import { Eye, Fingerprint, Password, ScanSmiley } from '../components/icons';
import { ConfirmSheet } from '../components/sheet';
import { Arch, H1, PrimaryButton, TextButton } from '../components/ui';
import { afterBiometricError, type BiometricCopy, type BiometricKind } from '../lib/biometrics';
import { DEFAULT_MESSAGE } from '../lib/errors.it';
import { eNome } from '../lib/italian';
import { PIN_LENGTH, pauseSeconds, pinNotice, pinPolicy, spendPause } from '../lib/pin';
import { colors } from '../theme/colors';
import { PadLink, PinScreen, useCompact } from './PinPad';
import {
  checkPin,
  readFailures,
  recordFailure,
  resetFailures,
  savePause,
  type Failures,
} from './pin-store';

export type SignOutReason = 'LOCK_SIGNED_OUT' | 'PIN_RESET';

/** The icon of the sensor the phone will ask for; the code's own when there is none. */
export function kindIcon(kind: BiometricKind): Icon {
  if (kind === 'fingerprint') return Fingerprint;
  if (kind === 'iris') return Eye;
  if (kind === 'face') return ScanSmiley;
  return Password;
}

type Stage = 'idle' | 'scan' | 'fail' | 'pin';

export function LockScreen({
  purpose,
  auto,
  kind,
  copy,
  partner,
  authenticate,
  onSuccess,
  onCancel,
  onSignOut,
}: {
  /** Open the app; prove it is you before the lock is turned off, or the garden opens. */
  purpose: 'unlock' | 'disable' | 'garden';
  /** Ask for Face ID / the fingerprint straight away. */
  auto: boolean;
  /** 'none': this phone has no usable biometrics, the code alone. */
  kind: BiometricKind;
  copy: BiometricCopy;
  partner: string | null;
  authenticate: (reason: string) => Promise<LocalAuthenticationResult>;
  onSuccess: () => void;
  onCancel?: () => void;
  onSignOut: (reason: SignOutReason) => Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const compact = useCompact();
  const bio = kind !== 'none';
  const [view, setView] = useState<Stage>(
    purpose === 'unlock' && bio ? (auto ? 'scan' : 'idle') : 'pin',
  );
  const [typed, setTyped] = useState('');
  const [error, setError] = useState(false);
  const [trouble, setTrouble] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState<Failures>({ count: 0, at: 0, pauseMs: 0 });
  const [forgot, setForgot] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const typedRef = useRef('');
  const alive = useRef(true);
  const Kind = kindIcon(kind);

  const show = (v: string) => {
    typedRef.current = v;
    setTyped(v);
  };

  useEffect(() => {
    alive.current = true;
    void readFailures()
      .then((f) => alive.current && setFailures(f))
      .catch(() => undefined);
    return () => {
      alive.current = false;
    };
  }, []);

  const secondsLeft = pauseSeconds(failures.pauseMs);
  const paused = secondsLeft > 0;
  // The pause runs on a monotonic clock, only while this screen is open: the
  // phone's date can be moved, this cannot. What is left is kept, so closing
  // the app resumes the pause where it stopped.
  useEffect(() => {
    if (!paused) return;
    let last = performance.now();
    const t = setInterval(() => {
      const at = performance.now();
      const elapsed = at - last;
      last = at;
      setFailures((f) => ({ ...f, pauseMs: spendPause(f.pauseMs, elapsed) }));
    }, 1000);
    return () => clearInterval(t);
  }, [paused]);
  useEffect(() => {
    if (failures.count) void savePause(failures.pauseMs).catch(() => undefined);
  }, [failures.count, failures.pauseMs]);

  async function scan() {
    if (!bio) return;
    if (purpose === 'unlock') setView('scan');
    const r = await authenticate(
      purpose === 'unlock'
        ? 'Sblocca Noidue'
        : purpose === 'garden'
          ? 'Apri il tuo giardino'
          : 'Conferma che sei tu',
    );
    if (!alive.current) return;
    if (r.success) {
      await resetFailures().catch(() => undefined);
      onSuccess();
      return;
    }
    setView(purpose === 'unlock' ? afterBiometricError(r.error) : 'pin');
  }

  // Cold start, or back after 5 minutes: the system prompt comes by itself,
  // once the app is really in front (a prompt asked too early is refused).
  useEffect(() => {
    if (!auto || !bio) return;
    // Some Android phones start with an « unknown » state: only a real
    // background or inactive state waits for the app to come forward.
    const state = AppState.currentState;
    if (state !== 'background' && state !== 'inactive') {
      void scan();
      return;
    }
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      sub.remove();
      void scan();
    });
    return () => sub.remove();
    // Once, when the screen opens.
  }, []);

  async function submit(pin: string) {
    setBusy(true);
    // Let the fourth dot show before the answer.
    await new Promise((r) => setTimeout(r, 150));
    try {
      if (await checkPin(pin)) {
        await resetFailures().catch(() => undefined);
        if (alive.current) onSuccess();
        return;
      }
      const f = await recordFailure();
      if (!alive.current) return;
      if (pinPolicy(f.count).signOut) {
        setLeaving(true);
        try {
          await onSignOut('LOCK_SIGNED_OUT');
        } finally {
          if (alive.current) setLeaving(false);
        }
        return;
      }
      setFailures(f);
      show('');
      setError(true);
    } catch {
      // The keychain could not be read (it happens right after a restart):
      // nothing is counted, the person simply tries again.
      if (!alive.current) return;
      show('');
      setTrouble(true);
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  const onDigit = (d: string) => {
    if (busy || paused || leaving || typedRef.current.length >= PIN_LENGTH) return;
    const next = typedRef.current + d;
    show(next);
    setError(false);
    setTrouble(false);
    if (next.length === PIN_LENGTH) void submit(next);
  };

  const forgotSheet = (
    <ConfirmSheet
      open={forgot}
      onClose={() => setForgot(false)}
      title="Hai dimenticato il codice?"
      text="Per sicurezza esci dall'account su questo telefono: poi accedi di nuovo e scegli un nuovo codice. Le vostre risposte restano al sicuro."
      confirm="Esci e accedi di nuovo"
      cancel="Annulla"
      busy={leaving}
      onConfirm={() => {
        setLeaving(true);
        onSignOut('PIN_RESET').catch(() => {
          if (!alive.current) return;
          setLeaving(false);
          setForgot(false);
          setTrouble(true);
        });
      }}
    />
  );

  if (view !== 'pin') {
    const failed = view === 'fail';
    const scanning = view === 'scan';
    return (
      <View
        style={[
          st.face,
          { paddingTop: insets.top + (compact ? 28 : 72), paddingBottom: insets.bottom + 32 },
        ]}
      >
        <View style={st.center}>
          <Arch width={168} height={196} />
          <H1 center style={{ marginTop: compact ? 18 : 26 }}>
            {failed ? 'Riconoscimento non riuscito' : 'Noidue è chiusa'}
          </H1>
          <Text style={st.line}>
            {failed
              ? kind === 'face'
                ? 'Succede, con poca luce. Riprova, o usa il tuo codice.'
                : 'Succede. Riprova, o usa il tuo codice.'
              : scanning
                ? 'Un attimo…'
                : partner
                  ? `Solo tu ${eNome(partner)} potete aprirla.`
                  : 'Solo tu puoi aprirla.'}
          </Text>
          <View style={[st.sensor, { marginTop: compact ? 20 : 28 }]}>
            {scanning ? <Pulse /> : null}
            <View style={st.sensorDisc}>
              <Kind size={34} color={colors.bordeaux} />
            </View>
          </View>
        </View>
        {scanning ? null : (
          <View style={{ gap: 4 }}>
            <PrimaryButton
              label={(failed ? copy.retry : copy.unlock) ?? 'Sblocca'}
              icon={Kind}
              onPress={() => void scan()}
            />
            <TextButton label="Usa il codice" onPress={() => setView('pin')} />
          </View>
        )}
      </View>
    );
  }

  return (
    <>
      <PinScreen
        title="Il tuo codice"
        sub={
          purpose === 'disable'
            ? 'Per disattivare il blocco.'
            : purpose === 'garden'
              ? 'Per aprire il tuo giardino.'
              : null
        }
        length={typed.length}
        error={error}
        notice={trouble ? DEFAULT_MESSAGE : pinNotice(failures.count, secondsLeft, error)}
        disabled={busy || paused || leaving}
        onDigit={onDigit}
        onDelete={() => show(typedRef.current.slice(0, -1))}
        {...(onCancel ? { onCancel } : {})}
        footer={
          <>
            {bio && copy.use ? <PadLink label={copy.use} onPress={() => void scan()} /> : null}
            <PadLink label="Codice dimenticato?" onPress={() => setForgot(true)} />
          </>
        }
      />
      {forgotSheet}
    </>
  );
}

/** The rose ring that breathes while the sensor reads; still when motion is reduced. */
function Pulse() {
  const v = useRef(new Animated.Value(0)).current;
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    let alive = true;
    let loop: Animated.CompositeAnimation | null = null;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (!alive || reduce) return;
        setMoving(true);
        loop = Animated.loop(
          Animated.timing(v, {
            toValue: 1,
            duration: 1600,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
        );
        loop.start();
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      loop?.stop();
    };
  }, [v]);
  if (!moving) return null;
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        st.pulse,
        {
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }],
        },
      ]}
    />
  );
}

const st = StyleSheet.create({
  face: { flex: 1, paddingHorizontal: 24 },
  center: { flex: 1, alignItems: 'center' },
  line: {
    marginTop: 10,
    maxWidth: 340,
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    lineHeight: 24,
    color: colors.soft,
    textAlign: 'center',
  },
  sensor: { width: 72, height: 72 },
  sensorDisc: {
    ...StyleSheet.absoluteFill,
    borderRadius: 36,
    borderWidth: 1,
    borderColor: 'rgba(201,168,106,.6)',
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulse: { borderRadius: 36, backgroundColor: colors.rose },
});
