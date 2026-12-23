package online.cyandust.cas;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.AtomicFile;
import android.view.*;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import org.json.JSONObject;

/** The WebView has a single, APK-only origin. There is no network permission. */
public final class CalculatorActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String URL = "https://" + HOST + "/android/index.html";
    private static final int BACKGROUND = 0xffe2e7ef;
    private WebView web;
    private MathKeyboard keyboard;
    private Engine engine;
    private AtomicFile data;
    private boolean closed;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING |
                           WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN);
        w.setStatusBarColor(BACKGROUND);
        w.setNavigationBarColor(BACKGROUND);
        w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR |
            (Build.VERSION.SDK_INT >= 26 ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(BACKGROUND);
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                // Always reserve the system bars, never the IME height.
                android.graphics.Insets bars = insets.getInsetsIgnoringVisibility(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        web = new WebView(this) {
            @Override public InputConnection onCreateInputConnection(EditorInfo out) {
                // The math editor owns its caret. Only MathKeyboard can request an IME.
                return keyboard==null?null:keyboard.connection(out);
            }
            @Override public boolean onCheckIsTextEditor() { return keyboard!=null && keyboard.active(); }
            @Override public boolean onKeyDown(int code, KeyEvent event) {
                return (keyboard!=null && keyboard.onKeyDown(code,event)) || super.onKeyDown(code,event);
            }
        };
        web.setBackgroundColor(BACKGROUND);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setDomStorageEnabled(false);
        settings.setSupportZoom(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setTextZoom(100);
        web.setWebViewClient(new LocalAssets());
        data = new AtomicFile(new File(getNoBackupFilesDir(), "calculator-v1.json"));
        keyboard = new MathKeyboard(web,this::evaluate);
        engine = new Engine(this,(id,json) -> evaluate("window.arcResponse("+id+","+JSONObject.quote(json)+")"));
        web.addJavascriptInterface(new Device(), "ArcDevice");
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        web.requestFocus();
        web.loadUrl(URL);
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
    }

    private void evaluate(String js) {
        if (!closed && web!=null) web.evaluateJavascript(js, null);
    }
    private void goBack() {
        keyboard.dismiss();
        web.evaluateJavascript("typeof arcBack==='function' && arcBack()", result -> {
            if (!"true".equals(result)) finish();
        });
    }
    @Override public void onBackPressed() { goBack(); }
    @Override protected void onPause() {
        evaluate("window.arcFlush && window.arcFlush()");
        keyboard.dismiss();
        super.onPause();
    }
    @Override protected void onDestroy() {
        closed=true;
        engine.close();
        web.removeJavascriptInterface("ArcDevice");
        web.destroy();
        super.onDestroy();
    }

    private final class LocalAssets extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !URL.equals(request.getUrl().toString());
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u=request.getUrl();
            String path=u.getPath();
            if ("https".equals(u.getScheme()) && HOST.equals(u.getAuthority()) && path!=null &&
                path.matches("/(web|android)/[A-Za-z0-9_./-]+") && !path.contains("..")) {
                String type=path.endsWith(".js") ? "text/javascript" :
                    path.endsWith(".css") ? "text/css" : path.endsWith(".svg") ? "image/svg+xml" : "text/html";
                try {
                    return new WebResourceResponse(type, "UTF-8", 200, "OK",
                        Collections.singletonMap("Cache-Control","no-store"),getAssets().open(path.substring(1)));
                } catch (IOException ignored) {}
            }
            return new WebResourceResponse("text/plain","UTF-8",404,"Not found",null,null);
        }
    }

    private final class Device {
        @JavascriptInterface public String read() {
            synchronized (data) {
                try { return new String(data.readFully(),StandardCharsets.UTF_8); }
                catch (FileNotFoundException empty) { return "{}"; }
                catch (IOException e) { return "{\"readError\":true}"; }
            }
        }
        @JavascriptInterface public boolean save(String value) {
            if (value==null || value.length()>16*1024*1024) return false;
            synchronized (data) {
                FileOutputStream out=null;
                try {
                    out=data.startWrite();
                    out.write(value.getBytes(StandardCharsets.UTF_8));
                    data.finishWrite(out);
                    return true;
                } catch (IOException e) {
                    if(out!=null) data.failWrite(out);
                    return false;
                }
            }
        }
        @JavascriptInterface public void run(int id, String request) {
            runOnUiThread(() -> { if(!closed) engine.run(id,request); });
        }
        @JavascriptInterface public void cancel(int id) {
            runOnUiThread(() -> { if(!closed) engine.cancel(id); });
        }
        @JavascriptInterface public void ime(String action) {
            runOnUiThread(() -> {
                if(closed) return;
                switch(action) {
                    case "enable": keyboard.configure(true); break;
                    case "disable": keyboard.configure(false); break;
                    case "open": keyboard.open(); break;
                    case "hide": keyboard.dismiss(); break;
                }
            });
        }
    }
}
