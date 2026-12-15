// noidue://invito/<code> (ou https://noidue.app/invito/<code>) : on garde le
// code ; dès que la personne est connectée, on rejoint l'espace tout seul.
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { normalizeCodeInput } from '../../lib/invite';
import { prefs } from '../../lib/storage';

export default function InviteLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const c = normalizeCodeInput(String(code ?? ''));
    void (c.length === 6 ? prefs.set('pendingInvite', c) : Promise.resolve()).then(() =>
      setSaved(true),
    );
  }, [code]);
  return saved ? <Redirect href="/inizio/codice" /> : null;
}
