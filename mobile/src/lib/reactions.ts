// Réactions à la réponse du partenaire, une fois les deux réponses ouvertes
// (cahier §8, règle 3). Libellés italiens : à faire relire par un natif.
import type { ReactionKind } from '../api/types';

export const REACTIONS: readonly { kind: ReactionKind; label: string }[] = [
  { kind: 'CUORE', label: 'Che bello' },
  { kind: 'ANCHIO', label: "Anch'io" },
  { kind: 'SORRISO', label: 'Mi fai sorridere' },
  { kind: 'GRAZIE', label: 'Grazie' },
];

export function reactionLabel(kind: ReactionKind): string {
  return REACTIONS.find((r) => r.kind === kind)?.label ?? '';
}

/** Tapping the chosen reaction again takes it back. */
export function nextReaction(
  current: ReactionKind | null,
  tapped: ReactionKind,
): ReactionKind | null {
  return current === tapped ? null : tapped;
}

/** « Marco ha reagito: Anch'io » under my answer. */
export function partnerReactionLine(partner: string, kind: ReactionKind | null): string | null {
  return kind ? `${partner} ha reagito: «${reactionLabel(kind)}»` : null;
}

/** Header of the archive: questions answered together, and the series. */
export function archiveHeader(stats: { together: number; streak: number }): {
  together: string | null;
  streak: string | null;
} {
  const n = stats.together;
  return {
    together:
      n > 0 ? `${n} ${n === 1 ? 'domanda, scritta' : 'domande, scritte'} a quattro mani.` : null,
    streak:
      stats.streak > 1
        ? `Serie: ${stats.streak} sere di fila, insieme.`
        : stats.streak === 1
          ? 'Serie: la prima sera insieme. Domani si continua.'
          : null,
  };
}
