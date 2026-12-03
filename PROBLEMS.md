# AddaBuzz Live — Problems Report

**Last Updated**: December 2, 2026  
**Repo**: `niazsk/AddaBuzz-Live`  
**Stack**: React 19 + Vite 8 + Express + Firebase + TypeScript 5.7

---

## ?? Project Status: WEB APP ALL CLEAR

| Priority | Count | Status |
|----------|-------|--------|
| ?? Critical | 2 | Android APK build issues |
| ?? High | 3 | Android permissions & signing |
| ?? Medium | 3 | Android build automation |
| ?? Low | 2 | Android optimization |

---

## ?? Critical Issues (Android APK)

### 1. ~~Gradle Wrapper Missing~~ (Fixed: Dec 2, 2026)
**Problem**: `android/gradlew` files were missing
**Solution**: Created all Gradle wrapper files (Gradle 8.11)
**Status**: ? Wrapper files created successfully

**?? Remaining**: Java 17 JDK required for APK builds
- Download: https://adoptium.net/temurin/releases/?version=17
- Guide: See `GRADLE_WRAPPER_SETUP.md`

**Files Created**:
- `android/gradle/wrapper/gradle-wrapper.jar`
- `android/gradle/wrapper/gradle-wrapper.properties`
- `android/gradlew` (Unix/Mac)
- `android/gradlew.bat` (Windows)

### 2. No Build Scripts in package.json
**Problem**: Android APK build ???? ???? ???? npm script ???  
**Impact**: Easy build workflow ???  
**Solution**: Build scripts ??? ???? ???  
**Files**: `package.json`

**Fix**:
```json
{
  "scripts": {
    "android:build": "npm run build && cd android && ./gradlew assembleRelease",
    "android:install": "cd android && ./gradlew installDebug"
  }
}
```

---

## ?? High Priority (Android)

### 3. POST_NOTIFICATIONS Permission Missing (Android 13+)
**Problem**: Android 13+ ? runtime notification permission request ???  
**Impact**: FCM push notifications ??? ??? ???? ????  
**Solution**: Permission ??? ???? ??? ??? runtime request ???? ???  
**Files**: `android/app/src/main/AndroidManifest.xml`, `MainActivity.java`

**Fix AndroidManifest.xml**:
```xml
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
```

**Fix MainActivity.java** (line 65 ?? ???):
```java
if (Build.VERSION.SDK_INT >= 33) {
    if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 8);
    }
}
```

### 4. FOREGROUND_SERVICE Permission Missing (Android 14+)
**Problem**: Android 14+ ? foreground service permission ?????  
**Impact**: Background audio/video crash ??? ????  
**Solution**: Permission ??? ???? ???  
**Files**: `android/app/src/main/AndroidManifest.xml`

**Fix**:
```xml
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
```

### 5. App Signing Configuration Missing
**Problem**: `build.gradle.kts`-? signing config ???  
**Impact**: Release APK properly sign ??? ?????? ??  
**Solution**: Keystore setup ??? signing config ??? ???? ???  
**Files**: `android/app/build.gradle.kts`

**Fix**: Keystore ???? ???? ??? signing config ??? ????

---

## ?? Medium Priority (Android)

### 6. APK Update URL Uses GitHub Raw
**Problem**: UpdateBridge GitHub raw URL ??????? ???? (slow, rate-limited)  
**Current**: `https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/main/public/addabuzz-live.apk`  
**Better**: Firebase Hosting URL ??????? ????  
**Solution**: APK Firebase Hosting-? host ????  
**Files**: `MainActivity.java` line 35

**Fix**:
```java
private static final String APK_UPDATE_URL = 
    "https://addabuzz-live-usa.web.app/addabuzz-live.apk";
```

### 7. No Automated APK Build Pipeline
**Problem**: Manual APK building ??? upload ???? ???  
**Impact**: Time-consuming, error-prone  
**Solution**: GitHub Actions workflow ???? ????  
**Files**: `.github/workflows/android-build.yml` (create new)

### 8. Service Worker Cache Strategy Too Aggressive
**Problem**: ???????? service worker unregister ???? (line 102-105)  
**Impact**: PWA caching benefits ??????? ??????  
**Solution**: Version-based cache invalidation ????  
**Files**: `MainActivity.java`

---

## ?? Low Priority (Android)

### 9. targetSdk 34 Should Be Updated
**Problem**: compileSdk 36 ?????? targetSdk 34  
**Solution**: targetSdk 35 update ???? (when stable)  
**Files**: `android/app/build.gradle.kts`

### 10. APK Version Management
**Current**: Manual versionCode/versionName update  
**Better**: Automated versioning from package.json  
**Files**: `android/app/build.gradle.kts`

---

## ? Resolved Issues (Web App)

### ~~FCM Mixed Import Warning~~ (Fixed: Dec 2, 2026)
**Problem**: `src/lib/fcm.ts` was both statically and dynamically imported  
**Solution**: Removed redundant dynamic import  
**Status**: ? Build warning eliminated

### ~~RTDB Presence Configuration~~ (Resolved: Dec 2, 2026)
**Problem**: Missing `databaseURL` in firebase config  
**Decision**: Not needed - Firestore presence works well  
**Status**: ? Using Firestore `startPresenceHeartbeat()` successfully

### ~~TypeScript 7 Compatibility~~ (Fixed: Earlier)
**Solution**: Downgraded to TypeScript ~5.7.3  
**Status**: ? All type checks pass

### ~~FCM 503 Error Handling~~ (Fixed: Earlier)
**Solution**: Added validation and 503 response  
**Status**: ? Proper error handling in place

### ~~WebRTC SFU Configuration~~ (Fixed: Earlier)
**Solution**: Dynamic ICE server fetch with Turnix API  
**Status**: ? `/api/rtc/ice-servers` endpoint working

### ~~npm Install Peer Dependency Conflicts~~ (Fixed: Earlier)
**Solution**: Set explicit override for esbuild@^0.28.0  
**Status**: ? `npm install --legacy-peer-deps` works

### ~~Host Handoff Logic~~ (Fixed: Earlier)
**Solution**: Added logic to promote first occupied guest  
**Status**: ? `endLiveRoomDoc()` handles host handoff

---

## ?? Current Metrics

**Web App Code Quality**:
- ? TypeScript: ~5.7.3 (no errors)
- ? Tests: 25/25 passing
- ? Build: No warnings
- ? Linting: Clean

**Web App Bundle**:
- Main JS: 2,467 kB (649 kB gzipped)
- CSS: 336 kB (38 kB gzipped)
- Status: Acceptable

**Android APK**:
- ?? Size: 21.5 MB
- ?? Version: 1.0.4 (versionCode 5)
- ?? Last Built: Manually (Dec 2, 2026)
- ? Build Pipeline: Not automated

**Infrastructure**:
- ? Firebase (web) deployed and working
- ? Git history clean
- ?? GCP Billing Alerts: Not set up yet (optional)

---

## ?? Optional Improvements (Web)

### 1. Bundle Size Optimization
**Current**: 2,467 kB (649 kB gzipped)  
**Potential**: Could reduce to ~1,800 kB with lazy loading  
**Effort**: ~8 hours  
**Priority**: Low (current size is acceptable)

### 2. GCP Billing Budget Alerts
**Purpose**: Protect from unexpected charges  
**Setup Time**: 5 minutes  
**Helper**: `npm run setup:gcp-billing`

---

## ?? Recommended Action Plan

### Phase 1: Fix Critical Android Issues (2-3 hours)
1. ? Initialize Gradle wrapper
2. ? Add build scripts to package.json
3. ? Test APK building locally

### Phase 2: Fix High Priority Android Issues (3-4 hours)
4. ? Add POST_NOTIFICATIONS permission + runtime request
5. ? Add FOREGROUND_SERVICE permission
6. ? Set up app signing with keystore
7. ? Build signed release APK

### Phase 3: Medium Priority Android Improvements (4-6 hours)
8. ? Move APK to Firebase Hosting
9. ? Create GitHub Actions workflow for automated builds
10. ? Improve service worker cache strategy

### Phase 4: Low Priority Optimizations (optional)
11. Update targetSdk to 35
12. Automated versioning
13. Web bundle optimization

---

## ?? Summary

**Web App Status**: ?? **PRODUCTION READY**  
- All critical/high/medium issues resolved
- 25/25 tests passing
- Clean build with no warnings

**Android APK Status**: ?? **NEEDS WORK**  
- 2 critical issues (build setup)
- 3 high priority issues (permissions & signing)
- 3 medium priority issues (automation)

**Detailed Analysis**: See `ANDROID_APK_ANALYSIS.md`

---

**Status**: ?? Web Ready | ?? Android Needs Fixes
