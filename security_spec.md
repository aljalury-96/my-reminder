# Security Specification — My Reminder

## 1. Data Invariants
1. **Owner Isolation**: All user profiles, Vonage token settings, connected WhatsApp numbers/groups, reminders, and message histories live under `/users/{userId}` and are strictly accessible only by the verified authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. **Parent Existence (Master Gate)**: Subcollections (`settings`, `whatsappTargets`, `reminders`, `history`) require the parent `/users/{userId}` document to exist on creation.
3. **Referential Integrity on Reminders**: Creating a reminder requires `targetId` to reference an existing connected target document in `/users/{userId}/whatsappTargets/{targetId}`.
4. **Immutable Ownership & Timestamps**: `ownerId` (or `uid`) and `createdAt` cannot be modified after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Terminal History Immutability**: Sent message history logs are append-only (`update` is denied) and strictly constrained in length and status values (`sent` or `failed`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/users/userA/reminders/rem1`.
2. Unverified email (`email_verified: false`) writing to `/users/userA`.
3. Cross-user read/list of another user's `/users/userA/settings/vonage` (PII & token leak).
4. Shadow field injection (`isAdmin: true`) on `/users/userA` creation.
5. Oversized ID path variable (`> 128` chars or invalid characters) on `/users/userA/reminders/bad$id`.
6. Owner spoofing (`ownerId: "userB"`) when `userA` creates a reminder.
7. Orphaned reminder creation pointing to a non-existent `targetId`.
8. Invalid `sendTime` format (`"25:99"`) or oversized `message` (`> 2000` chars) on reminder creation or update.
9. Changing `ownerId` or `createdAt` during an update on `/users/userA/reminders/rem1`.
10. Client-forged timestamp (`createdAt` != `request.time`) on creation.
11. Mutating an immutable `/users/userA/history/hist1` log entry via `update`.
12. Deleting or hijacking another user's `/users/userA/whatsappTargets/t1`.
