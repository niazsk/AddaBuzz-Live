# AddaBuzz Live — Problems Report

**Last Updated**: December 2, 2026  
**Repo**: `niazsk/AddaBuzz-Live`  
**Stack**: React 19 + Vite 8 + Express + Firebase + TypeScript 5.7

---

## 🎉 Project Status

| Category | Status |
|----------|--------|
| 🌐 Web App | 🟢 PRODUCTION READY |
| 📱 Android APK | 🟡 JAVA + PERMISSIONS NEEDED |

| Priority | Count | Status |
|----------|-------|--------|
| 🔴 Critical | 1 | Java 17 JDK required |
| 🟠 High | 3 | Android permissions & signing |
| 🟡 Medium | 3 | Android build automation |
| 🔵 Low | 2 | Android optimization |

---

## 🔴 Critical Issues (Android APK)

### 1. Java 17 JDK Required for APK Builds
**Problem**: Java 17 JDK not installed on system  
**Impact**: Cannot build Android APK locally  
**Solution**: Install Java 17 JDK and set JAVA_HOME  

**How to Fix**:
1. Download Java 17: https://adoptium.net/temurin/releases/?version=17
2. Install Temurin JDK 17 (LTS)
3. Set JAVA_HOME environment variable:
   ```powershell
   [System.Environment]::SetEnvironmentVariable("JAVA_HOME", "C:\Program Files\Eclipse Adoptium\jdk-17.x.x-hotspot", "Machine")
   ```
4. Verify: `java -version`
5. Test Gradle: `cd android && .\gradlew.bat --version`
6. Build APK: `npm run android:debug`

**Guide**: See `GRADLE_WRAPPER_SETUP.md`

---

## 🟠 High Priority (Android)

### 2. POST_NOTIFICATIONS Permission Missing (Android 13+)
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

### 3. FOREGROUND_SERVICE Permission Missing (Android 14+)
**Problem**: Android 14+ এ foreground service permission দরকার  
**Impact**: Background audio/video crash হতে পারে  
**Solution**: Permission যোগ করতে হবে  
**Files**: `android/app/src/main/AndroidManifest.xml`

**Fix**:
```xml
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
```

### 4. App Signing Configuration Missing
**Problem**: `build.gradle.kts`-এ signing config নেই  
**Impact**: Release APK properly sign করা যাচ্ছে না  
**Solution**: Keystore setup এবং signing config যোগ করতে হবে  
**Files**: `android/app/build.gradle.kts`

**How to Fix**:
1. Generate keystore:
   ```bash
   keytool -genkey -v -keystore addabuzz-release.keystore -alias addabuzz -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Add to `android/app/build.gradle.kts`:
   ```kotlin
   android {
       signingConfigs {
           create("release") {
               storeFile = file("../addabuzz-release.keystore")
               storePassword = System.getenv("KEYSTORE_PASSWORD")
               keyAlias = "addabuzz"
               keyPassword = System.getenv("KEY_PASSWORD")
           }
       }
       buildTypes {
           release {
               signingConfig = signingConfigs.getByName("release")
               isMinifyEnabled = false
           }
       }
   }
   ```

---

## 🟡 Medium Priority (Android)

### 5. APK Update URL Uses GitHub Raw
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

### 6. No Automated APK Build Pipeline
**Problem**: Manual APK building এবং upload করতে হয়  
**Impact**: Time-consuming, error-prone  
**Solution**: GitHub Actions workflow তৈরি করুন  
**Files**: `.github/workflows/android-build.yml` (create new)

**Example Workflow**:
```yaml
name: Build Android APK
on:
  push:
    branches: [main]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-java@v3
        with:
          distribution: 'temurin'
          java-version: '17'
      - run: npm ci
      - run: npm run build
      - run: cd android && ./gradlew assembleRelease
      - uses: actions/upload-artifact@v3
        with:
          name: app-release
          path: android/app/build/outputs/apk/release/*.apk
```

### 7. Service Worker Cache Strategy Too Aggressive
**Problem**: প্রতিবার service worker unregister করছে (line 102-105)  
**Impact**: PWA caching benefits হারিয়ে যাচ্ছে  
**Solution**: Version-based cache invalidation করুন  
**Files**: `MainActivity.java`

**Better Approach**:
```java
view.evaluateJavascript(
    "if('serviceWorker' in navigator){" +
    "  navigator.serviceWorker.getRegistrations().then(function(rs){" +
    "    const APP_VERSION = '1.0.4';" +
    "    const cachedVersion = localStorage.getItem('appVersion');" +
    "    if(cachedVersion !== APP_VERSION){" +
    "      rs.forEach(function(r){r.unregister();});" +
    "      localStorage.setItem('appVersion', APP_VERSION);" +
    "    }" +
    "  });" +
    "}",
    null);
```

---

## 🔵 Low Priority (Android)

### 8. targetSdk 34 Should Be Updated
**Problem**: compileSdk 36 কিন্তু targetSdk 34  
**Solution**: targetSdk 35 update করুন (when stable)  
**Files**: `android/app/build.gradle.kts`

**Fix**:
```kotlin
android {
    compileSdk = 35
    defaultConfig {
        targetSdk = 35
    }
}
```

### 9. APK Version Management
**Current**: Manual versionCode/versionName update  
**Better**: Automated versioning from package.json  
**Files**: `android/app/build.gradle.kts`

**Example**:
```kotlin
val packageJson = file("../../package.json").readText()
val version = Regex("\"version\":\\s*\"([^\"]+)\"").find(packageJson)?.groupValues?.get(1) ?: "0.0.0"

android {
    defaultConfig {
        versionName = version
        versionCode = version.replace(".", "").toInt()
    }
}
```

---

## ✅ Resolved Issues

### Web App (All Resolved)
- ✅ FCM Mixed Import Warning (Fixed: Dec 2, 2026)
- ✅ RTDB Presence Configuration (Resolved: Dec 2, 2026)
- ✅ TypeScript 7 Compatibility (Fixed: Earlier)
- ✅ FCM 503 Error Handling (Fixed: Earlier)
- ✅ WebRTC SFU Configuration (Fixed: Earlier)
- ✅ npm Install Peer Dependencies (Fixed: Earlier)
- ✅ Host Handoff Logic (Fixed: Earlier)

### Android APK (Recently Fixed)
- ✅ **Gradle Wrapper Missing** (Fixed: Dec 2, 2026)
  - Created all wrapper files (Gradle 8.11)
  - Files: `android/gradle/wrapper/`, `gradlew`, `gradlew.bat`
  - Guide: `GRADLE_WRAPPER_SETUP.md`

- ✅ **No Build Scripts in package.json** (Fixed: Dec 2, 2026)
  - Added 5 npm scripts: `android:version`, `android:debug`, `android:build`, `android:install`, `android:clean`
  - Guide: `ANDROID_BUILD_SCRIPTS.md`

---

## 📊 Current Metrics

**Web App**:
- ✅ TypeScript: ~5.7.3 (no errors)
- ✅ Tests: 25/25 passing
- ✅ Build: No warnings
- ✅ Bundle: 2,467 kB (649 kB gzipped)
- ✅ Firebase: Deployed and working

**Android APK**:
- ✅ Gradle Wrapper: Created (Gradle 8.11)
- ✅ Build Scripts: Added (5 npm commands)
- ⚠️ Java 17: Not installed (required)
- ⚠️ Size: 21.5 MB
- ⚠️ Version: 1.0.4 (versionCode 5)
- ⚠️ Build Pipeline: Not automated

---

## 🎯 Recommended Action Plan

### Phase 1: Install Java & Test Build (30 min) - **DO THIS FIRST**
1. Download Java 17 from https://adoptium.net/temurin/releases/?version=17
2. Install Temurin JDK 17
3. Set JAVA_HOME environment variable
4. Test: `npm run android:version`
5. Build debug APK: `npm run android:debug`

### Phase 2: Fix High Priority Permissions (1-2 hours)
6. Add POST_NOTIFICATIONS permission + runtime request
7. Add FOREGROUND_SERVICE permissions
8. Set up app signing with keystore
9. Build signed release APK: `npm run android:build`

### Phase 3: Medium Priority Improvements (2-4 hours)
10. Move APK to Firebase Hosting
11. Create GitHub Actions workflow
12. Improve service worker cache strategy

### Phase 4: Low Priority Optimizations (optional)
13. Update targetSdk to 35
14. Automated versioning

---

## 🚀 Summary

**Web App**: 🟢 **PRODUCTION READY**  
- All issues resolved
- 25/25 tests passing
- Deployed on Firebase

**Android APK**: 🟡 **JAVA REQUIRED + 3 HIGH PRIORITY FIXES**  
- ✅ 2 critical issues resolved (Gradle wrapper, build scripts)
- ⚠️ 1 critical issue remaining (Java installation)
- ⚠️ 3 high priority issues (permissions & signing)
- ⚠️ 3 medium priority issues (automation)

**Next Step**: Install Java 17 JDK → `GRADLE_WRAPPER_SETUP.md`

---

**Documentation**:
- `ANDROID_APK_ANALYSIS.md` - Complete issue analysis
- `GRADLE_WRAPPER_SETUP.md` - Java installation guide
- `ANDROID_BUILD_SCRIPTS.md` - Build workflow guide

---

**Status**: 🟢 Web Ready | 🟡 Android: Java + 6 Fixes Needed
