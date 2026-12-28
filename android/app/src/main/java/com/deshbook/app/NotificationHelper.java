package com.deshbook.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;

import androidx.core.app.NotificationCompat;

/**
 * Facebook Lite / Messenger-style notification channels & builder.
 * Supports Android 5.0 (API 21) through Android 16 (API 36).
 */
public final class NotificationHelper {
    public static final String CH_MESSAGES  = "deshbook_messages";
    public static final String CH_COMMENTS  = "deshbook_comments";
    public static final String CH_REACTIONS = "deshbook_reactions";
    public static final String CH_SHARES    = "deshbook_shares";
    public static final String CH_POSTS     = "deshbook_posts";
    public static final String CH_SYNC      = "deshbook_sync";

    public static final int SYNC_NOTIFICATION_ID = 9001;
    private static final int BRAND_COLOR = Color.parseColor("#087C4C");

    private NotificationHelper() {}

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel messages = new NotificationChannel(
                CH_MESSAGES, "ইনবক্স মেসেজ", NotificationManager.IMPORTANCE_HIGH);
        messages.setDescription("নতুন মেসেজ এলে পপ-আপ ও শব্দসহ জানাবে");
        messages.enableVibration(true);
        messages.enableLights(true);
        messages.setLightColor(BRAND_COLOR);

        NotificationChannel comments = new NotificationChannel(
                CH_COMMENTS, "মন্তব্য, রিপ্লাই ও মেনশন", NotificationManager.IMPORTANCE_HIGH);
        comments.setDescription("কেউ মন্তব্য, রিপ্লাই বা মেনশন করলে জানাবে");
        comments.enableVibration(true);

        NotificationChannel reactions = new NotificationChannel(
                CH_REACTIONS, "রিঅ্যাকশন", NotificationManager.IMPORTANCE_DEFAULT);
        reactions.setDescription("পোস্টে লাইক ও রিঅ্যাকশন এলে জানাবে");

        NotificationChannel shares = new NotificationChannel(
                CH_SHARES, "শেয়ার", NotificationManager.IMPORTANCE_DEFAULT);
        shares.setDescription("পোস্ট শেয়ার হলে জানাবে");

        NotificationChannel posts = new NotificationChannel(
                CH_POSTS, "নতুন পোস্ট", NotificationManager.IMPORTANCE_LOW);
        posts.setDescription("ফলো করা মানুষদের নতুন পোস্ট");

        NotificationChannel sync = new NotificationChannel(
                CH_SYNC, "ব্যাকগ্রাউন্ড সিঙ্ক", NotificationManager.IMPORTANCE_MIN);
        sync.setDescription("তাৎক্ষণিক নোটিফিকেশনের জন্য হালকা ব্যাকগ্রাউন্ড সংযোগ");
        sync.setShowBadge(false);

        nm.createNotificationChannel(messages);
        nm.createNotificationChannel(comments);
        nm.createNotificationChannel(reactions);
        nm.createNotificationChannel(shares);
        nm.createNotificationChannel(posts);
        nm.createNotificationChannel(sync);
    }

    public static Notification buildSyncNotification(Context ctx) {
        ensureChannels(ctx);
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, pendingFlags());

        return new NotificationCompat.Builder(ctx, CH_SYNC)
                .setSmallIcon(R.drawable.ic_stat_deshbook)
                .setColor(BRAND_COLOR)
                .setContentTitle("Deshbook চালু আছে")
                .setContentText("নতুন মেসেজ ও নোটিফিকেশনের জন্য সিঙ্ক হচ্ছে")
                .setOngoing(true)
                .setSilent(true)
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setContentIntent(pi)
                .build();
    }

    public static void showEventNotification(
            Context ctx,
            String channelId,
            int notifId,
            String groupKey,
            String title,
            String body,
            String deepPath
    ) {
        ensureChannels(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (deepPath != null && !deepPath.isEmpty()) {
            open.putExtra("deep_path", deepPath);
        }
        PendingIntent pi = PendingIntent.getActivity(ctx, notifId, open, pendingFlags());

        int priority = CH_MESSAGES.equals(channelId) || CH_COMMENTS.equals(channelId)
                ? NotificationCompat.PRIORITY_HIGH
                : CH_POSTS.equals(channelId)
                ? NotificationCompat.PRIORITY_LOW
                : NotificationCompat.PRIORITY_DEFAULT;

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, channelId)
                .setSmallIcon(R.drawable.ic_stat_deshbook)
                .setColor(BRAND_COLOR)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(priority)
                .setGroup(groupKey)
                .setContentIntent(pi);

        if (priority >= NotificationCompat.PRIORITY_DEFAULT) {
            b.setDefaults(NotificationCompat.DEFAULT_ALL);
        }

        nm.notify(notifId, b.build());
    }

    private static int pendingFlags() {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return flags;
    }
}
