// Contrat JSON entre le serveur et l'app mobile Noidue.
// Toute modification se reporte dans `mobile/src/api/types.ts`.
import type { Mood, Sky } from './content';

export interface Partner {
  id: string;
  firstName: string | null;
}

export type ProjectType =
  | 'MATRIMONIO'
  | 'VIAGGIO'
  | 'CASA'
  | 'BEBE'
  | 'STUDI'
  | 'NUOVA_VITA'
  | 'ALTRO';

export interface ProjectStepDTO {
  id: string;
  title: string;
  /** null = insieme. */
  ownerId: string | null;
  dueLabel: string | null;
  done: boolean;
}

export interface LifeProjectDTO {
  id: string;
  type: ProjectType;
  title: string;
  targetLabel: string | null;
  firstStep: string | null;
  /** `YYYY-MM-DD` exacte, pour le compte à rebours. */
  targetDate: string | null;
  /** null = pas de fonds d'épargne. */
  goalCents: number | null;
  savedCents: number;
  /** « Ne parliamo » : une question du soir sur ce projet arrive. */
  discuss: boolean;
  steps: ProjectStepDTO[];
}

export interface CoupleState {
  id: string;
  status: 'WAITING' | 'COMPLETE';
  inviteCode: string;
  inviteDisplay: string;
  inviteUrl: string;
  inviteExpired: boolean;
  me: Partner & {
    /** CREATOR opened the space; JOINER came with the invite. */
    role: 'CREATOR' | 'JOINER';
    /** My cycle dates are shared with my partner (cycle.ts). */
    cycleShared: boolean;
  };
  partner: Partner | null;
  /** Only while the partner shares it: their next cycle start. */
  partnerCycle: { nextStart: string } | null;
  ritualTime: string;
  /** The new time only starts tomorrow (tonight's question was already out). */
  ritualTimeFromTomorrow: boolean;
  timezone: string;
  startedAt: string | null;
  /** « Insieme da » (`YYYY-MM-DD`) and city, shown at the top of Noi. */
  since: string | null;
  city: string | null;
  /** The partner left: the space waits 30 days for them, then is erased. */
  closed: { at: string; formerMemberName: string | null } | null;
  projects: LifeProjectDTO[];
}

export interface MoodBlock {
  mine: Mood | null;
  partner: Mood | null;
  sky: Sky | null;
  partnerLow: boolean;
  week: {
    day: string;
    label: 'LUN' | 'MAR' | 'MER' | 'GIO' | 'VEN' | 'SAB' | 'DOM';
    /** The two moods of that day, seen from the caller. */
    mine: Mood | null;
    partner: Mood | null;
    sky: Sky | null;
    isToday: boolean;
  }[];
}

export interface FlameDTO {
  days: number;
  streak: number;
  todayDone: boolean;
  atRisk: boolean;
  /** Présence d'aujourd'hui (humeur ou réponse) : la mienne, celle de l'autre. */
  mePresent: boolean;
  partnerPresent: boolean;
}

export interface TodayDTO {
  day: string;
  phase: 'MORNING' | 'EVENING';
  ritualTime: string;
  question: { numero: number; tema: string; testo: string } | null;
  mine: { text: string; sealedAt: string } | null;
  partner: { firstName: string | null; hasAnswered: boolean; text?: string };
  mood: MoodBlock | null;
  flame: FlameDTO | null;
  couple: { daysTogether: number };
}

export interface ArchiveItem {
  day: string;
  numero: number;
  tema: string;
  testo: string;
  mine?: string;
  partner?: string;
}

/** « Scarica i vostri ricordi » — the file the app shares (version 1). */
export interface NoidueExport {
  version: 1;
  exportedAt: string;
  me: { firstName: string | null; email: string };
  couple: {
    partner: string | null;
    since: string | null;
    city: string | null;
    startedAt: string | null;
    ritualTime: string;
  } | null;
  /** `partner` only on days I answered too (golden rule). */
  days: {
    day: string;
    question: { tema: string; testo: string } | null;
    mine: string | null;
    partner?: string;
  }[];
  moods: { day: string; mine: string | null; partner: string | null }[];
  projects: LifeProjectDTO[];
}
