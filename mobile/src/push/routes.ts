// Où mène une notification touchée, selon son type.
import type { PushRoute } from '../lib/routing';

export type PushKind =
  | 'ritual'
  | 'partner_answered'
  | 'answers_open'
  | 'reminder'
  | 'flame_risk'
  | 'partner_mood'
  | 'ti_penso'
  | 'project_step'
  | 'ritual_time'
  | 'morning_mood'
  | 'partner_joined'
  | 'partner_left'
  | 'space_closed'
  | 'journey_step'
  | 'partner_reacted'
  | 'partner_photo'
  | 'photo_saved'
  | 'anniversary_tomorrow'
  | 'birthday_tomorrow'
  | 'date_tomorrow'
  | 'valentine_tomorrow'
  | 'game_turn'
  | 'game_ready'
  | 'sentence_turn'
  | 'sentence_ready';

export function routeForPush(data: unknown): PushRoute | null {
  const kind = (data as { kind?: unknown } | null | undefined)?.kind;
  switch (kind) {
    case 'ritual':
    case 'partner_answered':
    case 'answers_open':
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
    // A step, the day's photos, and « Le vostre date » the day before: all in Noi.
    case 'project_step':
    case 'partner_photo':
    case 'photo_saved':
    case 'anniversary_tomorrow':
    case 'birthday_tomorrow':
    case 'date_tomorrow':
    case 'valentine_tomorrow':
      return '/(tabs)/noi';
    // The game waits at the top of Giochi.
    case 'game_turn':
    case 'game_ready':
      return '/(tabs)/giochi';
    // My half to write, or the whole to discover: the same page.
    case 'sentence_turn':
    case 'sentence_ready':
      return '/frase';
    // The space changed: the tabs open, or send on to the closed space or the start.
    case 'partner_joined':
    case 'partner_left':
    case 'space_closed':
      return '/(tabs)/oggi';
    default:
      return null;
  }
}

export type StaleKey =
  | 'today'
  | 'couple'
  | 'archive'
  | 'memories'
  | 'album'
  | 'giochi'
  | 'partita'
  | 'hearts'
  | 'heart';

/** Ce qu'une notification rend périmé sur le téléphone : on recharge sans attendre. */
export function staleAfterPush(data: unknown): StaleKey[] {
  const kind = (data as { kind?: unknown } | null | undefined)?.kind;
  switch (kind) {
    // « Ti penso »: the heart itself comes in with the evening (state/ti-penso.ts).
    case 'ti_penso':
    case 'partner_answered':
    case 'answers_open':
    case 'partner_mood':
    case 'journey_step':
      return ['today'];
    // A reaction can be on an older answer: the archive shows it too.
    case 'partner_reacted':
      return ['today', 'archive'];
    case 'project_step':
    case 'anniversary_tomorrow':
    case 'birthday_tomorrow':
    case 'date_tomorrow':
    case 'valentine_tomorrow':
      return ['couple'];
    case 'partner_photo':
      return ['memories'];
    // The day's two photos are now a memory: Noi and the album both show it.
    case 'photo_saved':
      return ['memories', 'album'];
    // Also the game open on screen, if it is the one the partner has just played.
    case 'game_turn':
    case 'game_ready':
      return ['giochi', 'partita'];
    // Whole, it is the hem of its heart: in the collection and on the page of the week.
    case 'sentence_turn':
    case 'sentence_ready':
      return ['today', 'hearts', 'heart'];
    case 'ritual_time':
    case 'partner_joined':
    case 'partner_left':
    case 'space_closed':
      return ['couple', 'today'];
    default:
      return [];
  }
}
