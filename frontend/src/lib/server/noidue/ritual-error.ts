// Codes d'erreur du rituel (et du parcours), traduits en HTTP par couple-route.
export type RitualErrorCode = 'NOT_YET' | 'ALREADY_SEALED' | 'INVALID_DAY' | 'INVALID_INPUT';
export const RITUAL_ERROR_STATUS: Record<RitualErrorCode, number> = {
  NOT_YET: 409,
  ALREADY_SEALED: 409,
  INVALID_DAY: 400,
  INVALID_INPUT: 400,
};

export class RitualError extends Error {
  constructor(public readonly code: RitualErrorCode) {
    super(code);
  }
}
