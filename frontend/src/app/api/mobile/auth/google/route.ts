// POST /api/mobile/auth/google — connexion « Continua con Google » depuis l'app.
// Pas de CSRF : aucune cookie n'est lue, le jeton Google fait foi.
export const runtime = 'nodejs';

import 'server-only';
import { providerSignIn } from '@/lib/server/noidue/mobile-auth-route';

export const POST = providerSignIn('google');
