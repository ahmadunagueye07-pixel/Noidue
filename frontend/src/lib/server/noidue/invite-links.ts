// Liens de la page /invito/<code> (repli quand WhatsApp ouvre le navigateur).
import { normalizeInviteCode } from './invite-code';

export interface InviteLinks {
  code: string | null;
  app: string | null;
  ios: string | null;
  android: string | null;
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw; // « % » isolé : le code sera simplement invalide
  }
}

export function inviteLinks(raw: string): InviteLinks {
  const code = normalizeInviteCode(safeDecode(raw));
  const valid = /^[A-Z]{2}[0-9]{3}[0-9A-Z]$/.test(code);
  return {
    code: valid ? code : null,
    app: valid ? `noidue://invito/${code}` : null,
    ios: process.env.NOIDUE_IOS_URL || null,
    android: process.env.NOIDUE_ANDROID_URL || null,
  };
}
