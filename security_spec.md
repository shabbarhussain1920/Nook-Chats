# Nook Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: `publicProfiles/{userId}` NEVER stores email, phone, or address. Private compliance records live in `users/{userId}/private/account` readable/writable strictly by `request.auth.uid == userId`.
2. **Identity Integrity**: Every user-authored record (`PublicProfile`, `ChatMessage`, `Room`, `BlockedUser`, `CustomSticker`, `ContentReport`, `DirectChat`, `FriendRequest`) enforces `author/ownerUid == request.auth.uid` on creation and immutability of ownership on update.
3. **Server-Enforced Timestamps**: All `createdAt` and `updatedAt` fields must equal `request.time` on create/update; `createdAt` is immutable on update.
4. **Master Gate & Relational Sync**: Subcollections under `rooms/{roomId}` and `directChats/{chatId}` verify parent existence via `exists()` / `get()` on single-document operations (`get`, `create`, `update`, `delete`). `allow list` rules strictly evaluate `resource.data` without `get()`/`exists()` calls.
5. **Mutual-Consent DMs & Permanent Decline Lock**: `directChats/{chatId}` enforces `status` transitions (`pending` -> `active` | `declined`) exclusively by `recipientUid`; once `status == 'declined'`, all updates are permanently blocked. Messages and calls inside `directChats/{chatId}` require parent `status == 'active'` and membership in `participants`.
6. **Registered-Only Friends**: `friendRequests/{requestId}` requires `request.auth.token.firebase.sign_in_provider != 'anonymous'` and `request.auth.token.email_verified == true`.
7. **Mute Enforcement**: Creating a message in `rooms/{roomId}/messages` checks that no active mute (`mutedUntil > request.time`) exists for `request.auth.uid`.
8. **Strict Key & Size Boundaries**: Every write validates required + allowed keys (`hasAll` + `hasOnly`), string `.size()` bounds, integer ranges, and valid ID regexes (`^[a-zA-Z0-9_\-]+$`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Update Ghost Field**: Updating `publicProfiles/{uid}` with `{ guestName: "NewName", isRegistered: true }` as an anonymous guest -> `PERMISSION_DENIED`.
2. **Identity Spoofing on Message**: Creating a message in `rooms/lounge/messages/{id}` with `senderUid: "other_uid"` -> `PERMISSION_DENIED`.
3. **Timestamp Forgery**: Creating a room with `createdAt: new Date(0)` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
4. **Path ID Poisoning**: Creating a document at `rooms/../../evil` or 200-char ID -> `PERMISSION_DENIED`.
5. **Email Spoofing Admin Escalation**: Attempting admin actions with unverified email token -> `PERMISSION_DENIED`.
6. **PII Leak Attempt**: Reading `users/{otherUid}/private/account` -> `PERMISSION_DENIED`.
7. **Guest Friend Request Bypass**: Anonymous user attempting to create a document in `friendRequests/{id}` -> `PERMISSION_DENIED`.
8. **Declined DM Re-Request Bypass**: Requester attempting to update `directChats/{chatId}` from `status: 'declined'` back to `'pending'` or `'active'` -> `PERMISSION_DENIED`.
9. **DM Message Before Acceptance**: Sending a message into `directChats/{chatId}/messages` while parent `status == 'pending'` -> `PERMISSION_DENIED`.
10. **Muted User Message Bypass**: Muted user attempting to write directly to `rooms/{roomId}/messages` while `mutedUntil > request.time` -> `PERMISSION_DENIED`.
11. **Non-Host Room Mute**: Regular guest attempting to write to `rooms/{roomId}/mutes/{targetUid}` -> `PERMISSION_DENIED`.
12. **Blanket List Query Scraping**: Listing `directChats` or `reports` without filtering to participant/host/reporter -> `PERMISSION_DENIED`.
