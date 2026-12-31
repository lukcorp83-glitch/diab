package com.glikocontrol.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.view.Window;
import androidx.core.view.WindowInsetsControllerCompat;
import android.provider.Settings;
import android.content.ComponentName;
import android.os.PowerManager;
import android.net.Uri;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NotificationBridge")
public class NotificationBridgePlugin extends Plugin {

    private BroadcastReceiver receiver;

    @Override
    public void load() {
        super.load();
        
        // Listen to broadcasts from GlucoseNotificationListener
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (GlucoseNotificationListener.ACTION_GLUCOSE_RECEIVED.equals(intent.getAction())) {
                    int glucose = intent.getIntExtra("glucose", -1);
                    float iob = intent.getFloatExtra("iob", -1);
                    String pkg = intent.getStringExtra("package");
                    String trend = intent.getStringExtra("trend");
                    double delta = intent.getDoubleExtra("delta", 0.0);
                    long timestamp = intent.getLongExtra("timestamp", System.currentTimeMillis());

                    JSObject ret = new JSObject();
                    ret.put("glucose", glucose);
                    ret.put("iob", iob);
                    ret.put("package", pkg);
                    if (trend != null) ret.put("trend", trend);
                    ret.put("delta", delta);
                    ret.put("timestamp", timestamp);
                    
                    notifyListeners("glucoseNotificationReceived", ret);
                } else if (XDripBroadcastReceiver.ACTION_TREATMENT_RECEIVED.equals(intent.getAction())) {
                    double insulin = intent.getDoubleExtra("insulin", 0.0);
                    double carbs = intent.getDoubleExtra("carbs", 0.0);
                    String eventType = intent.getStringExtra("eventType");
                    String notes = intent.getStringExtra("notes");
                    long timestamp = intent.getLongExtra("timestamp", System.currentTimeMillis());

                    JSObject ret = new JSObject();
                    ret.put("insulin", insulin);
                    ret.put("carbs", carbs);
                    ret.put("eventType", eventType);
                    ret.put("notes", notes);
                    ret.put("timestamp", timestamp);

                    notifyListeners("treatmentNotificationReceived", ret);
                } else if (GlucoseNotificationListener.ACTION_NOTIFICATION_DEBUG.equals(intent.getAction())) {
                    String pkg = intent.getStringExtra("package");
                    String title = intent.getStringExtra("title");
                    String text = intent.getStringExtra("text");

                    JSObject ret = new JSObject();
                    ret.put("package", pkg);
                    ret.put("title", title);
                    ret.put("text", text);
                    
                    notifyListeners("notificationDebug", ret);
                }
            }
        };

        IntentFilter filter = new IntentFilter();
        filter.addAction(GlucoseNotificationListener.ACTION_GLUCOSE_RECEIVED);
        filter.addAction(XDripBroadcastReceiver.ACTION_TREATMENT_RECEIVED);
        filter.addAction(GlucoseNotificationListener.ACTION_NOTIFICATION_DEBUG);

        // We use ContextCompat.registerReceiver to ensure compatibility across all Android versions
        androidx.core.content.ContextCompat.registerReceiver(getContext(), receiver, filter, androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        if (receiver != null) {
            getContext().unregisterReceiver(receiver);
        }
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        boolean isEnabled = NotificationManagerCompat.getEnabledListenerPackages(getContext())
                .contains(getContext().getPackageName());
                
        JSObject ret = new JSObject();
        ret.put("granted", isEnabled);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        
        call.resolve();
    }

    @PluginMethod
    public void requestActiveNotifications(PluginCall call) {
        Intent intent = new Intent(GlucoseNotificationListener.ACTION_REQUEST_ACTIVE);
        intent.setPackage(getContext().getPackageName());
        getContext().sendBroadcast(intent);
        call.resolve();
    }

    @PluginMethod
    public void getGlucoseHistory(PluginCall call) {
        android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
        String history = prefs.getString("glucose_history", "");
        
        JSObject ret = new JSObject();
        ret.put("history", history);
        
        // Clear history after sending it to avoid processing the same values again later
        prefs.edit().putString("glucose_history", "").apply();
        
        call.resolve(ret);
    }

    @PluginMethod
    public void getTreatmentHistory(PluginCall call) {
        android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
        String history = prefs.getString("treatment_history", "");
        
        JSObject ret = new JSObject();
        ret.put("history", history);
        
        // Clear history after sending it to avoid processing the same treatments again
        prefs.edit().putString("treatment_history", "").apply();
        
        call.resolve(ret);
    }

    @PluginMethod
    public void updateForegroundNotification(PluginCall call) {
        String title = call.getString("title", "GlikoControl");
        String text = call.getString("text", "GlikoSense działa w tle");

        Intent notificationIntent = new Intent(getContext(), MainActivity.class);
        android.app.PendingIntent pendingIntent = android.app.PendingIntent.getActivity(
                getContext(),
                0,
                notificationIntent,
                android.app.PendingIntent.FLAG_IMMUTABLE | android.app.PendingIntent.FLAG_UPDATE_CURRENT
        );

        android.app.NotificationManager notificationManager = (android.app.NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (notificationManager == null) {
            call.resolve();
            return;
        }

        android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
        boolean isOngoingEnabled = prefs.getBoolean("apk_system_notifications_enabled", true);
        if (!isOngoingEnabled) {
            try {
                notificationManager.cancel(999);
            } catch (Exception ignored) {}
            call.resolve();
            return;
        }

        String glucose = prefs.getString("widget_glucose", null);
        
        if (glucose != null && !glucose.equals("---") && !glucose.isEmpty() && (text.contains("Pętla zamknięta") || text.contains("GlikoSense"))) {
            String arrow = prefs.getString("widget_arrow", "");
            String deltaStr = prefs.getString("widget_delta", "");
            String time = prefs.getString("widget_time", "") + " (wznowiono)";
            
            int color = android.graphics.Color.parseColor("#10B981"); // Default green
            try {
                int bgVal = Integer.parseInt(glucose);
                if (bgVal > 180) color = android.graphics.Color.parseColor("#F59E0B");
                else if (bgVal < 70) color = android.graphics.Color.parseColor("#EF4444");
            } catch (Exception ignored) {}
            
            android.widget.RemoteViews notifViews = new android.widget.RemoteViews(getContext().getPackageName(), R.layout.notification_glucose);
            notifViews.setTextViewText(R.id.notif_glucose_val, glucose);
            notifViews.setTextColor(R.id.notif_glucose_val, color);
            notifViews.setTextViewText(R.id.notif_glucose_arrow, arrow);
            notifViews.setTextColor(R.id.notif_glucose_arrow, color);
            notifViews.setTextViewText(R.id.notif_glucose_delta, deltaStr);
            notifViews.setTextViewText(R.id.notif_glucose_time, time);
            
            android.widget.RemoteViews expandedViews = new android.widget.RemoteViews(getContext().getPackageName(), R.layout.notification_glucose_expanded);
            expandedViews.setTextViewText(R.id.notif_glucose_val, glucose);
            expandedViews.setTextColor(R.id.notif_glucose_val, color);
            expandedViews.setTextViewText(R.id.notif_glucose_arrow, arrow);
            expandedViews.setTextColor(R.id.notif_glucose_arrow, color);
            expandedViews.setTextViewText(R.id.notif_glucose_delta, deltaStr);
            expandedViews.setTextViewText(R.id.notif_glucose_time, time);

            String rawIob = prefs.getString("widget_iob", "0");
            String fmtIob = "0.0";
            try {
                fmtIob = String.format(java.util.Locale.US, "%.1f", Double.parseDouble(rawIob.replace(",", ".")));
            } catch (Exception ignored) {}
            String rawCob = prefs.getString("widget_cob", "0");
            if (rawCob == null || rawCob.trim().isEmpty()) rawCob = "0";
            notifViews.setTextViewText(R.id.notif_iob_pill, "IOB: " + fmtIob + "j");
            notifViews.setTextViewText(R.id.notif_cob_pill, "COB: " + rawCob + "g");
            expandedViews.setTextViewText(R.id.notif_iob_pill, "IOB: " + fmtIob + "j");
            expandedViews.setTextViewText(R.id.notif_cob_pill, "COB: " + rawCob + "g");
            
            androidx.core.app.NotificationCompat.Builder builder = new androidx.core.app.NotificationCompat.Builder(getContext(), "gliko_foreground_service_v3")
                    .setSmallIcon(R.drawable.ic_stat_name)
                    .setCustomContentView(notifViews)
                    .setCustomBigContentView(expandedViews)
                    .setOngoing(true)
                    .setContentIntent(pendingIntent)
                    .setPriority(androidx.core.app.NotificationCompat.PRIORITY_LOW);

            notificationManager.notify(999, builder.build());
        } else {
            androidx.core.app.NotificationCompat.Builder builder = new androidx.core.app.NotificationCompat.Builder(getContext(), "gliko_foreground_service_v3")
                    .setContentTitle(title)
                    .setContentText(text)
                    .setSmallIcon(R.drawable.ic_stat_name)
                    .setContentIntent(pendingIntent)
                    .setOngoing(true)
                    .setPriority(androidx.core.app.NotificationCompat.PRIORITY_LOW);

            notificationManager.notify(999, builder.build());
        }
        
        call.resolve();
    }

    @PluginMethod
    public void setOngoingNotificationEnabled(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", true);
        android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
        prefs.edit().putBoolean("apk_system_notifications_enabled", enabled).apply();
        
        android.app.NotificationManager manager = (android.app.NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (!enabled && manager != null) {
            try {
                manager.cancel(999);
            } catch (Exception ignored) {}
        } else if (enabled) {
            NightscoutFetcher.fetchAndUpdate(getContext(), null, null);
        }
        call.resolve();
    }

    private void createMealTimerChannel() {
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
            android.app.NotificationManager notificationManager = (android.app.NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (notificationManager != null) {
                android.app.NotificationChannel channel = new android.app.NotificationChannel(
                        "gliko_meal_timer_v1",
                        "Odliczanie do posiłku (Timer)",
                        android.app.NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Wyświetla biegnący stoper odliczający czas do posiłku na pasku stanu i ekranie blokady");
                channel.setShowBadge(true);
                channel.enableVibration(true);
                channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
                notificationManager.createNotificationChannel(channel);
            }
        }
    }

    @PluginMethod
    public void startLiveTimer(PluginCall call) {
        long targetTime = 0;
        try {
            Long targetObj = call.getLong("targetTime");
            if (targetObj != null && targetObj > 0) {
                targetTime = targetObj;
            } else {
                Double targetDouble = call.getDouble("targetTime");
                if (targetDouble != null && targetDouble > 0) {
                    targetTime = targetDouble.longValue();
                }
            }
        } catch (Exception e) {
            targetTime = System.currentTimeMillis() + 15 * 60 * 1000L;
        }

        if (targetTime <= 0) {
            targetTime = System.currentTimeMillis() + 15 * 60 * 1000L;
        }

        String title = call.getString("title", "Czas do posiłku 🍽️");
        String text = call.getString("text", "Odliczanie przedposiłkowe w toku...");
        int notificationId = call.getInt("id", 777);

        createMealTimerChannel();

        android.app.NotificationManager notificationManager = (android.app.NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (notificationManager == null) {
            call.resolve();
            return;
        }

        Intent appIntent = new Intent(getContext(), MainActivity.class);
        appIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        android.app.PendingIntent pendingIntent = android.app.PendingIntent.getActivity(
                getContext(),
                notificationId,
                appIntent,
                android.app.PendingIntent.FLAG_IMMUTABLE | android.app.PendingIntent.FLAG_UPDATE_CURRENT
        );

        long remainingMs = targetTime - System.currentTimeMillis();
        int remainingMinutes = (int) Math.max(1, Math.ceil(remainingMs / 60000.0));
        String pillText = remainingMinutes + " min";
        android.graphics.Bitmap pillIcon = NightscoutFetcher.createPillBadgeBitmap(getContext(), pillText, remainingMs <= 0);
        android.graphics.Bitmap statusIcon = NightscoutFetcher.createStatusBarTimerBitmap(getContext(), remainingMinutes, remainingMs <= 0);

        androidx.core.app.NotificationCompat.Builder builder = new androidx.core.app.NotificationCompat.Builder(getContext(), "gliko_meal_timer_v1")
                .setContentTitle(title)
                .setContentText(text)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setWhen(targetTime)
                .setShowWhen(true)
                .setOngoing(true)
                .setAutoCancel(false)
                .setOnlyAlertOnce(true)
                .setContentIntent(pendingIntent)
                .setGroup("gliko_live_timer_standalone")
                .setGroupSummary(false)
                .setSortKey("0_live_timer")
                .setPriority(androidx.core.app.NotificationCompat.PRIORITY_HIGH)
                .setCategory(androidx.core.app.NotificationCompat.CATEGORY_ALARM)
                .setVisibility(androidx.core.app.NotificationCompat.VISIBILITY_PUBLIC);

        if (statusIcon != null) {
            builder.setSmallIcon(androidx.core.graphics.drawable.IconCompat.createWithBitmap(statusIcon));
        } else {
            builder.setSmallIcon(R.drawable.ic_stat_name);
        }

        if (pillIcon != null) {
            builder.setLargeIcon(pillIcon);
        }

        try {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
            prefs.edit()
                    .putLong("last_active_prebolus_target", targetTime)
                    .putString("last_notified_pump_bolus_id", "active_" + targetTime)
                    .apply();
        } catch (Exception ignored) {}

        notificationManager.notify(notificationId, builder.build());

        // Zaplanuj automatyczną aktualizację minut na górnej belce oraz powiadomienie gotowości do posiłku
        scheduleTimerCompletionStatic(getContext(), notificationId, targetTime, pendingIntent);

        call.resolve();
    }

    private static android.os.Handler timerHandler = null;
    private static Runnable timerCompletionRunnable = null;

    public static synchronized android.os.Handler getTimerHandler() {
        if (timerHandler == null) {
            timerHandler = new android.os.Handler(android.os.Looper.getMainLooper());
        }
        return timerHandler;
    }

    public static void scheduleTimerCompletionStatic(final Context context, final int notificationId, final long targetTime, final android.app.PendingIntent pendingIntent) {
        if (timerCompletionRunnable != null) {
            getTimerHandler().removeCallbacks(timerCompletionRunnable);
            timerCompletionRunnable = null;
        }

        if (context == null) return;
        final Context appContext = context.getApplicationContext();

        timerCompletionRunnable = new Runnable() {
            @Override
            public void run() {
                try {
                    android.app.NotificationManager nm = (android.app.NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm == null) return;

                    long remainingMs = targetTime - System.currentTimeMillis();
                    if (remainingMs <= 500) {
                        try {
                            android.content.SharedPreferences prefs = appContext.getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
                            prefs.edit()
                                    .putLong("last_completed_prebolus_timestamp", System.currentTimeMillis())
                                    .putLong("last_active_prebolus_target", 0)
                                    .apply();
                        } catch (Exception ignored) {}

                        androidx.core.app.NotificationCompat.Builder readyBuilder = new androidx.core.app.NotificationCompat.Builder(appContext, "gliko_meal_timer_v1")
                                .setContentTitle("Odliczanie zakończone ⏱️")
                                .setContentText("Czas jest orientacyjny — sprawdź aktualny odczyt cukru.")
                                .setUsesChronometer(false)
                                .setShowWhen(false)
                                .setOngoing(false)
                                .setAutoCancel(true)
                                .setOnlyAlertOnce(false)
                                .setGroup("gliko_live_timer_standalone")
                                .setGroupSummary(false)
                                .setSortKey("0_live_timer")
                                .setPriority(androidx.core.app.NotificationCompat.PRIORITY_HIGH)
                                .setCategory(androidx.core.app.NotificationCompat.CATEGORY_ALARM)
                                .setVisibility(androidx.core.app.NotificationCompat.VISIBILITY_PUBLIC)
                                .setContentIntent(pendingIntent);

                        android.graphics.Bitmap doneStatusIcon = NightscoutFetcher.createStatusBarTimerBitmap(appContext, 0, true);
                        if (doneStatusIcon != null) {
                            readyBuilder.setSmallIcon(androidx.core.graphics.drawable.IconCompat.createWithBitmap(doneStatusIcon));
                        } else {
                            readyBuilder.setSmallIcon(R.drawable.ic_stat_name);
                        }

                        android.graphics.Bitmap doneIcon = NightscoutFetcher.createPillBadgeBitmap(appContext, "OK", true);
                        if (doneIcon != null) {
                            readyBuilder.setLargeIcon(doneIcon);
                        }

                        nm.notify(notificationId, readyBuilder.build());
                        timerCompletionRunnable = null;
                    } else {
                        int mins = (int) Math.max(1, Math.ceil(remainingMs / 60000.0));
                        androidx.core.app.NotificationCompat.Builder updateBuilder = new androidx.core.app.NotificationCompat.Builder(appContext, "gliko_meal_timer_v1")
                                .setContentTitle("Czas do posiłku 🍽️")
                                .setContentText("Odliczanie przedposiłkowe w toku...")
                                .setUsesChronometer(true)
                                .setChronometerCountDown(true)
                                .setWhen(targetTime)
                                .setShowWhen(true)
                                .setOngoing(true)
                                .setAutoCancel(false)
                                .setOnlyAlertOnce(true)
                                .setContentIntent(pendingIntent)
                                .setGroup("gliko_live_timer_standalone")
                                .setGroupSummary(false)
                                .setSortKey("0_live_timer")
                                .setPriority(androidx.core.app.NotificationCompat.PRIORITY_HIGH)
                                .setCategory(androidx.core.app.NotificationCompat.CATEGORY_ALARM)
                                .setVisibility(androidx.core.app.NotificationCompat.VISIBILITY_PUBLIC);

                        android.graphics.Bitmap statusIcon = NightscoutFetcher.createStatusBarTimerBitmap(appContext, mins, false);
                        if (statusIcon != null) {
                            updateBuilder.setSmallIcon(androidx.core.graphics.drawable.IconCompat.createWithBitmap(statusIcon));
                        } else {
                            updateBuilder.setSmallIcon(R.drawable.ic_stat_name);
                        }

                        android.graphics.Bitmap pillIcon = NightscoutFetcher.createPillBadgeBitmap(appContext, mins + " min", false);
                        if (pillIcon != null) {
                            updateBuilder.setLargeIcon(pillIcon);
                        }

                        nm.notify(notificationId, updateBuilder.build());

                        long msToNextMin = remainingMs % 60000L;
                        if (msToNextMin <= 0) msToNextMin = 60000L;
                        long nextTickMs = Math.min(msToNextMin + 200L, Math.min(remainingMs, 15000L));
                        if (nextTickMs <= 0) nextTickMs = 1000L;
                        getTimerHandler().postDelayed(this, nextTickMs);
                    }
                } catch (Exception ignored) {}
            }
        };

        long remainingMs = targetTime - System.currentTimeMillis();
        if (remainingMs <= 500) {
            getTimerHandler().post(timerCompletionRunnable);
        } else {
            long msToNextMin = remainingMs % 60000L;
            if (msToNextMin <= 0) msToNextMin = 60000L;
            long nextTickMs = Math.min(msToNextMin + 200L, Math.min(remainingMs, 15000L));
            if (nextTickMs <= 0) nextTickMs = 1000L;
            getTimerHandler().postDelayed(timerCompletionRunnable, nextTickMs);
        }
    }

    public static void stopLiveTimerStatic(Context context, int notificationId) {
        if (timerCompletionRunnable != null) {
            getTimerHandler().removeCallbacks(timerCompletionRunnable);
            timerCompletionRunnable = null;
        }
        if (context != null) {
            try {
                android.content.SharedPreferences prefs = context.getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
                prefs.edit()
                        .putLong("last_completed_prebolus_timestamp", System.currentTimeMillis())
                        .putLong("last_active_prebolus_target", 0)
                        .apply();
            } catch (Exception ignored) {}
            android.app.NotificationManager notificationManager = (android.app.NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (notificationManager != null) {
                notificationManager.cancel(notificationId);
            }
        }
    }

    @PluginMethod
    public void stopLiveTimer(PluginCall call) {
        int notificationId = call.getInt("id", 777);
        stopLiveTimerStatic(getContext(), notificationId);
        call.resolve();
    }

    @PluginMethod
    public void syncAlertPreferences(PluginCall call) {
        try {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
            android.content.SharedPreferences.Editor editor = prefs.edit();

            if (call.hasOption("hypoEnabled")) {
                editor.putBoolean("widget_hypo_alerts_enabled", call.getBoolean("hypoEnabled", true));
            }
            if (call.hasOption("hyperEnabled")) {
                editor.putBoolean("widget_hyper_alerts_enabled", call.getBoolean("hyperEnabled", true));
            }
            if (call.hasOption("targetMin")) {
                editor.putString("widget_target_min", String.valueOf(call.getInt("targetMin", 70)));
            }
            if (call.hasOption("targetMax")) {
                editor.putString("widget_target_max", String.valueOf(call.getInt("targetMax", 180)));
            }
            if (call.hasOption("discreetHapticsEnabled")) {
                editor.putBoolean("discreet_haptics_enabled", call.getBoolean("discreetHapticsEnabled", false));
            }
            if (call.hasOption("betaProgramEnabled")) {
                editor.putBoolean("betaProgramEnabled", call.getBoolean("betaProgramEnabled", false));
                android.content.SharedPreferences glikoPrefs = getContext().getSharedPreferences("GlikoPrefs", Context.MODE_PRIVATE);
                glikoPrefs.edit().putBoolean("betaProgramEnabled", call.getBoolean("betaProgramEnabled", false)).apply();
            }
            editor.apply();
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void getLastAlertInfo(PluginCall call) {
        try {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
            long lastAlertTime = prefs.getLong("widget_last_alert_time", 0);
            String lastAlertType = prefs.getString("widget_last_alert_type", "");
            JSObject ret = new JSObject();
            ret.put("lastAlertTime", lastAlertTime);
            ret.put("lastAlertType", lastAlertType);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void triggerNativeGlucoseAlert(PluginCall call) {
        try {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
            boolean hypoEnabled = prefs.getBoolean("widget_hypo_alerts_enabled", true);
            boolean hyperEnabled = prefs.getBoolean("widget_hyper_alerts_enabled", true);

            String title = call.getString("title", "Alert Glikemii");
            String body = call.getString("body", "Sprawdź poziom cukru");
            boolean isHigh = call.getBoolean("isHigh", false);
            int value = call.getInt("value", 0);

            if (isHigh && !hyperEnabled) {
                android.util.Log.d("NotificationBridge", "Hyper alert ignored - disabled in preferences");
                call.resolve();
                return;
            }
            if (!isHigh && !hypoEnabled) {
                android.util.Log.d("NotificationBridge", "Hypo alert ignored - disabled in preferences");
                call.resolve();
                return;
            }

            long lastAlertTime = prefs.getLong("widget_last_alert_time", 0);
            long nowMs = System.currentTimeMillis();
            String currentType = isHigh ? "hyper" : "hypo";
            String lastType = prefs.getString("widget_last_alert_type", "");

            // Deduplikacja: Jeśli ten sam typ alertu został wyzwolony w ciągu ostatnich 10 minut, nie dubluj
            if (currentType.equals(lastType) && (nowMs - lastAlertTime < 10 * 60 * 1000)) {
                android.util.Log.d("NotificationBridge", "Duplicate alert suppressed: " + currentType + " already triggered " + ((nowMs - lastAlertTime) / 1000) + "s ago");
                call.resolve();
                return;
            }

            prefs.edit()
                .putString("widget_last_alert_type", currentType)
                .putLong("widget_last_alert_time", nowMs)
                .apply();

            android.app.NotificationManager manager = (android.app.NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                    try {
                        String[] oldChannels = {"glucose_alerts", "glucose_alerts_v2", "glucose_alerts_v10", "glucose_alerts_v11", "glucose_alerts_v12", "glucose_alerts_v13", "glucose_alerts_v14", "glucose_alerts_v15", "glucose_alerts_v16", "glucose_alerts_v17", "glucose_alerts_v20"};
                        for (String ch : oldChannels) {
                            manager.deleteNotificationChannel(ch);
                        }
                    } catch (Exception ignored) {}

                    android.app.NotificationChannel alertChannel = new android.app.NotificationChannel(
                            "gliko_glucose_alerts_v25",
                            "🚨 Alerty Glikemii (Hipo / Hiper)",
                            android.app.NotificationManager.IMPORTANCE_HIGH
                    );
                    alertChannel.setDescription("Głośne alarmy wysokiego i niskiego poziomu cukru z unikalnym dźwiękiem MP3");

                    android.net.Uri alarmSound = android.net.Uri.parse("android.resource://" + getContext().getPackageName() + "/" + R.raw.status_clear);
                    android.media.AudioAttributes audioAttributes = new android.media.AudioAttributes.Builder()
                            .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .setUsage(android.media.AudioAttributes.USAGE_ALARM)
                            .build();
                    alertChannel.setSound(alarmSound, audioAttributes);
                    alertChannel.enableVibration(true);
                    alertChannel.setVibrationPattern(new long[]{0, 500, 200, 500, 200, 500});
                    alertChannel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
                    alertChannel.setBypassDnd(true);
                    manager.createNotificationChannel(alertChannel);
                }

                Intent intentDefault = new Intent(getContext(), MainActivity.class);
                intentDefault.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                android.app.PendingIntent pendingIntentDefault = android.app.PendingIntent.getActivity(
                        getContext(),
                        200 + (int)(System.currentTimeMillis() % 10000),
                        intentDefault,
                        android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE
                );

                android.net.Uri soundUri = android.net.Uri.parse("android.resource://" + getContext().getPackageName() + "/" + R.raw.status_clear);

                androidx.core.app.NotificationCompat.Builder builder = new androidx.core.app.NotificationCompat.Builder(getContext(), "gliko_glucose_alerts_v25")
                        .setSmallIcon(R.drawable.ic_stat_name)
                        .setContentTitle(title)
                        .setContentText(body)
                        .setStyle(new androidx.core.app.NotificationCompat.BigTextStyle().bigText(body))
                        .setPriority(androidx.core.app.NotificationCompat.PRIORITY_HIGH)
                        .setCategory(androidx.core.app.NotificationCompat.CATEGORY_ALARM)
                        .setVisibility(androidx.core.app.NotificationCompat.VISIBILITY_PUBLIC)
                        .setAutoCancel(true)
                        .setOnlyAlertOnce(false)
                        .setSound(soundUri)
                        .setVibrate(new long[]{0, 500, 200, 500, 200, 500})
                        .setContentIntent(pendingIntentDefault);

                manager.notify(2, builder.build());
            }
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void getMaterialYouColors(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
                Context context = getContext();
                int c50 = context.getColor(android.R.color.system_accent1_50);
                int c100 = context.getColor(android.R.color.system_accent1_100);
                int c200 = context.getColor(android.R.color.system_accent1_200);
                int c300 = context.getColor(android.R.color.system_accent1_300);
                int c400 = context.getColor(android.R.color.system_accent1_400);
                int c500 = context.getColor(android.R.color.system_accent1_500);
                int c600 = context.getColor(android.R.color.system_accent1_600);
                int c700 = context.getColor(android.R.color.system_accent1_700);
                int c800 = context.getColor(android.R.color.system_accent1_800);
                int c900 = context.getColor(android.R.color.system_accent1_900);
                int c950 = context.getColor(android.R.color.system_accent1_1000);

                ret.put("supported", true);
                ret.put("color50", String.format("#%06X", (0xFFFFFF & c50)));
                ret.put("color100", String.format("#%06X", (0xFFFFFF & c100)));
                ret.put("color200", String.format("#%06X", (0xFFFFFF & c200)));
                ret.put("color300", String.format("#%06X", (0xFFFFFF & c300)));
                ret.put("color400", String.format("#%06X", (0xFFFFFF & c400)));
                ret.put("color500", String.format("#%06X", (0xFFFFFF & c500)));
                ret.put("color600", String.format("#%06X", (0xFFFFFF & c600)));
                ret.put("color700", String.format("#%06X", (0xFFFFFF & c700)));
                ret.put("color800", String.format("#%06X", (0xFFFFFF & c800)));
                ret.put("color900", String.format("#%06X", (0xFFFFFF & c900)));
                ret.put("color950", String.format("#%06X", (0xFFFFFF & c950)));
            } else {
                ret.put("supported", false);
            }
        } catch (Exception e) {
            ret.put("supported", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void isBatteryOptimizationIgnored(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
                boolean isIgnored = pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
                ret.put("isIgnored", isIgnored);
            } else {
                ret.put("isIgnored", true);
            }
        } catch (Exception e) {
            ret.put("isIgnored", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimization(PluginCall call) {
        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
                if (pm != null && !pm.isIgnoringBatteryOptimizations(getContext().getPackageName())) {
                    Intent intent = new Intent();
                    intent.setAction(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                    intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(intent);
                }
            }
            call.resolve();
        } catch (Exception e) {
            // Fallback: otwórz ogólny ekran ustawień baterii
            try {
                Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(fallback);
                call.resolve();
            } catch (Exception ex) {
                call.reject("Nie udało się otworzyć ustawień baterii: " + ex.getMessage());
            }
        }
    }

    @PluginMethod
    public void setSystemBarColors(PluginCall call) {
        String statusBarColorHex = call.getString("statusBarColor");
        String navigationBarColorHex = call.getString("navigationBarColor");
        Boolean isDark = call.getBoolean("isDark", true);

        if (getActivity() == null) {
            call.reject("Activity is null");
            return;
        }

        getActivity().runOnUiThread(() -> {
            try {
                Window window = getActivity().getWindow();
                WindowInsetsControllerCompat controller =
                    new WindowInsetsControllerCompat(window, window.getDecorView());

                if (statusBarColorHex != null && !statusBarColorHex.isEmpty()) {
                    int color = Color.parseColor(statusBarColorHex);
                    window.setStatusBarColor(color);
                }

                if (navigationBarColorHex != null && !navigationBarColorHex.isEmpty()) {
                    int color = Color.parseColor(navigationBarColorHex);
                    window.setNavigationBarColor(color);
                }

                boolean lightIcons = isDark != null && isDark;
                // If lightIcons is true (dark theme), appearanceLight should be false (white icons)
                controller.setAppearanceLightStatusBars(!lightIcons);
                controller.setAppearanceLightNavigationBars(!lightIcons);

                call.resolve();
            } catch (Exception e) {
                call.reject("Failed to set bar colors: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void speakGlucose(PluginCall call) {
        try {
            boolean force = call.getBoolean("force", true);
            String glucose = call.getString("glucose", null);
            String trend = call.getString("trend", null);
            String delta = call.getString("delta", null);
            String lang = call.getString("lang", null);
            if (lang != null && !lang.trim().isEmpty()) {
                android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoPrefs", Context.MODE_PRIVATE);
                prefs.edit().putString("app_language", lang.trim()).apply();
            }
            VoiceReadoutHelper.speakGlucose(getContext(), force, glucose, trend, delta, lang);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to speak glucose: " + e.getMessage());
        }
    }

    @PluginMethod
    public void isHeadphonesConnected(PluginCall call) {
        try {
            boolean connected = VoiceReadoutHelper.isHeadphonesConnected(getContext());
            JSObject ret = new JSObject();
            ret.put("connected", connected);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to check headphones: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setVoiceReadoutEnabled(PluginCall call) {
        try {
            boolean enabled = call.getBoolean("enabled", true);
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoPrefs", Context.MODE_PRIVATE);
            prefs.edit().putBoolean("voice_readout_enabled", enabled).apply();
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to set voice readout preference: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setVoiceReadoutTriggers(PluginCall call) {
        try {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoPrefs", Context.MODE_PRIVATE);
            android.content.SharedPreferences.Editor editor = prefs.edit();
            if (call.hasOption("powerBtn")) {
                editor.putBoolean("voice_power_btn_enabled", call.getBoolean("powerBtn", true));
            }
            if (call.hasOption("earphoneBtn")) {
                editor.putBoolean("voice_earphone_btn_enabled", call.getBoolean("earphoneBtn", true));
            }
            editor.apply();
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to set voice readout triggers: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getVoiceReadoutTriggers(PluginCall call) {
        try {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("GlikoPrefs", Context.MODE_PRIVATE);
            boolean powerBtn = prefs.getBoolean("voice_power_btn_enabled", true);
            boolean earphoneBtn = prefs.getBoolean("voice_earphone_btn_enabled", true);
            JSObject ret = new JSObject();
            ret.put("powerBtn", powerBtn);
            ret.put("earphoneBtn", earphoneBtn);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to get voice readout triggers: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openDreamSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_DREAM_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            try {
                // Alternatywa: Ustawienia wyświetlacza, jeśli dana nakładka nie ma dedykowanego widoku wygaszacza
                Intent fallback = new Intent(Settings.ACTION_DISPLAY_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(fallback);
                call.resolve();
            } catch (Exception ex) {
                call.reject("Failed to open dream settings: " + ex.getMessage());
            }
        }
    }
}
