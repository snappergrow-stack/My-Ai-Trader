# Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `users/{userId}`, `optionSnapshots/{snapshotId}`, and `tradePlans/{tradeId}` belongs to a single verified Firebase user (`request.auth.uid`) with `email_verified == true`. No user can read, list, create, update, or delete another user's records.
2. **Immutable Historical Snapshots**: Documents in `optionSnapshots/{snapshotId}` are append-only historical market logs; once created with `capturedAt == request.time`, they cannot be mutated (`allow update: if false;`), only read or deleted by their owner.
3. **Strict Index Allowlist**: `symbol` across all collections must strictly belong to `['NIFTY', 'BANKNIFTY', 'FINNIFTY']`.
4. **Bounded Array Guarding**: `optionSnapshots.strikes` must be a list with `size() >= 1 && size() <= 25`, where the first element is a map containing numeric `strike` and LTP/OI fields.
5. **Terminal State Locking on Trade Plans**: Once `tradePlans.status` reaches a terminal outcome (`target_hit`, `sl_hit`, or `closed`), no further updates are allowed.
6. **Temporal Integrity & Immortal Fields**: `createdAt`, `capturedAt`, and `ownerId` are immutable; `createdAt`/`capturedAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on updates.
7. **Zero Shadow Fields & Path Hardening**: All single-document operations validate path IDs via `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars), and all writes enforce exact `hasAll` + `hasOnly` / `affectedKeys().hasOnly(...)` key sets.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Snapshot Read**: `GET /optionSnapshots/snap_1` with `auth = null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `CREATE /optionSnapshots/snap_1` with `auth.token.email_verified = false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: `CREATE /optionSnapshots/snap_2` with `ownerId: "victim_uid"` while authenticated as `"attacker_uid"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: `CREATE /tradePlans/plan_1` including extra ghost field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Invalid Index Symbol**: `CREATE /optionSnapshots/snap_3` with `symbol: "RELIANCE"` -> `PERMISSION_DENIED`.
6. **Unbounded Strikes Array (Denial of Wallet)**: `CREATE /optionSnapshots/snap_4` with `strikes` containing 30 entries (`> 25`) -> `PERMISSION_DENIED`.
7. **Client-Spoofed Timestamp**: `CREATE /optionSnapshots/snap_5` with `capturedAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()` (`request.time`) -> `PERMISSION_DENIED`.
8. **Historical Tampering**: `UPDATE /optionSnapshots/snap_1` attempting to alter `scenarioNumber` -> `PERMISSION_DENIED`.
9. **Path ID Poisoning**: `CREATE /tradePlans/../../evil$id` with invalid characters -> `PERMISSION_DENIED`.
10. **Terminal State Violation**: `UPDATE /tradePlans/plan_closed` changing `status` from `"target_hit"` back to `"active"` -> `PERMISSION_DENIED`.
11. **Value Poisoning on Allowed Key**: `UPDATE /tradePlans/plan_open` setting `notes` to a 500-char string (`> 300`) or boolean -> `PERMISSION_DENIED`.
12. **Cross-User Query Scraping**: `LIST /optionSnapshots` querying without `where('ownerId', '==', uid)` or filtering by another user's `ownerId` -> `PERMISSION_DENIED`.
