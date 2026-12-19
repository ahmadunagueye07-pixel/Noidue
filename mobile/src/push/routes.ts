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
  | 'space_closed';

export function routeForPush(data: unknown): PushRoute | null {
  const kind = (data as { kind?: unknown } | null | undefined)?.kind;
  switch (kind) {
    case 'ritual':
    case 'partner_answered':
    case 'reminder':
    case 'flame_risk':
      return '/(tabs)/domanda';
    case 'partner_mood':
    case 'ti_penso':
    case 'ritual_time':
    case 'morning_mood':
      return '/(tabs)/oggi';
    case 'project_step':
      return '/(tabs)/noi';
    // The space changed: the tabs send on to the closed space or to the start.
    case 'partner_left':
    case 'space_closed':
      return '/(tabs)/oggi';
    default:
      return null;
  }
}

/** Ce qu'une notification rend périmé sur le téléphone : on recharge sans attendre. */
export function staleAfterPush(data: unknown): ('today' | 'couple')[] {
  const kind = (data as { kind?: unknown } | null | undefined)?.kind;
  switch (kind) {
    case 'partner_answered':
    case 'partner_mood':
      return ['today'];
    case 'project_step':
      return ['couple'];
    case 'ritual_time':
    case 'partner_left':
    case 'space_closed':
      return ['couple', 'today'];
    default:
      return [];
  }
}
