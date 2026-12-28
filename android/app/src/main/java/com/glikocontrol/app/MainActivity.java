package com.glikocontrol.app;

import android.os.Bundle;
import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.glikocontrol.app.WidgetUpdaterPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetUpdaterPlugin.class);
        registerPlugin(AndroidHapticPlugin.class);
        registerPlugin(NotificationBridgePlugin.class);
        registerPlugin(MaterialYouPlugin.class);
        registerPlugin(StepCounterPlugin.class);
        registerPlugin(ApkInstallerPlugin.class);
        super.onCreate(savedInstanceState);

        // Eliminacja białego błysku przy starcie (uwzględnia zapisany motyw aplikacji, nie tylko systemowy!)
        try {
            android.content.SharedPreferences appPrefs = getSharedPreferences("GlikoPrefs", MODE_PRIVATE);
            int nightModeFlags = getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK;
            boolean systemIsNight = (nightModeFlags == android.content.res.Configuration.UI_MODE_NIGHT_YES);
            boolean isLight = appPrefs.contains("last_app_is_light")
                    ? appPrefs.getBoolean("last_app_is_light", !systemIsNight)
                    : !systemIsNight;
            String savedBg = appPrefs.getString("last_app_bg_color", null);
            int bgColor;
            if (savedBg != null && !savedBg.isEmpty()) {
                bgColor = android.graphics.Color.parseColor(savedBg);
            } else {
                bgColor = isLight
                        ? android.graphics.Color.parseColor("#f4f5f7")
                        : android.graphics.Color.parseColor("#0f172a");
            }
            getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(bgColor));
            getWindow().getDecorView().setBackgroundColor(bgColor);
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().setBackgroundColor(bgColor);
            }
            androidx.core.view.WindowInsetsControllerCompat insetsController =
                    new androidx.core.view.WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
            insetsController.setAppearanceLightStatusBars(isLight);
            insetsController.setAppearanceLightNavigationBars(isLight);
        } catch (Exception e) {
            android.util.Log.w("GlikoControl", "Nie udalo sie ustawic koloru tla startu: " + e.getMessage());
        }

        // Odblokowanie wysokiego odświeżania 90Hz / 120Hz (Google Pixel Smooth Display) oraz akceleracji okna
        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                android.view.Display display = getDisplay();
                if (display != null) {
                    android.view.Display.Mode[] modes = display.getSupportedModes();
                    android.view.Display.Mode maxMode = null;
                    float maxRate = 60.0f;
                    for (android.view.Display.Mode mode : modes) {
                        if (mode.getRefreshRate() > maxRate) {
                            maxRate = mode.getRefreshRate();
                            maxMode = mode;
                        }
                    }
                    if (maxMode != null) {
                        android.view.WindowManager.LayoutParams params = getWindow().getAttributes();
                        params.preferredDisplayModeId = maxMode.getModeId();
                        getWindow().setAttributes(params);
                        android.util.Log.d("GlikoPixel", "Odblokowano odswiezanie ekranu: " + maxRate + " Hz");
                    }
                }
            }
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                getWindow().setFlags(
                    android.view.WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                    android.view.WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED
                );
            }
        } catch (Exception e) {
            android.util.Log.w("GlikoPixel", "Nie udalo sie odblokowac wysokiego odswiezania: " + e.getMessage());
        }
        
        // Wymuszenie zapytania o uprawnienia przy uruchomieniu aplikacji
        java.util.List<String> permissions = new java.util.ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            permissions.add(Manifest.permission.CAMERA);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            permissions.add(Manifest.permission.RECORD_AUDIO);
        }
        if (android.os.Build.VERSION.SDK_INT >= 29) { // Android 10+ (Q)
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED) {
                permissions.add(Manifest.permission.ACTIVITY_RECOGNITION);
            }
        }
        if (android.os.Build.VERSION.SDK_INT >= 33) { // Android 13 (Tiramisu)
            if (ContextCompat.checkSelfPermission(this, "android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                permissions.add("android.permission.POST_NOTIFICATIONS");
            }
        }
        if (!permissions.isEmpty()) {
            ActivityCompat.requestPermissions(this, permissions.toArray(new String[0]), 100);
        }

        // Tworzenie głośnego kanału powiadomień dla alertów glikemii (typ ALARM z unikalnym dźwiękiem MP3)
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
            android.app.NotificationManager manager = (android.app.NotificationManager) getSystemService(android.content.Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                // Usuwanie starych kanałów o domyślnych/przestarzałych dźwiękach
                try {
                    String[] oldChannels = {"glucose_alerts", "glucose_alerts_v2", "glucose_alerts_v10", "glucose_alerts_v11", "glucose_alerts_v12", "glucose_alerts_v13", "glucose_alerts_v14", "glucose_alerts_v15", "glucose_alerts_v16", "glucose_alerts_v17", "glucose_alerts_v20"};
                    for (String ch : oldChannels) {
                        manager.deleteNotificationChannel(ch);
                    }
                } catch (Exception e) {
                    android.util.Log.e("GlikoControl", "Błąd usuwania starych kanałów powiadomień", e);
                }

                android.app.NotificationChannel alertChannel = new android.app.NotificationChannel(
                        "gliko_glucose_alerts_v25",
                        "🚨 Alerty Glikemii (Hipo / Hiper)",
                        android.app.NotificationManager.IMPORTANCE_HIGH
                );
                alertChannel.setDescription("Głośne alarmy wysokiego i niskiego poziomu cukru z unikalnym dźwiękiem MP3");

                android.net.Uri alarmSound = android.net.Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.status_clear);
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
        }

        // Uruchomienie Pancernego Foreground Service
        try {
            Intent serviceIntent = new Intent(this, GlikoForegroundService.class);
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(this, serviceIntent);
            } else {
                startService(serviceIntent);
            }
        } catch (Exception e) {
            android.util.Log.w("MainActivity", "Nie udalo sie wystartowac GlikoForegroundService (limit systemu Android): " + e.getMessage());
        }

        // Dynamiczna rejestracja XDripBroadcastReceiver dla natychmiastowego odbioru w aplikacji
        try {
            android.content.IntentFilter xdripFilter = new android.content.IntentFilter();
            xdripFilter.addAction(XDripBroadcastReceiver.XDRIP_ACTION_BG_ESTIMATE);
            xdripFilter.addAction(XDripBroadcastReceiver.NS_ACTION_DBACCESS);
            xdripFilter.addAction(XDripBroadcastReceiver.NS_ACTION_NEW_TREATMENT);
            androidx.core.content.ContextCompat.registerReceiver(
                this,
                new XDripBroadcastReceiver(),
                xdripFilter,
                androidx.core.content.ContextCompat.RECEIVER_EXPORTED
            );
        } catch (Exception e) {
            android.util.Log.e("MainActivity", "Błąd rejestracji dynamicznej XDripBroadcastReceiver", e);
        }

        // Obsługa skrótu przy uruchomieniu na zimno (Cold Start)
        handleShortcutIntent(getIntent());
    }

    @Override
    public void onStart() {
        super.onStart();
        final WebView webView = getBridge().getWebView();
        if (webView != null) {
            webView.getSettings().setJavaScriptEnabled(true);
            webView.getSettings().setDomStorageEnabled(true);
            webView.getSettings().setDatabaseEnabled(true);
            webView.setLayerType(android.view.View.LAYER_TYPE_HARDWARE, null);
            webView.setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);
            try {
                webView.getSettings().setCacheMode(android.webkit.WebSettings.LOAD_DEFAULT);
            } catch (Exception ignored) {}
            webView.addJavascriptInterface(new Object() {
                @android.webkit.JavascriptInterface
                public void saveModelToDevice(String modelJson) {
                    try {
                        java.io.File file = new java.io.File(MainActivity.this.getFilesDir(), "glikosense_model_backup.json");
                        java.io.FileOutputStream fos = new java.io.FileOutputStream(file);
                        fos.write(modelJson.getBytes("UTF-8"));
                        fos.close();
                        android.util.Log.d("GlikoSenseAPK", "Kopia zapasowa modelu pomyslnie zapisana na telefonie!");
                    } catch (Exception e) {
                        android.util.Log.e("GlikoSenseAPK", "Blad zapisu kopii roboczej modelu na telefonie", e);
                    }
                }

                @android.webkit.JavascriptInterface
                public void triggerRestoreCheck() {
                    webView.post(new Runnable() {
                        @Override
                        public void run() {
                            checkAndRestoreModel(webView);
                        }
                    });
                }

                @android.webkit.JavascriptInterface
                public void onModelCheckResult(final boolean hasModel) {
                    webView.post(new Runnable() {
                        @Override
                        public void run() {
                            if (hasModel) {
                                android.util.Log.d("GlikoSenseAPK", "Model obecny w IndexedDB. Przywracanie pominiete.");
                            } else {
                                importModelFromBackup(webView);
                            }
                        }
                    });
                }

                @android.webkit.JavascriptInterface
                public void onModelImportResult(final boolean success) {
                    if (success) {
                        android.util.Log.d("GlikoSenseAPK", "Model pomyslnie przywrocony do pamieci WebView!");
                    } else {
                        android.util.Log.e("GlikoSenseAPK", "Blad podczas wczytywania modelu do bazy WebView.");
                    }
                }

                @android.webkit.JavascriptInterface
                public String getStartupAction() {
                    Intent intent = getIntent();
                    if (intent != null && intent.getData() != null) {
                        String dataStr = intent.getData().toString();
                        if (dataStr.contains("action=")) {
                            String[] parts = dataStr.split("action=");
                            if (parts.length > 1) {
                                String action = parts[1];
                                intent.setData(null);
                                return action;
                            }
                        }
                    }
                    return "";
                }
            }, "AndroidBackupBridge");

            // Wstrzykujemy skrypty bezpiecznie - bez nadpisywania webViewClient (co psuje Capacitor)
            String jsListenerInstaller = 
                "window.addEventListener('glikosense_model_trained', function(e) {\n" +
                "    if (window.AndroidBackupBridge && e.detail) {\n" +
                "        var modelStr = typeof e.detail === 'string' ? e.detail : JSON.stringify(e.detail);\n" +
                "        window.AndroidBackupBridge.saveModelToDevice(modelStr);\n" +
                "    }\n" +
                "});\n" +
                "// Opóźnienie by React zdążył ustawić window.glikosenseHasModel\n" +
                "setTimeout(function() { if(window.AndroidBackupBridge) window.AndroidBackupBridge.triggerRestoreCheck(); }, 3000);\n";
            webView.evaluateJavascript(jsListenerInstaller, null);
        }
    }

    private void checkAndRestoreModel(final WebView webView) {
        java.io.File backupFile = new java.io.File(getFilesDir(), "glikosense_model_backup.json");
        if (!backupFile.exists()) return;

        // Obsluga funkcji async (Promise<boolean>) przez callback JavaScriptInterface zamiast bezposredniego odczytu "{}"
        String checkJs =
            "(function(){" +
            "  if (typeof window.glikosenseHasModel !== 'function') return;" +
            "  Promise.resolve(window.glikosenseHasModel()).then(function(res){" +
            "    if (window.AndroidBackupBridge && window.AndroidBackupBridge.onModelCheckResult) {" +
            "      window.AndroidBackupBridge.onModelCheckResult(Boolean(res));" +
            "    }" +
            "  }).catch(function(){" +
            "    if (window.AndroidBackupBridge && window.AndroidBackupBridge.onModelCheckResult) {" +
            "      window.AndroidBackupBridge.onModelCheckResult(false);" +
            "    }" +
            "  });" +
            "})();";
        webView.evaluateJavascript(checkJs, null);
    }

    private void importModelFromBackup(final WebView webView) {
        java.io.File backupFile = new java.io.File(getFilesDir(), "glikosense_model_backup.json");
        if (!backupFile.exists()) return;

        try (java.io.FileInputStream fis = new java.io.FileInputStream(backupFile);
             java.io.InputStreamReader isr = new java.io.InputStreamReader(fis, "UTF-8");
             java.io.BufferedReader bufferedReader = new java.io.BufferedReader(isr)) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = bufferedReader.readLine()) != null) {
                sb.append(line);
            }
            final String rawJson = sb.toString();
            android.util.Log.d("GlikoSenseAPK", "Wykryto pusta baze IndexedDB. Odtwarzam model z telefonu...");
            // Uciekanie znakow dla poprawnego sparsowania JS
            final String escapedJson = rawJson.replace("\\", "\\\\").replace("'", "\\'").replace("\n", "").replace("\r", "");
            String importJs =
                "(function(){" +
                "  if (typeof window.glikosenseImportModel !== 'function') {" +
                "    if (window.AndroidBackupBridge && window.AndroidBackupBridge.onModelImportResult) window.AndroidBackupBridge.onModelImportResult(false);" +
                "    return;" +
                "  }" +
                "  Promise.resolve(window.glikosenseImportModel('" + escapedJson + "')).then(function(res){" +
                "    if (window.AndroidBackupBridge && window.AndroidBackupBridge.onModelImportResult) {" +
                "      window.AndroidBackupBridge.onModelImportResult(Boolean(res));" +
                "    }" +
                "  }).catch(function(){" +
                "    if (window.AndroidBackupBridge && window.AndroidBackupBridge.onModelImportResult) {" +
                "      window.AndroidBackupBridge.onModelImportResult(false);" +
                "    }" +
                "  });" +
                "})();";
            webView.evaluateJavascript(importJs, null);
        } catch (Exception e) {
            android.util.Log.e("GlikoSenseAPK", "Blad podczas przywracania z pliku", e);
        }
    }

    private String lastHandledAction = "";
    private long lastHandledActionTime = 0;

    @Override
    public void onResume() {
        super.onResume();
        try {
            NightscoutFetcher.fetchAndUpdate(this, null, null);
        } catch (Exception ignored) {}
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShortcutIntent(intent);
    }

    private void handleShortcutIntent(Intent intent) {
        if (intent == null) return;
        String dataStr = intent.getData() != null ? intent.getData().toString() : null;
        if (dataStr == null && intent.getStringExtra("action") != null) {
            dataStr = "action=" + intent.getStringExtra("action");
        }
        if (dataStr == null && intent.getAction() != null && intent.getAction().contains("action=")) {
            dataStr = intent.getAction();
        }
        if (dataStr != null && dataStr.contains("action=")) {
            String[] parts = dataStr.split("action=");
            if (parts.length > 1) {
                final String action = parts[1].replaceAll("[^a-zA-Z0-9_]", "");
                
                long now = System.currentTimeMillis();
                if (action.equals(lastHandledAction) && (now - lastHandledActionTime < 2500)) {
                    return;
                }
                lastHandledAction = action;
                lastHandledActionTime = now;

                // Wyczyść dane intentu i zresetuj intent aktywności, aby akcja nie powtórzyła się!
                try {
                    intent.setData(null);
                    intent.removeExtra("action");
                    intent.setAction(Intent.ACTION_MAIN);
                    setIntent(new Intent(Intent.ACTION_MAIN));
                } catch (Exception ignored) {}

                WidgetUpdaterPlugin.setPendingAction(action);
                final WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    webView.post(new Runnable() {
                        @Override
                        public void run() {
                            webView.evaluateJavascript(
                                "window.__pendingNativeAction = '" + action + "'; window.dispatchEvent(new CustomEvent('native_shortcut_action', { detail: '" + action + "' }));",
                                null
                            );
                        }
                    });
                }
            }
        }
    }
}
