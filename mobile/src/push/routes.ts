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
    default:
      return null;
  }
}

/** Les notifications qui changent l'écran du jour : on recharge sans attendre. */
export function refreshesToday(data: unknown): boolean {
  const kind = (data as { kind?: unknown } | null | undefined)?.kind;
  return kind === 'partner_answered' || kind === 'partner_mood';
}
