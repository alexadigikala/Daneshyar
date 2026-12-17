# DaneshYar Security Specification

## 1. Data Invariants
- Every `UserProfile` at `/users/{userId}` can only be read, created, or updated by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`). Listing `/users` is denied.
- Every `StudyItem` at `/users/{userId}/studyItems/{itemId}` must belong to `userId` (`ownerId == request.auth.uid`), have a valid ID (`^[a-zA-Z0-9_\-]+$`), use server timestamps (`createdAt == request.time`, `updatedAt == request.time`), and keep `ownerId`, `id`, `kind`, and `createdAt` immutable on updates.
- Every `CustomBook` at `/users/{userId}/customBooks/{bookId}` must belong to `userId`, bound `chapters.size() <= 40`, bound `sourceNotes.size() <= 60000`, and keep `ownerId`, `id`, and `createdAt` immutable.

## 2. Adversarial Test Payloads
1. Unauthenticated read/write to `/users/{uid}/studyItems/{id}` -> DENIED
2. Authenticated user reading another student's `/users/{otherUid}/studyItems/{id}` -> DENIED
3. Creating `StudyItem` with spoofed `ownerId != request.auth.uid` -> DENIED
4. Creating `StudyItem` with unverified email (`email_verified == false`) -> DENIED
5. Shadow field injection (`isAdmin: true` or `extraField: 1`) on create -> DENIED
6. Invalid document ID containing `/` or `..` or >128 chars -> DENIED
7. Client-forged `createdAt` not equal to `request.time` -> DENIED
8. Updating immutable `ownerId` or `createdAt` on existing `StudyItem` -> DENIED
9. Oversized `title` (>300 chars) or `sourceNotes` (>60000 chars) -> DENIED
10. Unbounded `chapters` array (>40 items) on `CustomBook` -> DENIED
11. Listing `/users` collection -> DENIED
12. Invalid `kind` value outside `['podcast', 'notes', 'exam', 'summary', 'solver']` -> DENIED
