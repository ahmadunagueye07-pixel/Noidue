/** Assez long pour être lu : 2,4 s comme la maquette, 60 ms par signe pour un message long, 6 s au plus. */
export function toastDuration(text: string): number {
  return Math.min(6000, Math.max(2400, text.length * 60));
}
