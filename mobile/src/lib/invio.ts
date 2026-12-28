// Ajouter quelque chose (une date, un projet, de l'argent dans le fonds…) quand
// la réponse se perd en route : le serveur l'a peut-être déjà. Renvoyée, la même
// chose porte la même marque (`clientId`), et le serveur ne l'ajoute qu'une fois.

/** Beyond this, the same words are a new thing. */
const SAME_FOR_MS = 10 * 60_000;

export class SendMark {
  private last: { content: string; id: string; at: number } | null = null;

  constructor(private readonly newId: () => string) {}

  /** The mark to send `content` with: the last one again, if it did not arrive. */
  of(content: unknown, now = Date.now()): string {
    const same = JSON.stringify(content);
    const again = this.last?.content === same && now - this.last.at < SAME_FOR_MS;
    this.last = { content: same, id: again ? this.last!.id : this.newId(), at: now };
    return this.last.id;
  }

  /** It is there: sent once more, it would be another one. */
  arrived(): void {
    this.last = null;
  }
}
