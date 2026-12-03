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

### 2. GCP Billing Budget Alerts (Manual Setup Required)

**সমস্যা:**  
Google Cloud Console-এ monthly budget alert এখনো set করা হয়নি। Production-এ unexpected charges থেকে রক্ষা পেতে এটা দরকার।

**সমাধান:**  
1. [Google Cloud Console](https://console.cloud.google.com/) → Billing → Budgets & alerts
2. Create monthly budget ($20 for dev, $200 for prod)
3. Set alerts at 50%, 75%, 90%, 100%
4. Add email recipients

**বিস্তারিত:** দেখুন `GCP_INFRASTRUCTURE_SETUP.md`

**Note:** RTDB Presence দরকার নেই - Firestore presence already চালু আছে এবং ভালো কাজ করছে।

---

## সারসংক্ষেপ

| Priority | সংখ্যা | বিষয় |
|----------|--------|-------|
| 🔴 Critical | 0 | কোনো critical কোড/বিল্ড এরর নেই (`npm test` 24/24 pass) |
| 🟠 High | 0 | সবগুলো সমাধান হয়েছে |
| 🟡 Medium | 1 | Large `~2.46 MB` JS bundle (optimization roadmap আছে) |
| 🔵 Low | 1 | GCP Billing Budget Alerts (manual setup required) |

---

## ✅ সমাধান হয়েছে

### ~~FCM Mixed Import Warning~~ (Fixed: 2026-12-02)
`src/lib/fcm.ts`-এর redundant dynamic import সরানো হয়েছে। Build warning আর নেই।

### ~~RTDB Presence Configuration~~ (Resolved: 2026-12-02)
Decision: Firestore-based presence (`startPresenceHeartbeat`) ভালোভাবে কাজ করছে। RTDB presence optional এবং এখনই দরকার নেই।

