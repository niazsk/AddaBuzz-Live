package com.addabuzz.live;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends android.app.Activity {

    private static final String APP_URL = "https://appassets.androidplatform.net/index.html";
    private static final String THEME_BG = "#08090E";
    private static final String APK_UPDATE_URL =
            "https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/main/public/addabuzz-live.apk?v=1.2.21-main";
    // Secondary host: github.com/.../raw redirects to the same file. Used when
    // raw.githubusercontent.com is unreachable on the device network.
    private static final String APK_UPDATE_URL_FALLBACK =
            "https://github.com/niazsk/AddaBuzz-Live/raw/refs/heads/main/public/addabuzz-live.apk?v=1.2.21-main";
    private static final int REQUEST_FILE_CHOOSER = 43;

    private WebView web;
    private ValueCallback<Uri[]> pendingFileChooser;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.parseColor(THEME_BG)));
        getWindow().setStatusBarColor(Color.parseColor(THEME_BG));
        getWindow().setNavigationBarColor(Color.parseColor(THEME_BG));

        // Remote debugging is a developer-only tool: never expose the WebView
        // in release builds.
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        if (Build.VERSION.SDK_INT >= 23) {
            boolean missing = false;
            for (String p : new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO}) {
                if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) {
                    missing = true;
                }
            }
            if (missing) {
                requestPermissions(new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO}, 7);
            }
        }

        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setUserAgentString(settings.getUserAgentString() + " AddaBuzzApp/1.0.0");

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        setWebViewClients(loader);
        web.addJavascriptInterface(new UpdateBridge(), "AddaBuzzApp");

        final FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor(THEME_BG));
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        // Inset a FrameLayout AROUND the WebView - never the WebView itself:
        // WebView padding shifts Chromium's paint but not its layout or touch
        // hit-testing, and recent WebView builds ignore it for painting.
        // applySafePadding() pads by the SHORTFALL between the window's bar
        // insets and the root's actual on-screen position, so a window that
        // the DecorView already inset gets 0 (no double padding) while
        // Android 15+ edge-to-edge and OEM translucent bars get exactly what
        // they need.
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                applySafePadding(view, insets);
                return insets;
            }
        });
        root.requestApplyInsets();
        // Insets may arrive before the first layout (root size 0) or not be
        // dispatched at all on some OEM builds, so re-evaluate once laid out
        // using the window's root insets.
        root.getViewTreeObserver().addOnGlobalLayoutListener(
                new ViewTreeObserver.OnGlobalLayoutListener() {
                    @Override
                    public void onGlobalLayout() {
                        if (root.getWidth() == 0 || root.getHeight() == 0) return;
                        root.getViewTreeObserver().removeOnGlobalLayoutListener(this);
                        applySafePadding(root, root.getRootWindowInsets());
                        if (Build.VERSION.SDK_INT >= 35) {
                            // Some OEMs skip the first dispatch on attach.
                            root.post(new Runnable() {
                                @Override
                                public void run() {
                                    applySafePadding(root, root.getRootWindowInsets());
                                }
                            });
                        }
                    }
                });

        // 3. Force a fresh page every cold start: drop WebView + service-worker
        // caches so an updated bundled build is not shadowed by an old cached copy.
        web.clearCache(true);
        web.clearHistory();
        if (savedInstanceState == null) {
            web.loadUrl(APP_URL);
        } else {
            web.restoreState(savedInstanceState);
            web.loadUrl(APP_URL);
        }
    }

    /**
     * Pad the container by the actual system bar clearance needed.
     *
     * MIUI and some other OEMs inflate WindowInsets beyond the physical
     * bar height (e.g., reporting 78dp for a 48dp nav bar). We use the
     * insets directly when they are non-zero (they match reality on most
     * devices), and only use framework dimensions when MIUI skips
     * dispatch entirely (reports zero for a visible bar).
     */
    private static void applySafePadding(View root, WindowInsets insets) {
        if (root.getWidth() == 0 || root.getHeight() == 0) {
            return; // Defer until first layout gives real bounds.
        }
        int[] pos = new int[2];
        root.getLocationOnScreen(pos);
        android.util.DisplayMetrics realDm = new android.util.DisplayMetrics();
        android.view.WindowManager wm = (android.view.WindowManager) root.getContext().getSystemService(android.content.Context.WINDOW_SERVICE);
        if (wm != null && wm.getDefaultDisplay() != null) {
            wm.getDefaultDisplay().getRealMetrics(realDm);
        } else {
            realDm = root.getResources().getDisplayMetrics();
        }
        int screenBottomGap = realDm.heightPixels - (pos[1] + root.getHeight());
        int screenRightGap = realDm.widthPixels - (pos[0] + root.getWidth());

        insets = insets != null ? insets : root.getRootWindowInsets();
        int left = 0, top = 0, right = 0, bottom = 0;

        if (Build.VERSION.SDK_INT >= 30) {
            Insets saf = insets != null ? insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()) : Insets.of(0, 0, 0, 0);
            left = saf.left;
            top = saf.top;
            right = saf.right;
            bottom = saf.bottom;
        } else {
            if (insets != null) {
                left = insets.getSystemWindowInsetLeft();
                top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight();
                bottom = insets.getSystemWindowInsetBottom();
            }
        }

        // MIUI fallback & clamp: when the system bar is visible but insets are zero,
        // use the framework-dimensions for the expected clearance; when MIUI inflates
        // bottom inset beyond navigation_bar_height, clamp it to prevent a tall black band.
        int navDimen = frameworkDimen(root, "navigation_bar_height");
        if (Build.VERSION.SDK_INT >= 30 && insets != null) {
            if (top == 0 && pos[1] == 0) {
                top = frameworkDimen(root, "status_bar_height");
            }
            if (bottom == 0 && screenBottomGap <= 0) {
                bottom = navDimen;
            }
        }
        if (navDimen > 0 && bottom > navDimen) {
            bottom = navDimen;
        }

        // Shortfall calculation: padding = insets - clearance already given
        int padLeft = Math.max(0, left - pos[0]);
        int padTop = Math.max(0, top - pos[1]);
        int padBottom = Math.max(0, bottom - screenBottomGap);
        int padRight = Math.max(0, right - screenRightGap);

        if (root.getPaddingLeft() != padLeft || root.getPaddingTop() != padTop
                || root.getPaddingBottom() != padBottom || root.getPaddingRight() != padRight) {
            root.setPadding(padLeft, padTop, padRight, padBottom);
        }
    }

    private static int frameworkDimen(View view, String name) {
        int id = view.getResources().getIdentifier(name, "dimen", "android");
        return id > 0 ? view.getResources().getDimensionPixelSize(id) : 0;
    }

    private void setWebViewClients(final WebViewAssetLoader loader) {
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // Poppo-style app bundle ships its own assets; drop any stale
                // PWA service worker so cached old builds are not served.
                view.evaluateJavascript(
                        "if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations()" +
                                ".then(function(rs){rs.forEach(function(r){r.unregister();});});}" +
                        ";if(window.AddaBuzzApp&&window.AddaBuzzApp.setLightSystemBars)" +
                        "{window.AddaBuzzApp.setLightSystemBars(document.documentElement.classList.contains('light'));}",
                        null);
                view.clearCache(true);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                request.grant(request.getResources());
            }

            @Override
            public boolean onJsAlert(WebView view, String url, final String message,
                                     final android.webkit.JsResult result) {
                // WebView silently drops alert() by default; show it so the
                // in-app Update instructions are actually visible (MIUI etc.).
                new android.app.AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("OK", new android.content.DialogInterface.OnClickListener() {
                            @Override
                            public void onClick(android.content.DialogInterface dialog, int which) {
                                result.confirm();
                            }
                        })
                        .setCancelable(true)
                        .show();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback,
                                             FileChooserParams fileChooserParams) {
                if (pendingFileChooser != null) {
                    pendingFileChooser.onReceiveValue(null);
                }
                pendingFileChooser = filePathCallback;

                Intent intent;
                try {
                    intent = fileChooserParams.createIntent();
                } catch (Exception e) {
                    intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                }
                try {
                    startActivityForResult(intent, REQUEST_FILE_CHOOSER);
                    return true;
                } catch (ActivityNotFoundException e) {
                    pendingFileChooser = null;
                    return false;
                }
            }
        });
    }

    public class UpdateBridge {
        @android.webkit.JavascriptInterface
        public void installUpdate() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    startApkUpdate();
                }
            });
        }

        /**
         * Keep-screen-on while a live room is open. The web layer calls this
         * on room enter/exit; the flag is also cleared on pause/destroy so
         * normal screen sleep always comes back.
         */
        @android.webkit.JavascriptInterface
        public void setKeepScreenOn(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (on) {
                        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    } else {
                        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    }
                }
            });
        }

        /**
         * Sync system bar colour + light/dark icon appearance with the web
         * theme. Inset / safe-area padding is owned solely by applySafePadding().
         */
        @android.webkit.JavascriptInterface
        public void setLightSystemBars(final boolean light) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Window window = getWindow();
                    if (window == null) return;
                    window.setStatusBarColor(Color.parseColor(light ? "#F6F7FB" : "#0B0F17"));
                    window.setNavigationBarColor(Color.parseColor(light ? "#F6F7FB" : "#0B0F17"));
                    if (Build.VERSION.SDK_INT >= 30) {
                        android.view.WindowInsetsController controller = window.getInsetsController();
                        if (controller != null) {
                            int appearance =
                                    android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                    | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                            controller.setSystemBarsAppearance(light ? appearance : 0, appearance);
                        }
                    } else {
                        View decor = window.getDecorView();
                        int lightFlags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                        if (Build.VERSION.SDK_INT >= 26) {
                            lightFlags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                        }
                        int flags = decor.getSystemUiVisibility();
                        decor.setSystemUiVisibility(light ? (flags | lightFlags) : (flags & ~lightFlags));
                    }
                }
            });
        }
    }

    private void startApkUpdate() {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(this,
                    "Allow \"Install unknown apps\" for AddaBuzz, then tap Update again",
                    Toast.LENGTH_LONG).show();
            openUnknownSourcesSettings();
            return;
        }
        Toast.makeText(this, "Downloading update from GitHub...", Toast.LENGTH_SHORT).show();
        new Thread(new Runnable() {
            @Override
            public void run() {
                File out = new File(new File(getCacheDir(), "apk"), "addabuzz-live.apk");
                Exception lastError = null;
                // Try the raw CDN first, then the github.com redirect host.
                for (String base : new String[]{APK_UPDATE_URL, APK_UPDATE_URL_FALLBACK}) {
                    try {
                        downloadApk(base, out);
                        final File downloaded = out;
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                if (isDowngradeOrSameVersion(downloaded)) {
                                    Toast.makeText(MainActivity.this,
                                            "You are already on the latest version",
                                            Toast.LENGTH_LONG).show();
                                    return;
                                }
                                launchInstaller(downloaded);
                            }
                        });
                        return;
                    } catch (Exception e) {
                        lastError = e;
                    }
                }
                final Exception error = lastError;
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        Toast.makeText(MainActivity.this,
                                "Download failed (" + error.getMessage() + "). Opening download page...",
                                Toast.LENGTH_LONG).show();
                        // Last resort: let the system browser download the APK
                        // so MIUI's own download/install flow takes over.
                        openDownloadInBrowser();
                    }
                });
            }
        }).start();
    }

    /**
     * Download to a temp file and rename only on success, so a failed or
     * truncated download is never mistaken for a complete APK.
     */
    private void downloadApk(String baseUrl, File out) throws Exception {
        File dir = out.getParentFile();
        if (!dir.exists() && !dir.mkdirs()) {
            throw new java.io.IOException("Cannot create cache dir");
        }
        File tmp = new File(dir, "addabuzz-live.apk.tmp");
        HttpURLConnection conn = (HttpURLConnection) new URL(
                baseUrl + (baseUrl.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis())
                .openConnection();
        conn.setConnectTimeout(20000);
        conn.setReadTimeout(120000);
        conn.setInstanceFollowRedirects(true);
        conn.connect();
        int code = conn.getResponseCode();
        if (code != HttpURLConnection.HTTP_OK) {
            conn.disconnect();
            throw new java.io.IOException("HTTP " + code);
        }
        try (InputStream in = conn.getInputStream();
             FileOutputStream fos = new FileOutputStream(tmp)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                fos.write(buf, 0, n);
            }
        } finally {
            conn.disconnect();
        }
        if (tmp.length() < 1024 * 1024) { // a real APK is ~20 MB
            tmp.delete();
            throw new java.io.IOException("Truncated download");
        }
        if (out.exists() && !out.delete()) {
            throw new java.io.IOException("Cannot replace old APK");
        }
        if (!tmp.renameTo(out)) {
            tmp.delete();
            throw new java.io.IOException("Cannot save APK");
        }
    }

    /**
     * Validate the downloaded file and detect "already latest" so the installer
     * is not opened pointlessly (MIUI silently refuses same-version installs).
     */
    private boolean isDowngradeOrSameVersion(File apk) {
        try {
            android.content.pm.PackageInfo info =
                    getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(), 0);
            if (info == null || !getPackageName().equals(info.packageName)) {
                Toast.makeText(this, "Downloaded file is not a valid AddaBuzz APK",
                        Toast.LENGTH_LONG).show();
                return true;
            }
            android.content.pm.PackageInfo installed =
                    getPackageManager().getPackageInfo(getPackageName(), 0);
            return info.versionCode <= installed.versionCode;
        } catch (Exception e) {
            return false; // let the installer try anyway
        }
    }

    /**
     * Open the "install unknown apps" settings screen. MIUI and some other OEM
     * builds do not resolve the package-specific URI, so fall back to the
     * generic screen and finally to the main Security settings.
     */
    private void openUnknownSourcesSettings() {
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())));
                return;
            } catch (Exception ignored) {
            }
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES));
                return;
            } catch (Exception ignored) {
            }
        }
        try {
            startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS));
        } catch (Exception ignored) {
            Toast.makeText(this,
                    "Open Settings > App settings > Install unknown apps > AddaBuzz",
                    Toast.LENGTH_LONG).show();
        }
    }

    private void openDownloadInBrowser() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APK_UPDATE_URL))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) {
            Toast.makeText(this, "Open this link in a browser to download: " + APK_UPDATE_URL,
                    Toast.LENGTH_LONG).show();
        }
    }

    private void launchInstaller(File apk) {
        try {
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, "Could not open installer, opening download page...",
                    Toast.LENGTH_LONG).show();
            openDownloadInBrowser();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQUEST_FILE_CHOOSER) {
            if (pendingFileChooser != null) {
                Uri[] results = null;
                if (resultCode == RESULT_OK && data != null) {
                    if (data.getClipData() != null) {
                        int count = data.getClipData().getItemCount();
                        results = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            results[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    } else if (data.getData() != null) {
                        results = new Uri[]{data.getData()};
                    }
                }
                pendingFileChooser.onReceiveValue(results);
                pendingFileChooser = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (web != null) {
            web.saveState(outState);
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        // The web hook re-acquires on resume; never keep the screen awake
        // while the app is in the background.
        if (getWindow() != null) {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
        // Notify the WebView so Agora client.leave() runs immediately on
        // Android background/pause instead of leaking an RTC session.
        dispatchAppLifecycleEvent("addabuzz:app-pause");
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        dispatchAppLifecycleEvent("addabuzz:app-resume");
    }

    private void dispatchAppLifecycleEvent(final String eventName) {
        if (web == null) return;
        web.evaluateJavascript("window.dispatchEvent(new Event('" + eventName + "'))", null);
    }

    @Override
    protected void onDestroy() {
        if (getWindow() != null) {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
        if (pendingFileChooser != null) {
            pendingFileChooser.onReceiveValue(null);
            pendingFileChooser = null;
        }
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
