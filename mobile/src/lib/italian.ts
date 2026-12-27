// « di Marco » mais « del tuo partner » : l'article se contracte en italien.
export function diPartner(name: string | null | undefined): string {
  const n = name?.trim();
  return n ? `di ${n}` : 'del tuo partner';
}

export function aPartner(name: string | null | undefined): string {
  const n = name?.trim();
  return n ? `a ${n}` : 'al tuo partner';
}

/** « e Marco », « ed Elena » : devant un e, la conjonction prend un d. */
export const eNome = (name: string): string => `${/^[eèéêë]/i.test(name) ? 'ed' : 'e'} ${name}`;
