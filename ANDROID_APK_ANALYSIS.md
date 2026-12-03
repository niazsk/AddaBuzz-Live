# Android APK — সমস্যা বিশ্লেষণ

## 🔍 Identified Issues:

### 1. ❌ Gradle Wrapper Missing
**Problem**: `android/gradlew` এবং `android/gradlew.bat` নেই
**Impact**: APK build করা যাচ্ছে না locally
**Fix Required**: Gradle wrapper initialize করতে হবে

### 2. ❌ No Build Scripts in package.json
**Problem**: `npm run android:build` বা similar script নেই
**Impact**: Easy APK building workflow নেই
**Fix Required**: Build scripts যোগ করতে হবে

### 3. ⚠️ APK Update URL Points to GitHub Raw
**Problem**: MainActivity.java line 35 → GitHub raw URL ব্যবহার করছে
**Current**: https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/main/public/addabuzz-live.apk
**Issue**: GitHub raw URLs slow এবং rate-limited
**Better**: Firebase Hosting বা CDN ব্যবহার করা উচিত

### 4. ⚠️ Missing FOREGROUND_SERVICE Permission (Android 14+)
**Problem**: Android 14 (API 34) এর জন্য foreground service permission দরকার
**Impact**: Background audio/video চলার সময় crash হতে পারে
**Fix Required**: AndroidManifest.xml-এ permission যোগ করতে হবে

### 5. ⚠️ POST_NOTIFICATIONS Permission Missing (Android 13+)
**Problem**: Android 13+ এ runtime notification permission দরকার
**Impact**: FCM push notifications কাজ নাও করতে পারে
**Fix Required**: Permission request logic যোগ করতে হবে

### 6. ⚠️ compileSdk 36 but targetSdk 34
**Problem**: compileSdk 36 (future version) কিন্তু targetSdk 34
**Impact**: Play Store warning দিতে পারে
**Fix**: targetSdk 34 → 35 update করা উচিত (if available)

### 7. ⚠️ APK Version Mismatch
**Current APK**: 21.5 MB, last modified Dec 2, 2026
**Code Version**: versionCode 5, versionName "1.0.4"
**Issue**: APK manually uploaded, automated build pipeline নেই

### 8. ⚠️ Service Worker Cache Clearing Aggressive
**Problem**: MainActivity.java line 102-105 → প্রতিবার service worker unregister করছে
**Impact**: PWA caching benefits হারিয়ে যাচ্ছে
**Better**: Version-based cache invalidation করা উচিত

### 9. ⚠️ Missing Automated APK Build Pipeline
**Problem**: No GitHub Actions workflow for APK builds
**Impact**: Manual APK building এবং upload করতে হয়
**Fix Required**: CI/CD pipeline তৈরি করতে হবে

### 10. ⚠️ No App Signing Configuration
**Problem**: build.gradle.kts-এ signing config নেই
**Impact**: Release APK sign করা যাচ্ছে না properly
**Fix Required**: Keystore setup এবং signing config যোগ করতে হবে

---

## 📊 Priority Classification:

**🔴 Critical (Breaks functionality)**:
- Gradle wrapper missing (can't build APK)
- No build scripts

**🟠 High (Should fix before production)**:
- POST_NOTIFICATIONS permission (Android 13+)
- FOREGROUND_SERVICE permission (Android 14+)
- App signing configuration

**🟡 Medium (Improve user experience)**:
- APK update URL (use Firebase Hosting)
- Automated build pipeline
- Service worker cache strategy

**🔵 Low (Nice to have)**:
- targetSdk update to 35
- compileSdk alignment

---

## ✅ Working Features:

1. ✅ WebView setup with asset loading
2. ✅ Camera/Microphone permissions
3. ✅ File chooser integration
4. ✅ APK self-update mechanism (UpdateBridge)
5. ✅ FileProvider for APK installation
6. ✅ Hardware acceleration enabled
7. ✅ RTL support

---

## 🎯 Recommended Fixes:

### Priority 1 (Critical):
1. Initialize Gradle wrapper
2. Add build scripts to package.json
3. Add app signing configuration

### Priority 2 (High):
4. Add POST_NOTIFICATIONS permission + runtime request
5. Add FOREGROUND_SERVICE permission
6. Move APK to Firebase Hosting

### Priority 3 (Medium):
7. Create GitHub Actions workflow for APK builds
8. Improve service worker cache strategy
9. Add automated versioning

### Priority 4 (Low):
10. Update targetSdk to 35 when stable
