package com.glikocontrol.app;

import android.app.Activity;
import android.os.Build;
import android.util.Log;
import android.view.Window;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MaterialYou")
public class MaterialYouPlugin extends Plugin {

    @PluginMethod
    public void getColors(PluginCall call) {
        JSObject ret = new JSObject();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ret.put("supported", true);
            
            try {
                // Fetch colors from android.R.color on Android 12+
                int color100 = getContext().getResources().getColor(android.R.color.system_accent1_100, getContext().getTheme());
                int color200 = getContext().getResources().getColor(android.R.color.system_accent1_200, getContext().getTheme());
                int color300 = getContext().getResources().getColor(android.R.color.system_accent1_300, getContext().getTheme());
                int color400 = getContext().getResources().getColor(android.R.color.system_accent1_400, getContext().getTheme());
                int color500 = getContext().getResources().getColor(android.R.color.system_accent1_500, getContext().getTheme());
                int color600 = getContext().getResources().getColor(android.R.color.system_accent1_600, getContext().getTheme());
                int color700 = getContext().getResources().getColor(android.R.color.system_accent1_700, getContext().getTheme());
                int color800 = getContext().getResources().getColor(android.R.color.system_accent1_800, getContext().getTheme());
                int color900 = getContext().getResources().getColor(android.R.color.system_accent1_900, getContext().getTheme());
                
                // Fallbacks for 50 and 950 since they might not be natively mapped perfectly,
                // we can use 100 for 50 and 900 for 950 or approximate
                int color50 = color100;
                int color950 = color900;

                ret.put("color50", String.format("#%06X", (0xFFFFFF & color50)));
                ret.put("color100", String.format("#%06X", (0xFFFFFF & color100)));
                ret.put("color200", String.format("#%06X", (0xFFFFFF & color200)));
                ret.put("color300", String.format("#%06X", (0xFFFFFF & color300)));
                ret.put("color400", String.format("#%06X", (0xFFFFFF & color400)));
                ret.put("color500", String.format("#%06X", (0xFFFFFF & color500)));
                ret.put("color600", String.format("#%06X", (0xFFFFFF & color600)));
                ret.put("color700", String.format("#%06X", (0xFFFFFF & color700)));
                ret.put("color800", String.format("#%06X", (0xFFFFFF & color800)));
                ret.put("color900", String.format("#%06X", (0xFFFFFF & color900)));
                ret.put("color950", String.format("#%06X", (0xFFFFFF & color950)));
                
                call.resolve(ret);
            } catch (Exception e) {
                Log.e("MaterialYouPlugin", "Failed to get system colors", e);
                ret.put("supported", false);
                call.resolve(ret);
            }
        } else {
            ret.put("supported", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void setSystemBarStyle(PluginCall call) {
        final boolean isLight = call.getBoolean("isLight", false);
        final String bgColorStr = call.getString("bgColor", null);
        final Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        try {
            android.content.SharedPreferences prefs = activity.getSharedPreferences("GlikoPrefs", android.content.Context.MODE_PRIVATE);
            android.content.SharedPreferences.Editor ed = prefs.edit();
            ed.putBoolean("last_app_is_light", isLight);
            if (bgColorStr != null && !bgColorStr.isEmpty()) {
                ed.putString("last_app_bg_color", bgColorStr);
            }
            ed.apply();
        } catch (Exception ignored) {}

        activity.runOnUiThread(() -> {
            try {
                Window window = activity.getWindow();
                if (window != null) {
                    WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(window, window.getDecorView());
                    controller.setAppearanceLightStatusBars(isLight);
                    controller.setAppearanceLightNavigationBars(isLight);
                    if (bgColorStr != null && !bgColorStr.isEmpty()) {
                        int bgColor = android.graphics.Color.parseColor(bgColorStr);
                        window.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(bgColor));
                        window.getDecorView().setBackgroundColor(bgColor);
                        if (getBridge() != null && getBridge().getWebView() != null) {
                            getBridge().getWebView().setBackgroundColor(bgColor);
                        }
                    }
                }
            } catch (Exception e) {
                Log.w("MaterialYouPlugin", "Failed to update system bar style", e);
            }
            call.resolve();
        });
    }
}
