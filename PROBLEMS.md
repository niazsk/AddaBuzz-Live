# AddaBuzz Live — Problems Report

**Last Updated**: December 2, 2026  
**Repo**: `niazsk/AddaBuzz-Live`  
**Stack**: React 19 + Vite 8 + Express + Firebase + TypeScript 5.7

---

## 🎉 Project Status

| Category | Status |
|----------|--------|
| 🌐 Web App | 🟢 PRODUCTION READY |
| 📱 Android APK | 🟡 NEEDS JAVA + FIXES |

| Priority | Count | Status |
|----------|-------|--------|
| 🔴 Critical | 1 | Android: Java required |
| 🟠 High | 3 | Android permissions & signing |
| 🟡 Medium | 3 | Android build automation |
| 🔵 Low | 2 | Android optimization |

---

## 🔴 Critical Issues (Android APK)

### 1. ~~Gradle Wrapper Missing~~ → Java 17 JDK Required
**Status**: ✅ **Gradle wrapper created successfully**

**What was fixed**:
- ✅ Created `android/gradle/wrapper/gradle-wrapper.jar` (49 KB)
- ✅ Created `android/gradle/wrapper/gradle-wrapper.properties` (Gradle 8.11)
- ✅ Created `android/gradlew` (Unix/Mac executable)
- ✅ Created `android/gradlew.bat` (Windows batch file)

**⚠️ Remaining issue**: **Java 17 JDK not installed**

**To complete the fix**:
1. Download Java 17: https://adoptium.net/temurin/releases/?version=17
2. Install Temurin JDK 17 (LTS)
3. Set JAVA_HOME environment variable
4. Test: `cd android && .\gradlew.bat --version`
5. Build APK: `.\gradlew.bat assembleDebug`

**Guide**: See `GRADLE_WRAPPER_SETUP.md` for detailed instructions

**Files**: `android/gradle/`, `android/gradlew*`

---

### 2. No Build Scripts in package.json
**Problem**: Android APK build করার জন্য কোনো npm script নেই  
**Impact**: Easy build workflow নেই  
**Solution**: Build scripts যোগ করতে হবে  
**Files**: `package.json`

**Fix**:
```json
{
  "scripts": {
    "android:build": "npm run build && cd android && gradlew.bat assembleRelease",
    "android:debug": "npm run build && cd android && gradlew.bat assembleDebug",
    "android:install": "cd android && gradlew.bat installDebug",
    "android:clean": "cd android && gradlew.bat clean"
  }
}
```

---

## 🟠 High Priority (Android)

### 3. POST_NOTIFICATIONS Permission Missing (Android 13+)
**Problem**: Android 13+ এ runtime notification permission request নেই  
**Impact**: FCM push notifications কাজ নাও করতে পারে  
**Solution**: Permission যোগ করতে হবে এবং runtime request করতে হবে  
**Files**: `android/app/src/main/AndroidManifest.xml`, `MainActivity.java`

**Fix AndroidManifest.xml**:
```xml
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
```

**Fix MainActivity.java** (line 65 এর পরে):
```java
if (Build.VERSION.SDK_INT >= 33) {
    if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 8);
    }
}
```

### 4. FOREGROUND_SERVICE Permission Missing (Android 14+)
**Problem**: Android 14+ এ foreground service permission দরকার  
**Impact**: Background audio/video crash হতে পারে  
**Solution**: Permission যোগ করতে হবে  
**Files**: `android/app/src/main/AndroidManifest.xml`

**Fix**:
```xml
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
```

### 5. App Signing Configuration Missing
**Problem**: `build.gradle.kts`-এ signing config নেই  
**Impact**: Release APK properly sign করা যাচ্ছে না  
**Solution**: Keystore setup এবং signing config যোগ করতে হবে  
**Files**: `android/app/build.gradle.kts`

**Fix**: Keystore তৈরি করুন এবং signing config যোগ করুন

---

## 🟡 Medium Priority (Android)

### 6. APK Update URL Uses GitHub Raw
**Problem**: UpdateBridge GitHub raw URL ব্যবহার করছে (slow, rate-limited)  
**Current**: `https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/main/public/addabuzz-live.apk`  
**Better**: Firebase Hosting URL ব্যবহার করুন  
**Solution**: APK Firebase Hosting-এ host করুন  
**Files**: `MainActivity.java` line 35

**Fix**:
```java
private static final String APK_UPDATE_URL = 
    "https://addabuzz-live-usa.web.app/addabuzz-live.apk";
```

### 7. No Automated APK Build Pipeline
**Problem**: Manual APK building এবং upload করতে হয়  
**Impact**: Time-consuming, error-prone  
**Solution**: GitHub Actions workflow তৈরি করুন  
**Files**: `.github/workflows/android-build.yml` (create new)

### 8. Service Worker Cache Strategy Too Aggressive
**Problem**: প্রতিবার service worker unregister করছে (line 102-105)  
**Impact**: PWA caching benefits হারিয়ে যাচ্ছে  
**Solution**: Version-based cache invalidation করুন  
**Files**: `MainActivity.java`

---

## 🔵 Low Priority (Android)

### 9. targetSdk 34 Should Be Updated
**Problem**: compileSdk 36 কিন্তু targetSdk 34  
**Solution**: targetSdk 35 update করুন (when stable)  
**Files**: `android/app/build.gradle.kts`

### 10. APK Version Management
**Current**: Manual versionCode/versionName update  
**Better**: Automated versioning from package.json  
**Files**: `android/app/build.gradle.kts`

---

## ✅ Resolved Issues (Web App)

### ~~FCM Mixed Import Warning~~ (Fixed: Dec 2, 2026)
**Problem**: `src/lib/fcm.ts` was both statically and dynamically imported  
**Solution**: Removed redundant dynamic import  
**Status**: ✅ Build warning eliminated

### ~~RTDB Presence Configuration~~ (Resolved: Dec 2, 2026)
**Problem**: Missing `databaseURL` in firebase config  
**Decision**: Not needed - Firestore presence works well  
**Status**: ✅ Using Firestore `startPresenceHeartbeat()` successfully

### ~~TypeScript 7 Compatibility~~ (Fixed: Earlier)
**Solution**: Downgraded to TypeScript ~5.7.3  
**Status**: ✅ All type checks pass

### ~~FCM 503 Error Handling~~ (Fixed: Earlier)
**Solution**: Added validation and 503 response  
**Status**: ✅ Proper error handling in place

### ~~WebRTC SFU Configuration~~ (Fixed: Earlier)
**Solution**: Dynamic ICE server fetch with Turnix API  
**Status**: ✅ `/api/rtc/ice-servers` endpoint working

### ~~npm Install Peer Dependency Conflicts~~ (Fixed: Earlier)
**Solution**: Set explicit override for esbuild@^0.28.0  
**Status**: ✅ `npm install --legacy-peer-deps` works

### ~~Host Handoff Logic~~ (Fixed: Earlier)
**Solution**: Added logic to promote first occupied guest  
**Status**: ✅ `endLiveRoomDoc()` handles host handoff

---

## 📊 Current Metrics

**Web App Code Quality**:
- ✅ TypeScript: ~5.7.3 (no errors)
- ✅ Tests: 25/25 passing
- ✅ Build: No warnings
- ✅ Linting: Clean

**Web App Bundle**:
- Main JS: 2,467 kB (649 kB gzipped)
- CSS: 336 kB (38 kB gzipped)
- Status: Acceptable

**Android APK**:
- ⚠️ Size: 21.5 MB
- ⚠️ Version: 1.0.4 (versionCode 5)
- ⚠️ Last Built: Manually (Dec 2, 2026)
- ✅ Gradle Wrapper: Created (Dec 2, 2026)
- ❌ Java 17: Not installed
- ❌ Build Pipeline: Not automated

**Infrastructure**:
- ✅ Firebase (web) deployed and working
- ✅ Git history clean
- ⚠️ GCP Billing Alerts: Not set up yet (optional)

---

## 🎯 Recommended Action Plan

### Phase 1: Install Java & Test Build (30 min)
1. ✅ Download Java 17 from https://adoptium.net/temurin/releases/?version=17
2. ✅ Install Temurin JDK 17
3. ✅ Set JAVA_HOME environment variable
4. ✅ Test: `cd android && .\gradlew.bat --version`
5. ✅ Build debug APK: `.\gradlew.bat assembleDebug`

### Phase 2: Add Build Scripts (15 min)
6. ✅ Add android:* scripts to package.json
7. ✅ Test: `npm run android:debug`

### Phase 3: Fix High Priority Android Issues (3-4 hours)
8. ✅ Add POST_NOTIFICATIONS permission + runtime request
9. ✅ Add FOREGROUND_SERVICE permission
10. ✅ Set up app signing with keystore
11. ✅ Build signed release APK

### Phase 4: Medium Priority Android Improvements (4-6 hours)
12. ✅ Move APK to Firebase Hosting
13. ✅ Create GitHub Actions workflow for automated builds
14. ✅ Improve service worker cache strategy

### Phase 5: Low Priority Optimizations (optional)
15. Update targetSdk to 35
16. Automated versioning
17. Web bundle optimization

---

## 🚀 Summary

**Web App Status**: 🟢 **PRODUCTION READY**  
- All critical/high/medium issues resolved
- 25/25 tests passing
- Clean build with no warnings

**Android APK Status**: 🟡 **JAVA REQUIRED + FIXES NEEDED**  
- ✅ Gradle wrapper created (Dec 2, 2026)
- ⚠️ Java 17 JDK required for builds
- 1 critical issue (Java installation)
- 3 high priority issues (permissions & signing)
- 3 medium priority issues (automation)

**Next Step**: Install Java 17 → See `GRADLE_WRAPPER_SETUP.md`

**Detailed Analysis**: See `ANDROID_APK_ANALYSIS.md`

---

**Status**: 🟢 Web Ready | 🟡 Android: Java + Fixes Needed
