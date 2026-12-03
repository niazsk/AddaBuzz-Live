# Firebase/GCP Infrastructure Setup Guide

## 🔵 RTDB Presence Configuration (Optional)

### Current Status
✅ **Firestore-based presence is already active** in `src/lib/chatService.ts` via `startPresenceHeartbeat()`

### Why RTDB Presence is Optional
- Firebase Realtime Database (RTDB) presence was traditionally used for real-time online/offline status
- AddaBuzz Live currently uses **Firestore** for presence tracking, which works well
- RTDB presence is only needed if you want:
  - Lower latency presence updates (< 100ms)
  - Better scaling for 10,000+ concurrent users
  - Firebase-native `.onDisconnect()` triggers

### How to Enable RTDB Presence (If Needed)

#### Step 1: Enable Realtime Database in Firebase Console
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select project: **addabuzz-live-usa**
3. Navigate to **Build → Realtime Database**
4. Click **Create Database**
5. Choose location: **us-central1** (same as Firestore)
6. Start in **production mode**

#### Step 2: Get Database URL
After creation, you'll see a URL like:
```
https://addabuzz-live-usa-default-rtdb.firebaseio.com
```

#### Step 3: Add to firebase-applet-config.json
```json
{
  "projectId": "addabuzz-live-usa",
  "appId": "1:593716749745:web:ce60ac4d6dc68f41c94990",
  "apiKey": "AIzaSyBmWLc8FNgmieCVgRFKf3T-JjImhp7Ex2I",
  "authDomain": "addabuzz-live-usa.firebaseapp.com",
  "databaseURL": "https://addabuzz-live-usa-default-rtdb.firebaseio.com",
  "firestoreDatabaseId": "ai-studio-addabuzzlive-ecc1d7d4-659c-4060-9ada-c9001252a23f",
  "storageBucket": "addabuzz-live-usa.firebasestorage.app",
  ...
}
```

#### Step 4: Implement RTDB Presence (Future Work)
```typescript
// src/lib/rtdbPresence.ts
import { getDatabase, ref, onDisconnect, set, serverTimestamp } from 'firebase/database';
import { app } from './firebase';

const rtdb = getDatabase(app);

export function startRTDBPresence(uid: string) {
  const userStatusRef = ref(rtdb, `/status/${uid}`);
  
  // Set online
  set(userStatusRef, {
    state: 'online',
    lastChanged: serverTimestamp(),
  });
  
  // Set offline on disconnect
  onDisconnect(userStatusRef).set({
    state: 'offline',
    lastChanged: serverTimestamp(),
  });
}
```

**Decision**: For now, keep using Firestore presence. RTDB presence can be added later if needed.

---

## 🔵 GCP Billing Budget Alerts Setup

### Why This is Important
- Prevents unexpected charges from runaway Cloud Functions, Firebase usage, or API calls
- Get email alerts when spending reaches thresholds
- Required for production safety

### Step-by-Step Setup

#### Step 1: Open Google Cloud Console
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Select project: **addabuzz-live-usa**

#### Step 2: Navigate to Billing
1. Click hamburger menu (☰) → **Billing**
2. If multiple billing accounts, select the one for **addabuzz-live-usa**
3. Click **Budgets & alerts** in left sidebar

#### Step 3: Create Budget
1. Click **CREATE BUDGET**
2. Fill in details:

**Budget name**: `AddaBuzz Live Monthly Budget`

**Time range**: Monthly (recurring)

**Projects**: addabuzz-live-usa

**Services**: All services (or specific: Cloud Functions, Firebase, Cloud Storage)

**Budget amount**: 
- **Development/Testing**: $10-20/month
- **Production (Low traffic)**: $50-100/month
- **Production (High traffic)**: $500-1000/month

#### Step 4: Set Alert Thresholds
Add multiple alert rules:

| Threshold | Action | Recipient |
|-----------|--------|-----------|
| 50% of budget | Email alert | Your email |
| 75% of budget | Email alert | Your email |
| 90% of budget | Email alert + Review | Your email |
| 100% of budget | Email alert + Action required | Your email + team |

**Email recipients**: Add your email address (niazsk@...)

#### Step 5: (Optional) Pub/Sub Notifications
For automated actions (e.g., disable services):
1. Enable **Connect a Pub/Sub topic to this budget**
2. Create new topic: `billing-alerts`
3. Set up Cloud Function to handle alerts (future work)

#### Step 6: Save
Click **FINISH** to create the budget

### Verification
- You should receive a confirmation email
- Budget will appear in **Budgets & alerts** dashboard
- Test by checking if alerts trigger at thresholds

### Recommended Budget Amounts

**For Current Development Phase**:
```
Monthly Budget: $20
Alerts at: $10 (50%), $15 (75%), $18 (90%), $20 (100%)
```

**For Production Launch**:
```
Monthly Budget: $200
Alerts at: $100 (50%), $150 (75%), $180 (90%), $200 (100%)
```

### Expected Costs (Estimate)
- **Firestore**: ~$1-5/month (< 1M reads/writes)
- **Cloud Functions**: ~$2-10/month (< 100k invocations)
- **Firebase Hosting**: Free (1 GB transfer)
- **Cloud Storage**: ~$0.50-2/month (< 10 GB)
- **FCM**: Free
- **Firebase Auth**: Free (< 50k MAU)

**Total Expected**: $5-20/month for development, $20-100/month for production

---

## 📋 Checklist

### RTDB Presence (Optional - Skip for Now)
- [ ] Enable Realtime Database in Firebase Console
- [ ] Add `databaseURL` to firebase-applet-config.json
- [ ] Implement `startRTDBPresence()` function
- [ ] Test online/offline status updates
- [ ] Update firestore.rules for RTDB access

**Status**: ⏸️ Not needed yet - Firestore presence works fine

### GCP Billing Budget Alerts (Required for Production)
- [ ] Log in to Google Cloud Console
- [ ] Navigate to Billing → Budgets & alerts
- [ ] Create monthly budget ($20 for dev, $200 for prod)
- [ ] Set alert thresholds (50%, 75%, 90%, 100%)
- [ ] Add email recipients
- [ ] Verify alert email received
- [ ] (Optional) Set up Pub/Sub for automated actions

**Status**: ⚠️ **Action Required** - Manual setup in GCP Console

---

## 🎯 Recommendation

**For now, do this:**

1. ✅ **Skip RTDB Presence** - Firestore presence is working fine
2. ⚠️ **Set up GCP Billing Alerts immediately** - This protects from unexpected charges

**Priority**: 
- **High**: Billing alerts (5 minutes to set up)
- **Low**: RTDB presence (only if Firestore presence has issues)

---

## 📝 Update PROBLEMS.md

After setting up billing alerts, update PROBLEMS.md:

```markdown
## ✅ সমাধান হয়েছে

### ~~Firebase/GCP Cloud Infrastructure~~ (Fixed: 2026-12-02)
- **RTDB Presence**: Skipped - Firestore presence works well
- **Billing Budget Alerts**: Set up in GCP Console with $20 monthly budget
```

---

**Generated**: 2026-12-02  
**Project**: AddaBuzz Live  
**Stack**: React 19 + Firebase + GCP
