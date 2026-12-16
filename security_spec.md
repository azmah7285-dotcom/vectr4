# VECTR Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: All unmatched paths are explicitly denied for read and write.
2. **Strict Ownership (`/users/{userId}`)**: A player can only read, create, update, or delete their own `/users/{userId}` document (`request.auth.uid == userId`). Listing `/users` is strictly denied to prevent user enumeration and PII exposure.
3. **Authenticated Identity (Anonymous Auth Supported)**: All reads and writes require an authenticated Firebase Auth session (`request.auth != null`, supporting Anonymous Auth UIDs). Unauthenticated (`request.auth == null`) access is strictly denied.
4. **Immutable Fields**: `uid`, `role` (`'player'`), and `createdAt` cannot be modified after creation. `role` can never be escalated.
5. **Server Timestamps**: `createdAt`, `updatedAt`, and `playedAt` must equal `request.time` on creation/update.
6. **Master Gate on Subcollections**: Creating `/users/{userId}/matches/{matchId}` requires the parent `/users/{userId}` document to exist. Match records are immutable (`allow update: if false`). Listing requires `resource.data.uid == request.auth.uid`.
7. **Zero-PII Global Leaderboard (`/leaderboard/{userId}`)**: Contains only public gameplay identifiers (`callsign`, `emblemId`, `accentColor`, stats, `rating`, `isPublic: true`). No emails, tokens, or personal data. Readable (`get`/`list`) only by signed-in users where `resource.data.isPublic == true`. Writable only by the authenticated owner whose parent `/users/{userId}` profile exists.
8. **Strict Bounds & Schema Validation**: Every write uses `hasAll`/`hasOnly`, strict type checks, numeric min/max bounds, string `.size()` limits, list `.size()` limits with element type checks, and `diff().affectedKeys().hasOnly(...)` on updates.

## 2. Adversarial Test Matrix ("Dirty Dozen")
1. **Unauthenticated Profile Read**: Unauthenticated client (`request.auth == null`) tries `get /users/alice` -> DENIED.
2. **Cross-User Profile Read**: Signed-in `bob` tries `get /users/alice` -> DENIED.
3. **User Enumeration**: Signed-in `bob` tries `list /users` -> DENIED.
4. **Role Escalation on Create**: `alice` creates `/users/alice` with `role: "admin"` -> DENIED.
5. **Shadow Role Escalation on Update**: `alice` updates `/users/alice` changing `role` to `"admin"` -> DENIED.
6. **Immutable UID Tampering**: `alice` updates `/users/alice` changing `uid` to `"bob"` -> DENIED.
7. **Schema Pollution**: `alice` writes extra key `isAdmin: true` to `/users/alice` -> DENIED.
8. **Payload Bloat / Value Poisoning**: `alice` writes `coins: 999999999` or 500-char `callsign` -> DENIED.
9. **Client Timestamp Forgery**: `alice` writes `updatedAt` in the past/future instead of `request.time` -> DENIED.
10. **Match History Tampering**: `alice` attempts `update` on existing `/users/alice/matches/m1` -> DENIED.
11. **Orphan Match/Leaderboard Write**: `ghost` (without `/users/ghost`) tries to create `/leaderboard/ghost` or `/users/ghost/matches/m1` -> DENIED.
12. **Leaderboard Spoofing / Private Filter Bypass**: `bob` writes `/leaderboard/alice` or queries `/leaderboard` without `where('isPublic', '==', true)` -> DENIED.
