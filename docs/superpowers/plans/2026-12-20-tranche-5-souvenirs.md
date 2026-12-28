# Tranche 5 « Souvenirs » — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Photos and short videos of the couple (« I vostri ricordi »), the shared photo of the day (« Foto del giorno »), photos linked to life projects, and one secret garden per partner (« Il tuo giardino segreto ») opened through the app lock.

**Architecture:** Files live in a private Neon Object Storage bucket on the same Neon branch as the database. The app uploads straight to storage through short-lived presigned PUT URLs; the server only signs, then checks each object (exact size, type, first bytes) before it creates the row. Reads use presigned GET URLs that the app caches under the memory id. Every storage deletion goes through an outbox table written in the same transaction as the database deletion. Garden notes are text, encrypted at rest with `NOIDUE_DATA_KEY`.

**Tech Stack:** Next.js 16 route handlers, Prisma 5, `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (new), Vitest with an in-memory storage fake; Expo SDK 58 with expo-image-picker, expo-image-manipulator, expo-image, expo-video, expo-video-thumbnails (new native modules: a new EAS build is needed).

**Spec:** mockup 07 Noi (states « foto del giorno condivisa », « giardino segreto », « giardino aperto », memories row, project photos), cahier des charges §10 (Souvenirs, Jardins secrets), §11 (#7, #17, #22), §15 (privacy), §16 (media in managed object storage, signed access limited to the couple), §18 (project photos). Roadmap: `mobile/FEUILLE-DE-ROUTE.md` « Tranche 5 ».

## Global Constraints

- Every route: `export const runtime = 'nodejs'`; mutations through `coupleRoute` (auth + CSRF); errors `{ error: 'CODE' }`.
- Every query on couple data is scoped by the caller's `coupleId` (from `loadCoupleContext`); an id from another couple answers 404.
- Only the author edits or deletes a memory or a photo of the day.
- Garden notes: never in partner-visible data, never in a push, never logged, only in their author's export.
- No secret is printed or committed. Storage keys for the test branch live in Vercel (Preview) and `frontend/.env.local` only.
- Storage is optional at boot: without `NOIDUE_STORAGE_*` the media routes answer 503 `STORAGE_NOT_CONFIGURED`; without `NOIDUE_DATA_KEY` the garden answers 503 `GARDEN_NOT_CONFIGURED`.
- UI copy in Italian, gender-neutral, marked « à relire par un natif ». Mockup wording kept.
- Before each commit: `pnpm format && pnpm lint && pnpm typecheck && pnpm test` (with the local test database).

## Decisions taken as project lead

1. **Storage: Neon Object Storage** (no new account, branch-scoped like the database, 5 GB free, then about $0.023 per GB-month). Bucket `noidue-media`, private. Path-style SigV4, checksums only when required. Optional key prefix `NOIDUE_STORAGE_PREFIX` keeps local tests apart (`local-dev/`).
2. **Upload:** `POST /api/couple/media/uploads` declares kind, type and exact sizes, and returns two PUT URLs (file + thumbnail, 15 minutes, `Content-Type` and `Content-Length` signed). The app sends the files, then confirms. The server checks HEAD (exact size and type) and the first 32 bytes (JPEG, or an MP4/MOV `ftyp` box) before writing the row. A failed check deletes the objects. A signed URL must be *started* within 15 minutes; the confirmation stays possible 30 more minutes (`CONFIRM_GRACE_MS`), for a long video on a slow network, and an unconfirmed upload's files are only deleted after that.
3. **Limits:** photo ≤ 15 MB (re-encoded on the phone: JPEG, 2048 px, which also removes GPS data), thumbnail ≤ 1 MB (480 px), video ≤ 100 MB and ≤ 60 s (duration checked on the phone). Per couple 2 GB (`NOIDUE_MEDIA_QUOTA_MB`), open uploads count. Per person 40 upload requests per hour and 4 open at once.
4. **Keys:** `<prefix>couples/<coupleId>/m/<memoryId>/full.<jpg|mp4|mov>` and `…/thumb.jpg`; the upload id becomes the memory id.
5. **Reading:** presigned GET valid 1 hour; the app caches images under `memoryId:thumb|full`, so a new URL does not reload them.
6. **Deletion:** a `StoragePurge(prefix)` row is written in the transaction that deletes a memory, a couple or an account; it is drained right after the response (`after()`) and by the evening cron. Expired uploads are cleaned by the same cron.
7. **Photo of the day:** one per partner per couple day, with an optional caption (≤ 140). The partner's photo is visible at once (not sealed). When both have shared, the pair enters the memories (« Foto del giorno — 12 dicembre, di tutti e due »). A lone photo of a past day leaves the card and is not shown again: it stays in its author's export and is erased with the space. Deleting one photo of a pair removes the pair from the memories.
8. **Push** (not in the cahier's list, added for this ritual): `partner_photo` « {nome} ha condiviso la foto del giorno / Aggiungi la tua: finirà nei vostri ricordi. » or, when the receiver already shared, `photo_saved` « {nome} ha aggiunto la sua foto del giorno / Ora è nei vostri ricordi. ». One per receiver per day, opens Noi.
9. **Memories:** photo or video, title (required, ≤ 60), place (≤ 60), date (from 1950 to today; the phone proposes the photo's date), optional project. No push. The memories row in Noi shows the 10 latest entries; « Tutti i ricordi » opens the album (newest first, month headers).
10. **Project photos:** the open project card shows the 3 latest memories linked to it (« +N » beyond) and an « Aggiungi una foto » tile that opens the add flow with the project chosen.
11. **Garden:** notes 1–280 characters, at most 500, newest first; per person and per couple space. It opens only through the lock: Face ID / fingerprint, or the Noidue code, every time. With the lock off, the card offers to turn it on first. The garden closes when the app leaves the foreground. Toasts: « Salvata nel tuo giardino. », « Giardino chiuso a chiave. ». Known limit: with the lock off, someone holding the unlocked phone could turn it on with a new code; the lock is what protects the garden, as the cahier says.
12. **Export:** memories the person can see (album, own photos of the day) with links valid 7 days; garden: own notes only.
13. **Fixed on the way:** tapping a `journey_step` or `partner_reacted` notification opened nothing; they now open Oggi and Domanda.
14. **Not in this tranche:** answers saved from Domanda and the journey phrase as memories (« réponses marquantes », cahier §10) — next, as tranche 5b.

## Review Focus

1. A memory id or upload id from another couple → 404, never a URL.
2. An upload confirmed twice (double tap, retry) → one row; the second call gets the same memory or 409.
3. A file whose bytes do not match its declared type or size → refused, objects deleted.
4. Account deletion, leaving alone, and the 30-day purge → every object of the space is deleted (outbox drained), even if storage was down at that moment.
5. Garden note text never appears in logs, pushes, partner responses or the partner's export.

---

### Task 1: Database

**Files:** `frontend/prisma/schema.prisma`, new migration `…_noidue_souvenirs`.

- `enum MemoryKind { PHOTO VIDEO }`
- `Memory { id, coupleId → Couple (cascade), authorId, kind, day String, dailyDay String?, inAlbum Boolean @default(true), title String?, place String?, caption String?, projectId → LifeProject? (SetNull), mediaKey, thumbKey, mime, bytes Int, width Int?, height Int?, durationMs Int?, createdAt }` with `@@unique([coupleId, authorId, dailyDay])`, `@@index([coupleId, inAlbum, day])`, `@@index([projectId])`.
- `MediaUpload { id, coupleId → Couple (cascade), userId, purpose String ('memory'|'daily'), kind, mime, bytes, thumbBytes, expiresAt, consumedAt DateTime?, createdAt }` `@@index([userId, createdAt])`, `@@index([expiresAt])`.
- `StoragePurge { id, prefix String, attempts Int @default(0), createdAt }`.
- `GardenNote { id, coupleId → Couple (cascade), userId → User (cascade), text String (encrypted), createdAt }` `@@index([coupleId, userId, createdAt])`.

### Task 2: Storage module and byte checks

**Files:** `noidue/storage.ts`, `noidue/media-sniff.ts` (+ tests), `test-utils/noidue-storage.ts` (fake).

- `storage(): Storage | null` from env; `setStorageForTests(fake | null)`.
- `Storage`: `presignPut(key, mime, bytes, ttl)`, `presignGet(key, ttl)`, `head(key) → {bytes, mime} | null`, `firstBytes(key, n)`, `deleteKey(key)`, `list(prefix, max)`.
- `isJpeg(buf)`, `isVideoContainer(buf)` (`ftyp` at offset 4, known brands).

### Task 3: Memories, photo of the day, purge

**Files:** `noidue/memories.ts` (+ test), routes `api/couple/media/uploads`, `api/couple/memories`, `api/couple/memories/[id]`, `api/couple/daily-photo`; `couple-route.ts` maps `MediaError`.

- Tests: quota, rate limit, wrong couple 404, double confirm, size/type/bytes mismatch deletes objects, pair → album entry, lone photo hidden after its day, author-only edit/delete, project of another couple refused, purge rows written with the deletions.

### Task 4: Garden

**Files:** `noidue/garden.ts` (+ test), routes `api/me/garden`, `api/me/garden/[id]`.

- Tests: encrypted at rest (row text ≠ plaintext), only own notes, 280/500 limits, partner cannot delete, 503 without key.

### Task 5: Deletion paths, export, cron, push

**Files:** `account.ts`, `couple.ts`, `types.ts`, `push.ts`, `cron/couple-ritual/route.ts`.

- `deleteAccount`, leaving alone and `purgeClosedCouples` write `StoragePurge` rows for each erased space (`DELETE … RETURNING`, so a space reopened at that moment keeps its files). The join flow only removes a waiting space, which can hold no media (uploads need a complete space).
- Export gains `memories` and `garden`.
- Cron: `purgeExpiredUploads()`, then the push drain, then `drainStoragePurges()` (20 s budget, fewest failures first).

### Task 6: App — data, upload, push routing

**Files:** `mobile/src/api/memories-hooks.ts`, `mobile/src/lib/media.ts` (+ tests for pure parts), `push/routes.ts`.

### Task 7: App — Noi cards, album, memory screen, garden

**Files:** `components/ricordi.tsx`, `components/giardino.tsx`, `app/ricordi/index.tsx`, `app/ricordi/[id].tsx`, `app/giardino.tsx`, `app/(tabs)/noi.tsx`, `lock/LockGate.tsx` (`verify()`), `lock/LockScreen.tsx` (purpose `garden`), `app.config.ts` (permissions).

### Task 8: Audit, real storage check, gate, roadmap, push
