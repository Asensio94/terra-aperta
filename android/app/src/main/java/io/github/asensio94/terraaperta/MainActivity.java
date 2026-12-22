package io.github.asensio94.terraaperta;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Terra Aperta for Android: the web portal, carried inside the app.
 *
 * The pages, scripts and data of docs/ are in assets/www and are served to the WebView under one fixed https origin,
 * so the app opens with no coverage from the first start and its storage (IndexedDB, localStorage, Cache) belongs to
 * that origin and survives updates. Only requests to other hosts touch the network: the optional private sync and,
 * with coverage, the look for a newer edition of the portal (Editions, android-edicion.js), which replaces the one in
 * use only when it has been downloaded whole and verified.
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String START = "https://" + HOST + "/index.html";
    static final int PICK_FILE = 1, ASK_LOCATION = 2;

    private WebView web;
    private Editions editions;
    private ValueCallback<Uri[]> fileCallback;
    private String geoOrigin;
    private GeolocationPermissions.Callback geoCallback;

    private static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html"); MIME.put("js", "application/javascript"); MIME.put("mjs", "application/javascript");
        MIME.put("css", "text/css"); MIME.put("json", "application/json"); MIME.put("geojson", "application/geo+json");
        MIME.put("webmanifest", "application/manifest+json"); MIME.put("svg", "image/svg+xml"); MIME.put("png", "image/png");
        MIME.put("jpg", "image/jpeg"); MIME.put("jpeg", "image/jpeg"); MIME.put("webp", "image/webp"); MIME.put("ico", "image/x-icon");
        MIME.put("txt", "text/plain"); MIME.put("csv", "text/csv"); MIME.put("xml", "application/xml"); MIME.put("pdf", "application/pdf");
        MIME.put("woff2", "font/woff2");
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        editions = new Editions(this);
        editions.start();
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setGeolocationEnabled(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Saver(), "TerraApertaAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                return HOST.equals(u.getHost()) ? serve(u.getPath()) : null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }   // other sites: the browser
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                view.evaluateJavascript(DOWNLOAD_BRIDGE, null);
                view.evaluateJavascript(EDITION_SCRIPT, null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), PICK_FILE);
                } catch (Exception e) {
                    fileCallback = null;
                    callback.onReceiveValue(null);
                }
                return true;
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                // Reached only when a page calls the position API, which the portal does after an explicit action.
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false);
                    return;
                }
                geoOrigin = origin;
                geoCallback = callback;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, ASK_LOCATION);
            }
        });
        if (state != null) web.restoreState(state); else web.loadUrl(START);
    }

    /** One file of the portal from assets/www. A folder is its index.html; the web service worker is not used here. */
    private WebResourceResponse serve(String path) {
        if (path == null || path.isEmpty() || path.equals("/")) path = "/index.html";
        if (path.contains("..") || path.equals("/sw.js")) return missing();
        if (path.endsWith("/")) path += "index.html";
        else if (!path.substring(path.lastIndexOf('/') + 1).contains(".")) path += "/index.html";
        String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase();
        String mime = MIME.containsKey(ext) ? MIME.get(ext) : "application/octet-stream";
        boolean text = mime.startsWith("text/") || mime.contains("json") || mime.contains("javascript") || mime.contains("xml");
        try {
            InputStream in = editions.open(path);            // a downloaded, verified edition goes first
            if (in == null) in = getAssets().open("www" + path);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            WebResourceResponse r = new WebResourceResponse(mime, text ? "utf-8" : null, in);
            r.setResponseHeaders(headers);
            return r;
        } catch (IOException e) {
            return missing();
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(),
                new ByteArrayInputStream(new byte[0]));
    }

    /**
     * The portal saves files (package, tables) through a link with `download` on a blob. A WebView has no downloads,
     * so the blob is remembered when its address is made and handed to save() when such a link is pressed.
     */
    private static final String DOWNLOAD_BRIDGE = "(function(){if(window.__taDl)return;window.__taDl=true;"
            + "var blobs=new Map(),mk=URL.createObjectURL;"
            + "URL.createObjectURL=function(o){var u=mk.call(URL,o);if(o instanceof Blob)blobs.set(u,o);return u;};"
            + "var rv=URL.revokeObjectURL;URL.revokeObjectURL=function(u){setTimeout(function(){blobs.delete(u);},60000);return rv.call(URL,u);};"
            + "var click=HTMLAnchorElement.prototype.click;"
            + "function save(a){var b=blobs.get(a.href);if(!b||!a.hasAttribute('download'))return false;"
            + "var r=new FileReader();r.onload=function(){TerraApertaAndroid.save(a.download||'terra-aperta',b.type||'application/octet-stream',String(r.result).split(',')[1]||'');};"
            + "r.readAsDataURL(b);return true;}"
            + "HTMLAnchorElement.prototype.click=function(){if(!save(this))return click.call(this);};"
            + "document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[download]'):null;"
            + "if(a&&save(a))e.preventDefault();},true);})();";

    /** Loads the edition updater of the portal in each page; the script itself decides whether it is time to look. */
    private static final String EDITION_SCRIPT = "(function(){if(window.__taEd)return;window.__taEd=true;"
            + "var s=document.createElement('script');s.src='/android-edicion.js';document.head.appendChild(s);})();";

    private class Saver {
        @JavascriptInterface
        public String editionInfo() { return editions.info(); }

        @JavascriptInterface
        public boolean editionBegin(String id) { return editions.begin(id); }

        @JavascriptInterface
        public boolean editionPut(String id, String path, String base64) { return editions.put(id, path, base64); }

        @JavascriptInterface
        public boolean editionKeep(String id, String path, String sha256) { return editions.keep(id, path, sha256); }

        @JavascriptInterface
        public boolean editionCommit(String id, String listJson) { return editions.commit(id, listJson); }

        @JavascriptInterface
        public void editionAbort(String id, String reason) { editions.abort(id, reason); }

        @JavascriptInterface
        public void editionChecked(String error) { editions.checked(error); }

        @JavascriptInterface
        public void editionAuto(boolean on) { editions.auto(on); }

        /** The person asked to open the edition that is ready: it becomes the one in use and the portal starts again. */
        @JavascriptInterface
        public void editionApply() {
            runOnUiThread(() -> {
                editions.start();
                web.clearCache(false);
                web.loadUrl(START);
            });
        }

        /** The version name of this build (workflow: date and run number), shown in «Mi mundo». Empty if unknown. */
        @JavascriptInterface
        public String version() {
            try {
                String v = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
                return v == null ? "" : v;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void save(String name, String mime, String base64) {
            String safe = name.replaceAll("[^A-Za-z0-9._ -]", "_");
            boolean ok = false;
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri != null) {
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out != null) { out.write(Base64.decode(base64, Base64.DEFAULT)); ok = true; }
                    }
                }
            } catch (Exception ignored) { }
            final String say = ok ? getString(R.string.saved_in_downloads, safe) : getString(R.string.save_failed);
            runOnUiThread(() -> Toast.makeText(MainActivity.this, say, Toast.LENGTH_LONG).show());
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_FILE || fileCallback == null) return;
        fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        fileCallback = null;
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request != ASK_LOCATION || geoCallback == null) return;
        boolean granted = false;
        for (int r : results) granted |= r == PackageManager.PERMISSION_GRANTED;
        geoCallback.invoke(geoOrigin, granted, false);
        geoCallback = null;
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}
