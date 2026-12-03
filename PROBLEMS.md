# AddaBuzz Live — Problems Report

**Last Updated**: December 2, 2026  
**Repo**: `niazsk/AddaBuzz-Live`  
**Stack**: React 19 + Vite 8 + Express + Firebase + TypeScript 5.7

---

## 🎉 Project Status

| Category | Status |
|----------|--------|
| 🌐 Web App | 🟢 ALL CLEAR |
| 📱 Android APK | 🟡 9 ISSUES REMAINING |

| Priority | Count |
|----------|-------|
| 🔴 Critical | 1 |
| 🟠 High | 3 |
| 🟡 Medium | 3 |
| 🔵 Low | 2 |

---

## 🔴 Critical Issues

### 1. Java 17 JDK Required for APK Builds
**Problem**: Java 17 JDK not installed on system  
**Impact**: Cannot build Android APK locally  

**How to Fix**:
1. Download: https://adoptium.net/temurin/releases/?version=17
2. Install Temurin JDK 17 (LTS)
3. Set JAVA_HOME environment variable
4. Test: `npm run android:version`
5. Build: `npm run android:debug`

**Guide**: `GRADLE_WRAPPER_SETUP.md`

---

## 🟠 High Priority

### 2. POST_NOTIFICATIONS Permission Missing (Android 13+)
**Problem**: Android 13+ এ runtime notification permission request নেই  
**Impact**: FCM push notifications কাজ নাও করতে পারে  

**Fix AndroidManifest.xml**:
```xml
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
```

**Fix MainActivity.java** (after line 65):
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

**Fix AndroidManifest.xml**:
```xml
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
```

### 4. App Signing Configuration Missing
**Problem**: Release APK sign করার configuration নেই  
**Impact**: Production APK তৈরি করা যাচ্ছে না  

**Fix**:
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
           }
       }
   }
   ```

---

## 🟡 Medium Priority

### 5. APK Update URL Uses GitHub Raw
**Problem**: Slow এবং rate-limited GitHub raw URL  
**Current**: `https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/main/public/addabuzz-live.apk`  
**Better**: Firebase Hosting  

**Fix MainActivity.java** (line 35):
```java
private static final String APK_UPDATE_URL = 
    "https://addabuzz-live-usa.web.app/addabuzz-live.apk";
```

### 6. No Automated APK Build Pipeline
**Problem**: Manual APK building time-consuming  
**Solution**: GitHub Actions workflow  

**Create** `.github/workflows/android-build.yml`:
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
**Problem**: প্রতিবার service worker unregister করছে  
**Impact**: PWA caching benefits হারিয়ে যাচ্ছে  

**Fix MainActivity.java** (line 102-105):
```java
view.evaluateJavascript(
    "if('serviceWorker' in navigator){" +
    "  const APP_VERSION = '1.0.4';" +
    "  const cached = localStorage.getItem('appVersion');" +
    "  if(cached !== APP_VERSION){" +
    "    navigator.serviceWorker.getRegistrations().then(rs => " +
    "      rs.forEach(r => r.unregister()));" +
    "    localStorage.setItem('appVersion', APP_VERSION);" +
    "  }" +
    "}",
    null);
```

---

## 🔵 Low Priority

### 8. targetSdk Should Be 35
**Problem**: compileSdk 36 কিন্তু targetSdk 34  

**Fix** `android/app/build.gradle.kts`:
```kotlin
android {
    compileSdk = 35
    defaultConfig {
        targetSdk = 35
    }
}
```

### 9. Manual APK Version Management
**Problem**: versionCode/versionName manually update করতে হয়  

**Fix** `android/app/build.gradle.kts`:
```kotlin
val packageJson = file("../../package.json").readText()
val version = Regex("\"version\":\\s*\"([^\"]+)\"")
    .find(packageJson)?.groupValues?.get(1) ?: "0.0.0"

android {
    defaultConfig {
        versionName = version
        versionCode = version.replace(".", "").toInt()
    }
}
```

---

## 📊 Summary

**Total Issues**: 9  
**By Priority**: 1 Critical + 3 High + 3 Medium + 2 Low

**Next Steps**:
1. Install Java 17 JDK (Critical)
2. Add Android permissions (High)
3. Set up app signing (High)
4. Build release APK

**Documentation**:
- `GRADLE_WRAPPER_SETUP.md` - Java installation
- `ANDROID_BUILD_SCRIPTS.md` - Build commands
- `ANDROID_APK_ANALYSIS.md` - Detailed analysis

---

**Status**: 🟢 Web Ready | 🟡 Android: 9 Issues to Fix
