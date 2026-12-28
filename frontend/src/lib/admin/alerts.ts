// Ce qui peut casser, partagé entre le serveur et les pages. Une alerte ne
// porte que des mots techniques à nous : jamais le texte d'une erreur, un
// prénom, une adresse ou l'identifiant d'un couple.

export type Severity = 'CRIT' | 'WARN' | 'INFO';
export type Service = 'LOGIN' | 'SERVER' | 'MEDIA' | 'PUSH' | 'APP';

export const KINDS = {
  /** The database does not answer: nothing works. */
  database: { severity: 'CRIT', service: 'SERVER' },
  /** A 503 of ours. */
  unavailable: { severity: 'CRIT', service: 'SERVER' },
  /** A 503 of the photos and videos. */
  media: { severity: 'CRIT', service: 'MEDIA' },
  /** The keys of Google or Apple cannot be read: nobody signs in. */
  provider: { severity: 'CRIT', service: 'LOGIN' },
  /** A scheduled task no longer runs. */
  clock: { severity: 'CRIT', service: 'PUSH' },
  /** A 500. */
  error: { severity: 'WARN', service: 'SERVER' },
  /** The push service refuses, or does not answer. */
  push: { severity: 'WARN', service: 'PUSH' },
  /** Notifications given up after five tries. */
  lost: { severity: 'WARN', service: 'PUSH' },
  /** The app closed by itself. */
  crash: { severity: 'WARN', service: 'APP' },
  /** The evening question left more than five minutes late. */
  late: { severity: 'INFO', service: 'PUSH' },
} as const satisfies Record<string, { severity: Severity; service: Service }>;

export type AlertKind = keyof typeof KINDS;

export interface AlertDetail {
  /** « POST /api/couple/games/[id] »: never an identifier. */
  route?: string;
  /** A code of ours (STORAGE_UNAVAILABLE) or of the database (P2024). */
  code?: string;
  /** The class of an error (TypeError), never its message. */
  error?: string;
  provider?: 'google' | 'apple';
  job?: 'evening' | 'push';
  platform?: 'android' | 'ios';
  /** Version of the app. */
  app?: string;
  minutes?: number;
}

export interface AlertView {
  id: string;
  kind: AlertKind;
  severity: Severity;
  service: Service;
  detail: AlertDetail;
  count: number;
  couples: number;
  devices: string[];
  firstAt: Date;
  lastAt: Date;
  doneAt: Date | null;
  note: string | null;
}

/** Beyond this many, couples are no longer told apart (« 1 000 ou plus »). */
export const MAX_SEEN = 1_000;

/** Which alerts are sent for each level chosen in « Être prévenu ». */
export type NotifyLevel = 'CRIT' | 'WARN' | 'ALL';
export const LEVELS: Record<NotifyLevel, readonly Severity[]> = {
  CRIT: ['CRIT'],
  WARN: ['CRIT', 'WARN'],
  ALL: ['CRIT', 'WARN', 'INFO'],
};
