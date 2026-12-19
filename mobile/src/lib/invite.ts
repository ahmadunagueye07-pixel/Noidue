// Code couple côté app : saisie en 6 cases, message d'invitation WhatsApp.

/** Ce que le partenaire tape ou colle → les 6 caractères du code. */
export function normalizeCodeInput(input: string): string {
  const last = input.trim().split('/').pop() ?? '';
  return last
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);
}

export interface CodeCell {
  ch: string;
  sep: '&' | '-' | null;
  active: boolean;
}

export function codeCells(code: string): CodeCell[] {
  return Array.from({ length: 6 }, (_, i) => ({
    ch: code[i] ?? '',
    sep: i === 1 ? '&' : i === 2 ? '-' : null,
    active: i === Math.min(code.length, 5) && code.length < 6,
  }));
}

export function inviteMessage(partner: string, url: string): string {
  const name = partner.trim();
  return `Ciao${name ? ` ${name}` : ''}! Ho creato il nostro spazio su Noidue: una domanda al giorno, solo per noi due. Entra con un tocco, ti aspetto.\n${url}`;
}

export function whatsappUrls(text: string): { app: string; web: string } {
  const t = encodeURIComponent(text);
  return { app: `whatsapp://send?text=${t}`, web: `https://wa.me/?text=${t}` };
}
