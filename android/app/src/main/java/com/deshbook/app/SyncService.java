package com.deshbook.app;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Lightweight background sync service that checks Cloudflare D1 (via the /api/db proxy) for:
 *  - Post reactions, comments, replies, shares, mentions, new posts
 *  - New inbox messages & unread counts
 * and displays Facebook Lite / Messenger-style native Android notifications.
 *
 * Works immediately without needing google-services.json, and seamlessly complements
 * instant FCM push once google-services.json is configured.
 */
public class SyncService extends Service {
    public static final String PREFS = "deshbook_native_prefs";
    private static final String SEEN_NOTIFS_KEY = "seen_notif_ids";
    private static final String SEEN_CONVS_KEY = "seen_conv_ts";
    private static final long POLL_INTERVAL_MS = 18_000L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private boolean running = false;

    private final Runnable pollTask = new Runnable() {
        @Override
        public void run() {
            if (!running) return;
            executor.execute(SyncService.this::checkUpdates);
            handler.postDelayed(this, POLL_INTERVAL_MS);
        }
    };

    public static void startIfLoggedIn(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, MODE_PRIVATE);
        String username = sp.getString("username", "");
        if (username == null || username.isEmpty()) return;
        Intent i = new Intent(ctx, SyncService.class);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(i);
            } else {
                ctx.startService(i);
            }
        } catch (Exception ignored) {}
    }

    public static void stopServiceSafe(Context ctx) {
        try {
            ctx.stopService(new Intent(ctx, SyncService.class));
        } catch (Exception ignored) {}
    }

    @Override
    public void onCreate() {
        super.onCreate();
        startForegroundSafe();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForegroundSafe();
        if (!running) {
            running = true;
            handler.removeCallbacks(pollTask);
            handler.postDelayed(pollTask, 2500L);
        }
        return START_STICKY;
    }

    private void startForegroundSafe() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                        NotificationHelper.SYNC_NOTIFICATION_ID,
                        NotificationHelper.buildSyncNotification(this),
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
                );
            } else {
                startForeground(
                        NotificationHelper.SYNC_NOTIFICATION_ID,
                        NotificationHelper.buildSyncNotification(this)
                );
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacks(pollTask);
        executor.shutdownNow();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void checkUpdates() {
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        String username = sp.getString("username", "");
        String userId = sp.getString("userId", "");
        String dbUrl = sp.getString("dbUrl", "https://merit.asf.run");
        if (username.isEmpty()) {
            stopSelf();
            return;
        }

        boolean wantReactions = sp.getBoolean("pref_reactions", true);
        boolean wantComments = sp.getBoolean("pref_comments", true);
        boolean wantShares = sp.getBoolean("pref_shares", true);
        boolean wantPosts = sp.getBoolean("pref_posts", true);
        boolean wantMessages = sp.getBoolean("pref_messages", true);
        boolean firstRun = sp.getBoolean("sync_initialized", false);

        Set<String> seenNotifs = new HashSet<>(sp.getStringSet(SEEN_NOTIFS_KEY, new HashSet<>()));
        JSONObject seenConvs;
        try {
            seenConvs = new JSONObject(sp.getString(SEEN_CONVS_KEY, "{}"));
        } catch (Exception e) {
            seenConvs = new JSONObject();
        }

        boolean changed = false;

        // 1) Notifications by userId & username
        if (!userId.isEmpty()) {
            changed |= pollNotificationsNode(dbUrl, userId, username, firstRun,
                    wantReactions, wantComments, wantShares, wantPosts, seenNotifs);
        }
        changed |= pollNotificationsNode(dbUrl, username, username, firstRun,
                wantReactions, wantComments, wantShares, wantPosts, seenNotifs);

        // 2) Conversations (inbox messages — Messenger-style heads-up notifications)
        if (wantMessages) {
            try {
                String json = httpGet(dbUrl + "/api/db/conversations/" + enc(username) + ".json");
                if (json != null && !json.equals("null")) {
                    JSONObject obj = new JSONObject(json);
                    Iterator<String> keys = obj.keys();
                    while (keys.hasNext()) {
                        String cid = keys.next();
                        JSONObject c = obj.optJSONObject(cid);
                        if (c == null) continue;
                        long lastAt = c.optLong("lastAt", 0);
                        int unread = c.optInt("unreadCount", 0);
                        long prevAt = seenConvs.optLong(cid, 0);
                        if (unread > 0 && lastAt > prevAt) {
                            if (firstRun) {
                                String withName = c.optString("withName", c.optString("withUsername", "বন্ধু"));
                                String withUser = c.optString("withUsername", "");
                                String msg = c.optString("lastMessage", "নতুন মেসেজ পাঠিয়েছেন");
                                String avatarUrl = c.optString("avatar", "");
                                android.graphics.Bitmap avatarBmp = avatarUrl.isEmpty() ? null : loadAvatarBitmap(avatarUrl);
                                NotificationHelper.showMessageNotification(
                                        this,
                                        cid,
                                        withName,
                                        msg,
                                        avatarBmp,
                                        withUser.isEmpty() ? "/messages" : "/messages/" + withUser
                                );
                            }
                            seenConvs.put(cid, lastAt);
                            changed = true;
                        }
                    }
                }
            } catch (Exception ignored) {}
        }

        SharedPreferences.Editor ed = sp.edit();
        if (!firstRun) {
            ed.putBoolean("sync_initialized", true);
            changed = true;
        }
        if (changed) {
            // Trim seen set so preferences stay tiny
            if (seenNotifs.size() > 250) {
                Set<String> trimmed = new HashSet<>();
                int i = 0;
                for (String s : seenNotifs) {
                    if (i++ >= seenNotifs.size() - 180) trimmed.add(s);
                }
                seenNotifs = trimmed;
            }
            ed.putStringSet(SEEN_NOTIFS_KEY, seenNotifs);
            ed.putString(SEEN_CONVS_KEY, seenConvs.toString());
            ed.apply();
        }
    }

    private boolean pollNotificationsNode(
            String dbUrl,
            String nodeKey,
            String myUsername,
            boolean notify,
            boolean wantReactions,
            boolean wantComments,
            boolean wantShares,
            boolean wantPosts,
            Set<String> seenNotifs
    ) {
        boolean changed = false;
        try {
            String json = httpGet(dbUrl + "/api/db/notifications/" + enc(nodeKey) + ".json");
            if (json == null || json.equals("null")) return false;
            JSONObject obj = new JSONObject(json);
            Iterator<String> keys = obj.keys();
            while (keys.hasNext()) {
                String id = keys.next();
                String cacheKey = nodeKey + ":" + id;
                if (seenNotifs.contains(cacheKey)) continue;
                JSONObject n = obj.optJSONObject(id);
                if (n == null) continue;
                seenNotifs.add(cacheKey);
                changed = true;

                if (!notify || n.optBoolean("read", false)) continue;
                String fromUsername = n.optString("fromUsername", "");
                if (!fromUsername.isEmpty() && fromUsername.equalsIgnoreCase(myUsername)) continue;

                String type = n.optString("type", "");
                String fromName = n.optString("fromName", fromUsername.isEmpty() ? "কেউ" : fromUsername);
                String text = n.optString("text", "");
                String postId = n.optString("postId", "");
                String deepPath = postId.isEmpty() ? "/notifications" : "/post/" + postId;

                String channel = NotificationHelper.CH_COMMENTS;
                String title = "Deshbook";
                String body = text;
                String group = "deshbook_social";

                switch (type) {
                    case "reaction":
                        if (!wantReactions) continue;
                        channel = NotificationHelper.CH_REACTIONS;
                        title = "নতুন রিঅ্যাকশন";
                        body = fromName + " আপনার পোস্টে রিঅ্যাকশন দিয়েছেন";
                        group = "deshbook_reacts";
                        break;
                    case "comment":
                        if (!wantComments) continue;
                        channel = NotificationHelper.CH_COMMENTS;
                        title = fromName + " মন্তব্য করেছেন";
                        body = text.isEmpty() ? "আপনার পোস্টে নতুন মন্তব্য" : "“" + text + "”";
                        break;
                    case "reply":
                        if (!wantComments) continue;
                        channel = NotificationHelper.CH_COMMENTS;
                        title = fromName + " রিপ্লাই দিয়েছেন";
                        body = text.isEmpty() ? "আপনার মন্তব্যে নতুন রিপ্লাই" : "“" + text + "”";
                        break;
                    case "mention":
                        if (!wantComments) continue;
                        channel = NotificationHelper.CH_COMMENTS;
                        title = fromName + " আপনাকে মেনশন করেছেন";
                        body = text.isEmpty() ? "একটি মন্তব্যে আপনাকে উল্লেখ করেছেন" : "“" + text + "”";
                        break;
                    case "share":
                        if (!wantShares) continue;
                        channel = NotificationHelper.CH_SHARES;
                        title = "পোস্ট শেয়ার";
                        body = fromName + " আপনার পোস্টটি শেয়ার করেছেন";
                        group = "deshbook_shares";
                        break;
                    case "post":
                        if (!wantPosts) continue;
                        channel = NotificationHelper.CH_POSTS;
                        title = fromName;
                        body = "নতুন একটি পোস্ট করেছেন";
                        group = "deshbook_posts";
                        break;
                    default:
                        if (body.isEmpty()) body = "নতুন একটি আপডেট এসেছে";
                        break;
                }

                NotificationHelper.showEventNotification(
                        this, channel, cacheKey.hashCode(), group, title, body, deepPath
                );
            }
        } catch (Exception ignored) {}
        return changed;
    }

    private String httpGet(String urlStr) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(8000);
        conn.setRequestMethod("GET");
        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            conn.disconnect();
            return null;
        }
        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
        } finally {
            conn.disconnect();
        }
        return sb.toString();
    }

    // Small avatar fetch for the message notification/bubble head (best effort).
    private android.graphics.Bitmap loadAvatarBitmap(String urlStr) {
        try {
            HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setConnectTimeout(3000);
            conn.setReadTimeout(3000);
            conn.setRequestMethod("GET");
            if (conn.getResponseCode() != 200) { conn.disconnect(); return null; }
            java.io.InputStream in = conn.getInputStream();
            android.graphics.Bitmap bmp = android.graphics.BitmapFactory.decodeStream(in);
            in.close();
            conn.disconnect();
            if (bmp == null) return null;
            if (Math.max(bmp.getWidth(), bmp.getHeight()) > 144) {
                bmp = android.graphics.Bitmap.createScaledBitmap(bmp, 144, 144, true);
            }
            return bmp;
        } catch (Exception ignored) {
            return null;
        }
    }

    private String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8");
        } catch (Exception e) {
            return s;
        }
    }
}
