package com.glikocontrol.app;

import android.content.Context;
import android.os.Vibrator;
import android.os.VibrationEffect;
import android.os.Build;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AndroidHaptic")
public class AndroidHapticPlugin extends Plugin {

    private Vibrator getVibrator() {
        return (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
    }

    @PluginMethod
    public void tick(PluginCall call) {
        try {
            Vibrator vibrator = getVibrator();
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(12, 160));
                } else {
                    vibrator.vibrate(12);
                }
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to trigger native tick", e);
        }
    }

    @PluginMethod
    public void click(PluginCall call) {
        try {
            Vibrator vibrator = getVibrator();
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    vibrator.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK));
                } else {
                    vibrator.vibrate(VibrationEffect.createOneShot(15, 150));
                }
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to trigger native click", e);
        }
    }

    @PluginMethod
    public void heavyClick(PluginCall call) {
        try {
            Vibrator vibrator = getVibrator();
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    vibrator.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_HEAVY_CLICK));
                } else {
                    vibrator.vibrate(VibrationEffect.createOneShot(25, 255));
                }
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to trigger native heavyClick", e);
        }
    }

    public static void triggerDiscreetPattern(Context context, String type) {
        try {
            if (context == null || type == null) return;
            Vibrator vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator == null || !vibrator.hasVibrator()) return;

            long[] timings;
            switch (type) {
                case "low":
                    // 2x krótkie: poniżej dolnego progu
                    timings = new long[]{0, 120, 110, 120};
                    break;
                case "high":
                    // 1x długie: powyżej górnego progu
                    timings = new long[]{0, 420};
                    break;
                case "rapid_change":
                    // 3x szybkie: gwałtowna zmiana trendu
                    timings = new long[]{0, 80, 70, 80, 70, 80};
                    break;
                default:
                    return;
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(timings, -1));
            } else {
                vibrator.vibrate(timings, -1);
            }
        } catch (Exception ignored) {}
    }

    @PluginMethod
    public void playPattern(PluginCall call) {
        try {
            String type = call.getString("type", "low");
            triggerDiscreetPattern(getContext(), type);
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to play discreet haptic pattern", e);
        }
    }
}
