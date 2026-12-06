# TIKEO Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: User email addresses live strictly in `/users/{userId}/private/info` and are readable/writable only by `userId`. Public `/users/{userId}` never stores emails, phone numbers, or addresses.
2. **Identity Integrity**: Every created video, comment, like, bookmark, follow edge, notification actor, and DM message must have its author/actor/sender UID equal to `request.auth.uid` with `request.auth.token.email_verified == true`.
3. **Private Account Isolation**: Videos authored by a private account (`isPrivate == true`) are stored under `/users/{userId}/videos/{videoId}` and are readable only by the owner or approved followers in `/users/{userId}/followers/{request.auth.uid}`. Public `/videos/{videoId}` list queries strictly enforce `resource.data.authorIsPrivate == false` (or `authorId == request.auth.uid`).
4. **Atomic Engagement Counters**: Likes, bookmarks, comments, shares, and follow edges only allow counter increments/decrements via bounded action-specific `affectedKeys().hasOnly(...)` updates; arbitrary field mutations (e.g. changing `authorId` or `videoUrl` by non-owners) are rejected.
5. **Conversation Privacy**: Conversations and messages can only be read, listed, or written by participants listed in `conversation.participants` (`request.auth.uid in resource.data.participants`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield PERMISSION_DENIED)
1. **Shadow Field Injection on User Profile**: `{ ...validProfile, isAdmin: true }` -> Blocked by `keys().hasOnly(...)`.
2. **Identity Spoofing on Video Create**: `{ ...validVideo, authorId: "victim_uid" }` -> Blocked by `data.authorId == request.auth.uid`.
3. **PII Leak Attempt**: `get(/users/other_uid/private/info)` by non-owner -> Blocked by `isOwner(userId)`.
4. **Unverified Email Write**: Creating a comment with `email_verified: false` -> Blocked by `isVerifiedUser()`.
5. **Resource Exhaustion / 1MB String ID Poisoning**: Creating `/videos/${"a".repeat(500)}` -> Blocked by `isValidId(videoId)` (`size() <= 128`).
6. **Private Video Scraping**: Listing `/users/private_uid/videos` by a non-follower -> Blocked by `exists(/users/{userId}/followers/{uid})`.
7. **Unauthorized Profile Mutation**: Updating `/users/other_uid` `bio` by attacker -> Blocked by `isOwner(userId)`.
8. **Fake Counter Hijack**: Updating `/videos/{id}` `likesCount` by +99999 -> Blocked by counter delta check (`incoming().likesCount == existing().likesCount + 1` or `- 1`).
9. **DM Eavesdropping**: Reading `/conversations/alice_bob/messages/m1` as `charlie` -> Blocked by `request.auth.uid in conv.participants`.
10. **Forged Follow Request**: Writing `/users/alice/followers/charlie` directly when `alice.isPrivate == true` without owner approval -> Blocked by checking `!targetUser.isPrivate` on direct follow!
11. **Backdated Timestamp Spoofing**: Creating a video with `createdAt: Timestamp(2020-01-01)` -> Blocked by `incoming().createdAt == request.time`.
12. **Notification Spoofing**: Creating a notification with `actorId: "someone_else"` -> Blocked by `incoming().actorId == request.auth.uid`.
