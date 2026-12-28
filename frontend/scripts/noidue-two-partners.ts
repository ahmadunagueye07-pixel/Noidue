/**
 * pnpm smoke:noidue — la boucle du soir complète, à deux, contre un serveur réel.
 *
 * Prérequis : `NOIDUE_DEV_LOGIN=1 pnpm dev` (connexion de test par prénom).
 * Avec NOIDUE_DEV_LOGIN_CODE, il tourne aussi contre le serveur de test en ligne.
 * La question du soir sort à l'heure du rituel (20:30, heure de Rome) : avant,
 * le script avance le rituel à dans deux minutes (« da stasera ») et l'attend.
 *
 * Sort en code 1 à la première assertion fausse, affiche « OK » sinon.
 */
const BASE = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
const stamp = Date.now().toString(36);

/** `HH:MM` in Rome (the couple's clock), `minutes` from now. */
function romeTime(minutes: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(Date.now() + minutes * 60_000));
}

function check(cond: unknown, what: string): asserts cond {
  if (!cond) {
    console.error(`✗ ${what}`);
    process.exit(1);
  }
  console.log(`✓ ${what}`);
}

async function call<T = Record<string, unknown>>(
  token: string | null,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; json: T; raw: string }> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-csrf-token': 'mobile',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const raw = await res.text();
  return { status: res.status, json: (raw ? JSON.parse(raw) : {}) as T, raw };
}

async function login(firstName: string): Promise<string> {
  // On the online test server, the test sign-in also asks for the test code.
  const code = process.env.NOIDUE_DEV_LOGIN_CODE;
  const r = await call<{ accessToken: string }>(null, 'POST', '/api/mobile/auth/dev', {
    firstName,
    ...(code ? { code } : {}),
  });
  check(r.status === 200, `${firstName} se connecte (connexion de test)`);
  return r.json.accessToken;
}

async function main(): Promise<void> {
  const giulia = await login(`Giulia${stamp}`);
  const marco = await login(`Marco${stamp}`);

  const created = await call<{ inviteCode: string; inviteDisplay: string; status: string }>(
    giulia,
    'POST',
    '/api/couple',
  );
  check(
    created.status === 200 && created.json.status === 'WAITING',
    `Giulia crée l'espace (${created.json.inviteDisplay})`,
  );
  check(
    (await call(giulia, 'GET', '/api/couple/today')).status === 409,
    'sans partenaire, le rituel attend (409)',
  );

  const joined = await call<{ status: string }>(marco, 'POST', '/api/couple/join', {
    code: created.json.inviteDisplay,
  });
  check(joined.status === 200 && joined.json.status === 'COMPLETE', 'Marco rejoint avec le code');

  await call(giulia, 'POST', '/api/couple/mood', {
    value: 'SERENO',
    clientId: crypto.randomUUID(),
  });
  const mood = await call<{ sky: { testo: string } | null }>(marco, 'POST', '/api/couple/mood', {
    value: 'STANCO',
    clientId: crypto.randomUUID(),
  });
  check(
    mood.json.sky?.testo === 'Sereno, con qualche nuvola dolce',
    `le ciel combiné : « ${mood.json.sky?.testo} »`,
  );

  type Today = { day: string; question: { testo: string } | null };
  let today = await call<Today>(giulia, 'GET', '/api/couple/today');
  if (!today.json.question) {
    // Before tonight's ritual: a time not yet passed counts from tonight.
    const soon = romeTime(2);
    check(
      (await call(giulia, 'PATCH', '/api/couple/settings', { ritualTime: soon })).status === 200,
      `heure du rituel → ${soon}, dès ce soir`,
    );
    for (let i = 0; i < 24 && !today.json.question; i++) {
      await new Promise((r) => setTimeout(r, 10_000));
      today = await call<Today>(giulia, 'GET', '/api/couple/today');
    }
  }
  check(today.json.question, `question du soir : « ${today.json.question?.testo} »`);

  const secret = `SEGRETO-MARCO-${stamp}`;
  const m = await call(marco, 'POST', '/api/couple/answers', {
    day: today.json.day,
    text: secret,
    clientId: crypto.randomUUID(),
  });
  check(m.status === 201, 'Marco scelle sa réponse');

  const peek = await call<{ partner: { hasAnswered: boolean } }>(
    giulia,
    'GET',
    '/api/couple/today',
  );
  check(!peek.raw.includes(secret), 'RÈGLE D’OR : Giulia ne reçoit rien du texte de Marco');
  check(peek.json.partner.hasAnswered, 'Giulia sait seulement que Marco a répondu');

  const g = await call<{ partner: { text?: string } }>(giulia, 'POST', '/api/couple/answers', {
    day: today.json.day,
    text: 'La mia risposta',
    clientId: crypto.randomUUID(),
  });
  check(g.json.partner.text === secret, 'Giulia scelle : les deux réponses s’ouvrent');

  const t0 = Date.now();
  const seen = await call<{ partner: { text?: string }; flame: { days: number; streak: number } }>(
    marco,
    'GET',
    '/api/couple/today',
  );
  const ms = Date.now() - t0;
  check(seen.json.partner.text === 'La mia risposta', 'Marco lit la réponse de Giulia');
  check(ms < 5000, `ouverture en ${ms} ms (< 5 s)`);
  check(seen.json.flame.days === 1 && seen.json.flame.streak === 1, 'flamme 1 jour, série 1');

  console.log('OK');
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err);
  process.exit(1);
});
