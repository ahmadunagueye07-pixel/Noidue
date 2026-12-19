// Retour à la porte d'entrée, sans rien laisser derrière soi (pas de retour
// arrière vers des onglets d'un compte fermé) : après la déconnexion, la
// suppression du compte ou la sortie de l'espace.
import { router } from 'expo-router';

export function backToStart(): void {
  if (router.canDismiss()) router.dismissAll();
  router.replace('/');
}
