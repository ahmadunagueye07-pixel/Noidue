// Choisir le code, puis le répéter. Un code que tout le monde essaierait en
// premier (0000, 1234) est refusé ; deux codes différents, on recommence.
import { useRef, useState } from 'react';
import { DEFAULT_MESSAGE } from '../lib/errors.it';
import { PIN_LENGTH, isWeakPin } from '../lib/pin';
import { PinScreen } from './PinPad';

const WEAK = 'Troppo facile da indovinare: scegline un altro.';
const MISMATCH = 'I due codici non coincidono. Riprova.';

export function PinSetup({
  biometrics,
  onDone,
  onCancel,
}: {
  /** The code backs up Face ID / the fingerprint, or is the lock on its own. */
  biometrics: boolean;
  /** Saves the code; a rejection keeps the screen open. */
  onDone: (pin: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [step, setStepState] = useState<'choose' | 'confirm'>('choose');
  const [typed, setTyped] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  // Taps can come faster than renders: the ref is the truth, the state the picture.
  const typedRef = useRef('');
  const stepRef = useRef<'choose' | 'confirm'>('choose');
  const first = useRef('');

  const setStep = (v: 'choose' | 'confirm') => {
    stepRef.current = v;
    setStepState(v);
  };

  const show = (v: string) => {
    typedRef.current = v;
    setTyped(v);
  };

  const restart = (message: string) => {
    first.current = '';
    show('');
    setStep('choose');
    setNotice(message);
    setError(true);
  };

  async function complete(pin: string) {
    if (stepRef.current === 'choose') {
      if (isWeakPin(pin)) return restart(WEAK);
      first.current = pin;
      show('');
      setStep('confirm');
      return;
    }
    if (pin !== first.current) return restart(MISMATCH);
    setBusy(true);
    try {
      await onDone(pin);
    } catch {
      restart(DEFAULT_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  const onDigit = (d: string) => {
    if (busy || typedRef.current.length >= PIN_LENGTH) return;
    const next = typedRef.current + d;
    show(next);
    setNotice(null);
    setError(false);
    if (next.length === PIN_LENGTH) void complete(next);
  };

  const choose = step === 'choose';
  return (
    <PinScreen
      title={choose ? 'Scegli un codice' : 'Ripeti il codice'}
      sub={
        choose
          ? `${biometrics ? 'Lo userai se il riconoscimento non riesce.' : 'Lo userai per aprire Noidue e il tuo giardino.'} Resta solo su questo telefono.`
          : 'Per essere sicuri.'
      }
      length={typed.length}
      error={error}
      notice={notice}
      disabled={busy}
      onDigit={onDigit}
      onDelete={() => show(typedRef.current.slice(0, -1))}
      onCancel={onCancel}
    />
  );
}
