package io.github.asensio94.terraaperta;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.regex.Pattern;

/**
 * Editions of the portal that the app downloaded, next to the one it carries in its package.
 *
 * The page script android-edicion.js decides and downloads; this class only stores. A new edition is written into a
 * folder apart ({id}.part), every file is checked again against the list (size and SHA-256) and only then the folder
 * takes its final name and is noted as «ready». It becomes the one in use at the next start of the app, or when the
 * person asks. Until that moment, and after any failure, the edition in use is not touched. If the package carries a
 * newer edition than the downloaded one (the app was updated), the downloaded one is dropped.
 */
final class Editions {
    static final String SOURCE = "https://asensio94.github.io/terra-aperta/";
    private static final String LIST = "edicion.json";
    private static final Pattern SAFE = Pattern.compile("^(?!/)(?!.*\\.\\.)(?!.*//)[A-Za-z0-9._/-]+$");
    private static final Pattern ID = Pattern.compile("^[0-9a-f]{8,64}$");
    private static final long ROOM = 120L * 1024 * 1024;

    private final Context context;
    private final SharedPreferences prefs;
    private final File root;
    private volatile String active;      // id of the downloaded edition in use; null: the one in the package

    Editions(Context c) {
        context = c;
        prefs = c.getSharedPreferences("editions", Context.MODE_PRIVATE);
        root = new File(c.getFilesDir(), "editions");
    }

    /** At the start of the app (and when the person asks for the new edition): ready becomes the one in use. */
    synchronized void start() {
        String ready = prefs.getString("ready", null);
        String now = prefs.getString("active", null);
        if (ready != null) {
            if (list(ready) != null) now = ready;
            prefs.edit().putString("active", now).remove("ready").commit();
        }
        if (now != null) {
            JSONObject mine = list(now), carried = carried();
            boolean packageIsNewer = carried != null && mine != null
                    && carried.optString("built").compareTo(mine.optString("built")) >= 0;
            if (mine == null || packageIsNewer) {
                now = null;
                prefs.edit().remove("active").commit();
            }
        }
        active = now;
        sweep(now, null);
    }

    /** One file of the edition in use, if it is a downloaded one and has it; null: take it from the package. */
    InputStream open(String path) {
        String id = active;
        if (id == null || path == null || path.length() < 2) return null;
        String rel = path.substring(1);
        if (!SAFE.matcher(rel).matches()) return null;
        File f = new File(new File(root, id), rel);
        try {
            return f.isFile() ? new FileInputStream(f) : null;
        } catch (IOException e) {
            return null;
        }
    }

    synchronized String info() {
        JSONObject o = new JSONObject();
        try {
            String id = active, ready = prefs.getString("ready", null);
            JSONObject carried = brief(carried(), "bundled");
            JSONObject inUse = id == null ? carried : brief(list(id), "downloaded");
            JSONObject waiting = ready == null ? null : brief(list(ready), "downloaded");
            o.put("source", SOURCE);
            o.put("bundled", carried == null ? JSONObject.NULL : carried);
            o.put("active", inUse == null ? JSONObject.NULL : inUse);
            o.put("ready", waiting == null ? JSONObject.NULL : waiting);
            o.put("auto", prefs.getBoolean("auto", true));
            o.put("checked", prefs.getLong("checked", 0L));
            o.put("error", prefs.getString("error", ""));
        } catch (Exception ignored) { }
        return o.toString();
    }

    synchronized boolean begin(String id) {
        if (id == null || !ID.matcher(id).matches()) return false;
        // What an earlier try of this same edition left is kept: keep() takes from it only what matches the list.
        File part = part(id);
        if (!part.isDirectory() && !part.mkdirs()) return false;
        if (part.getUsableSpace() > ROOM) return true;
        wipe(part);
        return false;
    }

    /** A downloaded file. The page already checked it; commit() checks it again. */
    synchronized boolean put(String id, String path, String base64) {
        File target = target(id, path);
        if (target == null) return false;
        try (OutputStream out = new FileOutputStream(target)) {
            out.write(Base64.decode(base64, Base64.DEFAULT));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** A file already here from a cut download, or that the edition in use has, with this very content: no download. */
    synchronized boolean keep(String id, String path, String sha256) {
        File target = target(id, path);
        if (target == null) return false;
        try {
            if (target.isFile() && sha256(target).equals(sha256)) return true;
        } catch (Exception ignored) { }
        try (InputStream in = current("/" + path)) {
            if (in == null) return false;
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (OutputStream out = new FileOutputStream(target)) {
                byte[] buf = new byte[16384];
                for (int n; (n = in.read(buf)) > 0; ) {
                    md.update(buf, 0, n);
                    out.write(buf, 0, n);
                }
            }
            if (hex(md.digest()).equals(sha256)) return true;
        } catch (Exception ignored) { }
        target.delete();
        return false;
    }

    /** Every file of the list is here, with its size and its hash: only then the edition exists. */
    synchronized boolean commit(String id, String listJson) {
        File part = part(id);
        try {
            JSONObject m = new JSONObject(listJson);
            if (!id.equals(m.getString("id")) || !part.isDirectory()) throw new IOException("list");
            JSONArray files = m.getJSONArray("files");
            for (int i = 0; i < files.length(); i++) {
                JSONObject f = files.getJSONObject(i);
                String rel = f.getString("path");
                if (!SAFE.matcher(rel).matches()) throw new IOException("path");
                File file = new File(part, rel);
                if (!file.isFile() || file.length() != f.getLong("bytes") || !sha256(file).equals(f.getString("sha256"))) {
                    throw new IOException("file");
                }
            }
            try (OutputStream out = new FileOutputStream(new File(part, LIST))) {
                out.write(listJson.getBytes(StandardCharsets.UTF_8));
            }
            File whole = new File(root, id);
            wipe(whole);
            if (!part.renameTo(whole)) throw new IOException("rename");
            prefs.edit().putString("ready", id).commit();
            sweep(active, id);
            return true;
        } catch (Exception e) {
            wipe(part);
            return false;
        }
    }

    synchronized void abort(String id, String reason) {
        if (id != null && ID.matcher(id).matches()) wipe(part(id));
        checked(reason == null || reason.isEmpty() ? "failed" : reason);
    }

    void checked(String error) {
        prefs.edit().putLong("checked", System.currentTimeMillis()).putString("error", error == null ? "" : error).apply();
    }

    void auto(boolean on) {
        prefs.edit().putBoolean("auto", on).apply();
    }

    // ---------------------------------------------------------------------------------------------- inside

    private File part(String id) {
        return new File(root, id + ".part");
    }

    private File target(String id, String path) {
        if (id == null || !ID.matcher(id).matches() || path == null || !SAFE.matcher(path).matches() || path.equals(LIST)) return null;
        File part = part(id);
        if (!part.isDirectory()) return null;
        File f = new File(part, path);
        File dir = f.getParentFile();
        return dir != null && (dir.isDirectory() || dir.mkdirs()) ? f : null;
    }

    private InputStream current(String path) throws IOException {
        InputStream in = open(path);
        return in != null ? in : context.getAssets().open("www" + path);
    }

    private JSONObject carried() {
        try (InputStream in = context.getAssets().open("www/" + LIST)) {
            return new JSONObject(text(in));
        } catch (Exception e) {
            return null;
        }
    }

    private JSONObject list(String id) {
        if (id == null || !ID.matcher(id).matches()) return null;
        try (InputStream in = new FileInputStream(new File(new File(root, id), LIST))) {
            return new JSONObject(text(in));
        } catch (Exception e) {
            return null;
        }
    }

    private static JSONObject brief(JSONObject m, String from) throws Exception {
        if (m == null) return null;
        JSONObject o = new JSONObject();
        o.put("id", m.optString("id"));
        o.put("built", m.optString("built"));
        o.put("data_date", m.optString("data_date"));
        o.put("from", from);
        return o;
    }

    private void sweep(String keepA, String keepB) {
        File[] all = root.listFiles();
        if (all == null) return;
        for (File f : all) {
            String n = f.getName();
            if (!n.equals(keepA) && !n.equals(keepB)) wipe(f);
        }
    }

    private static void wipe(File f) {
        if (f == null || !f.exists()) return;
        File[] inside = f.listFiles();
        if (inside != null) for (File x : inside) wipe(x);
        f.delete();
    }

    private static String text(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[16384];
            for (int n; (n = in.read(buf)) > 0; ) md.update(buf, 0, n);
        }
        return hex(md.digest());
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder(b.length * 2);
        for (byte x : b) s.append(Character.forDigit((x >> 4) & 15, 16)).append(Character.forDigit(x & 15, 16));
        return s.toString();
    }
}
