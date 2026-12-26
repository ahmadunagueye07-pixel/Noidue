// Contrat JSON avec le serveur Noidue — copie de
// frontend/src/lib/server/noidue/types.ts (+ Mood/Sky de content.ts).
// Toute modification côté serveur se reporte ici.

export type Mood = 'SERENO' | 'FELICE' | 'STANCO' | 'PIOVOSO' | 'TEMPESTOSO';
export const MOODS: readonly Mood[] = ['SERENO', 'FELICE', 'STANCO', 'PIOVOSO', 'TEMPESTOSO'];

export interface Sky {
  testo: string;
  icona: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export interface MobileSession extends Tokens {
  user: { id: string; firstName: string | null };
}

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

/** GET /api/invite/:code — all an invitation shows before signing in. */
export interface InvitePreview {
  /** null when the space is full: nothing is revealed. */
  inviter: string | null;
  status: 'OPEN' | 'EXPIRED' | 'FULL';
}

/** GET / PATCH /api/me/profile. */
export interface Profile {
  firstName: string | null;
  /** Mirror of this phone's lock (the lock itself lives on the phone). */
  lockEnabled: boolean;
  notificationsEnabled: boolean;
  /** 'HH:MM' (05:00–12:00) or null: no morning weather reminder. */
  morningMoodTime: string | null;
}
export interface MoodBlock {
  mine: Mood | null;
  partner: Mood | null;
  sky: Sky | null;
  partnerLow: boolean;
  week: WeekDay[];
}

export interface WeekDay {
  day: string;
  label: 'LUN' | 'MAR' | 'MER' | 'GIO' | 'VEN' | 'SAB' | 'DOM';
  /** The two moods of that day, seen from me. */
  mine: Mood | null;
  partner: Mood | null;
  sky: Sky | null;
  isToday: boolean;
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
  journey: JourneyDTO;
  /** Only once both answers are open (golden rule). */
  reactions?: ReactionsDTO;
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

export interface ArchivePage {
  items: ArchiveItem[];
  nextCursor: string | null;
  stats: { together: number; streak: number };
}

// ── I vostri ricordi, foto del giorno, giardino segreto ────────────────────

export type MediaKind = 'PHOTO' | 'VIDEO';

export interface MediaDTO {
  kind: MediaKind;
  /** image/jpeg, video/mp4 ou video/quicktime : l'extension d'une copie partagée. */
  mime: string;
  /** Lien signé, valable une heure : l'image se garde par `cacheKey`, pas par l'URL. */
  url: string;
  thumbUrl: string;
  width: number | null;
  height: number | null;
  durationMs: number | null;
}

export interface MemoryDTO {
  id: string;
  kind: MediaKind;
  /** `YYYY-MM-DD` : la date du souvenir (le jour, pour une foto del giorno). */
  day: string;
  daily: boolean;
  title: string | null;
  place: string | null;
  caption: string | null;
  projectId: string | null;
  /** Ajouté par moi : je peux le modifier ou le supprimer. */
  mine: boolean;
  /** `HH:MM` du partage, dans le fuseau du couple. */
  time: string;
  createdAt: string;
  media: MediaDTO;
}

/** Un souvenir, et l'autre photo du même jour quand il fait partie d'une paire. */
export interface MemoryDetailDTO {
  memory: MemoryDTO;
  pair: MemoryDTO[];
}

/** Une entrée de l'album : un souvenir, ou les deux photos d'un jour. */
export type AlbumEntryDTO =
  | { type: 'memory'; memory: MemoryDTO }
  | { type: 'daily'; day: string; photos: MemoryDTO[] };

export interface ProjectPhotosDTO {
  count: number;
  photos: { id: string; title: string | null; kind: MediaKind; thumbUrl: string }[];
}

export interface MemoriesDTO {
  /** false : le serveur n'a pas de stockage (rien à montrer ni à ajouter). */
  enabled: boolean;
  today: string;
  daily: { mine: MemoryDTO | null; partner: MemoryDTO | null };
  items: AlbumEntryDTO[];
  nextCursor: string | null;
  /** Première page seulement : les 3 derniers souvenirs de chaque projet. */
  projects: Record<string, ProjectPhotosDTO>;
}

// ── Foto del profilo ───────────────────────────────────────────────────────

/** Lien signé, valable une heure ; une nouvelle photo a un nouvel `id` (cacheKey). */
export interface ProfilePhoto {
  id: string;
  url: string;
  thumbUrl: string;
}

/** La mienne et celle de mon partenaire ; null : l'initiale. */
export interface CouplePhotos {
  /** false : le serveur n'a pas de stockage (pas de photo à ajouter). */
  enabled: boolean;
  me: ProfilePhoto | null;
  partner: ProfilePhoto | null;
}

export interface UploadTicket {
  uploadId: string;
  expiresAt: string;
  file: { url: string; mime: string; bytes: number };
  thumb: { url: string; mime: 'image/jpeg'; bytes: number };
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
  firstTime: boolean;
  playedToday: string[];
  hasCasaProject: boolean;
  games: GameDTO[];
  sfida: { title: string; text: string; week: string; days: string[]; target: number };
  ricordo: {
    day: string;
    numero: number;
    tema: string;
    testo: string;
    mine: string;
    partner: string;
  } | null;
}

export interface CasaDTO {
  id: string;
  rounds: { title: string; short: string; q: string; opts: string[] }[];
  /** `partner` only once I have chosen for that round (golden rule). */
  picks: { mine: number | null; partnerPicked: boolean; partner?: number }[];
  finished: boolean;
}
