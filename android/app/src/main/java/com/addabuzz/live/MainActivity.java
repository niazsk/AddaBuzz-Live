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
            "https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/main/public/addabuzz-live.apk";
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
        // The listener receives only the insets left AFTER the decor view has
        // applied its own fitsSystemWindows padding: on a normal window those
        // are zero (adds nothing, no double padding), while on Android 15+
        // edge-to-edge OR OEM translucent/overlapping status bars (MIUI etc.)
        // they are the real bar insets and the container clears them.
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                applyEdgeInsets(view, insets);
                return insets;
            }
        });
        root.requestApplyInsets();
        if (Build.VERSION.SDK_INT >= 35) {
            // Device fallback: a few OEM builds skip the first dispatch on
            // attach, so re-read the root insets once it is attached/laid out.
            root.post(new Runnable() {
                @Override
                public void run() {
                    WindowInsets current = root.getRootWindowInsets();
                    if (current != null) {
                        applyEdgeInsets(root, current);
                    }
                }
            });
        }
        // Geometry-based fallback for OEM builds (e.g. MIUI translucent status
        // bars on Android 10-14) that paint the system bars over the window
        // without delivering usable insets to the view listener. Runs once
        // after first layout; on normal windows the root already sits between
        // the bars, so it adds nothing.
        root.getViewTreeObserver().addOnGlobalLayoutListener(
                new ViewTreeObserver.OnGlobalLayoutListener() {
                    @Override
                    public void onGlobalLayout() {
                        if (root.getWidth() == 0 || root.getHeight() == 0) return;
                        root.getViewTreeObserver().removeOnGlobalLayoutListener(this);
                        ensureRootClearOfSystemBars(root);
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
     * Pad the container (not the WebView) by the insets actually delivered to
     * it, so page headers clear the status bar and fixed bottom bars clear the
     * navigation / gesture area on every device - Android 15+ edge-to-edge and
     * OEM translucent status bars alike.
     */
    private static void applyEdgeInsets(View view, WindowInsets insets) {
        if (insets == null) {
            return;
        }
        int left;
        int top;
        int right;
        int bottom;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets safe = insets.getInsets(
                    WindowInsets.Type.systemBars()
                            | WindowInsets.Type.displayCutout()
                            | WindowInsets.Type.ime());
            left = safe.left;
            top = safe.top;
            right = safe.right;
            bottom = safe.bottom;
        } else {
            // API 26-29: legacy system window insets (status bar, nav bar,
            // and any OEM translucent/overlay status bar).
            left = insets.getSystemWindowInsetLeft();
            top = insets.getSystemWindowInsetTop();
            right = insets.getSystemWindowInsetRight();
            bottom = insets.getSystemWindowInsetBottom();
        }
        // Device-specific fallback only for guaranteed edge-to-edge windows
        // (API 35+): an all-zero inset set means the OEM never dispatched real
        // insets. This activity is portrait-only and never enters immersive
        // mode, so the framework bar dimensions are safe minimum clearance.
        if (Build.VERSION.SDK_INT >= 35
                && left == 0 && top == 0 && right == 0 && bottom == 0) {
            top = frameworkDimen(view, "status_bar_height");
            bottom = frameworkDimen(view, "navigation_bar_height");
        }
        if (view.getPaddingLeft() != left || view.getPaddingTop() != top
                || view.getPaddingRight() != right || view.getPaddingBottom() != bottom) {
            view.setPadding(left, top, right, bottom);
        }
    }

    /**
     * Last-resort device fallback: compare the root's actual on-screen bounds
     * with the window's system-bar insets. If an OEM overlays the status bar /
     * navigation bar without dispatching insets to the listener, pad the
     * container by the shortfall. On normal windows the root already clears
     * the bars, so no padding is added (never double-pads).
     */
    private static void ensureRootClearOfSystemBars(View root) {
        WindowInsets insets = root.getRootWindowInsets();
        if (insets == null) {
            return;
        }
        int left;
        int top;
        int right;
        int bottom;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets bars = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            left = bars.left;
            top = bars.top;
            right = bars.right;
            bottom = bars.bottom;
        } else {
            left = insets.getSystemWindowInsetLeft();
            top = insets.getSystemWindowInsetTop();
            right = insets.getSystemWindowInsetRight();
            bottom = insets.getSystemWindowInsetBottom();
        }
        int[] pos = new int[2];
        root.getLocationOnScreen(pos);
        android.util.DisplayMetrics dm = root.getResources().getDisplayMetrics();
        // Last-resort OEM case: the status/navigation bars are painted over
        // the window but the platform reports zero insets. This activity is
        // portrait-only and never fullscreen/immersive, so a root sitting at
        // y=0 or reaching the physical bottom proves it is under the bars.
        if (top == 0 && pos[1] == 0) {
            top = frameworkDimen(root, "status_bar_height");
        }
        if (bottom == 0 && pos[1] + root.getHeight() >= dm.heightPixels) {
            bottom = frameworkDimen(root, "navigation_bar_height");
        }
        int needLeft = Math.max(0, left - pos[0]);
        int needTop = Math.max(0, top - pos[1]);
        int needBottom = Math.max(0, bottom - (dm.heightPixels - (pos[1] + root.getHeight())));
        int needRight = Math.max(0, right - (dm.widthPixels - (pos[0] + root.getWidth())));
        int padLeft = Math.max(root.getPaddingLeft(), needLeft);
        int padTop = Math.max(root.getPaddingTop(), needTop);
        int padBottom = Math.max(root.getPaddingBottom(), needBottom);
        int padRight = Math.max(root.getPaddingRight(), needRight);
        if (padLeft != root.getPaddingLeft() || padTop != root.getPaddingTop()
                || padBottom != root.getPaddingBottom() || padRight != root.getPaddingRight()) {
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
                                ".then(function(rs){rs.forEach(function(r){r.unregister();});});}",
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
    }

    private void startApkUpdate() {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(this, "Allow installs from AddaBuzz, then tap Update again", Toast.LENGTH_LONG).show();
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())));
            } catch (Exception ignored) {
            }
            return;
        }
        Toast.makeText(this, "Downloading update from GitHub...", Toast.LENGTH_SHORT).show();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    File dir = new File(getCacheDir(), "apk");
                    if (!dir.exists() && !dir.mkdirs()) {
                        throw new java.io.IOException("Cannot create cache dir");
                    }
                    File out = new File(dir, "addabuzz-live.apk");
                    HttpURLConnection conn = (HttpURLConnection) new URL(
                            APK_UPDATE_URL + "?t=" + System.currentTimeMillis()).openConnection();
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(120000);
                    conn.setInstanceFollowRedirects(true);
                    conn.connect();
                    int code = conn.getResponseCode();
                    if (code != HttpURLConnection.HTTP_OK) {
                        throw new java.io.IOException("HTTP " + code);
                    }
                    try (InputStream in = conn.getInputStream();
                         FileOutputStream fos = new FileOutputStream(out)) {
                        byte[] buf = new byte[64 * 1024];
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            fos.write(buf, 0, n);
                        }
                    } finally {
                        conn.disconnect();
                    }
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            launchInstaller(new File(new File(getCacheDir(), "apk"), "addabuzz-live.apk"));
                        }
                    });
                } catch (final Exception e) {
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            Toast.makeText(MainActivity.this,
                                    "Update download failed: " + e.getMessage(), Toast.LENGTH_LONG).show();
                        }
                    });
                }
            }
        }).start();
    }

    private void launchInstaller(File apk) {
        try {
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, "Could not open installer: " + e.getMessage(), Toast.LENGTH_LONG).show();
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
        super.onPause();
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
