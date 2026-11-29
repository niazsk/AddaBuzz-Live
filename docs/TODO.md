# AddaBuzz Live — Action Items from Code Review

Based on review of commits `889bfab` → `5104ca3`.

---

## Critical (Must Fix)

### 1. ~~Host Handoff Incomplete — Seat 1 Not Updated~~ ✅ FIXED
**File:** `src/lib/firestoreService.ts`  
Added `tx.set(seat1Ref, ...)` in `endLiveRoomDoc` transaction to move new host to Seat 1 with full occupant data.

### 2. ~~Firestore Rule Race Condition~~ ✅ FIXED
**File:** `firestore.rules`  
Removed problematic `getAfter` branch. Host handoff seat update covered by existing host/moderator branch.

---

## High (Should Fix)

### 3. ~~Promise Contract Broken — Missing Return in Catch~~ ✅ FIXED
**File:** `src/lib/firestoreService.ts`  
Added `throw error` after `handleFirestoreError`.

### 4. ~~UI Error Handling Gap~~ ✅ FIXED
**File:** `src/App.tsx`  
`handleEndRoom` now returns `result` and re-throws on error.

### 5. ~~Return Value Ignored — Handoff Toast Never Shows~~ ✅ FIXED
**File:** `src/components/views/LiveRoomView.tsx` + `src/App.tsx`  
Updated `onEndRoom` type, await result in click handler, toast shown in `App.tsx`.

---

## Medium (Fix When Possible)

### 6. ~~Legacy Room Rule Break~~ ✅ FIXED
**File:** `firestore.rules`  
Added `|| hostApprovalForGuests == false` to seat request and join request rules.

### 7. ~~VisualViewport Browser Compatibility~~ ✅ FIXED
**File:** `src/components/views/LiveRoomView.tsx`  
Fallback to `window.innerHeight` / `window.scrollY` when `window.visualViewport` unavailable.

### 8. ~~Grid Scoring Causes Layout Jumps~~ ✅ FIXED
**File:** `src/components/views/LiveRoomView.tsx`  
Changed multiplicative penalties from (×0.25 ×0.35) to (×0.75 ×0.8).

### 9. ~~Stale Gift Target in Async Handler~~ ✅ FIXED
**File:** `src/components/views/LiveRoomView.tsx`  
Read `selectedGiftTarget` at call time in `openLucky` and gift send click.

### 10. ~~Successor Sort NaN Risk~~ ✅ FIXED
**File:** `src/lib/firestoreService.ts`  
Added `?? Infinity` fallback for missing `seatNumber`.

---

## Low (Nice to Have)

- Add unit tests for `endLiveRoomDoc` transaction logic
- Add integration test for host handoff flow
- Document Firestore rule changes in migration guide

---

## Done / Verified

- [x] Design system remap (Jade & Gold) — consistent, complete
- [x] Removed sound toggle — sound always on
- [x] Simplified chat/message components — bundle size reduced
- [x] Seat mute-only actions — moderation simplified
- [x] Automatic host handoff concept — keeps rooms alive

---

## Validation Checklist

After fixes, verify:
- [ ] Host leaves → new host gets Seat 1 visually + WebRTC
- [ ] Handoff toast appears ("Room transferred to @username")
- [ ] Error on handoff clears `activeRoomId`, shows error toast
- [ ] Legacy rooms (no `hostApprovalForGuests`) allow seat requests
- [ ] Layout stable in Firefox desktop / Safari
- [ ] Gift sends to correct recipient under rapid clicks