// Exemple de notification montré avant de demander l'autorisation : les textes
// exacts du serveur (PUSH_COPY, frontend/src/lib/server/noidue/push.ts ; un
// test du serveur vérifie qu'ils restent les mêmes).

/** `partner`: the first name, or null while nobody has joined yet. */
export function pushPreview(partner: string | null): { title: string; body: string } {
  const name = partner?.trim();
  return name
    ? { title: `${name} ha risposto`, body: 'La sua risposta è sigillata. Tocca a te.' }
    : {
        title: 'La domanda di stasera è qui',
        body: 'Una risposta a testa, in segreto. Poi si aprono insieme.',
      };
}
