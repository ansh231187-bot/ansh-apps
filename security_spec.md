# NETBANK X Security Spec (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`contacts`, `sessions`, `gameStats`) contains owner-scoped or PII data and MUST be readable and writable **only** by the verified authenticated owner (`request.auth.uid == userId` and `request.auth.token.email_verified == true`).
2. `businessCards/{cardId}` is opt-in shareable by exact ID only (`allow get` for verified signed-in users); `allow list` is **denied** to prevent directory scraping. Only the owner (`existing().ownerId == request.auth.uid`) may update or delete their card.
3. All document ID path variables must pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. Immutable ownership fields (`uid`, `ownerId`, `createdAt`) cannot be reassigned on `update`.
5. Server timestamps (`request.time`) are enforced on `createdAt` (create) and `updatedAt` (create & update).
6. No shadow/ghost fields allowed on `create` (`hasAll` + `hasOnly`) or `update` (`affectedKeys().hasOnly(...)`).

## 2. The "Dirty Dozen" Attack Payloads (All MUST return PERMISSION_DENIED)
1. **Unverified email write**: Creating `/users/u1` with `email_verified: false`.
2. **Cross-user PII read**: Reading `/users/u2` as authenticated user `u1`.
3. **UID spoofing on create**: Writing `/users/u1` with `{ uid: "u2", ... }`.
4. **Shadow/ghost field**: Writing `/users/u1` with extra `{ isAdmin: true }`.
5. **ID poisoning**: Creating `/users/u1/contacts/` with a 200-character or invalid-symbol ID (`bad$id!`).
6. **Oversized string poisoning**: Writing `fullName` of 500 characters on `/users/u1`.
7. **Owner reassignment on update**: Updating `/users/u1/contacts/c1` changing `ownerId` from `u1` to `u2`.
8. **Blanket directory scrape**: Calling `list` on `/users` or `/businessCards`.
9. **Client timestamp forgery**: Creating `/users/u1` with `createdAt: 2020-01-01T00:00:00Z` instead of `serverTimestamp()`.
10. **Invalid game enum**: Writing `/users/u1/gameStats/hacking` where `gameId` is outside the 6 allowed games.
11. **Negative stat injection**: Updating `/users/u1/gameStats/chess` with `wins: -5`.
12. **Foreign business card hijack**: Updating `/businessCards/NB-AAAA` as a user whose `uid != existing().ownerId`.
13. **Non-admin campus building rename**: Creating/updating/deleting `/campusBuildings/630316674` as any user whose verified email is not `ansh231187@gmail.com`.
14. **Spoofed unverified admin email**: Updating `/campusConfig/namesLock` with `email: "ansh231187@gmail.com"` and `email_verified: false`.
15. **Non-admin unlock attempt**: Updating `/campusConfig/namesLock` `{ locked: false }` from a visitor account.
16. **Shadow field on campus building**: Creating `/campusBuildings/630316674` with extra `{ hack: true }` or `publicVisible: false`.
17. **Invalid OSM ID / floorCount poisoning**: Writing `/campusBuildings/abc` or `floorCount: 999`.
18. **Arbitrary config doc creation**: Writing `/campusConfig/otherDoc` instead of `namesLock`, or deleting `/campusConfig/namesLock`.

