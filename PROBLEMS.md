# AddaBuzz Live — সমস্যার তালিকা (Problems Report)

তৈরির তারিখ: ডিসেম্বর ২০২৬  
Repo: `niazsk/AddaBuzz-Live`  
Stack: React 19 + Vite 8 + Express + Firebase + TypeScript 5.7

---

## 🟠 High — দ্রুত ঠিক করা উচিত

### 1. Firebase Hosting-এ `/api/*` Backend Proxy নেই (Static SPA Only)

**সমস্যা:**  
[firebase.json](file:///d:/Addabuzz%20Project/firebase.json)-এ সব রুট (`**`) শুধু `/index.html`-এ rewrite করা আছে।  
ফলে `https://addabuzz-live-usa.web.app`-এ গেলে `/api/media/session-token`, `/api/rtc/ice-servers`, এবং `/api/notifications/send` কাজ করবে না (Express `server.ts` আলাদাভাবে Cloud Run/VPS-এ হোস্ট করে Firebase Hosting rewrite বা `VITE_API_BASE_URL` যুক্ত না করলে)।

**ফাইল:** `firebase.json`, `server.ts`

---

## 🟡 Medium — সময় পেলে ঠিক করতে হবে

### 2. Production Bundle Size অনেক বড় (`~2.46 MB`) ও `fcm.ts` Mixed Import
### 1. Production Bundle Size অনেক বড় (`~2.46 MB`) ও `fcm.ts` Mixed Import

**সমস্যা:**  
`vite build` অনুযায়ী main chunk `dist/assets/index-*.js` হলো **2,466.54 kB** (`648.97 kB` gzipped), যা Vite-এর `500 kB` limit-এর চেয়ে অনেক বেশি।  
এছাড়া [src/App.tsx](file:///d:/Addabuzz%20Project/src/App.tsx)-এ `src/lib/fcm.ts` একইসাথে static ও dynamic import হওয়ায় Vite `[INEFFECTIVE_DYNAMIC_IMPORT]` warning দেয়।

**সমাধান:** ভারী views (`LiveRoomView`, `AdminPanelView`, গেমস) `React.lazy()` + `Suspense` দিয়ে code-split করা এবং `fcm.ts` শুধু একভাবে import করা।  
**ফাইল:** `src/App.tsx`, `vite.config.ts`

---

## 🔵 Low — Nice to Have

### 3. Firebase/GCP Cloud Infrastructure (RTDB Presence & Billing Budget Alerts)
### 2. Firebase/GCP Cloud Infrastructure (RTDB Presence & Billing Budget Alerts)

**সমস্যা:**  
- **RTDB Presence:** [firebase-applet-config.json](file:///d:/Addabuzz%20Project/firebase-applet-config.json)-এ `databaseURL` কনফিগার করা নেই (বর্তমানে Firestore-ভিত্তিক `startPresenceHeartbeat` চালু আছে)।
- **Billing Budget Alerts:** Google Cloud Console → Billing → Budgets & alerts থেকে production budget alert সেট করা বাকি।

---

## সারসংক্ষেপ

| Priority | সংখ্যা | বিষয় |
|----------|--------|-------|
| 🔴 Critical | 0 | কোনো critical কোড/বিল্ড এরর নেই (`npm test` 24/24 pass) |
| 🟠 High | 1 | Firebase Hosting `/api/*` backend proxy missing |
| 🟠 High | 0 | সবগুলো সমাধান হয়েছে |
| 🟡 Medium | 1 | Large `~2.46 MB` JS bundle & `fcm.ts` mixed import |
| 🔵 Low | 1 | RTDB `databaseURL` ও GCP Billing Budget Alerts |
