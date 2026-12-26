# Security Specification — MUTED

## 1. Authentication & Secret Isolation
- **Firebase Anonymous Auth (device-bound)**: Players automatically receive a persistent Anonymous Firebase Auth UID on first visit via the server-side Express proxy (`/api/player/session`). The Firebase refresh token is sealed with AES-256-GCM inside an `HttpOnly; Secure; SameSite=None; Partitioned` cookie so it stays bound to the device and inaccessible to client-side scripts.
- **API Key Protection**: `FIREBASE_API_KEY` lives exclusively in server-side `process.env` (Settings -> Secrets), is never prefixed with `VITE_`, never bundled into the client, and never returned in API responses or logs.
- **CSRF Protection**: State-changing routes (`/api/player/*` mutations and `/api/feedback*` POSTs) require a matching `Origin` or custom `X-Requested-With: MutedClient` header.

## 2. Data Invariants
1. **UserProfile (`/users/{userId}`)**:
   - Document ID `userId` matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars) and strictly equals `request.auth.uid`.
   - `uid` is immutable after creation; `username` is `1..32` chars; `casualPoints`/`dailyPoints` are `0..1000000`.
   - `archetypePoints` contains strictly the 6 valid archetype keys (`dismissive`, `provocateur`, `know_it_all`, `goalpost_mover`, `personal_attacker`, `mocking`).
   - `unlockedAvatarIds` (`<= 6` strings) and `unlockedMarginIds` (`<= 4` strings) are strictly bounded arrays.
   - `createdAt` equals `request.time` on create and is immutable on update; `updatedAt` equals `request.time`.
   - Reads and writes are strictly restricted to the owning authenticated UID (`isOwner(userId)`).

2. **MatchRecord (`/users/{userId}/matches/{matchId}`)**:
   - Append-only (`update` and `delete` denied), requires existing parent `/users/{userId}`.
   - `matchId` matches path, `uid == request.auth.uid`, `mode` is `'casual' | 'daily'`, `totalPoints` is `0..500`, `correctCount <= classifiedCount <= 500`, `createdAt == request.time`.

3. **CollectibleUnlock (`/users/{userId}/unlocks/{itemId}`)**:
   - Permanent append-only unlock record (`update` and `delete` denied), requires existing parent `/users/{userId}`.
   - `itemId` matches path, `uid == request.auth.uid`, `type` is `'avatar' | 'margin'`, `tier` is valid, `requiredPoints` is in `{50, 100, 150, 200}`, `unlockedAt == request.time`.

4. **FeedbackQuota (`/users/{userId}/feedbackQuota/{dateKey}`)**:
   - Private to owning UID (`get` only; `list` and `delete` denied).
   - `dateKey` matches document ID and server UTC `request.time`.
   - `count` is an integer `1..5`, starting at `1` on create and incrementing strictly by `+1`.

5. **FeedbackEntry (`/feedback/{feedbackId}`)**:
   - Public read (`isPublic == true`); authenticated create requiring atomic `feedbackQuota` increment (`<= 5` per UTC day).
   - `authorUid == request.auth.uid`, `authorName` (`1..32` chars), `message` (`1..500` chars), immutable once created.

## 3. Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read or write to `/users/{uid}`, `/matches`, `/unlocks`, or `/feedbackQuota`.
2. User A reading or modifying User B's profile, matches, unlocks, or quota.
3. Shadow/ghost field injection (`isAdmin: true`) in any collection.
4. Mutating `uid` or `createdAt` on `/users/{uid}` update.
5. Negative/oversized points or invalid keys inside `archetypePoints`.
6. Unbounded `unlockedAvatarIds` (`> 6`) or `unlockedMarginIds` (`> 4`).
7. Creating orphaned `/matches` or `/unlocks` without a parent `/users/{uid}` document.
8. Updating or deleting `/matches/{id}`, `/unlocks/{id}`, or `/feedback/{id}`.
9. Spoofing `authorUid`, forging `dateKey`, setting `isPublic: false`, or exceeding 5 feedback posts per UTC day.
10. Calling `/api/player/*` mutations or `/api/feedback` POST from a cross-origin request without `X-Requested-With: MutedClient`.
