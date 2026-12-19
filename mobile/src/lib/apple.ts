// Ce que l'app envoie au serveur après « Continua con Apple ». Le code
// d'autorisation (usage unique) permet au serveur d'obtenir le jeton qu'il
// révoque quand le compte est supprimé (App Store, règle 5.1.1(v)).

export interface AppleCredentialParts {
  identityToken: string | null;
  authorizationCode: string | null;
  fullName: { givenName?: string | null } | null;
}

export interface AppleSignInBody {
  idToken: string;
  firstName?: string;
  authorizationCode?: string;
}

/** null when Apple gave no identity token: nothing to send. */
export function appleSignInBody(cred: AppleCredentialParts): AppleSignInBody | null {
  if (!cred.identityToken) return null;
  const firstName = cred.fullName?.givenName?.trim().slice(0, 40);
  return {
    idToken: cred.identityToken,
    ...(firstName ? { firstName } : {}),
    ...(cred.authorizationCode ? { authorizationCode: cred.authorizationCode } : {}),
  };
}
