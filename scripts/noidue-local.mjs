#!/usr/bin/env node
// Lance Noidue sur votre ordinateur, en une commande : `pnpm noidue:local`.
// 1. prépare frontend/.env (secret généré, accès de test activé) ;
// 2. crée ou met à jour les tables dans votre base Neon ;
// 3. démarre le serveur (:3000) et l'app dans le navigateur (:8081).
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = join(root, 'frontend', '.env');
const say = (m) => console.log(`\n\x1b[35m♥ Noidue\x1b[0m  ${m}`);

function readEnv() {
  if (!existsSync(envPath)) return {};
  const out = {};
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const env = readEnv();
const add = [];
if (!env.JWT_SECRET || env.JWT_SECRET.length < 32)
  add.push(`JWT_SECRET="${randomBytes(48).toString('base64')}"`);
if (env.NOIDUE_DEV_LOGIN !== '1') add.push('NOIDUE_DEV_LOGIN=1');
if (!('DATABASE_URL' in env)) add.push('DATABASE_URL=""');
if (add.length) {
  const before = existsSync(envPath) ? readFileSync(envPath, 'utf8').replace(/\s*$/, '\n') : '';
  writeFileSync(envPath, before + add.join('\n') + '\n');
}

const db = readEnv().DATABASE_URL ?? '';
if (!/^postgres(ql)?:\/\//.test(db)) {
  say(`Il manque l'adresse de votre base Neon.
  1. Ouvrez https://console.neon.tech, votre projet, bouton « Connect ».
  2. Copiez la chaîne qui commence par postgresql://
  3. Ouvrez le fichier ${envPath}
     et collez-la entre les guillemets de la ligne DATABASE_URL="".
  4. Relancez : pnpm noidue:local`);
  process.exit(1);
}

// Prisma veut aussi l'adresse directe (sans « -pooler ») pour créer les tables.
if (!readEnv().DIRECT_URL) {
  const direct = db.replace('-pooler.', '.');
  writeFileSync(
    envPath,
    readFileSync(envPath, 'utf8').replace(/\s*$/, '\n') + `DIRECT_URL="${direct}"\n`,
  );
}

say('Préparation des tables dans votre base Neon…');
const migrate = spawnSync('pnpm', ['--filter', 'frontend', 'exec', 'prisma', 'migrate', 'deploy'], {
  cwd: root,
  stdio: 'inherit',
  shell: true,
});
if (migrate.status !== 0) {
  say(
    "La base n'a pas répondu. Vérifiez l'adresse DATABASE_URL dans frontend/.env, puis relancez.",
  );
  process.exit(1);
}

say('Démarrage du serveur et de l’app (la première fois, comptez une minute)…');
const children = [
  spawn('pnpm', ['--filter', 'frontend', 'run', 'dev'], {
    cwd: root,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, NOIDUE_DEV_LOGIN: '1' },
  }),
  spawn('npx', ['expo', 'start', '--web', '--port', '8081'], {
    cwd: join(root, 'mobile'),
    stdio: 'inherit',
    shell: true,
  }),
];
setTimeout(
  () =>
    say(`Prêt ! Ouvrez http://localhost:8081 dans votre navigateur.
  Astuce : ouvrez une 2e fenêtre en navigation privée pour jouer le rôle du partenaire.
  Pour arrêter : Ctrl + C.`),
  20_000,
);
const stop = () => {
  for (const c of children) c.kill();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
for (const c of children) c.on('exit', (code) => code && stop());
