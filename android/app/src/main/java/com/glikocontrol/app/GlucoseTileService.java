package com.glikocontrol.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

public class GlucoseTileService extends TileService {

    @Override
    public void onStartListening() {
        super.onStartListening();
        updateTile();
    }

    @Override
    public void onClick() {
        super.onClick();
        // Kliknięcie kafelka otwiera główną aktywność aplikacji (Android 14+ wymaga PendingIntent)
        try {
            Intent intent = new Intent(this, MainActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                PendingIntent pendingIntent = PendingIntent.getActivity(
                    this,
                    0,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                startActivityAndCollapse(pendingIntent);
            } else {
                startActivityAndCollapse(intent);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private void updateTile() {
        Tile tile = getQsTile();
        if (tile == null) return;

        SharedPreferences prefs = getSharedPreferences("GlikoWidgetPrefs", Context.MODE_PRIVATE);
        
        // Odczyt danych zapisanych w SharedPreferences
        String glucose = prefs.getString("widget_glucose", "---");
        String arrow = prefs.getString("widget_arrow", "");
        String delta = prefs.getString("widget_delta", "---");
        String time = prefs.getString("widget_time", "Brak danych");
        
        // Zbudowanie tekstu kafelka
        String label = glucose + " " + arrow;
        String subtitle = delta + " mg/dL (" + time + ")";

        tile.setLabel(label);
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
            tile.setSubtitle(subtitle);
        }
        
        // Ustawienie stanu kafelka (aktywny/nieaktywny)
        if ("---".equals(glucose) || glucose.isEmpty()) {
            tile.setState(Tile.STATE_INACTIVE);
        } else {
            tile.setState(Tile.STATE_ACTIVE);
        }

        tile.updateTile();
    }
}
