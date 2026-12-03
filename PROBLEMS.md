# AddaBuzz Live — সমস্যার তালিকা (Problems Report)

তৈরির তারিখ: ডিসেম্বর ২০২৬  
Repo: `niazsk/AddaBuzz-Live`  
Stack: React 19 + Vite 8 + Express + Firebase + TypeScript 5.7

---

## 🟡 Medium — সময় পেলে ঠিক করতে হবে

### 1. Production Bundle Size অনেক বড় (`~2.46 MB`)

**সমস্যা:**  
`vite build` অনুযায়ী main chunk `dist/assets/index-*.js` হলো **2,467 kB** (`649 kB` gzipped), যা Vite-এর `500 kB` limit-এর চেয়ে অনেক বেশি।

**সমাধান:** ভারী views (`LiveRoomView`, `AdminPanelView`, গেমস) `React.lazy()` + `Suspense` দিয়ে code-split করা।  
**ফাইল:** `src/App.tsx`, `vite.config.ts`  
**বিস্তারিত:** দেখুন `BUNDLE_OPTIMIZATION.md`

---

## 🔵 Low — Nice to Have

### 2. Firebase/GCP Cloud Infrastructure (RTDB Presence & Billing Budget Alerts)

**সমস্যা:**  
- **RTDB Presence:** `firebase-applet-config.json`-এ `databaseURL` কনফিগার করা নেই (বর্তমানে Firestore-ভিত্তিক `startPresenceHeartbeat` চালু আছে)।
- **Billing Budget Alerts:** Google Cloud Console → Billing → Budgets & alerts থেকে production budget alert সেট করা বাকি।

---

## সারসংক্ষেপ

| Priority | সংখ্যা | বিষয় |
|----------|--------|-------|
| 🔴 Critical | 0 | কোনো critical কোড/বিল্ড এরর নেই (`npm test` 24/24 pass) |
| 🟠 High | 0 | সবগুলো সমাধান হয়েছে |
| 🟡 Medium | 1 | Large `~2.46 MB` JS bundle (optimization roadmap আছে) |
| 🔵 Low | 1 | RTDB `databaseURL` ও GCP Billing Budget Alerts |

---

## ✅ সমাধান হয়েছে

### ~~FCM Mixed Import Warning~~ (Fixed: 2026-12-02)
`src/lib/fcm.ts`-এর redundant dynamic import সরানো হয়েছে। Build warning আর নেই।

