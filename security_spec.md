# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict User Isolation**: Every document under `/users/{userId}`, `/users/{userId}/journals/{journalId}`, and `/users/{userId}/journals/{journalId}/interactions/{interactionId}` can be read, listed, created, updated, or deleted only by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Owner Field Integrity**: `uid` (on profiles) and `ownerId` (on journals and interactions) must equal both `request.auth.uid` and the path `{userId}` segment, and remain immutable after creation.
3. **Parent-Child Relational Integrity**: Every `JournalInteraction` must reference an existing or atomically created parent `JournalEntry` at `/users/{userId}/journals/{journalId}` owned by `request.auth.uid`.
4. **No Shadow Fields**: Create operations validate exact required and allowed keys via `hasAll` and `hasOnly`. Update operations validate via `isValid[Entity]()` and `affectedKeys().hasOnly(...)`.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`. `createdAt` is immutable on update.
6. **Volumetric Bounds**: Every string and ID enforces min/max length bounds synced with `firebase-blueprint.json` and `src/shared/validation.ts`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Cross-user profile read by User B requesting `/users/userA`.
2. Cross-user journal list query by User B targeting `/users/userA/journals`.
3. Spoofed `ownerId` on journal create (`ownerId: "userA"` while signed in as `userB`).
4. Shadow field injection on journal create (`isAdmin: true`).
5. Shadow field injection on journal update (`verified: true`).
6. Unverified email account attempting journal creation (`email_verified: false`).
7. ID poisoning attack using a 200-character or symbol-filled `journalId`.
8. Oversized message content (`content` > 12,000 characters).
9. Client-forged timestamp (`createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`).
10. Immutable field overwrite attempt modifying `ownerId` or `createdAt` on journal update.
11. Orphaned interaction creation pointing to a non-existent `journalId`.
12. Value poisoning on `mode` (`mode: "exec_shell"`) or `role` (`role: "system"`).

All 12 payloads are enforced to return `PERMISSION_DENIED` by `firestore.rules`.
