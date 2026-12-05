package net.kdt.pojavlaunch.prefs.screens;


import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.preference.Preference;
import androidx.preference.PreferenceFragmentCompat;

import net.kdt.pojavlaunch.LauncherActivity;
import net.kdt.pojavlaunch.PojavApplication;
import net.kdt.pojavlaunch.PojavProfile;
import net.kdt.pojavlaunch.R;
import net.kdt.pojavlaunch.Tools;
import net.kdt.pojavlaunch.prefs.LauncherPreferences;
import net.kdt.pojavlaunch.value.MinecraftAccount;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Preference for the main screen, any sub-screen should inherit this class for consistent behavior,
 * overriding only onCreatePreferences
 */
public class LauncherPreferenceFragment extends PreferenceFragmentCompat implements SharedPreferences.OnSharedPreferenceChangeListener {
    private static final String BUG_REPORT_API = "https://atemingo-friends.vercel.app/bug-report";

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        view.setBackgroundColor(Color.parseColor("#55061024"));
        super.onViewCreated(view, savedInstanceState);
        if (getListView() != null) {
            float dp = getResources().getDisplayMetrics().density;
            int pad = (int) (16 * dp);
            getListView().setPadding(pad, (int) (10 * dp), pad, pad);
            getListView().setClipToPadding(false);
            getListView().setBackgroundColor(Color.TRANSPARENT);
            setDivider(null);
            setDividerHeight(0);
            getListView().addItemDecoration(new androidx.recyclerview.widget.RecyclerView.ItemDecoration() {
                @Override
                public void getItemOffsets(@NonNull android.graphics.Rect outRect, @NonNull View itemView,
                                           @NonNull androidx.recyclerview.widget.RecyclerView parent,
                                           @NonNull androidx.recyclerview.widget.RecyclerView.State state) {
                    outRect.bottom = (int) (8 * dp);
                    itemView.setBackgroundResource(R.drawable.atemingo_glass_card);
                    int ipH = (int) (14 * dp);
                    int ipV = (int) (6 * dp);
                    itemView.setPadding(ipH, ipV, ipH, ipV);
                }
            });
        }
    }

    @Override
    public void onCreatePreferences(Bundle b, String str) {
        addPreferencesFromResource(R.xml.pref_main);
        setupNotificationRequestPreference();
        setupAutoRepairPreference();
        setupBugReportPreference();
    }

    private void setupAutoRepairPreference() {
        Preference repairPref = findPreference("atemingo_auto_repair");
        if (repairPref == null) return;
        repairPref.setOnPreferenceClickListener(p -> {
            runAndroidAutoRepair();
            return true;
        });
    }

    private int cleanCorruptFiles(File dir, int depth) {
        if (depth <= 0 || dir == null || !dir.isDirectory()) return 0;
        File[] list = dir.listFiles();
        if (list == null) return 0;
        int removed = 0;
        for (File f : list) {
            if (f.isDirectory()) {
                removed += cleanCorruptFiles(f, depth - 1);
            } else {
                String n = f.getName().toLowerCase();
                boolean isTmp = n.endsWith(".tmp") || n.endsWith(".part");
                boolean isEmptyJar = f.length() == 0 && (n.endsWith(".jar") || n.endsWith(".json"));
                if ((isTmp || isEmptyJar) && f.delete()) {
                    removed++;
                }
            }
        }
        return removed;
    }

    private void runAndroidAutoRepair() {
        Activity act = getActivity();
        if (act == null) return;
        Toast.makeText(act, "Otomatik Hata Çözücü tarıyor...", Toast.LENGTH_SHORT).show();
        PojavApplication.sExecutorService.execute(() -> {
            List<String> fixed = new ArrayList<>();
            int checked = 0;

            // 1. Yarım/0-bayt önbellek dosyalarını temizle
            checked++;
            int corrupt = 0;
            File gameHome = new File(Tools.DIR_GAME_NEW);
            for (String sub : new String[]{"libraries", "versions", "assets"}) {
                corrupt += cleanCorruptFiles(new File(gameHome, sub), 6);
            }
            if (corrupt > 0) {
                fixed.add("• " + corrupt + " yarım/bozuk indirme dosyası temizlendi.");
            }

            // 2. Renderer kontrolü (boşsa MobileGlues varsayılanını geri yükle)
            checked++;
            String renderer = LauncherPreferences.DEFAULT_PREF.getString("renderer", "");
            if (renderer == null || renderer.trim().isEmpty()) {
                LauncherPreferences.DEFAULT_PREF.edit().putString("renderer", "opengles2_5").apply();
                LauncherPreferences.PREF_RENDERER = "opengles2_5";
                fixed.add("• Grafik motoru MobileGlues (OpenGL 4.0) olarak onarıldı.");
            }

            // 3. Güvenli RAM sınırı kontrolü (OOM çökmesini önle)
            checked++;
            try {
                ActivityManager am = (ActivityManager) act.getSystemService(Context.ACTIVITY_SERVICE);
                if (am != null) {
                    ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                    am.getMemoryInfo(mi);
                    int totalMb = (int) (mi.totalMem / (1024L * 1024L));
                    int safeMax = Math.max(768, (int) (totalMb * 0.55));
                    int curRam = LauncherPreferences.DEFAULT_PREF.getInt("allocation", LauncherPreferences.PREF_RAM_ALLOCATION);
                    if (totalMb > 0 && curRam > safeMax) {
                        LauncherPreferences.DEFAULT_PREF.edit().putInt("allocation", safeMax).apply();
                        LauncherPreferences.PREF_RAM_ALLOCATION = safeMax;
                        fixed.add("• Aşırı yüksek RAM ayarı (" + curRam + " MB) güvenli sınıra (" + safeMax + " MB) çekildi.");
                    }
                }
            } catch (Exception ignored) {}

            // 4. Bozuk options.txt null bayt temizliği
            checked++;
            File optFile = new File(gameHome, "options.txt");
            if (optFile.isFile() && optFile.length() < 512 * 1024) {
                try {
                    byte[] raw = new byte[(int) optFile.length()];
                    try (FileInputStream fis = new FileInputStream(optFile)) {
                        int read = fis.read(raw);
                        boolean hasNull = false;
                        for (int i = 0; i < read; i++) {
                            if (raw[i] == 0) { hasNull = true; break; }
                        }
                        if (hasNull) {
                            try (FileOutputStream fos = new FileOutputStream(optFile)) {
                                for (int i = 0; i < read; i++) {
                                    if (raw[i] != 0) fos.write(raw[i]);
                                }
                            }
                            fixed.add("• Bozuk options.txt dosyası onarıldı.");
                        }
                    }
                } catch (Exception ignored) {}
            }

            // 5. Fabric mods klasöründe yanlış Forge/NeoForge modlarını devre dışı bırak
            checked++;
            File modsDir = new File(gameHome, "mods");
            if (modsDir.isDirectory()) {
                File[] modFiles = modsDir.listFiles();
                int disabled = 0;
                if (modFiles != null) {
                    for (File mf : modFiles) {
                        String low = mf.getName().toLowerCase();
                        if (mf.isFile() && low.endsWith(".jar")
                                && (low.contains("forge") || low.contains("neoforge"))
                                && !low.contains("fabric")) {
                            if (mf.renameTo(new File(modsDir, mf.getName() + ".disabled"))) {
                                disabled++;
                            }
                        }
                    }
                }
                if (disabled > 0) {
                    fixed.add("• " + disabled + " uyumsuz Forge/NeoForge modu kapatıldı.");
                }
            }

            final int finalChecked = checked;
            act.runOnUiThread(() -> {
                if (act.isFinishing()) return;
                StringBuilder msg = new StringBuilder();
                if (fixed.isEmpty()) {
                    msg.append(finalChecked).append(" kontrol tamamlandı — bozuk dosya veya hatalı ayar bulunmadı!");
                } else {
                    for (String line : fixed) {
                        msg.append(line).append("\n");
                    }
                }
                new AlertDialog.Builder(act)
                    .setTitle("🔧 Otomatik Hata Çözücü")
                    .setMessage(msg.toString().trim())
                    .setPositiveButton("Tamam", null)
                    .show();
            });
        });
    }

    private void setupBugReportPreference() {
        Preference bugPref = findPreference("atemingo_bug_report");
        if (bugPref == null) return;
        bugPref.setOnPreferenceClickListener(p -> {
            showBugReportDialog();
            return true;
        });
    }

    private void showBugReportDialog() {
        Activity act = getActivity();
        if (act == null) return;
        LinearLayout box = new LinearLayout(act);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (18 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad / 2, pad, pad / 2);

        EditText input = new EditText(act);
        input.setHint("Hatayı ve ne yapınca oluştuğunu yaz...");
        input.setMinLines(4);
        input.setTextColor(Color.WHITE);
        input.setHintTextColor(Color.parseColor("#94A3B8"));
        input.setBackgroundResource(R.drawable.atemingo_glass_card);
        input.setPadding(24, 20, 24, 20);
        box.addView(input);

        new AlertDialog.Builder(act)
            .setTitle("Hata Bildir (Discord)")
            .setMessage("Rapor doğrudan Atemingo Discord sunucusuna iletilir.")
            .setView(box)
            .setNegativeButton("İptal", null)
            .setPositiveButton("Discord'a Gönder", (dialog, which) -> {
                String msg = input.getText().toString().trim();
                if (msg.isEmpty()) {
                    Toast.makeText(act, "Lütfen kısa bir açıklama yaz.", Toast.LENGTH_SHORT).show();
                    return;
                }
                sendBugReportToDiscord(act, msg);
            })
            .show();
    }

    private void sendBugReportToDiscord(Activity act, String message) {
        Toast.makeText(act, "Rapor gönderiliyor...", Toast.LENGTH_SHORT).show();
        PojavApplication.sExecutorService.execute(() -> {
            try {
                String playerName = "Bilinmiyor";
                try {
                    MinecraftAccount acc = PojavProfile.getCurrentProfileContent(act, null);
                    if (acc != null && acc.username != null && !acc.username.trim().isEmpty()) {
                        playerName = acc.username.trim();
                    }
                } catch (Exception ignored) {}

                JSONObject payload = new JSONObject();
                payload.put("version", "2.4.2");
                payload.put("player", playerName);
                payload.put("platform", "Android " + Build.VERSION.RELEASE);
                payload.put("message", "(" + Build.MANUFACTURER + " " + Build.MODEL + ")\n" + message);

                HttpURLConnection conn = (HttpURLConnection) new URL(BUG_REPORT_API).openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(12000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setRequestProperty("User-Agent", "AtemingoLauncher-Android/2.4.2");
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(payload.toString().getBytes(StandardCharsets.UTF_8));
                }
                int code = conn.getResponseCode();
                conn.disconnect();
                act.runOnUiThread(() -> {
                    if (code >= 200 && code < 300) {
                        Toast.makeText(act, "Hata bildirimin Discord'a gönderildi!", Toast.LENGTH_LONG).show();
                    } else if (code == 429) {
                        Toast.makeText(act, "Çok sık rapor gönderdin, birkaç dakika bekle.", Toast.LENGTH_LONG).show();
                    } else {
                        Toast.makeText(act, "Bildirim kabul edilmedi (HTTP " + code + ")", Toast.LENGTH_LONG).show();
                    }
                });
            } catch (Exception e) {
                act.runOnUiThread(() ->
                    Toast.makeText(act, "Gönderilemedi: " + e.getMessage(), Toast.LENGTH_LONG).show()
                );
            }
        });
    }

    private void setupNotificationRequestPreference() {
        Preference mRequestNotificationPermissionPreference = requirePreference("notification_permission_request");
        Activity activity = getActivity();
        if(activity instanceof LauncherActivity) {
            LauncherActivity launcherActivity = (LauncherActivity)activity;
            mRequestNotificationPermissionPreference.setVisible(!launcherActivity.checkForNotificationPermission());
            mRequestNotificationPermissionPreference.setOnPreferenceClickListener(preference -> {
                launcherActivity.askForNotificationPermission(()->mRequestNotificationPermissionPreference.setVisible(false));
                return true;
            });
        }else{
            mRequestNotificationPermissionPreference.setVisible(false);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        SharedPreferences sharedPreferences = getPreferenceManager().getSharedPreferences();
        if(sharedPreferences != null) sharedPreferences.registerOnSharedPreferenceChangeListener(this);
    }

    @Override
    public void onPause() {
        SharedPreferences sharedPreferences = getPreferenceManager().getSharedPreferences();
        if(sharedPreferences != null) sharedPreferences.unregisterOnSharedPreferenceChangeListener(this);
        super.onPause();
    }

    @Override
    public void onSharedPreferenceChanged(SharedPreferences p, String s) {
        LauncherPreferences.loadPreferences(getContext());
    }

    protected Preference requirePreference(CharSequence key) {
        Preference preference = findPreference(key);
        if(preference != null) return preference;
        throw new IllegalStateException("Preference "+key+" is null");
    }
    @SuppressWarnings("unchecked")
    protected <T extends Preference> T requirePreference(CharSequence key, Class<T> preferenceClass) {
        Preference preference = requirePreference(key);
        if(preferenceClass.isInstance(preference)) return (T)preference;
        throw new IllegalStateException("Preference "+key+" is not an instance of "+preferenceClass.getSimpleName());
    }
}
