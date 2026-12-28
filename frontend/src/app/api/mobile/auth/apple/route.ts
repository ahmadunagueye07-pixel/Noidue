// POST /api/mobile/auth/apple — connexion « Continua con Apple » depuis l'app.
// Pas de CSRF : aucune cookie n'est lue, le jeton Apple fait foi.
export const runtime = 'nodejs';

import 'server-only';
import { providerSignIn } from '@/lib/server/noidue/mobile-auth-route';

export const POST = providerSignIn('apple');
