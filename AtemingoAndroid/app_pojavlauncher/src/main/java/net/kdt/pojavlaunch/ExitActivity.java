package net.kdt.pojavlaunch;

import static net.kdt.pojavlaunch.Tools.shareLog;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

import androidx.annotation.Keep;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;

@Keep
public class ExitActivity extends AppCompatActivity {

    @SuppressLint("StringFormatInvalid") //invalid on some translations but valid on most, cant fix that atm
    @Override
    public void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        int code = -1;
        boolean isSignal = false;
        Bundle extras = getIntent().getExtras();
        if(extras != null) {
            code = extras.getInt("code",-1);
            isSignal = extras.getBoolean("isSignal", false);
        }

        int message = isSignal ? R.string.mcn_signal_title : R.string.mcn_exit_title;
        String text = getString(message, code);

        // Kırmızı Mojang Studios ekranında veya açılışta crash olursa uyumlu görüntü motoruna otomatik geç
        if (code != 0) {
            try {
                if (net.kdt.pojavlaunch.prefs.LauncherPreferences.DEFAULT_PREF == null) {
                    net.kdt.pojavlaunch.prefs.LauncherPreferences.DEFAULT_PREF =
                        androidx.preference.PreferenceManager.getDefaultSharedPreferences(this);
                }
                String cur = net.kdt.pojavlaunch.prefs.LauncherPreferences.DEFAULT_PREF.getString("renderer", "opengles3_mobileglues");
                String next = null;
                String nextLabel = null;
                if ("vulkan_zink".equals(cur) && Tools.checkRendererCompatible(this, "opengles3_mobileglues")) {
                    next = "opengles3_mobileglues";
                    nextLabel = "MobileGlues (OpenGL 4.0)";
                } else if ("opengles3_mobileglues".equals(cur) && Tools.checkRendererCompatible(this, "opengles3_ltw")) {
                    next = "opengles3_ltw";
                    nextLabel = "LTW (OpenGL ES 3)";
                } else if ("opengles3_ltw".equals(cur) && Tools.checkRendererCompatible(this, "opengles2")) {
                    next = "opengles2";
                    nextLabel = "GL4ES (OpenGL ES 2)";
                } else if ("opengles2".equals(cur) && Tools.checkRendererCompatible(this, "opengles3_mobileglues")) {
                    next = "opengles3_mobileglues";
                    nextLabel = "MobileGlues (OpenGL 4.0)";
                }
                if (next != null) {
                    net.kdt.pojavlaunch.prefs.LauncherPreferences.DEFAULT_PREF.edit().putString("renderer", next).apply();
                    net.kdt.pojavlaunch.prefs.LauncherPreferences.PREF_RENDERER = next;
                    text += "\n\nOtomatik düzeltme: Görüntü motoru " + nextLabel + " olarak değiştirildi. Tekrar Oyna'ya basabilirsin.";
                }
            } catch (Exception ignored) {
            }
        }

        new AlertDialog.Builder(this)
                .setMessage(text)
                .setPositiveButton(R.string.main_share_logs, (dialog, which) -> shareLog(this))
                .setOnDismissListener(dialog -> ExitActivity.this.finish())
                .show();
    }

    public static void showExitMessage(Context ctx, int code, boolean isSignal) {
        Intent i = new Intent(ctx,ExitActivity.class);
        i.putExtra("code",code);
        i.putExtra("isSignal", isSignal);
        i.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TASK);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(i);
    }

}
