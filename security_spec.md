# Security Specification — AbuHamad Asaan Karobar Cloud Backup

## 1. Data Invariants
- All business backup data is strictly scoped under `/users/{userId}/...`.
- Only the authenticated, email-verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) can read, list, create, update, or delete records under their own `/users/{userId}` subtree.
- Every document stores `ownerId` matching `request.auth.uid`; `ownerId` and `createdAt` are immutable after creation.
- Every single-document target path ID is validated with `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
- Every string and array enforces explicit `.size()` upper bounds; no shadow fields are allowed (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly()` on update).
- Server timestamps (`request.time`) are strictly enforced for `createdAt` and `updatedAt`.
- Large base64 images (`logoDataUrl`, `billImageDataUrl`) are excluded from Firestore documents to stay safely under document size and quota limits.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/userA/customers/CUS-1`.
2. Authenticated `userB` attempting `get` on `/users/userA/customers/CUS-1`.
3. Authenticated `userB` attempting `list` on `/users/userA/ledgerEntries`.
4. Unverified email (`email_verified: false`) attempting `create` on `/users/userA/customers/CUS-1`.
5. Identity spoofing: `userA` writing `ownerId: "userB"` in `/users/userA/customers/CUS-1`.
6. Shadow field injection: `userA` adding `"isAdmin": true` to a `Customer` payload.
7. Immutable field mutation: `userA` changing `ownerId` or `createdAt` during `update`.
8. Client timestamp forgery: `userA` passing a fake past `updatedAt` instead of `request.time`.
9. ID poisoning: `userA` creating `/users/userA/customers/bad$id` or a 200-char ID.
10. Boundary overflow: `userA` setting `description` to a 5,000-character string or `folders` to 50 items.
11. Invalid enum value: `userA` setting `LedgerEntry.type = "steal"` or `PieceEntry.bucket = "hundred"`.
12. Type poisoning: `userA` updating `LedgerEntry.amount` to a string `"500"` or negative `-100`.
