// Où mène une notification touchée, selon son type.
export type PushKind =
  | 'ritual'
  | 'partner_answered'
  | 'reminder'
  | 'flame_risk'
  | 'partner_mood'
  | 'ti_penso';

export function routeForPush(data: unknown): '/(tabs)/domanda' | '/(tabs)/oggi' | null {
  const kind = (data as { kind?: unknown } | null | undefined)?.kind;
  switch (kind) {
    case 'ritual':
    case 'partner_answered':
    case 'reminder':
    case 'flame_risk':
      return '/(tabs)/domanda';
    case 'partner_mood':
    case 'ti_penso':
      return '/(tabs)/oggi';
    default:
      return null;
  }
}

/** Les notifications qui changent l'écran du jour : on recharge sans attendre. */
export function refreshesToday(data: unknown): boolean {
  const kind = (data as { kind?: unknown } | null | undefined)?.kind;
  return kind === 'partner_answered' || kind === 'partner_mood';
}
