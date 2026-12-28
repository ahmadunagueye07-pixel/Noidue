// Qui peut entrer dans l'administration, et ce qu'est ce serveur (bêta,
// production, ou serveur d'essai). Personne ne reçoit de rôle en base : les
// adresses autorisées vivent dans la configuration du serveur.
import 'server-only';
import { devLogin, MIN_TEST_CODE, normalizeTestCode, type DevLogin } from '../dev-login';

type Env = NodeJS.ProcessEnv;

/** The one account behind the test door; it exists on test servers only. */
export const TEST_ADMIN_EMAIL = 'admin@noidue.test';

/**
 * The way in without Google, to try the administration before the keys exist.
 * Its code is not the one of the app: whoever tests the app stays outside.
 */
export function testDoor(env: Env = process.env): DevLogin {
  if (env.NODE_ENV !== 'production') return devLogin(env);
  if (env.VERCEL_ENV !== 'preview') return { kind: 'off' };
  const code = normalizeTestCode(env.NOIDUE_ADMIN_TEST_CODE ?? '');
  if (code.length < MIN_TEST_CODE) return { kind: 'off' };
  if (code === normalizeTestCode(env.NOIDUE_DEV_LOGIN_CODE ?? '')) return { kind: 'off' };
  return { kind: 'code', code };
}

/** The owners, as written in the settings of the server. */
export function adminEmails(env: Env = process.env): string[] {
  return (env.NOIDUE_ADMIN_EMAILS ?? '')
    .split(',')
    .map((listed) => listed.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string, env: Env = process.env): boolean {
  const given = email.trim().toLowerCase();
  if (given === TEST_ADMIN_EMAIL) return testDoor(env).kind !== 'off';
  return adminEmails(env).includes(given);
}

/** Without the key that encrypts the second step, nobody enters. */
export function adminReady(env: Env = process.env): boolean {
  return Buffer.from(env.NOIDUE_DATA_KEY ?? '', 'base64').length === 32;
}

export type Stage = 'beta' | 'production';

export interface StageInfo {
  stage: Stage;
  /** A test server: either view can be shown, on the same trial accounts. */
  trial: boolean;
  /** The administration of the other server, when it exists. */
  otherUrl: string | null;
}

function otherAdmin(raw: string | undefined): string | null {
  try {
    const url = new URL(raw ?? '');
    return url.protocol === 'https:' ? `${url.origin}/admin` : null;
  } catch {
    return null;
  }
}

export function stageOf(env: Env = process.env, view?: string): StageInfo {
  const real: Stage =
    env.NOIDUE_STAGE === 'beta' || env.NOIDUE_STAGE === 'production'
      ? env.NOIDUE_STAGE
      : env.VERCEL_ENV === 'production'
        ? 'production'
        : 'beta';
  const trial = env.NODE_ENV !== 'production' || env.VERCEL_ENV === 'preview';
  if (!trial) return { stage: real, trial, otherUrl: otherAdmin(env.NOIDUE_ADMIN_OTHER_URL) };
  return {
    stage: view === 'beta' || view === 'production' ? view : real,
    trial,
    otherUrl: null,
  };
}
