package com.deshbook.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.graphics.Typeface;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.URLConnection;
import java.nio.charset.StandardCharsets;

/**
 * Hosts the COMPLETE bundled Deshbook production web app from assets/public/
 * (NOT a remote URL WebView wrapper — every HTML/CSS/JS/font/image is packaged
 * inside this APK and live-synced with Firebase RTDB).
 */
public class MainActivity extends AppCompatActivity {
    private static final String ASSET_ORIGIN = "https://appassets.androidplatform.net";
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingDeepPath = null;
    private final long splashStartMs = System.currentTimeMillis();
    private volatile boolean pageReady = false;
    private boolean splashHidden = false;
    private boolean webDark = false;
    // Last seen bottom system-bar inset (px). >= ~40dp means three-button
    // navigation (solid bar); below it gesture navigation (transparent).
    private int lastNavBottomPx = 0;
    private View splashOverlay;
    private final Handler splashHandler = new Handler(Looper.getMainLooper());
    private Runnable splashTick;
    private Runnable splashFallback;

    private final ActivityResultLauncher<Intent> filePickerLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (fileCallback == null) return;
                Uri[] results = null;
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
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
                fileCallback.onReceiveValue(results);
                fileCallback = null;
            });

    private final ActivityResultLauncher<String> notifPermLauncher =
            registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
                if (granted) SyncService.startIfLoggedIn(this);
            });

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Native splash dismisses immediately (transparent icon): the first
        // visible frame is the Merit TEXT logo + colorful dot loader overlay
        // below, held until the bundled app's first page finishes (8s cap).
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        splash.setKeepOnScreenCondition(() -> false);
        super.onCreate(savedInstanceState);

        webDark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
        setupEdgeToEdge();

        webView = new WebView(this);
        FrameLayout root = new FrameLayout(this);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        splashOverlay = buildSplashOverlay();
        root.addView(splashOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        applyWindowInsets(root);
        splashFallback = this::hideSplashOverlay;
        splashHandler.postDelayed(splashFallback, 8000);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        }

        // Serve bundled website assets locally via HTTPS origin (works Android 5–16)
        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        DeshbookBridge bridge = new DeshbookBridge();
        webView.addJavascriptInterface(bridge, "MeritNative");
        webView.addJavascriptInterface(bridge, "DeshbookNative");

        webView.setWebViewClient(new WebViewClient() {
            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("appassets.androidplatform.net".equals(uri.getHost())) {
                    return serveBundledAsset(uri.getPath());
                }
                return assetLoader.shouldInterceptRequest(uri);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                if (host == null || "appassets.androidplatform.net".equals(host)) {
                    return false;
                }
                if ("deshbook".equals(uri.getScheme())) {
                    navigateInternal(uri.getPath() != null ? uri.getPath() : "/");
                    return true;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {}
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                hideSplashOverlay();
                if (pendingDeepPath != null) {
                    String p = pendingDeepPath;
                    pendingDeepPath = null;
                    navigateInternal(p);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView wv, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    filePickerLauncher.launch(intent);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });

        // Handle back navigation inside the SPA before closing the app
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        handleIntent(getIntent());
        requestNotificationPermission();
        requestBatteryExemptionOnce();

        String startUrl = ASSET_ORIGIN + "/index.html";
        if (pendingDeepPath != null && !pendingDeepPath.isEmpty()) {
            startUrl = ASSET_ORIGIN + (pendingDeepPath.startsWith("/") ? pendingDeepPath : "/" + pendingDeepPath);
        }
        webView.loadUrl(startUrl);
    }

    private int dp(float value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void setupEdgeToEdge() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        applyBarAppearance();
    }

    private void applyBarAppearance() {
        try {
            androidx.core.view.WindowInsetsControllerCompat controller =
                    WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            // Splash surface is light (#F2F8F4): dark icons. Once the app loads,
            // the green Merit header owns the status bar: light icons.
            controller.setAppearanceLightStatusBars(splashOverlay == null || !splashHidden);
            controller.setAppearanceLightNavigationBars(!webDark);
            // Three-button navigation gets a solid bar behind the system
            // buttons; gesture navigation stays fully transparent edge-to-edge.
            boolean threeButton = lastNavBottomPx >= dp(40);
            getWindow().setNavigationBarColor(threeButton
                    ? Color.parseColor(webDark ? "#14181D" : "#FFFFFF")
                    : Color.TRANSPARENT);
        } catch (Exception ignored) {}
    }

    private void applyWindowInsets(View root) {
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.statusBars() | WindowInsetsCompat.Type.navigationBars());
            if (bars.bottom != lastNavBottomPx) {
                lastNavBottomPx = bars.bottom;
                applyBarAppearance();
            }
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });
    }

    private View buildSplashOverlay() {
        LinearLayout overlay = new LinearLayout(this);
        overlay.setOrientation(LinearLayout.VERTICAL);
        overlay.setGravity(Gravity.CENTER);
        // Background follows the system Light/Dark appearance from frame one.
        overlay.setBackgroundColor(Color.parseColor(webDark ? "#0D1411" : "#F2F8F4"));

        // Merit TEXT logo (never the PNG icon) centered on screen.
        TextView logo = new TextView(this);
        logo.setText("Merit.");
        logo.setContentDescription("Merit");
        logo.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD_ITALIC));
        logo.setTextSize(44f);
        logo.setLetterSpacing(0.02f);
        logo.setTextColor(Color.parseColor(webDark ? "#3ED598" : "#087C4C"));
        overlay.addView(logo, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        LinearLayout dots = new LinearLayout(this);
        dots.setOrientation(LinearLayout.HORIZONTAL);
        dots.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams dotsParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        dotsParams.topMargin = dp(28);
        int[] colors = {Color.parseColor("#087C4C"), Color.parseColor("#FFD500"),
                Color.parseColor("#009FE3"), Color.parseColor("#E6007E"), Color.parseColor("#087C4C")};
        View[] dotViews = new View[colors.length];
        for (int i = 0; i < colors.length; i++) {
            View dot = new View(this);
            GradientDrawable shape = new GradientDrawable();
            shape.setShape(GradientDrawable.OVAL);
            shape.setColor(colors[i]);
            dot.setBackground(shape);
            dot.setAlpha(0.3f);
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(10), dp(10));
            p.setMargins(dp(5), 0, dp(5), 0);
            dots.addView(dot, p);
            dotViews[i] = dot;
        }
        overlay.addView(dots, dotsParams);

        final int[] active = {0};
        splashTick = () -> {
            for (int i = 0; i < dotViews.length; i++) {
                boolean on = i == active[0] % dotViews.length || i == (active[0] + 1) % dotViews.length;
                dotViews[i].animate().alpha(on ? 1f : 0.3f).scaleX(on ? 1.25f : 1f).scaleY(on ? 1.25f : 1f).setDuration(160).start();
            }
            active[0]++;
            splashHandler.postDelayed(splashTick, 180);
        };
        splashHandler.post(splashTick);
        return overlay;
    }

    private void hideSplashOverlay() {
        if (splashHidden) return;
        splashHidden = true;
        pageReady = true;
        if (splashTick != null) splashHandler.removeCallbacks(splashTick);
        if (splashFallback != null) splashHandler.removeCallbacks(splashFallback);
        applyBarAppearance();
        final View overlay = splashOverlay;
        if (overlay != null && overlay.getParent() != null) {
            overlay.animate().alpha(0f).setDuration(250).withEndAction(() -> {
                ViewGroup parent = (ViewGroup) overlay.getParent();
                if (parent != null) parent.removeView(overlay);
            }).start();
        }
    }

    @Override
    protected void onDestroy() {
        splashHandler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    @Nullable
    private WebResourceResponse serveBundledAsset(@Nullable String rawPath) {
        String path = (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath)) ? "/index.html" : rawPath;
        if (path.startsWith("/")) path = path.substring(1);

        // Try exact file first, then trailing /index.html, then dynamic SPA shells
        String[] candidates = buildCandidates(path);
        for (String c : candidates) {
            try {
                InputStream is = getAssets().open("public/" + c);
                return new WebResourceResponse(guessMime(c), "UTF-8", is);
            } catch (Exception ignored) {}
        }

        // Last resort fallback to bundled home shell
        try {
            InputStream is = getAssets().open("public/index.html");
            return new WebResourceResponse("text/html", "UTF-8", is);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null,
                    new ByteArrayInputStream("Not found".getBytes(StandardCharsets.UTF_8)));
        }
    }

    private String[] buildCandidates(String path) {
        String clean = path.endsWith("/") ? path.substring(0, path.length() - 1) : path;
        if (clean.startsWith("post/")) {
            return new String[]{clean, clean + "/index.html", "post/index.html", "post/_/index.html"};
        }
        if (clean.startsWith("profile/")) {
            return new String[]{clean, clean + "/index.html", "profile-shell.html", "profile/_/index.html"};
        }
        if (clean.startsWith("messages/")) {
            return new String[]{clean, clean + "/index.html", "messages-shell.html", "messages/_/index.html"};
        }
        return new String[]{clean, clean + "/index.html", clean + ".html"};
    }

    private String guessMime(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".ttf")) return "font/ttf";
        if (p.endsWith(".ico")) return "image/x-icon";
        if (p.endsWith(".txt")) return "text/plain";
        String guessed = URLConnection.guessContentTypeFromName(p);
        return guessed != null ? guessed : "application/octet-stream";
    }

    private void handleIntent(@Nullable Intent intent) {
        if (intent == null) return;
        String deep = intent.getStringExtra("deep_path");
        if (deep != null && !deep.isEmpty()) {
            pendingDeepPath = deep;
            if (webView != null && webView.getProgress() == 100) {
                navigateInternal(deep);
                pendingDeepPath = null;
            }
        }
    }

    private void navigateInternal(String path) {
        String safe = path.replace("'", "");
        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.__deshbookNavigate && window.__deshbookNavigate('" + safe + "');",
                        null
                );
            }
        });
    }

    @Override
    protected void onNewIntent(@NonNull Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS);
            } else {
                SyncService.startIfLoggedIn(this);
            }
        } else {
            SyncService.startIfLoggedIn(this);
        }
    }

    private void requestBatteryExemptionOnce() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        SharedPreferences sp = getSharedPreferences(SyncService.PREFS, MODE_PRIVATE);
        if (sp.getBoolean("asked_battery_opt", false)) return;
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
            sp.edit().putBoolean("asked_battery_opt", true).apply();
            try {
                Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                i.setData(Uri.parse("package:" + getPackageName()));
                startActivity(i);
            } catch (Exception ignored) {}
        }
    }

    private class DeshbookBridge {
        @JavascriptInterface
        public boolean isNative() {
            return true;
        }

        @JavascriptInterface
        public String getAppVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception ignored) {
                return "unknown";
            }
        }

        @JavascriptInterface
        public String getAppInfo() {
            try {
                JSONObject o = new JSONObject();
                o.put("native", true);
                o.put("platform", "android");
                android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                o.put("versionName", pi.versionName);
                o.put("versionCode", pi.versionCode);
                return o.toString();
            } catch (Exception e) {
                return "{\"native\":true,\"platform\":\"android\"}";
            }
        }

        @JavascriptInterface
        public String getConnectivity() {
            boolean online = false;
            try {
                android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
                online = cm != null && cm.getActiveNetwork() != null;
            } catch (Exception ignored) {}
            JSONObject o = new JSONObject();
            try { o.put("online", online); } catch (Exception ignored) {}
            return o.toString();
        }

        @JavascriptInterface
        public void syncSession(String json) {
            try {
                JSONObject o = new JSONObject(json);
                SharedPreferences sp = getSharedPreferences(SyncService.PREFS, MODE_PRIVATE);
                SharedPreferences.Editor ed = sp.edit();
                ed.putString("userId", o.optString("id", ""));
                ed.putString("username", o.optString("username", ""));
                ed.putString("name", o.optString("name", ""));
                ed.putString("dbUrl", "https://merit.asf.run");

                JSONObject np = o.optJSONObject("notifPrefs");
                if (np != null) {
                    ed.putBoolean("pref_reactions", np.optBoolean("reactions", true));
                    ed.putBoolean("pref_comments", np.optBoolean("comments", true));
                    ed.putBoolean("pref_shares", np.optBoolean("shares", true));
                    ed.putBoolean("pref_posts", np.optBoolean("posts", true));
                    ed.putBoolean("pref_messages", np.optBoolean("messages", true));
                }
                ed.apply();
                SyncService.startIfLoggedIn(MainActivity.this);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void clearSession() {
            getSharedPreferences(SyncService.PREFS, MODE_PRIVATE)
                    .edit()
                    .remove("userId")
                    .remove("username")
                    .remove("name")
                    .putBoolean("sync_initialized", false)
                    .apply();
            SyncService.stopServiceSafe(MainActivity.this);
        }

        @JavascriptInterface
        public void setTheme(String mode) {
            webDark = "dark".equals(mode);
            runOnUiThread(() -> {
                getWindow().setStatusBarColor(Color.TRANSPARENT);
                getWindow().setNavigationBarColor(Color.TRANSPARENT);
                applyBarAppearance();
            });
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(MainActivity.this::requestNotificationPermission);
        }
    }
}
