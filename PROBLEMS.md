# AddaBuzz Live — সমস্যার তালিকা (Problems Report)

তৈরির তারিখ: ডিসেম্বর ২০২৬  
Repo: `niazsk/AddaBuzz-Live`  
Stack: React 19 + Vite 8 + Express + Firebase + TypeScript 7

---

## 🔴 Critical — এখনই ঠিক করতে হবে

### 1. `.env` ফাইল নেই — App চালুই হবে না

**সমস্যা:**  
`.env` ফাইল রেপোতে নেই (`.gitignore`-এ আছে)। `.env.example` দেখে বোঝা যাচ্ছে দুটো env variable দরকার:

```
GEMINI_API_KEY=
APP_URL=
```

`server.ts` সরাসরি `import 'dotenv/config'` করে এবং Google FCM-এর জন্য `FIREBASE_SERVICE_ACCOUNT_KEY` ও দরকার।  
**ফাইল:** `.env.example` → `.env` বানাতে হবে।

---

### 2. TypeScript 7 — Global type `Object`, `Boolean`, `CallableFunction` পাচ্ছে না

**সমস্যা:**  
```
error TS2318: Cannot find global type 'CallableFunction'.
error TS2318: Cannot find global type 'NewableFunction'.
error TS2318: Cannot find global type 'Object'.
error TS2552: Cannot find name 'Boolean'. Did you mean 'GLboolean'?
```

TypeScript 7 (beta/alpha) এ `lib.d.ts`-এর স্ট্রাকচার বদলে গেছে। `package.json`-এ `"typescript": "^7.0.2"` আছে কিন্তু এটা stable নয়।  
`tsconfig.json`-এ `"lib": ["ES2022", "DOM", "DOM.Iterable"]` ঠিক থাকলেও TS7 এর সাথে conflict করছে।

**সমাধান:** `typescript` কে `^5.4.5` বা `~5.7.0`-তে নামিয়ে আনতে হবে।  
**ফাইল:** `package.json`

---

### 3. FCM Push Notification — `FIREBASE_SERVICE_ACCOUNT_KEY` missing

**সমস্যা:**  
`server.ts`-এ `/api/notifications/send` endpoint আছে যেটা `FIREBASE_SERVICE_ACCOUNT_KEY` env variable থেকে Firebase Service Account JSON parse করে। এই variable `.env.example`-এ উল্লেখই নেই।  
Production-এ এই endpoint call করলে `JSON.parse('{}')` হবে এবং FCM কাজ করবে না — কিন্তু কোনো startup error দেবে না।

**ফাইল:** `server.ts` (line ~95), `.env.example`

---

## 🟠 High — দ্রুত ঠিক করা উচিত

### 4. SFU (WebRTC Multi-party) কাজ করছে না — শুধু Local Preview

**সমস্যা:**  
`/api/media/session-token` endpoint OpenVidu/LiveKit credentials না পেলে `mode: 'local-preview'` রিটার্ন করে। মানে এখন live room-এ host ছাড়া অন্যরা আসলে একে অপরের ভিডিও/অডিও দেখতে পাবে না।  
`OPENVIDU_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` — তিনটাই `.env`-এ কনফিগার করতে হবে।

**ফাইল:** `.env`, `server.ts`

---

### 5. `npm install` — Peer Dependency Conflict

**সমস্যা:**  
`npm install` সরাসরি error দেয়:
```
Conflicting peer dependency: esbuild@0.28.2
```
`tsx` এবং `vite@8` দুটো আলাদা `esbuild` version চায়। `--legacy-peer-deps` দিয়ে ইন্সটল করতে হয়, তারপর install-scripts approve করতে হয়।  
নতুন developer সহজে setup করতে পারবে না।

**সমাধান:** `esbuild` version explicit করে `package.json`-এ override দিতে হবে।  
**ফাইল:** `package.json`

---

### 6. Host Handoff Validation Checklist এখনো পুরো verify হয়নি

**সমস্যা:**  
`docs/TODO.md`-এর Validation Checklist-এ সব item এখনো unchecked:
- [ ] Host leaves → new host gets Seat 1 visually + WebRTC
- [ ] Handoff toast appears
- [ ] Error on handoff clears `activeRoomId`
- [ ] Legacy rooms allow seat requests
- [ ] Layout stable in Firefox / Safari
- [ ] Gift sends to correct recipient under rapid clicks

Code fix হয়েছে কিন্তু verify হয়নি।  
**ফাইল:** `src/lib/firestoreService.ts`, `src/components/views/LiveRoomView.tsx`

---

## 🟡 Medium — সময় পেলে ঠিক করতে হবে

### 7. `vite.config.ts` — Manifest description-এ encoding সমস্যা

**সমস্যা:**  
```js
description: 'Connect â€¢ Stream â€¢ Chat â€¢ Enjoy ...'
```
UTF-8 bullet character (`•`) ভুলভাবে encode হয়ে `â€¢` হয়ে গেছে। PWA install করলে Play Store / browser-এ description ভাঙা দেখাবে।

**সমাধান:** সঠিক character দিতে হবে: `'Connect • Stream • Chat • Enjoy'`  
**ফাইল:** `vite.config.ts`

---

### 8. `DEVELOPMENT_STATUS.md` — Encoding সমস্যা সর্বত্র

**সমস্যা:**  
পুরো ফাইলে `â€"`, `â€¢`, `â†'` ইত্যাদি broken encoding আছে (em-dash, bullets, arrows)। এটা document পড়তে সমস্যা করে।

**ফাইল:** `DEVELOPMENT_STATUS.md`

---

### 9. DepositView / StoreView — Wallet Top-up UI নীতির বিরোধী

**সমস্যা:**  
`server.ts`-এর `/api/policy/wallet` endpoint স্পষ্ট বলছে `noTopUp: true, noRealMoneyPayments: true`।  
কিন্তু `src/components/views/DepositView.tsx` এবং `StoreView.tsx` views আছে যেগুলো deposit/store UI দেখাতে পারে।  
এই views যদি real payment collect করার চেষ্টা করে তাহলে policy violation হবে।

**ফাইল:** `src/components/views/DepositView.tsx`, `StoreView.tsx`

---

### 10. Unit Test — শুধু `honor.test.ts` একটাই test আছে

**সমস্যা:**  
`src/lib/` ফোল্ডারে `honor.test.ts` ছাড়া কোনো test নেই। `firestoreService.ts`-এর transaction logic (host handoff, seat management) এর কোনো test নেই।

**সমাধান:** `endLiveRoomDoc` transaction-এর জন্য unit test লিখতে হবে।  
**ফাইল:** `src/lib/`

---

## 🔵 Low — Nice to Have

### 11. `app name` package.json-এ placeholder

**সমস্যা:**  
`package.json`-এ `"name": "react-example"` আছে — আসল নাম দেওয়া হয়নি।

**সমাধান:** `"name": "addabuzz-live"` করতে হবে।

---

### 12. Firebase Phase 7 (FCM Push) এবং Phase 10 (Load Testing) pending

**সমস্যা:**  
`DEVELOPMENT_STATUS.md` অনুযায়ী:
- **Phase 7:** Firebase Cloud Messaging push notifications — Pending
- **Phase 10:** Load testing, budget alerts, production launch hardening — Pending

---

## সারসংক্ষেপ

| Priority | সংখ্যা | বিষয় |
|----------|--------|-------|
| 🔴 Critical | 3 | `.env` missing, TS7 type errors, FCM key missing |
| 🟠 High | 3 | SFU not working, npm install conflict, handoff unverified |
| 🟡 Medium | 4 | Encoding bugs, Deposit UI policy, no tests |
| 🔵 Low | 2 | Package name, Phase 7 & 10 pending |

**App locally চালাতে হলে সর্বপ্রথম করণীয়:**
1. `.env` ফাইল বানাও `.env.example` দেখে
2. `typescript` version `^5.7.0` এ নামিয়ে আনো
3. `npm install --legacy-peer-deps` দিয়ে ইন্সটল করো
4. `npm run dev` দিয়ে চালু করো
