package com.deshbook.app;

import androidx.annotation.NonNull;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

/**
 * Drop-in Firebase Cloud Messaging (FCM) service template.
 * Once android/app/google-services.json is added from Firebase Console (project: shipu-ai)
 * and the firebase-messaging dependency + google-services plugin are enabled in build.gradle,
 * move this file into app/src/main/java/com/deshbook/app/ and register it in AndroidManifest.xml.
 */
public class DeshbookMessagingService extends FirebaseMessagingService {
    @Override
    public void onMessageReceived(@NonNull RemoteMessage msg) {
        Map<String, String> data = msg.getData();
        String type = data.getOrDefault("type", "comment");
        String title = msg.getNotification() != null ? msg.getNotification().getTitle() : data.getOrDefault("title", "Deshbook");
        String body = msg.getNotification() != null ? msg.getNotification().getBody() : data.getOrDefault("body", "নতুন নোটিফিকেশন");
        String deepPath = data.getOrDefault("deepPath", "/notifications");

        String channel = NotificationHelper.CH_COMMENTS;
        if ("message".equals(type)) channel = NotificationHelper.CH_MESSAGES;
        else if ("reaction".equals(type)) channel = NotificationHelper.CH_REACTIONS;
        else if ("share".equals(type)) channel = NotificationHelper.CH_SHARES;
        else if ("post".equals(type)) channel = NotificationHelper.CH_POSTS;

        NotificationHelper.showEventNotification(
                this, channel, (type + ":" + body).hashCode(), "fcm_" + type, title, body, deepPath
        );
    }

    @Override
    public void onNewToken(@NonNull String token) {
        getSharedPreferences(SyncService.PREFS, MODE_PRIVATE)
                .edit()
                .putString("fcm_token", token)
                .apply();
    }
}
