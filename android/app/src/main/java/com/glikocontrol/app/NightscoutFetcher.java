package com.glikocontrol.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.media.AudioAttributes;
import android.net.Uri;
import android.widget.RemoteViews;

import androidx.core.app.NotificationCompat;
import androidx.core.graphics.drawable.IconCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import android.database.sqlite.SQLiteDatabase;
import android.database.Cursor;
import android.content.ContentValues;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import android.os.PowerManager;

public class NightscoutFetcher {

    private static String getSha1(String input) {
        if (input == null || input.isEmpty()) return "";
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] messageDigest = md.digest(input.getBytes("UTF-8"));
            StringBuilder hexString = new StringBuilder();
            for (byte b : messageDigest) {
                String hex = Integer.toHexString(0xff & b);
                if (hex.length() == 1) hexString.append('0');
                hexString.append(hex);
            }
            return hexString.toString();
        } catch (Exception e) {
            return input;
        }
    }

    public static void scheduleNextUpdate(Context context) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;
        Intent intent = new Intent(context, GlucoseWidget.class);
        intent.setAction("com.glikocontrol.app.ACTION_AUTO_UPDATE");

        PendingIntent pendingIntent = PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        long now = System.currentTimeMillis();
        long delayMs = 300000L; // Fallback: 5 minut
        try {
            SharedPreferences prefs = context.getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
            long lastEntryTs = prefs.getLong("widget_last_entry_ts", 0L);
            if (lastEntryTs > 0L) {
                long ageMs = now - lastEntryTs;
                long expectedIntervalMs = 5 * 60 * 1000L;
                long bufferMs = 15 * 1000L;
                if (ageMs >= 0 && ageMs < expectedIntervalMs + 10 * 1000L) {
                    long untilNext = expectedIntervalMs + bufferMs - ageMs;
                    delayMs = Math.max(20 * 1000L, Math.min(untilNext, expectedIntervalMs + bufferMs));
                } else if (ageMs >= expectedIntervalMs + 10 * 1000L && ageMs < 12 * 60 * 1000L) {
                    delayMs = 40 * 1000L; // Tryb łapania spóźnionego odczytu co 40s
                } else if (ageMs >= 12 * 60 * 1000L && ageMs < 20 * 60 * 1000L) {
                    delayMs = 120 * 1000L; // Chwilowy brak sygnału (12–20 min) -> co 2 min
                } else {
                    delayMs = 300 * 1000L; // Rozgrzewanie sensora (>20 min) / długi brak danych -> co 5 min
                }
            }
        } catch (Exception ignored) {}

        long triggerAtMillis = now + delayMs;
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
            if (alarmManager.canScheduleExactAlarms()) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
            }
        } else {
            alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
        }
    }

    private static String getTrendArrow(String dir) {
        if (dir == null) return "";
        switch(dir) {
            case "DoubleUp": return "↑↑";
            case "SingleUp": return "↑";
            case "FortyFiveUp": return "↗";
            case "Flat": return "→";
            case "FortyFiveDown": return "↘";
            case "SingleDown": return "↓";
            case "DoubleDown": return "↓↓";
            default: return "";
        }
    }

    private static Bitmap drawChart(JSONArray entries, int targetMin, int targetMax) {
        int width = 1000;
        int height = 420;
        try {
            Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);

            // Tło karty wykresu z zaokrąglonymi rogami
            RectF cardRect = new RectF(1f, 1f, width - 1f, height - 1f);
            Paint cardBgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            cardBgPaint.setStyle(Paint.Style.FILL);
            cardBgPaint.setColor(Color.parseColor("#0F172A"));
            canvas.drawRoundRect(cardRect, 26f, 26f, cardBgPaint);

            Paint cardBorderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            cardBorderPaint.setStyle(Paint.Style.STROKE);
            cardBorderPaint.setStrokeWidth(2f);
            cardBorderPaint.setColor(Color.parseColor("#2A475569"));
            canvas.drawRoundRect(cardRect, 26f, 26f, cardBorderPaint);

            Path clipPath = new Path();
            clipPath.addRoundRect(cardRect, 26f, 26f, Path.Direction.CW);
            canvas.save();
            canvas.clipPath(clipPath);

            float padLeft = 68f;
            float padRight = 32f;
            float padTop = 34f;
            float padBottom = 42f;
            float plotW = width - padLeft - padRight;
            float plotH = height - padTop - padBottom;

            int n = entries.length();
            int[] rawSgv = new int[n];
            long[] rawTs = new long[n];
            int count = 0;

            int minSgv = Math.max(40, targetMin - 15);
            int maxSgv = Math.max(200, targetMax + 35);
            int peakVal = Integer.MIN_VALUE;
            int peakIdx = -1;

            // Nightscout zwraca wpisy od najnowszego (0) do najstarszego (n-1)
            for (int i = n - 1; i >= 0; i--) {
                try {
                    JSONObject obj = entries.getJSONObject(i);
                    int sgv = obj.getInt("sgv");
                    long ts = obj.has("date") ? obj.optLong("date", 0L) : obj.optLong("mills", 0L);
                    rawSgv[count] = sgv;
                    rawTs[count] = ts;
                    if (sgv < minSgv) minSgv = Math.max(30, sgv - 12);
                    if (sgv > maxSgv) maxSgv = sgv + 18;
                    if (sgv > peakVal) {
                        peakVal = sgv;
                        peakIdx = count;
                    }
                    count++;
                } catch (Exception ignored) {}
            }

            if (count == 0) {
                canvas.restore();
                return bitmap;
            }

            float rangeY = Math.max(40f, (float) (maxSgv - minSgv));

            // Funkcja mapująca glikemię na Y wewnątrz obszaru wykresu
            float topTargetY = padTop + plotH - (((targetMax - minSgv) / rangeY) * plotH);
            float bottomTargetY = padTop + plotH - (((targetMin - minSgv) / rangeY) * plotH);
            topTargetY = Math.max(padTop, Math.min(padTop + plotH, topTargetY));
            bottomTargetY = Math.max(padTop, Math.min(padTop + plotH, bottomTargetY));

            // Strefa docelowa TIR
            Paint rangePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            rangePaint.setColor(Color.parseColor("#1822C55E"));
            canvas.drawRect(padLeft, topTargetY, width - padRight, bottomTargetY, rangePaint);

            // Przerywane linie granic TIR
            Paint highLimitPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            highLimitPaint.setStyle(Paint.Style.STROKE);
            highLimitPaint.setStrokeWidth(2f);
            highLimitPaint.setColor(Color.parseColor("#55F59E0B"));
            highLimitPaint.setPathEffect(new DashPathEffect(new float[]{10f, 8f}, 0f));
            canvas.drawLine(padLeft, topTargetY, width - padRight, topTargetY, highLimitPaint);

            Paint lowLimitPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            lowLimitPaint.setStyle(Paint.Style.STROKE);
            lowLimitPaint.setStrokeWidth(2f);
            lowLimitPaint.setColor(Color.parseColor("#55EF4444"));
            lowLimitPaint.setPathEffect(new DashPathEffect(new float[]{10f, 8f}, 0f));
            canvas.drawLine(padLeft, bottomTargetY, width - padRight, bottomTargetY, lowLimitPaint);

            // Etykiety osi Y (targetMax, targetMin)
            Paint axisPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            axisPaint.setTextSize(20f);
            axisPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
            axisPaint.setTextAlign(Paint.Align.RIGHT);

            axisPaint.setColor(Color.parseColor("#B0FBBF24"));
            canvas.drawText(String.valueOf(targetMax), padLeft - 10f, topTargetY + 7f, axisPaint);

            axisPaint.setColor(Color.parseColor("#B0F87171"));
            canvas.drawText(String.valueOf(targetMin), padLeft - 10f, bottomTargetY + 7f, axisPaint);

            // Pozycje X (czasowe jeśli dostępne, inaczej równomierny krok)
            boolean hasValidTime = rawTs[0] > 1_000_000_000_000L && rawTs[count - 1] > rawTs[0];
            float[] ptsX = new float[count];
            float[] ptsY = new float[count];

            long firstTs = rawTs[0];
            long spanTs = hasValidTime ? Math.max(60_000L, rawTs[count - 1] - firstTs) : 1L;
            float stepX = plotW / Math.max(1, count - 1);

            for (int i = 0; i < count; i++) {
                if (hasValidTime) {
                    ptsX[i] = padLeft + ((float) (rawTs[i] - firstTs) / (float) spanTs) * plotW;
                } else {
                    ptsX[i] = padLeft + i * stepX;
                }
                ptsY[i] = padTop + plotH - (((rawSgv[i] - minSgv) / rangeY) * plotH);
            }

            // Pionowe linie pomocnicze i etykiety godzinowe na dole
            if (hasValidTime) {
                Paint gridPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
                gridPaint.setStyle(Paint.Style.STROKE);
                gridPaint.setStrokeWidth(1.5f);
                gridPaint.setColor(Color.parseColor("#1A94A3B8"));

                Paint timePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
                timePaint.setTextSize(19f);
                timePaint.setColor(Color.parseColor("#94A3B8"));
                timePaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.NORMAL));

                SimpleDateFormat timeFmt = new SimpleDateFormat("HH:mm", Locale.getDefault());
                float[] fractions = new float[]{0f, 0.5f, 1f};
                for (int f = 0; f < fractions.length; f++) {
                    float frac = fractions[f];
                    float gx = padLeft + frac * plotW;
                    if (f == 1) {
                        canvas.drawLine(gx, padTop, gx, padTop + plotH, gridPaint);
                    }
                    long labelTs = firstTs + (long) (spanTs * frac);
                    String label = (f == 2) ? "Teraz" : timeFmt.format(new Date(labelTs));
                    if (f == 0) timePaint.setTextAlign(Paint.Align.LEFT);
                    else if (f == 1) timePaint.setTextAlign(Paint.Align.CENTER);
                    else timePaint.setTextAlign(Paint.Align.RIGHT);
                    canvas.drawText(label, gx, height - 13f, timePaint);
                }
            }

            // Budowanie gładkiej krzywej Beziera
            Path path = new Path();
            Path fillPath = new Path();
            path.moveTo(ptsX[0], ptsY[0]);
            fillPath.moveTo(ptsX[0], padTop + plotH);
            fillPath.lineTo(ptsX[0], ptsY[0]);

            for (int i = 0; i < count - 1; i++) {
                float x1 = ptsX[i];
                float y1 = ptsY[i];
                float x2 = ptsX[i + 1];
                float y2 = ptsY[i + 1];
                float cx = (x1 + x2) / 2f;
                path.cubicTo(cx, y1, cx, y2, x2, y2);
                fillPath.cubicTo(cx, y1, cx, y2, x2, y2);
            }

            fillPath.lineTo(ptsX[count - 1], padTop + plotH);
            fillPath.close();

            // Gradient wypełnienia pod krzywą
            LinearGradient fillGrad = new LinearGradient(
                0f, padTop, 0f, padTop + plotH,
                new int[]{
                    Color.parseColor("#4438BDF8"),
                    Color.parseColor("#2222C55E"),
                    Color.parseColor("#000F172A")
                },
                new float[]{0f, 0.55f, 1f},
                Shader.TileMode.CLAMP
            );
            Paint fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            fillPaint.setStyle(Paint.Style.FILL);
            fillPaint.setShader(fillGrad);
            canvas.drawPath(fillPath, fillPaint);

            // Gradient linii wg stref (bursztyn/czerwony powyżej targetMax, zielony/cyjan w TIR, czerwony poniżej targetMin)
            float pHigh = Math.max(0.01f, Math.min(0.98f, (topTargetY - padTop) / plotH));
            float pLow = Math.max(pHigh + 0.01f, Math.min(0.99f, (bottomTargetY - padTop) / plotH));
            LinearGradient lineGrad = new LinearGradient(
                0f, padTop, 0f, padTop + plotH,
                new int[]{
                    Color.parseColor("#F59E0B"),
                    Color.parseColor("#F59E0B"),
                    Color.parseColor("#34D399"),
                    Color.parseColor("#22C55E"),
                    Color.parseColor("#EF4444"),
                    Color.parseColor("#EF4444")
                },
                new float[]{
                    0f,
                    Math.max(0f, pHigh - 0.02f),
                    Math.min(1f, pHigh + 0.02f),
                    Math.max(0f, pLow - 0.02f),
                    Math.min(1f, pLow + 0.02f),
                    1f
                },
                Shader.TileMode.CLAMP
            );

            Paint linePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            linePaint.setStrokeWidth(6.5f);
            linePaint.setStrokeCap(Paint.Cap.ROUND);
            linePaint.setStrokeJoin(Paint.Join.ROUND);
            linePaint.setStyle(Paint.Style.STROKE);
            linePaint.setShader(lineGrad);
            canvas.drawPath(path, linePaint);

            // Etykieta szczytu jeśli różni się od ostatniego punktu i jest wyraźna
            if (peakIdx >= 0 && peakIdx < count - 2 && peakVal > targetMax) {
                Paint peakPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
                peakPaint.setColor(Color.parseColor("#FBBF24"));
                peakPaint.setTextSize(19f);
                peakPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
                peakPaint.setTextAlign(Paint.Align.CENTER);
                float px = Math.max(padLeft + 24f, Math.min(width - padRight - 24f, ptsX[peakIdx]));
                float py = Math.max(padTop + 2f, ptsY[peakIdx] - 12f);
                canvas.drawText(String.valueOf(peakVal), px, py, peakPaint);
            }

            // Bieżący punkt końcowy z poświatą
            float lastX = ptsX[count - 1];
            float lastY = ptsY[count - 1];
            int lastSgv = rawSgv[count - 1];
            int lastColor = Color.parseColor("#22C55E");
            if (lastSgv < targetMin || lastSgv > targetMax + 40) lastColor = Color.parseColor("#EF4444");
            else if (lastSgv > targetMax) lastColor = Color.parseColor("#F59E0B");

            Paint haloPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            haloPaint.setStyle(Paint.Style.FILL);
            haloPaint.setColor(lastColor);
            haloPaint.setAlpha(65);
            canvas.drawCircle(lastX, lastY, 20f, haloPaint);

            Paint lastDotPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            lastDotPaint.setStyle(Paint.Style.FILL);
            lastDotPaint.setColor(lastColor);
            canvas.drawCircle(lastX, lastY, 10f, lastDotPaint);

            Paint strokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            strokePaint.setStyle(Paint.Style.STROKE);
            strokePaint.setStrokeWidth(3.5f);
            strokePaint.setColor(Color.WHITE);
            canvas.drawCircle(lastX, lastY, 10f, strokePaint);

            canvas.restore();
            return bitmap;
        } catch (Exception e) {
            android.util.Log.e("GlikoControlWidget", "Błąd rysowania wykresu: " + e.getMessage(), e);
            return null;
        }
    }

    private static void checkAndTriggerAlert(Context context, int sgv, int targetMin, int targetMax, String entryId, long entryTime) {
        SharedPreferences prefs = context.getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
        
        // Zabezpieczenie na wypadek wyłączenia wszystkich powiadomień
        boolean hypoEnabled = prefs.getBoolean("widget_hypo_alerts_enabled", true);
        boolean hyperEnabled = prefs.getBoolean("widget_hyper_alerts_enabled", true);
        
        String currentViolation = null;
        if (sgv < targetMin && hypoEnabled) {
            currentViolation = "hypo";
        } else if (sgv > targetMax && hyperEnabled) {
            currentViolation = "hyper";
        }
        
        if (currentViolation == null) {
            // Cukier wrócił do normy - czyścimy śledzenie alertów
            SharedPreferences.Editor editor = prefs.edit();
            editor.remove("widget_last_alert_type");
            editor.remove("widget_last_alert_time");
            editor.apply();
            return;
        }
        
        String lastViolation = prefs.getString("widget_last_alert_type", null);
        long lastAlertTime = prefs.getLong("widget_last_alert_time", 0);
        long nowMs = System.currentTimeMillis();
        
        boolean shouldAlert = false;
        boolean isReminder = false;
        
        // Unikalny klucz dla pomiaru, by nie alarmować o tym samym odczycie wiele razy
        String notifiedKey = "widget_notified_" + (entryId != null && !entryId.isEmpty() ? entryId : String.valueOf(entryTime));
        boolean wasAlreadyNotified = prefs.getBoolean(notifiedKey, false);
        
        if (!wasAlreadyNotified) {
            if (currentViolation.equals(lastViolation)) {
                // To samo przekroczenie normy trwa. Przypominamy co 30 minut.
                double minutesSinceLastAlert = (double) (nowMs - lastAlertTime) / (60 * 1000);
                if (minutesSinceLastAlert >= 30) {
                    shouldAlert = true;
                    isReminder = true;
                }
            } else {
                // Nowe przekroczenie normy (lub zmiana hypo <-> hyper), alarmujemy natychmiast
                shouldAlert = true;
                isReminder = false;
            }
        }
        
        if (shouldAlert) {
            SharedPreferences.Editor editor = prefs.edit();
            editor.putBoolean(notifiedKey, true);
            editor.putString("widget_last_alert_type", currentViolation);
            editor.putLong("widget_last_alert_time", nowMs);
            editor.apply();
            
            String alertTitle;
            String alertBody;
            
            if (currentViolation.equals("hypo")) {
                if (isReminder) {
                    alertTitle = "⏳ PRZYPOMNIENIE: Cukier nadal niski (Hipoglikemia)!";
                    alertBody = "Twoja glikemia od ponad 30 minut utrzymuje się poniżej normy. Aktualny odczyt: " + sgv + " mg/dL. Zjedz szybko węglowodany proste!";
                } else {
                    alertTitle = "🚨 NISKI POZIOM CUKRU (Hipoglikemia)!";
                    alertBody = "Twoja glikemia wynosi " + sgv + " mg/dL, co jest poniżej bezpiecznej granicy " + targetMin + " mg/dL. Zjedz szybko węglowodany proste!";
                }
            } else {
                if (isReminder) {
                    alertTitle = "⏳ PRZYPOMNIENIE: Cukier nadal wysoki (Hiperglikemia)!";
                    alertBody = "Twoja glikemia od ponad 30 minut utrzymuje się powyżej normy. Aktualny odczyt: " + sgv + " mg/dL. Rozważ podanie korekty insuliną.";
                } else {
                    alertTitle = "⚠️ WYSOKI POZIOM CUKRU (Hiperglikemia)!";
                    alertBody = "Twoja glikemia wynosi " + sgv + " mg/dL, co przewyższa bezpieczną granicę " + targetMax + " mg/dL. Rozważ korektę insuliną.";
                }
            }
            
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                // Upewniamy się, że głośny kanał powiadomień istnieje i ma skonfigurowany dźwięk w systemie Android
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                    try {
                        String[] oldChannels = {"glucose_alerts", "glucose_alerts_v2", "glucose_alerts_v10", "glucose_alerts_v11", "glucose_alerts_v12", "glucose_alerts_v13", "glucose_alerts_v14", "glucose_alerts_v15", "glucose_alerts_v16", "glucose_alerts_v17", "glucose_alerts_v20"};
                        for (String ch : oldChannels) {
                            manager.deleteNotificationChannel(ch);
                        }
                    } catch (Exception ignored) {}

                    NotificationChannel alertChannel = new NotificationChannel(
                            "gliko_glucose_alerts_v25",
                            "🚨 Alerty Glikemii (Hipo / Hiper)",
                            NotificationManager.IMPORTANCE_HIGH
                    );
                    alertChannel.setDescription("Głośne alarmy wysokiego i niskiego poziomu cukru z unikalnym dźwiękiem MP3");
                    
                    Uri alarmSound = Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.status_clear);
                    AudioAttributes audioAttributes = new AudioAttributes.Builder()
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .build();
                    alertChannel.setSound(alarmSound, audioAttributes);
                    alertChannel.enableVibration(true);
                    alertChannel.setVibrationPattern(new long[]{0, 500, 200, 500, 200, 500});
                    alertChannel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
                    alertChannel.setBypassDnd(true);
                    
                    manager.createNotificationChannel(alertChannel);
                }
                
                Intent intentDefault = new Intent(context, MainActivity.class);
                intentDefault.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                PendingIntent pendingIntentDefault = PendingIntent.getActivity(
                        context, 
                        200 + (int)(System.currentTimeMillis() % 10000), 
                        intentDefault, 
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                
                Uri soundUri = Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.status_clear);

                NotificationCompat.Builder builder = new NotificationCompat.Builder(context, "gliko_glucose_alerts_v25")
                        .setSmallIcon(R.drawable.ic_stat_name)
                        .setContentTitle(alertTitle)
                        .setContentText(alertBody)
                        .setStyle(new NotificationCompat.BigTextStyle().bigText(alertBody))
                        .setPriority(NotificationCompat.PRIORITY_HIGH)
                        .setCategory(NotificationCompat.CATEGORY_ALARM)
                        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                        .setAutoCancel(true)
                        .setOnlyAlertOnce(false)
                        .setSound(soundUri)
                        .setVibrate(new long[]{0, 500, 200, 500, 200, 500})
                        .setContentIntent(pendingIntentDefault);
                
                // Używamy ID 2, by nie zastępować ciągłego powiadomienia (ciągłe ma ID 1)
                manager.notify(2, builder.build());
            }
        }
    }

    private static void triggerDiscreetHapticIfNeeded(Context context, int sgv, int targetMin, int targetMax, String dir, int delta, String entryId, long entryTime) {
        try {
            SharedPreferences prefs = context.getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
            if (!prefs.getBoolean("discreet_haptics_enabled", false)) {
                return;
            }

            String entryKey = (entryId != null && !entryId.isEmpty()) ? entryId : String.valueOf(entryTime);
            String lastKey = prefs.getString("discreet_haptic_last_key", "");
            if (entryKey.equals(lastKey)) {
                return;
            }

            String patternType = null;
            if (sgv < targetMin) {
                patternType = "low";
            } else if ("DoubleUp".equals(dir) || "DoubleDown".equals(dir) || Math.abs(delta) >= 15) {
                patternType = "rapid_change";
            } else if (sgv > targetMax) {
                patternType = "high";
            }

            if (patternType != null) {
                prefs.edit().putString("discreet_haptic_last_key", entryKey).apply();
                AndroidHapticPlugin.triggerDiscreetPattern(context, patternType);
            }
        } catch (Exception ignored) {}
    }

    public static Bitmap createPillBadgeBitmap(Context context, String text, boolean isReady) {
        try {
            // Kwadratowa bitmapa wysokiej rozdzielczości (384x384), aby Android SystemUI nie przycinał i nie rozmywał ikony
            int size = 384;
            Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);

            float center = size / 2.0f;
            float radius = (size / 2.0f) - 12.0f;

            Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.DITHER_FLAG);
            bgPaint.setShader(new android.graphics.LinearGradient(
                0, 0, size, size,
                isReady ? Color.parseColor("#10B981") : Color.parseColor("#0EA5E9"),
                isReady ? Color.parseColor("#059669") : Color.parseColor("#4F46E5"),
                android.graphics.Shader.TileMode.CLAMP
            ));
            bgPaint.setStyle(Paint.Style.FILL);
            canvas.drawCircle(center, center, radius, bgPaint);

            Paint ringPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            ringPaint.setColor(Color.argb(55, 255, 255, 255));
            ringPaint.setStyle(Paint.Style.STROKE);
            ringPaint.setStrokeWidth(8.0f);
            canvas.drawCircle(center, center, radius - 4.0f, ringPaint);

            Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
            textPaint.setColor(Color.WHITE);
            textPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
            textPaint.setTextAlign(Paint.Align.CENTER);

            String clean = text != null ? text.trim() : "";
            int spaceIdx = clean.indexOf(' ');
            if (!isReady && spaceIdx > 0) {
                String mainPart = clean.substring(0, spaceIdx);
                String unitPart = clean.substring(spaceIdx + 1).toUpperCase();

                textPaint.setTextSize(mainPart.length() >= 3 ? 116f : 138f);
                Paint.FontMetrics fmMain = textPaint.getFontMetrics();
                float mainBaseline = center - 6f - (fmMain.ascent + fmMain.descent) / 2f - 28f;
                canvas.drawText(mainPart, center, mainBaseline, textPaint);

                Paint unitPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
                unitPaint.setColor(Color.argb(225, 255, 255, 255));
                unitPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
                unitPaint.setTextAlign(Paint.Align.CENTER);
                unitPaint.setTextSize(54f);
                Paint.FontMetrics fmUnit = unitPaint.getFontMetrics();
                float unitBaseline = center + 68f - (fmUnit.ascent + fmUnit.descent) / 2f;
                canvas.drawText(unitPart, center, unitBaseline, unitPaint);
            } else {
                textPaint.setTextSize(clean.length() >= 4 ? 96f : 132f);
                Paint.FontMetrics fm = textPaint.getFontMetrics();
                float baseline = center - (fm.ascent + fm.descent) / 2f;
                canvas.drawText(clean, center, baseline, textPaint);
            }

            return bitmap;
        } catch (Exception e) {
            return null;
        }
    }

    public static Bitmap createStatusBarTimerBitmap(Context context, int remainingMinutes, boolean isReady) {
        try {
            int size = 96;
            Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);

            // Android Status Bar SmallIcon wymaga przezroczystego tła (tylko kanał ALPHA).
            // Wypełnienie kolorem powoduje wyświetlenie jednolitej białej kropki.
            // Rysujemy same wyraziste białe cyfry na przezroczystym tle.
            Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            textPaint.setColor(Color.WHITE);
            textPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
            textPaint.setTextAlign(Paint.Align.CENTER);

            String displayText;
            if (isReady) {
                displayText = "OK";
                textPaint.setTextSize(56);
            } else if (remainingMinutes >= 100) {
                displayText = "99";
                textPaint.setTextSize(54);
            } else {
                displayText = String.valueOf(Math.max(1, remainingMinutes));
                textPaint.setTextSize(remainingMinutes >= 10 ? 64 : 76);
            }

            Paint.FontMetrics fm = textPaint.getFontMetrics();
            float baseline = (size - fm.bottom - fm.top) / 2.0f;
            canvas.drawText(displayText, size / 2.0f, baseline, textPaint);

            return bitmap;
        } catch (Exception e) {
            return null;
        }
    }

    public static void checkAndTriggerPumpBolusTimer(Context context, String nsUrl, String secret, int currentSgv, String trendArrow) {
        if (nsUrl == null || nsUrl.isEmpty()) return;
        try {
            String fetchUrl = nsUrl;
            if (fetchUrl.endsWith("/")) fetchUrl = fetchUrl.substring(0, fetchUrl.length() - 1);
            fetchUrl += "/api/v1/treatments.json?count=5";
            if (secret != null && !secret.isEmpty() && secret.contains("-")) {
                fetchUrl += "&token=" + secret;
            }

            URL url = new URL(fetchUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Android; Mobile)");
            if (secret != null && !secret.isEmpty() && !secret.contains("-")) {
                String secretHeader = secret.length() == 40 ? secret : getSha1(secret);
                conn.setRequestProperty("api-secret", secretHeader);
            }
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);

            int status = conn.getResponseCode();
            if (status == 200) {
                BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder response = new StringBuilder();
                String inputLine;
                while ((inputLine = in.readLine()) != null) {
                    response.append(inputLine);
                }
                in.close();

                JSONArray treatments = new JSONArray(response.toString());
                if (treatments.length() > 0) {
                    long now = System.currentTimeMillis();
                    SharedPreferences prefs = context.getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
                    String lastNotifiedId = prefs.getString("last_notified_pump_bolus_id", "");

                    for (int i = 0; i < treatments.length(); i++) {
                        JSONObject t = treatments.getJSONObject(i);
                        String eventType = t.optString("eventType", "").toLowerCase();
                        double insulin = t.optDouble("insulin", 0);
                        double carbs = t.optDouble("carbs", 0);
                        
                        long timestamp = t.optLong("mills", 0);
                        if (timestamp == 0) timestamp = t.optLong("timestamp", 0);
                        if (timestamp == 0) timestamp = t.optLong("created_at_ms", 0);
                        if (timestamp == 0) {
                            String createdStr = t.optString("created_at", "");
                            if (!createdStr.isEmpty()) {
                                try {
                                    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                                        timestamp = java.time.OffsetDateTime.parse(createdStr).toInstant().toEpochMilli();
                                    } else {
                                        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSZ", Locale.US);
                                        Date d = iso.parse(createdStr);
                                        if (d != null) timestamp = d.getTime();
                                    }
                                } catch(Exception ignored){}
                            }
                        }

                        if (timestamp <= 0) continue;

                        long ageMs = now - timestamp;
                        // Jeśli bolus nastąpił w ciągu ostatnich 30 minut i dawka >= 0.3j lub z węglowodanami:
                        if (ageMs >= 0 && ageMs < 30 * 60 * 1000L && (insulin >= 0.3 || carbs > 0 || eventType.contains("bolus"))) {
                            long lastCompletedPrebolus = prefs.getLong("last_completed_prebolus_timestamp", 0);
                            long lastActiveTarget = prefs.getLong("last_active_prebolus_target", 0);

                            // Jeśli ten bolus był w pobliżu ukończonego stopera (w ciągu 45 min) lub stoper został niedawno zakończony:
                            if (lastCompletedPrebolus > 0 && ((now - lastCompletedPrebolus < 45 * 60 * 1000L) || Math.abs(timestamp - lastCompletedPrebolus) < 45 * 60 * 1000L)) {
                                continue;
                            }
                            // Jeśli stoper jest już aktywny i odlicza:
                            if (now < lastActiveTarget) {
                                continue;
                            }

                            String bolusId = t.optString("_id", String.valueOf(timestamp));
                            if (!bolusId.equals(lastNotifiedId)) {
                                prefs.edit()
                                        .putString("last_notified_pump_bolus_id", bolusId)
                                        .putLong("last_active_prebolus_target", timestamp + (20 * 60 * 1000L))
                                        .apply();

                                // Precyzyjny czas oczekiwania zgodny z frontendem preBolusService
                                int waitMinutes = 10;
                                if (currentSgv > 0) {
                                    if (currentSgv < 80) waitMinutes = 0;
                                    else if (currentSgv < 100) waitMinutes = 5;
                                    else if (currentSgv <= 130) waitMinutes = 10;
                                    else if (currentSgv <= 160) waitMinutes = 12;
                                    else if (currentSgv <= 200) waitMinutes = 18;
                                    else if (currentSgv <= 250) waitMinutes = 22;
                                    else waitMinutes = 25;
                                }

                                if ("↑".equals(trendArrow) || "⇈".equals(trendArrow) || "↗".equals(trendArrow)) waitMinutes += 3;
                                else if ("↓".equals(trendArrow) || "⇊".equals(trendArrow) || "↘".equals(trendArrow)) waitMinutes -= 3;

                                waitMinutes = Math.max(0, Math.min(35, waitMinutes));
                                long targetTime = timestamp + (waitMinutes * 60 * 1000L);
                                long remainingMs = targetTime - now;

                                if (remainingMs > 0) {
                                    // Uruchamiamy natywny stoper na pasku Androida
                                    NotificationManager notificationManager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                                    if (notificationManager != null) {
                                        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                                            NotificationChannel channel = new NotificationChannel(
                                                    "gliko_meal_timer_v1",
                                                    "Odliczanie do posiłku (Timer)",
                                                    NotificationManager.IMPORTANCE_HIGH
                                            );
                                            channel.setDescription("Wyświetla biegnący stoper odliczający czas do posiłku na pasku stanu");
                                            channel.setShowBadge(true);
                                            channel.enableVibration(true);
                                            channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
                                            notificationManager.createNotificationChannel(channel);
                                        }

                                        Intent appIntent = new Intent(context, MainActivity.class);
                                        appIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                                        PendingIntent pendingIntent = PendingIntent.getActivity(
                                                context,
                                                777,
                                                appIntent,
                                                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                                        );

                                        boolean isDone = remainingMs <= 500;
                                        int remainingMinutes = isDone ? 0 : (int) Math.max(1, Math.ceil(remainingMs / 60000.0));
                                        String pillText = isDone ? "JEŚĆ!" : remainingMinutes + " min";
                                        Bitmap pillIcon = createPillBadgeBitmap(context, pillText, isDone);
                                        Bitmap statusIcon = createStatusBarTimerBitmap(context, remainingMinutes, isDone);

                                        String unitsStr = insulin > 0 ? String.format(Locale.US, " (%.1fj)", insulin) : "";
                                        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, "gliko_meal_timer_v1")
                                                .setContentTitle(isDone ? "Odliczanie zakończone ⏱️" : "Odliczanie w toku ⏱️")
                                                .setContentText(isDone ? "Czas jest orientacyjny — sprawdź aktualny odczyt cukru." : "Zarejestrowano wpis z pompy" + unitsStr + ". Odliczanie w toku (czas orientacyjny)...")
                                                .setUsesChronometer(!isDone)
                                                .setChronometerCountDown(!isDone)
                                                .setWhen(isDone ? 0 : targetTime)
                                                .setShowWhen(!isDone)
                                                .setOngoing(!isDone)
                                                .setAutoCancel(isDone)
                                                .setOnlyAlertOnce(true)
                                                .setContentIntent(pendingIntent)
                                                .setGroup("gliko_live_timer_standalone")
                                                .setGroupSummary(false)
                                                .setSortKey("0_live_timer")
                                                .setPriority(NotificationCompat.PRIORITY_HIGH)
                                                .setCategory(NotificationCompat.CATEGORY_ALARM)
                                                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);

                                        if (statusIcon != null) {
                                            builder.setSmallIcon(androidx.core.graphics.drawable.IconCompat.createWithBitmap(statusIcon));
                                        } else {
                                            builder.setSmallIcon(R.drawable.ic_stat_name);
                                        }

                                        if (pillIcon != null) {
                                            builder.setLargeIcon(pillIcon);
                                        }

                                        notificationManager.notify(777, builder.build());

                                        if (!isDone) {
                                            NotificationBridgePlugin.scheduleTimerCompletionStatic(context, 777, targetTime, pendingIntent);
                                        }
                                    }
                                }
                                break;
                            }
                        }
                    }
                }
            }
        } catch (Exception e) {
            android.util.Log.w("GlikoControlWidget", "Błąd sprawdzania bolusów w tle: " + e.getMessage());
        }
    }

    public static double calculateLocalIob(Context context, double diaHours) {
        double totalIob = 0.0;
        long now = System.currentTimeMillis();
        long diaMs = (long) (diaHours * 60.0 * 60.0 * 1000.0);
        java.util.Set<Long> processedBuckets = new java.util.HashSet<>();

        // 1. Z lokalnej bazy SQLite (bolusy zapisane w aplikacji lub z Nightscout)
        try {
            java.io.File dbFile = context.getDatabasePath("glikocontrol_dbSQLite.db");
            if (dbFile.exists()) {
                SQLiteDatabase db = SQLiteDatabase.openDatabase(dbFile.getPath(), null, SQLiteDatabase.OPEN_READONLY);
                long minTs = now - diaMs;
                Cursor cursor = db.rawQuery(
                    "SELECT timestamp, payload FROM application_logs WHERE type = 'bolus' AND timestamp >= ? ORDER BY timestamp DESC",
                    new String[]{String.valueOf(minTs)}
                );
                if (cursor != null) {
                    while (cursor.moveToNext()) {
                        long ts = cursor.getLong(0);
                        String payloadStr = cursor.getString(1);
                        double val = 0.0;
                        if (payloadStr != null && !payloadStr.isEmpty()) {
                            try {
                                JSONObject obj = new JSONObject(payloadStr);
                                val = obj.optDouble("value", obj.optDouble("insulin", 0.0));
                                long pTs = obj.optLong("timestamp", 0);
                                if (pTs > 0) ts = pTs;
                            } catch (Exception ignored) {}
                        }
                        if (val > 0 && ts <= now && (now - ts) < diaMs) {
                            long bucket = ts / 120000L; // 2-minutowa precyzja deduplikacji jak w utils.ts
                            if (!processedBuckets.contains(bucket)) {
                                processedBuckets.add(bucket);
                                double x = (double) (now - ts) / (double) diaMs;
                                double decay = Math.max(0.0, 1.0 - (3.0 * x * x - 2.0 * x * x * x));
                                totalIob += val * decay;
                            }
                        }
                    }
                    cursor.close();
                }
                db.close();
            }
        } catch (Exception ignored) {}

        // 2. Z bufora xDrip+ treatment_history w SharedPreferences
        try {
            SharedPreferences prefs = context.getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
            String hist = prefs.getString("treatment_history", "");
            if (hist != null && !hist.isEmpty()) {
                String[] items = hist.split("\\|");
                for (int i = items.length - 1; i >= 0; i--) {
                    String[] parts = items[i].split(";");
                    if (parts.length >= 3) {
                        try {
                            double val = Double.parseDouble(parts[0]);
                            long ts = Long.parseLong(parts[2]);
                            if (val > 0 && ts <= now && (now - ts) < diaMs) {
                                long bucket = ts / 120000L;
                                if (!processedBuckets.contains(bucket)) {
                                    processedBuckets.add(bucket);
                                    double x = (double) (now - ts) / (double) diaMs;
                                    double decay = Math.max(0.0, 1.0 - (3.0 * x * x - 2.0 * x * x * x));
                                    totalIob += val * decay;
                                }
                            }
                        } catch (Exception ignored) {}
                    }
                }
            }
        } catch (Exception ignored) {}

        return totalIob;
    }

    private static double fetchIobFromTreatments(String nsUrl, String secret, double diaHours) {
        double totalIob = 0.0;
        try {
            if (nsUrl == null || nsUrl.isEmpty()) return 0.0;
            String baseUrl = nsUrl.endsWith("/") ? nsUrl.substring(0, nsUrl.length() - 1) : nsUrl;
            String fetchUrl = baseUrl + "/api/v1/treatments.json?count=25";
            if (secret != null && !secret.isEmpty() && secret.contains("-")) {
                fetchUrl += "&token=" + secret;
            }

            URL url = new URL(fetchUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Android; Mobile)");
            if (secret != null && !secret.isEmpty() && !secret.contains("-")) {
                String secretHeader = secret.length() == 40 ? secret : getSha1(secret);
                conn.setRequestProperty("api-secret", secretHeader);
            }
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);

            int status = conn.getResponseCode();
            if (status == HttpURLConnection.HTTP_MOVED_TEMP
                || status == HttpURLConnection.HTTP_MOVED_PERM
                || status == HttpURLConnection.HTTP_SEE_OTHER) {
                String newUrl = conn.getHeaderField("Location");
                conn = (HttpURLConnection) new URL(newUrl).openConnection();
                conn.setRequestMethod("GET");
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Android; Mobile)");
                if (secret != null && !secret.isEmpty() && !secret.contains("-")) {
                    String secretHeader = secret.length() == 40 ? secret : getSha1(secret);
                    conn.setRequestProperty("api-secret", secretHeader);
                }
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                status = conn.getResponseCode();
            }

            if (status == 200) {
                BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder response = new StringBuilder();
                String inputLine;
                while ((inputLine = in.readLine()) != null) {
                    response.append(inputLine);
                }
                in.close();

                JSONArray treatments = new JSONArray(response.toString());
                long now = System.currentTimeMillis();
                long diaMs = (long) (diaHours * 60.0 * 60.0 * 1000.0);
                java.util.Set<Long> processedBuckets = new java.util.HashSet<>();

                for (int i = 0; i < treatments.length(); i++) {
                    JSONObject t = treatments.getJSONObject(i);
                    double insulin = t.optDouble("insulin", 0.0);
                    if (insulin > 0) {
                        long ts = t.optLong("mills", 0);
                        if (ts <= 0) {
                            String createdAt = t.optString("created_at", "");
                            if (!createdAt.isEmpty()) {
                                try {
                                    SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
                                    sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
                                    Date d = sdf.parse(createdAt);
                                    if (d != null) ts = d.getTime();
                                } catch (Exception e) {
                                    try {
                                        SimpleDateFormat sdf2 = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
                                        sdf2.setTimeZone(TimeZone.getTimeZone("UTC"));
                                        Date d2 = sdf2.parse(createdAt);
                                        if (d2 != null) ts = d2.getTime();
                                    } catch (Exception ignored) {}
                                }
                            }
                        }
                        if (ts > 0 && ts <= now && (now - ts) < diaMs) {
                            long bucket = ts / 120000L;
                            if (!processedBuckets.contains(bucket)) {
                                processedBuckets.add(bucket);
                                double x = (double) (now - ts) / (double) diaMs;
                                double decay = Math.max(0.0, 1.0 - (3.0 * x * x - 2.0 * x * x * x));
                                totalIob += insulin * decay;
                            }
                        }
                    }
                }
            }
        } catch (Exception e) {
            android.util.Log.w("GlikoControlWidget", "Błąd wyliczania IOB z treatments: " + e.getMessage());
        }
        return totalIob;
    }

    private static String fetchLatestIob(Context context, String nsUrl, String secret) {
        Double devicestatusIob = null;
        try {
            if (nsUrl != null && !nsUrl.isEmpty()) {
                String baseUrl = nsUrl.endsWith("/") ? nsUrl.substring(0, nsUrl.length() - 1) : nsUrl;
                String fetchUrl = baseUrl + "/api/v1/devicestatus.json?count=10";
                if (secret != null && !secret.isEmpty() && secret.contains("-")) {
                    fetchUrl += "&token=" + secret;
                }

                URL url = new URL(fetchUrl);
                HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Android; Mobile)");
                if (secret != null && !secret.isEmpty() && !secret.contains("-")) {
                    String secretHeader = secret.length() == 40 ? secret : getSha1(secret);
                    conn.setRequestProperty("api-secret", secretHeader);
                }
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);

                int status = conn.getResponseCode();
                if (status == HttpURLConnection.HTTP_MOVED_TEMP
                    || status == HttpURLConnection.HTTP_MOVED_PERM
                    || status == HttpURLConnection.HTTP_SEE_OTHER) {
                    String newUrl = conn.getHeaderField("Location");
                    conn = (HttpURLConnection) new URL(newUrl).openConnection();
                    conn.setRequestMethod("GET");
                    conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Android; Mobile)");
                    if (secret != null && !secret.isEmpty() && !secret.contains("-")) {
                        String secretHeader = secret.length() == 40 ? secret : getSha1(secret);
                        conn.setRequestProperty("api-secret", secretHeader);
                    }
                    conn.setConnectTimeout(6000);
                    conn.setReadTimeout(6000);
                    status = conn.getResponseCode();
                }

                if (status == 200) {
                    BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                    StringBuilder response = new StringBuilder();
                    String inputLine;
                    while ((inputLine = in.readLine()) != null) {
                        response.append(inputLine);
                    }
                    in.close();

                    JSONArray arr = new JSONArray(response.toString());
                    Double devicestatusCob = null;
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject ds = arr.getJSONObject(i);
                        Double candidate = null;

                        if (devicestatusCob == null) {
                            if (ds.has("openaps") && !ds.isNull("openaps")) {
                                JSONObject openaps = ds.optJSONObject("openaps");
                                if (openaps != null && openaps.has("cob") && !openaps.isNull("cob")) {
                                    double numCob = openaps.optDouble("cob", Double.NaN);
                                    if (!Double.isNaN(numCob)) devicestatusCob = Math.max(0.0, numCob);
                                }
                            }
                            if (devicestatusCob == null && ds.has("loop") && !ds.isNull("loop")) {
                                JSONObject loop = ds.optJSONObject("loop");
                                if (loop != null && loop.has("cob") && !loop.isNull("cob")) {
                                    JSONObject cobObj = loop.optJSONObject("cob");
                                    if (cobObj != null && cobObj.has("cob")) {
                                        double numCob = cobObj.optDouble("cob", Double.NaN);
                                        if (!Double.isNaN(numCob)) devicestatusCob = Math.max(0.0, numCob);
                                    }
                                }
                            }
                            if (devicestatusCob == null && ds.has("cob") && !ds.isNull("cob")) {
                                double numCob = ds.optDouble("cob", Double.NaN);
                                if (!Double.isNaN(numCob)) devicestatusCob = Math.max(0.0, numCob);
                            }
                        }

                        if (ds.has("pump") && !ds.isNull("pump")) {
                            JSONObject pump = ds.optJSONObject("pump");
                            if (pump != null && pump.has("iob") && !pump.isNull("iob")) {
                                JSONObject iobObj = pump.optJSONObject("iob");
                                if (iobObj != null) {
                                    if (iobObj.has("bolusiob") && !iobObj.isNull("bolusiob")) {
                                        candidate = iobObj.optDouble("bolusiob");
                                    } else if (iobObj.has("iob") && !iobObj.isNull("iob")) {
                                        candidate = iobObj.optDouble("iob");
                                    }
                                } else {
                                    double num = pump.optDouble("iob", Double.NaN);
                                    if (!Double.isNaN(num)) candidate = num;
                                }
                            }
                        }

                        if (candidate == null && ds.has("openaps") && !ds.isNull("openaps")) {
                            JSONObject openaps = ds.optJSONObject("openaps");
                            if (openaps != null && openaps.has("iob") && !openaps.isNull("iob")) {
                                JSONObject iobObj = openaps.optJSONObject("iob");
                                if (iobObj != null && iobObj.has("iob") && !iobObj.isNull("iob")) {
                                    candidate = iobObj.optDouble("iob");
                                } else {
                                    double num = openaps.optDouble("iob", Double.NaN);
                                    if (!Double.isNaN(num)) candidate = num;
                                }
                            }
                        }

                        if (candidate == null && ds.has("loop") && !ds.isNull("loop")) {
                            JSONObject loop = ds.optJSONObject("loop");
                            if (loop != null && loop.has("iob") && !loop.isNull("iob")) {
                                JSONObject iobObj = loop.optJSONObject("iob");
                                if (iobObj != null && iobObj.has("iob") && !iobObj.isNull("iob")) {
                                    candidate = iobObj.optDouble("iob");
                                }
                            }
                        }

                        if (candidate == null && ds.has("iob") && !ds.isNull("iob")) {
                            double directIob = ds.optDouble("iob", Double.NaN);
                            if (!Double.isNaN(directIob)) {
                                candidate = directIob;
                            }
                        }

                        if (candidate != null && !Double.isNaN(candidate)) {
                            devicestatusIob = Math.max(0.0, candidate);
                            break;
                        }
                    }
                    if (devicestatusCob != null) {
                        context.getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE)
                                .edit()
                                .putString("widget_cob", String.valueOf(Math.round(devicestatusCob)))
                                .apply();
                    }
                }
            }
        } catch (Exception e) {
            android.util.Log.w("GlikoControlWidget", "Błąd pobierania IOB z devicestatus: " + e.getMessage());
        }

        double localIob = calculateLocalIob(context, 4.0);
        if (devicestatusIob != null) {
            // Jeśli devicestatus zgłasza 0, ale mamy świeże bolusy lokalne lub w treatments, weź wyższą wartość
            if (devicestatusIob == 0.0 && localIob > 0.05) {
                return String.format(Locale.US, "%.2f", localIob);
            }
            return String.format(Locale.US, "%.2f", devicestatusIob);
        }

        // Brak devicestatus IOB -> wyliczamy z Nightscout treatments.json + lokalnej bazy
        double treatmentsIob = fetchIobFromTreatments(nsUrl, secret, 4.0);
        double bestIob = Math.max(treatmentsIob, localIob);
        return String.format(Locale.US, "%.2f", Math.max(0.0, bestIob));
    }

    public static void fetchAndUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        new Thread(() -> {
            PowerManager.WakeLock wakeLock = null;
            try {
                try {
                    PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                    if (pm != null) {
                        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "glikocontrol:nightscout_fetcher_wakelock");
                        wakeLock.acquire(45000); // Max 45 sekund na pobranie
                    }
                } catch (Exception ignored) {}

                SharedPreferences prefs = context.getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
                String nsUrl = prefs.getString("widget_ns_url", "");
                String secret = prefs.getString("widget_ns_secret", "");
            
            int targetMin = 70;
            int targetMax = 140;
            try { targetMin = Integer.parseInt(prefs.getString("widget_target_min", "70")); } catch(Exception ignored) {}
            try { targetMax = Integer.parseInt(prefs.getString("widget_target_max", "140")); } catch(Exception ignored) {}

            String glucose = "---";
            String arrow = "";
            String deltaStr = "---";
            String time = "Brak danych";
            String iobStr = prefs.getString("widget_iob", "");
            int color = Color.WHITE;
            Bitmap chartBitmap = null;

            // Zapisujemy URL do logów diagnostycznych na starcie synchronizacji
            SharedPreferences.Editor diagEditor = prefs.edit();
            diagEditor.putString("widget_last_sync_url_used", nsUrl != null ? nsUrl : "");
            diagEditor.apply();

            if (nsUrl != null && !nsUrl.isEmpty()) {
                String fetchUrl = nsUrl;
                try {
                    if (fetchUrl.endsWith("/")) fetchUrl = fetchUrl.substring(0, fetchUrl.length() - 1);
                    fetchUrl += "/api/v1/entries.json?count=36";
                    
                    if (secret != null && !secret.isEmpty() && secret.contains("-")) {
                        fetchUrl += "&token=" + secret;
                    }

                    URL url = new URL(fetchUrl);
                    HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Android; Mobile)");
                    if (secret != null && !secret.isEmpty() && !secret.contains("-")) {
                        String secretHeader = secret.length() == 40 ? secret : getSha1(secret);
                        conn.setRequestProperty("api-secret", secretHeader);
                    }
                    conn.setConnectTimeout(10000);
                    conn.setReadTimeout(10000);

                    int status = conn.getResponseCode();
                    if (status == HttpURLConnection.HTTP_MOVED_TEMP 
                        || status == HttpURLConnection.HTTP_MOVED_PERM 
                        || status == HttpURLConnection.HTTP_SEE_OTHER) {
                        String newUrl = conn.getHeaderField("Location");
                        conn = (HttpURLConnection) new URL(newUrl).openConnection();
                        conn.setRequestMethod("GET");
                        conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Android; Mobile)");
                        if (secret != null && !secret.isEmpty() && !secret.contains("-")) {
                            String secretHeader = secret.length() == 40 ? secret : getSha1(secret);
                            conn.setRequestProperty("api-secret", secretHeader);
                        }
                        conn.setConnectTimeout(10000);
                        conn.setReadTimeout(10000);
                        status = conn.getResponseCode();
                    }

                    if (status == 200) {
                        BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                        StringBuilder response = new StringBuilder();
                        String inputLine;
                        while ((inputLine = in.readLine()) != null) {
                            response.append(inputLine);
                        }
                        in.close();

                        JSONArray jsonArray = new JSONArray(response.toString());
                        if (jsonArray.length() > 0) {
                            JSONObject latest = jsonArray.getJSONObject(0);
                            if (latest.has("sgv")) {
                                int sgv = latest.getInt("sgv");
                                glucose = String.valueOf(sgv);
                                
                                String dir = latest.optString("direction", "");
                                arrow = getTrendArrow(dir);

                                if (sgv < targetMin) {
                                    color = Color.parseColor("#EF4444");
                                } else if (sgv <= targetMax) {
                                    color = Color.parseColor("#22C55E");
                                } else if (sgv <= targetMax + 40) {
                                    color = Color.parseColor("#F59E0B");
                                } else {
                                    color = Color.parseColor("#EF4444");
                                }

                                int delta = 0;
                                if (jsonArray.length() > 1) {
                                    JSONObject prev = jsonArray.getJSONObject(1);
                                    if (prev.has("sgv")) {
                                        delta = sgv - prev.getInt("sgv");
                                        deltaStr = (delta > 0 ? "+" : "") + delta;
                                    }
                                }

                                long timestamp = latest.optLong("date", System.currentTimeMillis());
                                SimpleDateFormat sdf = new SimpleDateFormat("HH:mm", Locale.getDefault());
                                time = sdf.format(new Date(timestamp));
                                
                                // Sprawdzanie i generowanie alarmów w tle (niskiego/wysokiego cukru)
                                checkAndTriggerAlert(context, sgv, targetMin, targetMax, latest.optString("_id", ""), timestamp);

                                // Dyskretne wibracje kieszonkowe (2x krotkie, 1x dlugie, 3x szybkie)
                                triggerDiscreetHapticIfNeeded(context, sgv, targetMin, targetMax, dir, delta, latest.optString("_id", ""), timestamp);
                                
                                // Sprawdzanie bolusów z pompy i start stopera przedposiłkowego w tle
                                checkAndTriggerPumpBolusTimer(context, nsUrl, secret, sgv, arrow);

                                // Pobieranie aktualnej ilości aktywnej insuliny (IOB) z devicestatus lub treatments/SQLite
                                String fetchedIob = fetchLatestIob(context, nsUrl, secret);
                                if (fetchedIob != null && !fetchedIob.isEmpty()) {
                                    iobStr = fetchedIob;
                                }
                                
                                // Zapisywanie najnowszych danych do SharedPreferences
                                SharedPreferences.Editor editor = prefs.edit();
                                editor.putString("widget_glucose", glucose);
                                editor.putString("widget_arrow", arrow);
                                editor.putString("widget_delta", deltaStr);
                                editor.putString("widget_time", time);
                                editor.putLong("widget_last_entry_ts", timestamp);
                                if (fetchedIob != null && !fetchedIob.isEmpty()) {
                                    editor.putString("widget_iob", fetchedIob);
                                    editor.putLong("widget_iob_ts", System.currentTimeMillis());
                                }
                                editor.putString("widget_last_sync_time", new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault()).format(new Date()));
                                editor.putString("widget_last_sync_status", "SUCCESS");
                                editor.putString("widget_last_sync_error", "");
                                editor.putInt("widget_last_sync_code", status);
                                editor.putString("widget_last_sync_url_used", fetchUrl);
                                editor.apply();

                                // NATYWNY ZAPIS DO CAPACITOR SQLITE
                                try {
                                    java.io.File dbFile = context.getDatabasePath("glikocontrol_dbSQLite.db");
                                    if (dbFile.exists()) {
                                        SQLiteDatabase db = SQLiteDatabase.openDatabase(dbFile.getPath(), null, SQLiteDatabase.OPEN_READWRITE);
                                        // Zapisujemy najnowszy (lub kilka najnowszych z tablicy) by zasilic pętle glikemii
                                        for (int i=0; i<Math.min(jsonArray.length(), 5); i++) {
                                            JSONObject entry = jsonArray.getJSONObject(i);
                                            int val = entry.optInt("sgv", 0);
                                            long ts = entry.optLong("date", 0);
                                            String nsId = entry.optString("_id", "");
                                            String trend = entry.optString("direction", "");
                                            
                                            // Konstruujemy uproszczony LogEntry w formacie JSON
                                            JSONObject logPayload = new JSONObject();
                                            logPayload.put("id", nsId);
                                            logPayload.put("nsId", nsId);
                                            logPayload.put("timestamp", ts);
                                            logPayload.put("value", val);
                                            logPayload.put("glucose", val);
                                            logPayload.put("type", "glucose");
                                            logPayload.put("trend", getTrendArrow(trend));
                                            
                                            if (i < jsonArray.length() - 1) {
                                                JSONObject prevEntry = jsonArray.getJSONObject(i+1);
                                                int prevSgv = prevEntry.optInt("sgv", 0);
                                                logPayload.put("delta", val - prevSgv);
                                            } else {
                                                logPayload.put("delta", 0);
                                            }

                                            ContentValues values = new ContentValues();
                                            values.put("id", nsId);
                                            values.put("timestamp", ts);
                                            values.put("type", "glucose");
                                            values.put("payload", logPayload.toString());
                                            values.put("is_synced", 0);

                                            db.insertWithOnConflict("application_logs", null, values, SQLiteDatabase.CONFLICT_REPLACE);
                                        }
                                        db.close();
                                    }
                                } catch (Exception dbEx) {
                                    android.util.Log.e("GlikoControlWidget", "Błąd natywnego zapisu do SQLite", dbEx);
                                }

                                // EWALUACJA GLIKOSENSE ML W HEADLESS WEBVIEW
                                if (GlikoForegroundService.headlessWebView != null) {
                                    final String finalJsonStr = jsonArray.toString().replace("'", "\\'");
                                    new android.os.Handler(android.os.Looper.getMainLooper()).post(new Runnable() {
                                        @Override
                                        public void run() {
                                            GlikoForegroundService.headlessWebView.evaluateJavascript(
                                                "if(window.runPrediction) { window.runPrediction('" + finalJsonStr + "'); }",
                                                null
                                            );
                                        }
                                    });
                                }

                                // Rysuj wykres!
                                chartBitmap = drawChart(jsonArray, targetMin, targetMax);
                            }
                        }
                    } else {
                        android.util.Log.w("GlikoControlWidget", "Błąd pobierania danych. Status HTTP: " + status + " dla: " + fetchUrl);
                        SharedPreferences.Editor editor = prefs.edit();
                        editor.putString("widget_last_sync_time", new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault()).format(new Date()));
                        editor.putString("widget_last_sync_status", "ERROR");
                        editor.putString("widget_last_sync_error", "Błąd serwera. Status HTTP: " + status);
                        editor.putInt("widget_last_sync_code", status);
                        editor.apply();
                    }
                } catch (Exception e) {
                    android.util.Log.e("GlikoControlWidget", "Wyjątek podczas pobierania danych: " + e.getMessage(), e);
                    SharedPreferences.Editor editor = prefs.edit();
                    editor.putString("widget_last_sync_time", new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault()).format(new Date()));
                    editor.putString("widget_last_sync_status", "ERROR");
                    editor.putString("widget_last_sync_error", "Wyjątek: " + e.getClass().getSimpleName() + " - " + e.getMessage());
                    editor.putInt("widget_last_sync_code", -1);
                    editor.apply();
                }
            } else {
                android.util.Log.i("GlikoControlWidget", "Brak adresu Nightscout w ustawieniach.");
                glucose = prefs.getString("widget_glucose", "---");
                arrow = prefs.getString("widget_arrow", "");
                deltaStr = prefs.getString("widget_delta", "---");
                time = prefs.getString("widget_time", "Brak danych");
                double localIob = calculateLocalIob(context, 4.0);
                long iobTs = prefs.getLong("widget_iob_ts", 0);
                boolean hasFreshNotifIob = (System.currentTimeMillis() - iobTs) < 20 * 60 * 1000L;
                if (localIob > 0.01 || !hasFreshNotifIob) {
                    iobStr = String.format(Locale.US, "%.2f", Math.max(0.0, localIob));
                    prefs.edit().putString("widget_iob", iobStr).apply();
                }
                try {
                    int val = Integer.parseInt(glucose);
                    if (val < targetMin || val > targetMax + 40) color = Color.parseColor("#EF4444");
                    else if (val <= targetMax) color = Color.parseColor("#22C55E");
                    else color = Color.parseColor("#F59E0B");
                } catch(Exception ignored) {}

                SharedPreferences.Editor editor = prefs.edit();
                editor.putString("widget_last_sync_time", new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault()).format(new Date()));
                editor.putString("widget_last_sync_status", "NO_URL");
                editor.putString("widget_last_sync_error", "Brak skonfigurowanego adresu serwera w ustawieniach.");
                editor.putInt("widget_last_sync_code", 0);
                editor.apply();
            }

            AppWidgetManager widgetManager = AppWidgetManager.getInstance(context);

            // --- 1. Aktualizacja małego widżetu (Standard 2x2) ---
            int[] smallWidgetIds = widgetManager.getAppWidgetIds(new ComponentName(context, GlucoseWidget.class));
            if (smallWidgetIds != null && smallWidgetIds.length > 0) {
                RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.glucose_widget);
                views.setTextViewText(R.id.widget_glucose_val, glucose);
                views.setTextColor(R.id.widget_glucose_val, color);
                views.setTextViewText(R.id.widget_glucose_arrow, arrow);
                views.setTextColor(R.id.widget_glucose_arrow, color);
                views.setTextViewText(R.id.widget_glucose_delta, deltaStr + " mg/dL");
                views.setTextViewText(R.id.widget_glucose_time, time);
                Intent intentMain = new Intent(context, MainActivity.class);
                PendingIntent pendingIntent = PendingIntent.getActivity(context, 0, intentMain, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                views.setOnClickPendingIntent(R.id.widget_glucose_val, pendingIntent);
                widgetManager.updateAppWidget(smallWidgetIds, views);
            }
            
            // --- 1a. Aktualizacja małego widżetu (Kwiat 2x2) ---
            int[] flowerIds = widgetManager.getAppWidgetIds(new ComponentName(context, GlucoseFlowerWidget.class));
            if (flowerIds != null && flowerIds.length > 0) {
                RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.glucose_widget_flower);
                views.setTextViewText(R.id.widget_glucose_val, glucose);
                views.setTextColor(R.id.widget_glucose_val, color);
                views.setTextViewText(R.id.widget_glucose_arrow, arrow);
                views.setTextColor(R.id.widget_glucose_arrow, color);
                views.setTextViewText(R.id.widget_glucose_delta, deltaStr + " mg/dL");
                views.setTextViewText(R.id.widget_glucose_time, time);
                Intent intentMain = new Intent(context, MainActivity.class);
                PendingIntent pendingIntent = PendingIntent.getActivity(context, 100, intentMain, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                views.setOnClickPendingIntent(R.id.widget_glucose_val, pendingIntent);
                widgetManager.updateAppWidget(flowerIds, views);
            }

            // --- 1b. Aktualizacja małego widżetu (Pastylka 2x2) ---
            int[] pillIds = widgetManager.getAppWidgetIds(new ComponentName(context, GlucosePillWidget.class));
            if (pillIds != null && pillIds.length > 0) {
                RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.glucose_widget_pill);
                views.setTextViewText(R.id.widget_glucose_val, glucose);
                views.setTextColor(R.id.widget_glucose_val, color);
                views.setTextViewText(R.id.widget_glucose_arrow, arrow);
                views.setTextColor(R.id.widget_glucose_arrow, color);
                views.setTextViewText(R.id.widget_glucose_delta, deltaStr + " mg/dL");
                views.setTextViewText(R.id.widget_glucose_time, time);
                Intent intentMain = new Intent(context, MainActivity.class);
                PendingIntent pendingIntent = PendingIntent.getActivity(context, 101, intentMain, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                views.setOnClickPendingIntent(R.id.widget_glucose_val, pendingIntent);
                widgetManager.updateAppWidget(pillIds, views);
            }

            // --- 1c. Aktualizacja widżetu Cukier + IOB (2x2) ---
            int[] iobWidgetIds = widgetManager.getAppWidgetIds(new ComponentName(context, GlucoseIobWidget.class));
            if (iobWidgetIds != null && iobWidgetIds.length > 0) {
                RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.glucose_widget_iob);
                views.setTextViewText(R.id.widget_glucose_val, glucose);
                views.setTextColor(R.id.widget_glucose_val, color);
                views.setTextViewText(R.id.widget_glucose_arrow, arrow);
                views.setTextColor(R.id.widget_glucose_arrow, color);
                views.setTextViewText(R.id.widget_glucose_delta, deltaStr + " mg/dL");
                views.setTextViewText(R.id.widget_glucose_time, time);

                String iobDisplay = (iobStr != null && !iobStr.isEmpty() && !"---".equals(iobStr))
                        ? iobStr + " j"
                        : "0.00 j";
                views.setTextViewText(R.id.widget_iob_val, iobDisplay);

                Intent intentMain = new Intent(context, MainActivity.class);
                PendingIntent pendingIntent = PendingIntent.getActivity(context, 102, intentMain, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                views.setOnClickPendingIntent(R.id.widget_iob_container, pendingIntent);
                widgetManager.updateAppWidget(iobWidgetIds, views);
            }

            // --- Aktualizacja widżetu skrótu Aparat AI (1x1) ---
            ComponentName cameraWidgetName = new ComponentName(context, AiCameraWidget.class);
            int[] cameraWidgetIds = widgetManager.getAppWidgetIds(cameraWidgetName);
            if (cameraWidgetIds != null && cameraWidgetIds.length > 0) {
                for (int cId : cameraWidgetIds) {
                    AiCameraWidget.updateAppWidget(context, widgetManager, cId);
                }
            }

            // --- Aktualizacja powiadomienia w pasku (Powiadomienie) ---
            SharedPreferences widgetPrefs = context.getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
            boolean ongoingEnabled = widgetPrefs.getBoolean("apk_system_notifications_enabled", true);

            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (!ongoingEnabled) {
                if (manager != null) {
                    try {
                        manager.cancel(999);
                    } catch (Exception ignored) {}
                }
            } else {
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                    NotificationChannel channel = new NotificationChannel("gliko_foreground_service_v3", "Powiadomienia Glikemii", NotificationManager.IMPORTANCE_LOW);
                    channel.setShowBadge(false);
                    if (manager != null) {
                        manager.createNotificationChannel(channel);
                    }
                }

                RemoteViews notifViews = new RemoteViews(context.getPackageName(), R.layout.notification_glucose);
                notifViews.setTextViewText(R.id.notif_glucose_val, glucose);
                notifViews.setTextColor(R.id.notif_glucose_val, color);
                notifViews.setTextViewText(R.id.notif_glucose_arrow, arrow);
                notifViews.setTextColor(R.id.notif_glucose_arrow, color);
                notifViews.setTextViewText(R.id.notif_glucose_delta, deltaStr);
                notifViews.setTextViewText(R.id.notif_glucose_time, time);
                
                RemoteViews expandedViews = new RemoteViews(context.getPackageName(), R.layout.notification_glucose_expanded);
                expandedViews.setTextViewText(R.id.notif_glucose_val, glucose);
                expandedViews.setTextColor(R.id.notif_glucose_val, color);
                expandedViews.setTextViewText(R.id.notif_glucose_arrow, arrow);
                expandedViews.setTextColor(R.id.notif_glucose_arrow, color);
                expandedViews.setTextViewText(R.id.notif_glucose_delta, deltaStr);
                expandedViews.setTextViewText(R.id.notif_glucose_time, time);

                String formattedIob = "0.0";
                try {
                    formattedIob = String.format(Locale.US, "%.1f", Double.parseDouble(iobStr.replace(",", ".")));
                } catch (Exception ignored) {}
                String cobStr = prefs.getString("widget_cob", "0");
                if (cobStr == null || cobStr.trim().isEmpty()) cobStr = "0";
                notifViews.setTextViewText(R.id.notif_iob_pill, "IOB: " + formattedIob + "j");
                notifViews.setTextViewText(R.id.notif_cob_pill, "COB: " + cobStr + "g");
                expandedViews.setTextViewText(R.id.notif_iob_pill, "IOB: " + formattedIob + "j");
                expandedViews.setTextViewText(R.id.notif_cob_pill, "COB: " + cobStr + "g");

                if (chartBitmap != null) {
                    expandedViews.setImageViewBitmap(R.id.notif_chart, chartBitmap);
                }
                
                Intent intentDefault = new Intent(context, MainActivity.class);
                PendingIntent pendingIntentDefault = PendingIntent.getActivity(context, 20, intentDefault, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                notifViews.setOnClickPendingIntent(R.id.notif_glucose_val, pendingIntentDefault);
                expandedViews.setOnClickPendingIntent(R.id.notif_glucose_val, pendingIntentDefault);

                NotificationCompat.Builder builder = new NotificationCompat.Builder(context, "gliko_foreground_service_v3")
                        .setSmallIcon(R.drawable.ic_stat_name)
                        .setCustomContentView(notifViews)
                        .setCustomBigContentView(expandedViews)
                        .setOngoing(true)
                        .setOnlyAlertOnce(true)
                        .setContentIntent(pendingIntentDefault);

                if (manager != null) {
                    manager.notify(999, builder.build());
                }
            }
            
            // Odświeżenie kafelka szybkich ustawień za każdym razem (sukces, błąd, brak URL)
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N) {
                try {
                    android.service.quicksettings.TileService.requestListeningState(
                            context,
                            new android.content.ComponentName(context, GlucoseTileService.class)
                    );
                } catch (Exception e) {
                    e.printStackTrace();
                }
            }
            } catch (Throwable t) {
                android.util.Log.e("GlikoControlWidget", "Nieoczekiwany błąd w wątku fetchAndUpdate: " + t.getMessage(), t);
            } finally {
                if (wakeLock != null && wakeLock.isHeld()) {
                    try { wakeLock.release(); } catch (Exception ignored) {}
                }
                scheduleNextUpdate(context);
            }
        }).start();
    }
}
