// Contrat JSON entre le serveur et l'app mobile Noidue.
// Toute modification se reporte dans `mobile/src/api/types.ts`.
import type { Mood, Sky } from './content';
import type { HeartDay } from './filo';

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
    /** « Le vostre date » : my birthday, `MM-DD` (never the year); null = not given. */
    birthday: string | null;
  };
  partner: (Partner & { birthday: string | null }) | null;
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
  /** « Le vostre date » : the couple's own dates, celebrated every year. */
  dates: CoupleDateDTO[];
}

/** A date of the couple (il primo bacio…): `MM-DD`, and the year of the first time if known. */
export interface CoupleDateDTO {
  id: string;
  title: string;
  monthDay: string;
  year: number | null;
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

/** An evening of the week: who answered (whose thread has crossed the heart). */
export interface EveningDTO {
  day: string;
  both: boolean;
  mine: boolean;
  partner: boolean;
}

export interface TodayDTO {
  day: string;
  phase: 'MORNING' | 'EVENING';
  ritualTime: string;
  question: { numero: number; tema: string; testo: string } | null;
  mine: { text: string; sealedAt: string } | null;
  partner: { firstName: string | null; hasAnswered: boolean; text?: string };
  mood: MoodBlock | null;
  /** When my partner last sent me a « Ti penso » today (ISO), notification or not. */
  tiPenso: string | null;
  flame: FlameDTO | null;
  /** `evenings`: how many we both answered, since the beginning. */
  couple: { daysTogether: number; evenings: number };
  /** This week, Monday first. */
  week: EveningDTO[];
  /** « A doppio filo » : Monday of last week, when its heart has a thread. */
  lastHeart: string | null;
  journey: JourneyDTO;
  /** This week's, from Wednesday evening to Sunday night. */
  sentence: SentenceDTO | null;
  /** Only once both answers are open (golden rule). */
  reactions?: ReactionsDTO;
}

/** « La frase a metà » : one writes its beginning, the other its end, unseen. */
export interface SentenceDTO {
  /** Its Monday. */
  week: string;
  /** I write its beginning; false: its end. */
  first: boolean;
  /** The words given to me: « Quando torni a casa, io », or « perché tu ». */
  starter: string;
  mine: string | null;
  partnerSealed: boolean;
  /** Only once both halves are sealed (golden rule), with the day it was. */
  whole: { text: string; day: string } | null;
}

/** Il vostro percorso : this week's theme, one step per evening, shared by both. */
export interface JourneyDTO {
  theme: string;
  title: string;
  startDay: string;
  /** Tonight's evening, 0 to 6 (6 = the riepilogo). */
  dayIndex: number;
  doneDays: number[];
  steps: { t: string; d: string }[];
  phrase: string | null;
  next: { title: string; startDay: string; fromProject: boolean };
}

export type ReactionKind = 'CUORE' | 'ANCHIO' | 'SORRISO' | 'GRAZIE';

/** `mine`: my reaction to the partner's answer; `partner`: theirs to mine. */
export interface ReactionsDTO {
  mine: ReactionKind | null;
  partner: ReactionKind | null;
}

export interface ArchiveItem {
  day: string;
  numero: number;
  tema: string;
  testo: string;
  mine?: string;
  partner?: string;
  reactions?: ReactionsDTO;
}

/** « A doppio filo » : one week of the two of them, a thread each per evening. */
export interface HeartDTO {
  /** Its Monday. */
  week: string;
  days: HeartDay[];
  /** Its sentence is whole: the golden hem is sewn. */
  hem: boolean;
}

/** « I vostri cuori », newest first: this week's, then each one with a thread or a sentence. */
export interface HeartsDTO {
  today: string;
  /** First day of the two of them: nothing was missed before it. */
  first: string;
  total: number;
  items: HeartDTO[];
  nextCursor: string | null;
}

/** « Il bollettino della domenica ». */
export interface BulletinDTO {
  text: string;
  /** « Previsioni: … » and « Un gesto: … », kept one week only. */
  forecast: string | null;
  gesture: string | null;
}

export interface HeartDetailDTO extends HeartDTO {
  today: string;
  first: string;
  /** Its evenings with a question, as in the archive; tonight's stays in Domanda. */
  evenings: ArchiveItem[];
  /** A past week's only when it is whole. */
  sentence: SentenceDTO | null;
  /** Once the heart is finished. */
  bulletin: BulletinDTO | null;
}

/** « Scarica i vostri ricordi » — the file the app shares (version 1). */
export interface NoidueExport {
  version: 1;
  exportedAt: string;
  me: {
    firstName: string | null;
    email: string;
    /** My birthday (`MM-DD`), if I gave it; never my partner's. */
    birthday?: string;
    /** My own profile photo (never my partner's): a link valid 7 days. */
    photo?: { url: string };
  };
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
    /** Only on days both answers are open. */
    reactions?: ReactionsDTO;
  }[];
  /** Il vostro percorso, week by week. */
  journeys?: { title: string; startDay: string; evenings: number; phrase: string | null }[];
  moods: { day: string; mine: string | null; partner: string | null }[];
  projects: LifeProjectDTO[];
  /** Le frasi a metà: my half, `whole` only once both were sealed (golden rule). */
  sentences?: { week: string; mine: string; whole?: string }[];
  /** Le vostre date. */
  dates?: CoupleDateDTO[];
  /** I vostri ricordi: links to the files are valid 7 days. */
  memories?: MemoryDTO[];
  /** Il tuo giardino segreto: only the person's own notes. */
  garden?: { text: string; createdAt: string }[];
  /** Games for two; `partner` only when both had sealed their part (golden rule). */
  games?: {
    name: string;
    day: string;
    rounds: { text: string; mine: string; partner?: string }[];
  }[];
}

// ── Foto del profilo ───────────────────────────────────────────────────────

/** A profile photo: links valid one hour; a new photo has a new `id`. */
export interface ProfilePhotoDTO {
  id: string;
  url: string;
  thumbUrl: string;
}

/** Mine and my partner's; null shows the initial. `enabled`: the storage is on. */
export interface CouplePhotosDTO {
  enabled: boolean;
  me: ProfilePhotoDTO | null;
  partner: ProfilePhotoDTO | null;
}

// ── Ricordi ────────────────────────────────────────────────────────────────

export interface MediaDTO {
  kind: 'PHOTO' | 'VIDEO';
  /** image/jpeg, video/mp4 or video/quicktime: the extension of a shared copy. */
  mime: string;
  /** Presigned, valid one hour (7 days in the export). */
  url: string;
  thumbUrl: string;
  width: number | null;
  height: number | null;
  durationMs: number | null;
}

export interface MemoryDTO {
  id: string;
  kind: 'PHOTO' | 'VIDEO';
  /** `YYYY-MM-DD`: the memory's date (the day, for a photo of the day). */
  day: string;
  /** A photo of the day. */
  daily: boolean;
  title: string | null;
  place: string | null;
  caption: string | null;
  projectId: string | null;
  /** Added by the person asking: they can edit or delete it. */
  mine: boolean;
  /** `HH:MM` when it was shared, in the couple's time zone. */
  time: string;
  createdAt: string;
  media: MediaDTO;
}

/** One memory, and the other photo of the same day when it is half of a pair. */
export interface MemoryDetailDTO {
  memory: MemoryDTO;
  pair: MemoryDTO[];
}

/** An album entry: one memory, or the two photos of a day. */
export type AlbumEntryDTO =
  | { type: 'memory'; memory: MemoryDTO }
  | { type: 'daily'; day: string; photos: MemoryDTO[] };

export interface ProjectPhotosDTO {
  count: number;
  photos: { id: string; title: string | null; kind: 'PHOTO' | 'VIDEO'; thumbUrl: string }[];
}

export interface MemoriesDTO {
  /** false: storage is not configured on this server (nothing to show or add). */
  enabled: boolean;
  today: string;
  /** Foto del giorno: each partner's photo of today. */
  daily: { mine: MemoryDTO | null; partner: MemoryDTO | null };
  /** Newest first. */
  items: AlbumEntryDTO[];
  nextCursor: string | null;
  /** First page only: the 3 latest memories of each project, by project id. */
  projects: Record<string, ProjectPhotosDTO>;
}

export interface GardenNoteDTO {
  id: string;
  text: string;
  createdAt: string;
}

// ── Giochi ─────────────────────────────────────────────────────────────────

export interface GameDTO {
  id: string;
  name: string;
  icon: string;
  tint: 'rose' | 'sage';
  min: number;
  tags: string[];
  premium: boolean;
  /** `null` for a Premium game the couple has not unlocked. */
  rule: string | null;
}

export interface GiochiDTO {
  day: string;
  premium: boolean;
  /** Its last day (`YYYY-MM-DD`), bought or opened by a code; null for a free trial. */
  premiumUntil: string | null;
  /** No game played yet: the first suggestion is « Quanto mi conosci ». */
  firstTime: boolean;
  playedToday: string[];
  hasCasaProject: boolean;
  games: GameDTO[];
  /**
   * Games for two under way, those that wait for me first. `PLAY`, `GUESS`: it
   * is up to me; `OPEN`: over, and I have not looked yet; `WAIT`: up to my partner.
   */
  partite: { id: string; gameId: string; state: PartitaState; partnerSealed: boolean }[];
  /** The last finished game of each kind, to look at again. */
  ultime: Record<string, { id: string; day: string }>;
  sfida: {
    title: string;
    text: string;
    week: string;
    /** What is counted: three evenings, mornings or days. */
    unit: SfidaUnit;
    /** Days ticked this week, oldest first. */
    days: string[];
    target: number;
  };
}

export type SfidaUnit = 'SERA' | 'MATTINA' | 'GIORNO';

/** `choices`: one per round; `lie`, `wishes`: a second step; `cards`: one phone for two. */
export type PartitaKind = 'choices' | 'text' | 'words' | 'drawing' | 'lie' | 'wishes' | 'cards';

export type PartitaState = 'PLAY' | 'WAIT' | 'GUESS' | 'OPEN';

export interface PartitaRoundDTO {
  /** Above the question: « La cucina », « N° 12 · Famiglia ». */
  title?: string;
  text: string;
  opts?: string[];
  /** Quanto mi conosci: is this question about me, or about my partner? */
  about?: 'ME' | 'PARTNER';
  /** Casa dei sogni: the room inside a sentence, « la cucina ». */
  short?: string;
  /** Cards with a timer. */
  seconds?: number;
  /** Ricordi a sorpresa: both answers of a past evening. */
  quotes?: { mine: string; partner: string };
}

/** What one person sealed. */
export interface PartitaPartDTO {
  /** One choice per round. */
  choices?: number[];
  /** One text, or three (words, sentences, wishes). */
  texts?: string[];
  /** Strokes as x, y, x, y… in a square of 1000 by 1000. */
  drawing?: number[][];
}

export interface PartitaDTO {
  id: string;
  gameId: string;
  name: string;
  kind: PartitaKind;
  /** The couple's day it started on. */
  day: string;
  state: PartitaState;
  /** Both went to the end. */
  finished: boolean;
  rounds: PartitaRoundDTO[];
  mine: PartitaPartDTO | null;
  /** My partner has already played: that much is said, never what. */
  partnerSealed: boolean;
  /** Only once both have sealed their part (golden rule). */
  partner: PartitaPartDTO | null;
  /** `lie` and `wishes`, once both parts are open. */
  second?: {
    /** What I chose among my partner's three. */
    mine: number | null;
    /** What my partner chose among mine: once I have chosen too. */
    partner: number | null;
    /** `lie`: which sentence is false, mine and (once I have guessed) theirs. */
    lies?: { mine: number; partner: number | null };
  };
}
