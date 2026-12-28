package com.deshbook.app;

import androidx.multidex.MultiDexApplication;

public class DeshbookApp extends MultiDexApplication {
    @Override
    public void onCreate() {
        super.onCreate();
        NotificationHelper.ensureChannels(this);
    }
}
