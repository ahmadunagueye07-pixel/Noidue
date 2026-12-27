'use client';
// Les commandes de la maquette : bouton, choix côte à côte, pastilles,
// interrupteur, fenêtre, copie.
import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { useConsole } from './console';
import { Icon, type IconName } from './icons';

type Look = 'main' | 'second' | 'text';

export function Button({
  look = 'main',
  icon,
  waiting = false,
  className = '',
  onClick,
  type = 'button',
  children,
  ...rest
}: ComponentProps<'button'> & { look?: Look; icon?: IconName; waiting?: boolean }) {
  return (
    <button
      type={type}
      className={`nd-button nd-button-${look} ${className}`}
      // Still reachable while it waits: the focus stays where it is.
      aria-disabled={waiting || undefined}
      onClick={(e) => {
        if (waiting) e.preventDefault();
        else onClick?.(e);
      }}
      {...rest}
    >
      {icon && <Icon name={icon} size={look === 'main' ? 16 : 18} />}
      {children}
    </button>
  );
}

interface Choice<V> {
  value: V;
  label: string;
  /** When the label is an abbreviation. */
  name?: string;
}

interface ChoiceProps<V> {
  label: string;
  value: V;
  choices: readonly Choice<V>[];
  onPick: (value: V) => void;
  className?: string;
}

function Choices<V extends string | number | null>({
  label,
  value,
  choices,
  onPick,
  className = '',
}: ChoiceProps<V>) {
  return (
    <div role="group" aria-label={label} className={className}>
      {choices.map((c) => (
        <button
          key={c.value ?? 'none'}
          type="button"
          aria-pressed={c.value === value}
          aria-label={c.name}
          onClick={() => {
            if (c.value !== value) onPick(c.value);
          }}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}

export function Segmented<V extends string | number>({ className = '', ...rest }: ChoiceProps<V>) {
  return <Choices className={`nd-seg ${className}`} {...rest} />;
}

export function Chips<V extends string | number | null>({
  className = '',
  ...rest
}: ChoiceProps<V>) {
  return <Choices className={`nd-chips ${className}`} {...rest} />;
}

export function Switch({
  label,
  on,
  off = false,
  onFlip,
}: {
  label: string;
  on: boolean;
  /** It cannot be used for now; the text beside says why. */
  off?: boolean;
  onFlip: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-disabled={off || undefined}
      className="nd-switch"
      onClick={() => {
        if (!off) onFlip(!on);
      }}
    >
      <span />
    </button>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const { t, say } = useConsole();
  return (
    <Button
      look="text"
      icon="copy"
      className="nd-button-icon"
      aria-label={label}
      onClick={async () => say((await copied(text)) ? t.copied : t.notCopied)}
    />
  );
}

export async function copied(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Opened as long as it is there. Escape, the backdrop and `onClose` close it. */
export function Dialog({
  titleId,
  onClose,
  children,
}: {
  titleId: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);

  // Closed while it is still in the page: the browser then gives the keyboard
  // back to what opened it.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="nd-dialog"
      aria-labelledby={titleId}
      // The event arrives a moment later: the window may be open again by then.
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
      // A selection of text that ends outside must not close anything.
      onPointerDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (pressedOutside.current && e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="nd-dialog-in">{children}</div>
    </dialog>
  );
}
