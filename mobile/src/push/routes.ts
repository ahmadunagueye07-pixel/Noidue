// Où mène une notification touchée, selon son type.
import type { PushRoute } from '../lib/routing';

export type PushKind =
  | 'ritual'
  | 'partner_answered'
  | 'reminder'
  | 'flame_risk'
  | 'partner_mood'
  | 'ti_penso'
  | 'project_step'
  | 'ritual_time'
  | 'morning_mood'
  | 'partner_left'
  | 'space_closed'
  | 'journey_step'
  | 'partner_reacted'
  | 'partner_photo'
  | 'photo_saved';

export function routeForPush(data: unknown): PushRoute | null {
  const kind = (data as { kind?: unknown } | null | undefined)?.kind;
  switch (kind) {
    case 'ritual':
    case 'partner_answered':
    case 'reminder':
    case 'flame_risk':
    case 'partner_reacted':
      return '/(tabs)/domanda';
    case 'partner_mood':
    case 'ti_penso':
    case 'ritual_time':
    case 'morning_mood':
    case 'journey_step':
      return '/(tabs)/oggi';
    case 'project_step':
    case 'partner_photo':
    case 'photo_saved':
      return '/(tabs)/noi';
    // The space changed: the tabs send on to the closed space or to the start.
    case 'partner_left':
    case 'space_closed':
      return '/(tabs)/oggi';
    default:
      return null;
  }
}

export type StaleKey = 'today' | 'couple' | 'archive' | 'memories' | 'album';

/** Ce qu'une notification rend périmé sur le téléphone : on recharge sans attendre. */
export function staleAfterPush(data: unknown): StaleKey[] {
  const kind = (data as { kind?: unknown } | null | undefined)?.kind;
  switch (kind) {
    case 'partner_answered':
    case 'partner_mood':
    case 'journey_step':
      return ['today'];
    // A reaction can be on an older answer: the archive shows it too.
    case 'partner_reacted':
      return ['today', 'archive'];
    case 'project_step':
      return ['couple'];
    case 'partner_photo':
      return ['memories'];
    // The day's two photos are now a memory: Noi and the album both show it.
    case 'photo_saved':
      return ['memories', 'album'];
    case 'ritual_time':
    case 'partner_left':
    case 'space_closed':
      return ['couple', 'today'];
    default:
      return [];
  }
}
