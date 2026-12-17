# ALPHA TREASURE — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Integrity & PII Isolation**: `/users/{userId}` holds `email` (PII). Reads (`get` and `list`) and writes are restricted strictly to the verified account owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) or the bootstrapped verified admin.
2. **Master Gate Subcollection Isolation**: `/users/{userId}/catches/{catchId}` records require the parent `/users/{userId}` document to exist (`exists(...)`) and match `request.auth.uid == userId`.
3. **Public Leaderboard PII Isolation**: `/leaderboard/{userId}` contains zero PII (no `email` or `phoneNumber`). Only verified signed-in users can read/list leaderboard records, and writes require an atomic parent `/users/{userId}` document (`existsAfter(...)`).
4. **Immutable Ownership & Server Timestamps**: `uid` and `createdAt` cannot be modified after creation, and every `createdAt` / `updatedAt` must equal `request.time`.
5. **Strict Key Allowlisting & Length Bounds**: Every document enforces `keys().hasAll(...)` and `keys().hasOnly(...)` with explicit `.size()` bounds and regex checks on IDs (`^[a-zA-Z0-9_\-]+$`) and `speciesId` (`^[a-z_]+$`).

## 2. "Dirty Dozen" Attack Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/userA`.
2. Unverified email user (`email_verified == false`) attempting to write `/users/userA`.
3. Cross-user read (`userB` trying `get` on `/users/userA`).
4. Cross-user list query on `/users` without owner constraint (`userB` listing `/users`).
5. Identity spoofing on create (`/users/userA` with `uid: "userB"`).
6. Ghost/shadow field injection (`isAdmin: true` on `/users/userA`).
7. Client timestamp forgery (`createdAt` != `request.time`).
8. Invalid language enum (`preferredLang: "fr"` on `/users/userA`).
9. Orphaned catch write (`/users/userA/catches/c1` when `/users/userA` does not exist).
10. Out-of-bounds catch multiplier (`multiplier: 5` or `100000` on `/users/userA/catches/c1`).
11. PII leak attempt (`email` field injected into `/leaderboard/userA`).
12. Overlong path variable ID (>128 chars or invalid characters) on `/users/{id}`.
