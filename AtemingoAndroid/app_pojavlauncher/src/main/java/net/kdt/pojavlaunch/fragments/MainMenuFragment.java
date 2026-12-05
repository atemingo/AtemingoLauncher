package net.kdt.pojavlaunch.fragments;

import static net.kdt.pojavlaunch.Tools.openPath;
import static net.kdt.pojavlaunch.Tools.shareLog;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.view.MotionEvent;
import android.view.View;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.OvershootInterpolator;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.FileProvider;
import androidx.fragment.app.Fragment;

import com.kdt.mcgui.mcVersionSpinner;

import net.kdt.pojavlaunch.BuildConfig;
import net.kdt.pojavlaunch.CustomControlsActivity;
import net.kdt.pojavlaunch.PojavApplication;
import net.kdt.pojavlaunch.PojavProfile;
import net.kdt.pojavlaunch.R;
import net.kdt.pojavlaunch.Tools;
import net.kdt.pojavlaunch.extra.ExtraConstants;
import net.kdt.pojavlaunch.extra.ExtraCore;
import net.kdt.pojavlaunch.prefs.LauncherPreferences;
import net.kdt.pojavlaunch.prefs.screens.LauncherPreferenceFragment;
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper;
import net.kdt.pojavlaunch.value.MinecraftAccount;
import net.kdt.pojavlaunch.value.launcherprofiles.LauncherProfiles;
import net.kdt.pojavlaunch.value.launcherprofiles.MinecraftProfile;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

public class MainMenuFragment extends Fragment {
    public static final String TAG = "MainMenuFragment";
    private static final String UPDATE_JSON_URL = "https://raw.githubusercontent.com/atemingo/AtemingoLauncher/main/updates/version.json";
    private static final String GITHUB_RELEASES_API = "https://api.github.com/repos/atemingo/AtemingoLauncher/releases?per_page=10";
    private static final String HEARTBEAT_URL = "https://atemingo-friends.vercel.app/launcher/hello";
    private static final String CONFIG_URL = "https://atemingo-friends.vercel.app/config";
    private static final String CURRENT_RELEASE_NOTES =
        "• Yatay ekran için sıfırdan animasyonlu Liquid Glass arayüz tasarımı.\n" +
        "• Akıcı 60fps aurora arka planı, cam kartlar, yaylı dokunma ve sayfa geçiş animasyonları.\n" +
        "• Bugs fixed and overall stability & security improved.";
    private static boolean sUpdateChecked = false;
    private static boolean sWhatsNewChecked = false;
    private static boolean sHeartbeatStarted = false;

    private mcVersionSpinner mVersionSpinner;
    private ImageView mPlayerBodyView;
    private TextView mPlayerNameView;
    private TextView mAccountPillName;
    private TextView mAnnouncementBanner;
    private TextView mDailyStreakCount;
    private TextView mDailyStreakButton;
    private long mLastPlayClickAt = 0L;
    private volatile boolean mMaintenanceActive = false;
    private volatile String mMaintenanceText = "Bakım çalışması yapılıyor. Kısa süre sonra tekrar deneyin.";
    private volatile boolean mAccountBanned = false;
    private volatile String mAnnouncementText = "";
    private volatile String mNewsSummary = "";

    private final ActivityResultLauncher<String[]> mPickModJar =
        registerForActivityResult(new ActivityResultContracts.OpenDocument(), this::copyPickedModToProfile);

    private final ActivityResultLauncher<String[]> mPickWallpaper =
        registerForActivityResult(new ActivityResultContracts.OpenDocument(), this::installPickedWallpaper);

    public MainMenuFragment(){
        super(R.layout.fragment_launcher);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        View mWallpaperCardButton = view.findViewById(R.id.wallpaper_card_button);
        View mToolsDrawerButton = view.findViewById(R.id.tools_drawer_button);
        View mAccountPill = view.findViewById(R.id.atemingo_account_pill);
        View mTopSettingsBtn = view.findViewById(R.id.atemingo_top_settings_btn);
        View mDailyStreakCard = view.findViewById(R.id.daily_streak_card);
        View mDockDiscover = view.findViewById(R.id.dock_discover);
        View mDockServers = view.findViewById(R.id.dock_servers);
        View mDockControls = view.findViewById(R.id.dock_controls);
        View mDockFriends = view.findViewById(R.id.dock_friends);
        View mDockSettings = view.findViewById(R.id.dock_settings);
        mPlayerBodyView = view.findViewById(R.id.atemingo_player_body);
        mPlayerNameView = view.findViewById(R.id.atemingo_player_name);
        mAccountPillName = view.findViewById(R.id.atemingo_account_pill_name);
        mAnnouncementBanner = view.findViewById(R.id.atemingo_announcement_banner);
        if (mAnnouncementBanner != null) {
            mAnnouncementBanner.setOnClickListener(v -> showRemoteInfoDialog());
        }
        mDailyStreakCount = view.findViewById(R.id.daily_streak_count);
        mDailyStreakButton = view.findViewById(R.id.daily_streak_button);
        View.OnClickListener streakToast = v ->
            Toast.makeText(requireContext(), "Günlük seri Minecraft'a girince otomatik işlenir!", Toast.LENGTH_SHORT).show();
        if (mDailyStreakButton != null) mDailyStreakButton.setOnClickListener(streakToast);
        if (mDailyStreakCard != null) mDailyStreakCard.setOnClickListener(streakToast);

        View.OnClickListener openAccountPicker = v -> showAccountSwitcherDialog();
        if (mAccountPill != null) mAccountPill.setOnClickListener(openAccountPicker);
        View mPlayerCard = view.findViewById(R.id.atemingo_left_column);
        if (mPlayerCard != null) mPlayerCard.setOnClickListener(openAccountPicker);

        ImageButton mEditProfileButton = view.findViewById(R.id.edit_profile_button);
        Button mPlayButton = view.findViewById(R.id.play_button);
        mVersionSpinner = view.findViewById(R.id.mc_version_spinner);

        View.OnClickListener openDiscover = v ->
            Tools.swapFragment(requireActivity(), AtemingoModrinthFragment.class, AtemingoModrinthFragment.TAG, null);
        View.OnClickListener openServers = v ->
            Tools.swapFragment(requireActivity(), AtemingoServersFragment.class, AtemingoServersFragment.TAG, null);
        View.OnClickListener openFriends = v ->
            Tools.swapFragment(requireActivity(), AtemingoFriendsFragment.class, AtemingoFriendsFragment.TAG, null);
        View.OnClickListener openControls = v ->
            startActivity(new Intent(requireContext(), CustomControlsActivity.class));
        View.OnClickListener openSettings = v ->
            Tools.swapFragment(requireActivity(), LauncherPreferenceFragment.class, "LauncherPreferenceFragment", null);

        if (mWallpaperCardButton != null) mWallpaperCardButton.setOnClickListener(v -> showWallpaperMenu());
        if (mToolsDrawerButton != null) mToolsDrawerButton.setOnClickListener(v -> showQuickToolsMenu(openControls));
        if (mTopSettingsBtn != null) mTopSettingsBtn.setOnClickListener(openSettings);
        if (mDockDiscover != null) mDockDiscover.setOnClickListener(openDiscover);
        if (mDockServers != null) mDockServers.setOnClickListener(openServers);
        if (mDockControls != null) mDockControls.setOnClickListener(openControls);
        if (mDockFriends != null) mDockFriends.setOnClickListener(openFriends);
        if (mDockSettings != null) mDockSettings.setOnClickListener(openSettings);

        mEditProfileButton.setOnClickListener(v -> mVersionSpinner.openProfileEditor(requireActivity()));

        mPlayButton.setOnClickListener(v -> {
            long now = System.currentTimeMillis();
            if (now - mLastPlayClickAt < 2500L || ProgressKeeper.getTaskCount() > 0) {
                return;
            }
            if (mMaintenanceActive) {
                new AlertDialog.Builder(requireContext())
                    .setTitle("Bakım Çalışması")
                    .setMessage(mMaintenanceText)
                    .setPositiveButton("Tamam", null)
                    .show();
                return;
            }
            if (mAccountBanned) {
                new AlertDialog.Builder(requireContext())
                    .setTitle("Hesap Yasaklı")
                    .setMessage("Bu hesap AtemingoLauncher üzerinde yasaklanmıştır.")
                    .setPositiveButton("Tamam", null)
                    .show();
                return;
            }
            mLastPlayClickAt = now;
            claimDailyStreak(true);
            ensureMobileFpsPackInstalled();
            ExtraCore.setValue(ExtraConstants.LAUNCH_GAME, true);
        });

        TextView versionBadge = view.findViewById(R.id.atemingo_version_badge);
        if (versionBadge != null) {
            versionBadge.setText("v" + BuildConfig.VERSION_NAME);
        }

        setupLiquidGlassAnimations(
            view,
            mPlayButton,
            mWallpaperCardButton,
            mToolsDrawerButton,
            mAccountPill,
            mTopSettingsBtn,
            mDailyStreakCard,
            mDockDiscover,
            mDockServers,
            mDockControls,
            mDockFriends,
            mDockSettings
        );

        refreshPlayerPreview();
        refreshDailyStreakUi();
        fetchRemoteConfig();
        showWhatsNewIfUpdated();
        startLauncherHeartbeat();
        checkForAndroidUpdate();
    }

    @SuppressLint("ClickableViewAccessibility")
    private void setupLiquidGlassAnimations(View root, View playBtn, View... interactiveViews) {
        float dp = getResources().getDisplayMetrics().density;
        View[] entranceTargets = new View[]{
            root.findViewById(R.id.atemingo_topbar),
            root.findViewById(R.id.atemingo_left_column),
            root.findViewById(R.id.atemingo_launch_panel),
            root.findViewById(R.id.atemingo_tools_grid),
            root.findViewById(R.id.atemingo_bottom_dock_scroll)
        };
        for (int i = 0; i < entranceTargets.length; i++) {
            View target = entranceTargets[i];
            if (target == null) continue;
            target.setAlpha(0f);
            target.setTranslationY(20f * dp);
            target.animate()
                .alpha(1f)
                .translationY(0f)
                .setStartDelay(i * 65L)
                .setDuration(360L)
                .setInterpolator(new DecelerateInterpolator(1.6f))
                .start();
        }

        // Karakter önizlemesi yumuşak nefes/süzülme animasyonu
        if (mPlayerBodyView != null) {
            ObjectAnimator floatAnim = ObjectAnimator.ofFloat(mPlayerBodyView, "translationY", -2.5f * dp, 2.5f * dp);
            floatAnim.setDuration(2600L);
            floatAnim.setRepeatCount(ValueAnimator.INFINITE);
            floatAnim.setRepeatMode(ValueAnimator.REVERSE);
            floatAnim.setInterpolator(new AccelerateDecelerateInterpolator());
            floatAnim.start();
        }

        // OYNA butonu zarif nefes alma animasyonu
        if (playBtn != null) {
            ObjectAnimator pulseX = ObjectAnimator.ofFloat(playBtn, "scaleX", 1.0f, 1.018f);
            pulseX.setDuration(1900L);
            pulseX.setRepeatCount(ValueAnimator.INFINITE);
            pulseX.setRepeatMode(ValueAnimator.REVERSE);
            pulseX.setInterpolator(new AccelerateDecelerateInterpolator());
            pulseX.start();

            ObjectAnimator pulseY = ObjectAnimator.ofFloat(playBtn, "scaleY", 1.0f, 1.018f);
            pulseY.setDuration(1900L);
            pulseY.setRepeatCount(ValueAnimator.INFINITE);
            pulseY.setRepeatMode(ValueAnimator.REVERSE);
            pulseY.setInterpolator(new AccelerateDecelerateInterpolator());
            pulseY.start();
        }

        // Tüm cam kartlar ve butonlar için yaylı dokunma efekti
        View.OnTouchListener springTouch = (v, ev) -> {
            int action = ev.getActionMasked();
            if (action == MotionEvent.ACTION_DOWN) {
                v.animate().scaleX(0.95f).scaleY(0.95f).setDuration(90L)
                    .setInterpolator(new DecelerateInterpolator()).start();
            } else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                v.animate().scaleX(1f).scaleY(1f).setDuration(220L)
                    .setInterpolator(new OvershootInterpolator(1.8f)).start();
            }
            return false;
        };
        if (playBtn != null) playBtn.setOnTouchListener(springTouch);
        for (View v : interactiveViews) {
            if (v != null) v.setOnTouchListener(springTouch);
        }
    }

    private void installPickedWallpaper(@Nullable Uri uri) {
        if (uri == null) return;
        android.content.Context ctx = getContext();
        if (ctx == null) return;
        Toast.makeText(ctx, "4K arka plan uygulanıyor...", Toast.LENGTH_SHORT).show();
        PojavApplication.sExecutorService.execute(() -> {
            try {
                String mime = ctx.getContentResolver().getType(uri);
                boolean isVideo = mime != null && mime.startsWith("video/");
                String ext = isVideo ? ".mp4" : ".png";
                if (mime != null) {
                    if (mime.contains("webm")) ext = ".webm";
                    else if (mime.contains("jpeg") || mime.contains("jpg")) ext = ".jpg";
                    else if (mime.contains("webp")) ext = ".webp";
                }
                net.kdt.pojavlaunch.views.AtemingoWallpaperView.clearCustomWallpaper(ctx);
                File outFile = new File(ctx.getFilesDir(), "atemingo_custom_bg_" + System.currentTimeMillis() + ext);
                try (InputStream is = ctx.getContentResolver().openInputStream(uri);
                     FileOutputStream fos = new FileOutputStream(outFile)) {
                    if (is == null) throw new Exception("Dosya okunamadı.");
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = is.read(buf)) != -1) fos.write(buf, 0, n);
                }
                net.kdt.pojavlaunch.views.AtemingoWallpaperView.saveCustomWallpaper(
                    ctx, outFile.getAbsolutePath(), isVideo ? "video" : "image"
                );
                if (isAdded()) {
                    requireActivity().runOnUiThread(() -> {
                        net.kdt.pojavlaunch.views.AtemingoWallpaperView wp =
                            requireActivity().findViewById(R.id.atemingo_wallpaper_view);
                        if (wp != null) wp.reload();
                        Toast.makeText(
                            requireContext(),
                            isVideo ? "4K hareketli video arka plan uygulandı!" : "4K duvar kağıdı uygulandı!",
                            Toast.LENGTH_LONG
                        ).show();
                    });
                }
            } catch (Exception e) {
                if (isAdded()) {
                    requireActivity().runOnUiThread(() ->
                        Toast.makeText(requireContext(), "Arka plan yüklenemedi: " + e.getMessage(), Toast.LENGTH_LONG).show()
                    );
                }
            }
        });
    }

    private void showAccountSwitcherDialog() {
        java.util.List<String> names = new java.util.ArrayList<>();
        File accDir = new File(Tools.DIR_ACCOUNT_NEW);
        File[] files = accDir.listFiles();
        if (files != null) {
            for (File f : files) {
                if (f.isFile() && f.getName().endsWith(".json")) {
                    names.add(f.getName().substring(0, f.getName().length() - 5));
                }
            }
        }
        java.util.Collections.sort(names, String.CASE_INSENSITIVE_ORDER);

        String[] items = new String[names.size() + 1];
        items[0] = "➕ Yeni Hesap Ekle (Microsoft / Yerel)";
        for (int i = 0; i < names.size(); i++) {
            items[i + 1] = "👤 " + names.get(i);
        }

        new AlertDialog.Builder(requireContext())
            .setTitle("Hesaplar")
            .setItems(items, (d, which) -> {
                if (which == 0) {
                    ExtraCore.setValue(ExtraConstants.SELECT_AUTH_METHOD, true);
                } else {
                    String chosen = names.get(which - 1);
                    PojavProfile.setCurrentProfile(requireContext(), chosen);
                    View sp = requireActivity().findViewById(R.id.account_spinner);
                    if (sp instanceof com.kdt.mcgui.mcAccountSpinner) {
                        ((com.kdt.mcgui.mcAccountSpinner) sp).reloadAccounts(false, 0);
                    }
                    refreshPlayerPreview();
                    Toast.makeText(requireContext(), "Aktif hesap: " + chosen, Toast.LENGTH_SHORT).show();
                }
            })
            .setNegativeButton("Kapat", null)
            .show();
    }

    private void showWallpaperMenu() {
        boolean soundOn = net.kdt.pojavlaunch.views.AtemingoWallpaperView.isSoundEnabled(requireContext());
        String[] items = new String[]{
            "🎬 4K Video / Fotoğraf Arka Plan Seç",
            soundOn ? "🔊 Arka Plan Sesi: AÇIK (Kapat)" : "🔇 Arka Plan Sesi: KAPALI (Aç)",
            "🗑️ Arka Planı Kaldır (Varsayılana Dön)"
        };
        new AlertDialog.Builder(requireContext())
            .setTitle("4K Hareketli Arka Plan & Ses")
            .setItems(items, (d, which) -> {
                if (which == 0) {
                    try {
                        mPickWallpaper.launch(new String[]{"video/*", "image/*"});
                    } catch (Exception e) {
                        Toast.makeText(requireContext(), "Dosya seçici açılamadı.", Toast.LENGTH_SHORT).show();
                    }
                } else if (which == 1) {
                    boolean next = !net.kdt.pojavlaunch.views.AtemingoWallpaperView.isSoundEnabled(requireContext());
                    net.kdt.pojavlaunch.views.AtemingoWallpaperView.setSoundEnabled(requireContext(), next);
                    net.kdt.pojavlaunch.views.AtemingoWallpaperView wp =
                        requireActivity().findViewById(R.id.atemingo_wallpaper_view);
                    if (wp != null) wp.updateVolume();
                    Toast.makeText(requireContext(), next ? "Arka plan sesi açıldı!" : "Arka plan sesi kapatıldı.", Toast.LENGTH_SHORT).show();
                } else if (which == 2) {
                    net.kdt.pojavlaunch.views.AtemingoWallpaperView.clearCustomWallpaper(requireContext());
                    net.kdt.pojavlaunch.views.AtemingoWallpaperView wp =
                        requireActivity().findViewById(R.id.atemingo_wallpaper_view);
                    if (wp != null) wp.reload();
                    Toast.makeText(requireContext(), "Varsayılan Liquid Glass Aurora'ya dönüldü.", Toast.LENGTH_SHORT).show();
                }
            })
            .setNegativeButton("Kapat", null)
            .show();
    }

    private void showQuickToolsMenu(View.OnClickListener openControls) {
        boolean soundOn = net.kdt.pojavlaunch.views.AtemingoWallpaperView.isSoundEnabled(requireContext());
        String[] items = new String[]{
            "🎬 Hareketli Arka Plan / Duvar Kağıdı Seç (4K)",
            soundOn ? "🔊 Arka Plan Sesi: AÇIK (Kapat)" : "🔇 Arka Plan Sesi: KAPALI (Aç)",
            "✨ Varsayılan Aurora Arka Planına Dön",
            "🎮 Özel Kontrolleri Düzenle",
            "📦 Mod / .JAR Dosyası Kur",
            "📁 Oyun Klasörünü Aç",
            "📤 Log Dosyasını Paylaş",
            "💬 Atemingo Discord Sunucusu",
            "🌐 Atemingo Web Sitesi",
            "🕹️ Gamepad Tuş Eşleyici"
        };
        new AlertDialog.Builder(requireContext())
            .setTitle("Hızlı Araçlar & Kişiselleştirme")
            .setItems(items, (d, which) -> {
                switch (which) {
                    case 0:
                        try {
                            mPickWallpaper.launch(new String[]{"video/*", "image/*"});
                        } catch (Exception e) {
                            Toast.makeText(requireContext(), "Dosya seçici açılamadı.", Toast.LENGTH_SHORT).show();
                        }
                        break;
                    case 1: {
                        boolean next = !net.kdt.pojavlaunch.views.AtemingoWallpaperView.isSoundEnabled(requireContext());
                        net.kdt.pojavlaunch.views.AtemingoWallpaperView.setSoundEnabled(requireContext(), next);
                        net.kdt.pojavlaunch.views.AtemingoWallpaperView wp =
                            requireActivity().findViewById(R.id.atemingo_wallpaper_view);
                        if (wp != null) wp.updateVolume();
                        Toast.makeText(requireContext(), next ? "Arka plan sesi açıldı!" : "Arka plan sesi kapatıldı.", Toast.LENGTH_SHORT).show();
                        break;
                    }
                    case 2: {
                        net.kdt.pojavlaunch.views.AtemingoWallpaperView.clearCustomWallpaper(requireContext());
                        net.kdt.pojavlaunch.views.AtemingoWallpaperView wp =
                            requireActivity().findViewById(R.id.atemingo_wallpaper_view);
                        if (wp != null) wp.reload();
                        Toast.makeText(requireContext(), "Varsayılan Liquid Glass Aurora'ya dönüldü.", Toast.LENGTH_SHORT).show();
                        break;
                    }
                    case 3:
                        openControls.onClick(null);
                        break;
                    case 4:
                        try {
                            mPickModJar.launch(new String[]{"*/*"});
                        } catch (Exception e) {
                            runInstallerWithConfirmation(false);
                        }
                        break;
                    case 5:
                        openPath(requireContext(), getCurrentProfileDirectory(), false);
                        break;
                    case 6:
                        shareLog(requireContext());
                        break;
                    case 7:
                        Tools.openURL(requireActivity(), getString(R.string.discord_invite));
                        break;
                    case 8:
                        Tools.openURL(requireActivity(), Tools.URL_HOME);
                        break;
                    case 9:
                        Tools.swapFragment(requireActivity(), GamepadMapperFragment.class, GamepadMapperFragment.TAG, null);
                        break;
                }
            })
            .setNegativeButton("Kapat", null)
            .show();
    }

    private void fetchRemoteConfig() {
        final android.content.Context appCtx = requireContext().getApplicationContext();
        PojavApplication.sExecutorService.execute(() -> {
            try {
                String urlStr = CONFIG_URL;
                try {
                    MinecraftAccount acc = PojavProfile.getCurrentProfileContent(appCtx, null);
                    if (acc != null && acc.username != null && !acc.username.trim().isEmpty()) {
                        urlStr += "?name=" + URLEncoder.encode(acc.username.trim(), "UTF-8");
                    }
                } catch (Exception ignored) {
                }
                HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
                conn.setUseCaches(false);
                conn.setConnectTimeout(7000);
                conn.setReadTimeout(8000);
                conn.setRequestProperty("User-Agent", "AtemingoLauncher-Android/" + BuildConfig.VERSION_NAME);
                StringBuilder sb = new StringBuilder();
                try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                } finally {
                    conn.disconnect();
                }
                JSONObject cfg = new JSONObject(sb.toString());
                boolean maint = cfg.optBoolean("maintenance", false);
                String maintTxt = cfg.optString("maintenanceText", "Bakım çalışması yapılıyor. Kısa süre sonra tekrar deneyin.").trim();
                boolean banned = cfg.optBoolean("banned", false);
                JSONObject ann = cfg.optJSONObject("announcement");
                boolean annOn = ann != null && ann.optBoolean("enabled", false);
                String annTxt = ann != null ? ann.optString("text", "").trim() : "";

                StringBuilder newsBuf = new StringBuilder();
                org.json.JSONArray newsArr = cfg.optJSONArray("news");
                if (newsArr != null && newsArr.length() > 0) {
                    for (int i = 0; i < newsArr.length(); i++) {
                        JSONObject item = newsArr.optJSONObject(i);
                        if (item == null) continue;
                        String title = item.optString("title", "").trim();
                        String text = item.optString("text", "").trim();
                        String date = item.optString("date", "").trim();
                        if (title.isEmpty() && text.isEmpty()) continue;
                        if (newsBuf.length() > 0) newsBuf.append("\n\n");
                        if (!title.isEmpty()) newsBuf.append("• ").append(title);
                        if (!date.isEmpty()) newsBuf.append(" (").append(date).append(")");
                        if (!text.isEmpty()) newsBuf.append("\n").append(text);
                    }
                }

                mMaintenanceActive = maint;
                if (!maintTxt.isEmpty()) mMaintenanceText = maintTxt;
                mAccountBanned = banned;
                mAnnouncementText = annOn ? annTxt : "";
                mNewsSummary = newsBuf.toString();

                android.app.Activity act = getActivity();
                if (act == null || act.isFinishing()) return;
                act.runOnUiThread(() -> {
                    if (!isAdded() || mAnnouncementBanner == null) return;
                    if (mMaintenanceActive) {
                        mAnnouncementBanner.setText("⚠ BAKIM MODU: " + mMaintenanceText);
                        mAnnouncementBanner.setTextColor(android.graphics.Color.parseColor("#FDE68A"));
                        mAnnouncementBanner.setVisibility(View.VISIBLE);
                    } else if (!mAnnouncementText.isEmpty()) {
                        mAnnouncementBanner.setText("📢 DUYURU: " + mAnnouncementText);
                        mAnnouncementBanner.setTextColor(android.graphics.Color.parseColor("#E0F2FE"));
                        mAnnouncementBanner.setVisibility(View.VISIBLE);
                    } else if (!mNewsSummary.isEmpty()) {
                        mAnnouncementBanner.setText("📰 Yeni haberler var — görmek için dokun");
                        mAnnouncementBanner.setTextColor(android.graphics.Color.parseColor("#6EE7B7"));
                        mAnnouncementBanner.setVisibility(View.VISIBLE);
                    } else {
                        mAnnouncementBanner.setVisibility(View.INVISIBLE);
                    }
                });
            } catch (Exception ignored) {
            }
        });
    }

    private void showRemoteInfoDialog() {
        if (!isAdded()) return;
        StringBuilder body = new StringBuilder();
        if (mMaintenanceActive) {
            body.append("⚠ BAKIM MODU\n").append(mMaintenanceText);
        }
        if (!mAnnouncementText.isEmpty()) {
            if (body.length() > 0) body.append("\n\n");
            body.append("📢 DUYURU\n").append(mAnnouncementText);
        }
        if (!mNewsSummary.isEmpty()) {
            if (body.length() > 0) body.append("\n\n");
            body.append("📰 HABERLER\n").append(mNewsSummary);
        }
        if (body.length() == 0) return;
        new AlertDialog.Builder(requireContext())
            .setTitle("Atemingo Duyuru & Haberler")
            .setMessage(body.toString())
            .setPositiveButton("Tamam", null)
            .show();
    }

    // PC launcher ile aynı /launcher/hello kalp atışı: Discord'da görünmeden de canlı kullanıcı sayısına dahil edilir.
    private void startLauncherHeartbeat() {
        if (sHeartbeatStarted) return;
        sHeartbeatStarted = true;
        final android.content.Context appCtx = requireContext().getApplicationContext();
        Thread t = new Thread(() -> {
            String clientId = "";
            try {
                android.content.SharedPreferences prefs = LauncherPreferences.DEFAULT_PREF;
                if (prefs != null) {
                    clientId = prefs.getString("atemingo_client_id", "");
                    if (clientId.length() < 8) {
                        clientId = "mob-" + java.util.UUID.randomUUID().toString();
                        prefs.edit().putString("atemingo_client_id", clientId).apply();
                    }
                }
            } catch (Exception ignored) {
            }
            if (clientId.length() < 8) clientId = "mob-" + java.util.UUID.randomUUID().toString();

            while (true) {
                try {
                    String name = "";
                    String kind = "offline";
                    try {
                        MinecraftAccount acc = PojavProfile.getCurrentProfileContent(appCtx, null);
                        if (acc != null && acc.username != null) {
                            String trimmed = acc.username.trim();
                            if (trimmed.matches("^[A-Za-z0-9_]{3,16}$")) {
                                name = trimmed;
                            }
                            if (acc.isMicrosoft) kind = "microsoft";
                        }
                    } catch (Exception ignored) {
                    }
                    JSONObject body = new JSONObject();
                    body.put("id", clientId);
                    body.put("name", name);
                    body.put("kind", kind);
                    body.put("platform", "android");
                    byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);

                    HttpURLConnection conn = (HttpURLConnection) new URL(HEARTBEAT_URL).openConnection();
                    conn.setRequestMethod("POST");
                    conn.setDoOutput(true);
                    conn.setConnectTimeout(7000);
                    conn.setReadTimeout(7000);
                    conn.setRequestProperty("Content-Type", "application/json");
                    conn.setRequestProperty("User-Agent", "AtemingoLauncher-Android/" + BuildConfig.VERSION_NAME);
                    try (java.io.OutputStream os = conn.getOutputStream()) {
                        os.write(payload);
                    }
                    conn.getResponseCode();
                    conn.disconnect();
                } catch (Exception ignored) {
                }
                try {
                    Thread.sleep(90000L);
                } catch (InterruptedException e) {
                    break;
                }
            }
        }, "AtemingoHeartbeat");
        t.setDaemon(true);
        t.start();
    }

    private void showWhatsNewIfUpdated() {
        if (sWhatsNewChecked) return;
        sWhatsNewChecked = true;
        try {
            android.content.SharedPreferences prefs = LauncherPreferences.DEFAULT_PREF;
            if (prefs == null) return;
            String curVer = BuildConfig.VERSION_NAME;
            String lastSeen = prefs.getString("atemingo_last_seen_ver", "");
            if (!curVer.equals(lastSeen)) {
                String pendingVer = prefs.getString("atemingo_pending_notes_ver", "");
                String pendingNotes = prefs.getString("atemingo_pending_notes", "").trim();
                String notesToShow = (curVer.equals(pendingVer) && !pendingNotes.isEmpty())
                    ? pendingNotes
                    : CURRENT_RELEASE_NOTES;
                prefs.edit()
                    .putString("atemingo_last_seen_ver", curVer)
                    .remove("atemingo_pending_notes_ver")
                    .remove("atemingo_pending_notes")
                    .apply();
                if (!notesToShow.isEmpty() && isAdded()) {
                    new AlertDialog.Builder(requireContext())
                        .setTitle("AtemingoLauncher v" + curVer + " — Yenilikler")
                        .setMessage(notesToShow)
                        .setPositiveButton("Tamam", null)
                        .show();
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void checkForAndroidUpdate() {
        if (sUpdateChecked) return;
        sUpdateChecked = true;
        final android.content.Context appCtx = requireContext().getApplicationContext();
        PojavApplication.sExecutorService.execute(() -> {
            String bestVer = "";
            String bestUrl = "";
            String bestSha = "";
            String bestNotes = "";

            // 1) Önbelleksiz raw version.json kontrolü
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL(UPDATE_JSON_URL + "?t=" + System.currentTimeMillis()).openConnection();
                conn.setUseCaches(false);
                conn.setRequestProperty("Cache-Control", "no-cache, no-store");
                conn.setConnectTimeout(7000);
                conn.setReadTimeout(9000);
                conn.setRequestProperty("User-Agent", "AtemingoLauncher-Android/" + BuildConfig.VERSION_NAME);
                StringBuilder sb = new StringBuilder();
                try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                } finally {
                    conn.disconnect();
                }
                JSONObject json = new JSONObject(sb.toString());
                String v = json.optString("android_version", "").trim();
                String u = json.optString("android_url", "").trim();
                String s = json.optString("android_sha256", "").trim().toLowerCase(java.util.Locale.ROOT);
                String n = json.optString("android_notes", "").trim();
                if (!v.isEmpty() && !u.isEmpty()) {
                    bestVer = v;
                    bestUrl = u;
                    bestSha = s;
                    bestNotes = n;
                }
            } catch (Exception ignored) {
            }

            // 2) GitHub Releases API'den en son vX.Y.Z-android sürümünü de kontrol et (her zaman direkt son sürüme atla)
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL(GITHUB_RELEASES_API).openConnection();
                conn.setUseCaches(false);
                conn.setRequestProperty("Cache-Control", "no-cache");
                conn.setRequestProperty("Accept", "application/vnd.github+json");
                conn.setConnectTimeout(7000);
                conn.setReadTimeout(9000);
                conn.setRequestProperty("User-Agent", "AtemingoLauncher-Android/" + BuildConfig.VERSION_NAME);
                StringBuilder sb = new StringBuilder();
                try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                } finally {
                    conn.disconnect();
                }
                org.json.JSONArray releases = new org.json.JSONArray(sb.toString());
                for (int i = 0; i < releases.length(); i++) {
                    JSONObject rel = releases.optJSONObject(i);
                    if (rel == null || rel.optBoolean("draft", false)) continue;
                    String tag = rel.optString("tag_name", "");
                    if (!tag.endsWith("-android")) continue;
                    String ver = tag.replaceFirst("^v", "").replaceFirst("-android$", "").trim();
                    org.json.JSONArray assets = rel.optJSONArray("assets");
                    String apkUrl = "";
                    if (assets != null) {
                        for (int j = 0; j < assets.length(); j++) {
                            JSONObject a = assets.optJSONObject(j);
                            if (a == null) continue;
                            String name = a.optString("name", "");
                            if (name.endsWith(".apk")) {
                                apkUrl = a.optString("browser_download_url", "");
                                break;
                            }
                        }
                    }
                    if (!ver.isEmpty() && !apkUrl.isEmpty() && (bestVer.isEmpty() || isNewerVersion(ver, bestVer))) {
                        bestVer = ver;
                        bestUrl = apkUrl;
                        bestSha = "";
                        String body = rel.optString("body", "").trim();
                        if (!body.isEmpty()) bestNotes = body;
                    }
                }
            } catch (Exception ignored) {
            }

            if (!bestVer.isEmpty() && !bestUrl.isEmpty() && isNewerVersion(bestVer, BuildConfig.VERSION_NAME)) {
                if (LauncherPreferences.DEFAULT_PREF != null && !bestNotes.isEmpty()) {
                    LauncherPreferences.DEFAULT_PREF.edit()
                        .putString("atemingo_pending_notes_ver", bestVer)
                        .putString("atemingo_pending_notes", bestNotes)
                        .apply();
                }
                final String fVer = bestVer;
                final String fUrl = bestUrl;
                final String fSha = bestSha;
                final String fNotes = bestNotes;
                android.app.Activity act = getActivity();
                if (act != null && !act.isFinishing()) {
                    act.runOnUiThread(() -> {
                        if (!isAdded()) return;
                        new android.app.AlertDialog.Builder(act)
                            .setTitle("Yeni Güncelleme Hazır: v" + fVer)
                            .setMessage((fNotes.isEmpty() ? "Yeni sürüm yayınlandı." : fNotes)
                                + "\n\nŞimdi indirilip kurulsun mu?")
                            .setPositiveButton("Güncelle", (d, w) -> {
                                Toast.makeText(act, "v" + fVer + " indiriliyor...", Toast.LENGTH_LONG).show();
                                PojavApplication.sExecutorService.execute(() ->
                                    downloadAndPromptDeviceInstall(appCtx, fUrl, fVer, fSha)
                                );
                            })
                            .setNegativeButton("Sonra", null)
                            .show();
                    });
                }
            }
        });
    }

    private void downloadAndPromptDeviceInstall(android.content.Context appCtx, String apkUrl, String targetVer, String expectedSha256) {
        try {
            File dir = new File(appCtx.getExternalFilesDir(null), "updates");
            if (!dir.exists()) dir.mkdirs();
            File apkFile = new File(dir, "AtemingoLauncher-" + targetVer + ".apk");

            // Eski sürüm önbellek APK'larını temizle
            File[] existingFiles = dir.listFiles();
            if (existingFiles != null) {
                for (File f : existingFiles) {
                    if (!f.getName().equals(apkFile.getName())) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                    }
                }
            }

            boolean alreadyValid = apkFile.exists() && apkFile.length() > 1024 * 1024
                && (expectedSha256.isEmpty() || expectedSha256.equals(sha256Hex(apkFile)));

            if (!alreadyValid) {
                File tmpFile = new File(dir, "AtemingoLauncher-" + targetVer + ".apk.tmp");
                HttpURLConnection conn = (HttpURLConnection) new URL(apkUrl).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(90000);
                conn.setRequestProperty("User-Agent", "AtemingoLauncher-Android/" + BuildConfig.VERSION_NAME);
                try (InputStream is = conn.getInputStream(); FileOutputStream fos = new FileOutputStream(tmpFile)) {
                    byte[] buf = new byte[32768];
                    int n;
                    while ((n = is.read(buf)) != -1) {
                        fos.write(buf, 0, n);
                    }
                } finally {
                    conn.disconnect();
                }

                if (!expectedSha256.isEmpty() && !expectedSha256.equals(sha256Hex(tmpFile))) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                    return;
                }
                if (apkFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                }
                if (!tmpFile.renameTo(apkFile)) {
                    return;
                }
            }

            // Doğrudan ön plandaki Activity üzerinden sistem Paket Yükleyiciyi aç
            // (Android 10-15 arka plan BroadcastReceiver kısıtına takılmaz!)
            android.app.Activity act = getActivity();
            if (act == null || act.isFinishing()) return;
            act.runOnUiThread(() -> {
                if (!isAdded()) return;
                try {
                    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O
                            && !appCtx.getPackageManager().canRequestPackageInstalls()) {
                        Toast.makeText(act, "Lütfen Atemingo için 'Bilinmeyen uygulamalara izin ver' ayarını açıp geri dön.", Toast.LENGTH_LONG).show();
                        Intent permIntent = new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + appCtx.getPackageName()));
                        startActivity(permIntent);
                        return;
                    }
                    Uri apkUri = FileProvider.getUriForFile(
                        appCtx,
                        appCtx.getPackageName() + ".updateprovider",
                        apkFile
                    );
                    Intent intent = new Intent(Intent.ACTION_VIEW);
                    intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception e) {
                    Toast.makeText(act, "Kurulum başlatılamadı: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        } catch (Exception e) {
            android.app.Activity act = getActivity();
            if (act != null && !act.isFinishing()) {
                act.runOnUiThread(() ->
                    Toast.makeText(act, "Güncelleme indirilemedi: " + e.getMessage(), Toast.LENGTH_LONG).show()
                );
            }
        }
    }

    private static String sha256Hex(File file) {
        try {
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            try (InputStream is = new java.io.FileInputStream(file)) {
                byte[] buf = new byte[32768];
                int n;
                while ((n = is.read(buf)) != -1) {
                    md.update(buf, 0, n);
                }
            }
            byte[] digest = md.digest();
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format(java.util.Locale.ROOT, "%02x", b));
            }
            return hex.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private static boolean isNewerVersion(String remote, String current) {
        String[] r = remote.replaceAll("[^0-9.]", "").split("\\.");
        String[] c = current.replaceAll("[^0-9.]", "").split("\\.");
        int len = Math.max(r.length, c.length);
        for (int i = 0; i < len; i++) {
            int rv = i < r.length && !r[i].isEmpty() ? Integer.parseInt(r[i]) : 0;
            int cv = i < c.length && !c[i].isEmpty() ? Integer.parseInt(c[i]) : 0;
            if (rv != cv) return rv > cv;
        }
        return false;
    }

    private void refreshPlayerPreview() {
        try {
            MinecraftAccount acc = PojavProfile.getCurrentProfileContent(requireContext(), null);
            boolean signedIn = acc != null && acc.username != null && !acc.username.trim().isEmpty();
            if (!signedIn) {
                if (mPlayerNameView != null) mPlayerNameView.setText("Giriş Yapılmadı");
                if (mAccountPillName != null) mAccountPillName.setText("Hesap Seç");
                if (mPlayerBodyView != null) mPlayerBodyView.setImageResource(R.drawable.atemingo_logo);
                return;
            }
            String uname = acc.username.trim();
            if (mPlayerNameView != null) {
                mPlayerNameView.setText(uname);
            }
            if (mAccountPillName != null) {
                mAccountPillName.setText(uname);
            }
            if (mPlayerBodyView != null) {
                PojavApplication.sExecutorService.execute(() -> {
                    try {
                        String u = "https://mc-heads.net/body/" + URLEncoder.encode(uname, "UTF-8") + "/180";
                        HttpURLConnection conn = (HttpURLConnection) new URL(u).openConnection();
                        conn.setConnectTimeout(6000);
                        conn.setReadTimeout(8000);
                        try (InputStream is = conn.getInputStream()) {
                            Bitmap bmp = BitmapFactory.decodeStream(is);
                            if (bmp != null && isAdded()) {
                                requireActivity().runOnUiThread(() -> {
                                    if (isAdded() && mPlayerBodyView != null) {
                                        mPlayerBodyView.setImageBitmap(bmp);
                                    }
                                });
                            }
                        }
                        conn.disconnect();
                    } catch (Exception ignored) {
                    }
                });
            }
        } catch (Exception ignored) {
        }
    }

    // PC'deki zorunlu AtemingoLauncher.zip kaynak paketini (mobil FPS partikül kaldırmalı)
    // her başlatmada aktif profile zorunlu olarak kurar ve resourcePacks listesinin en sonuna (en yüksek öncelik) ekler.
    private void ensureMobileFpsPackInstalled() {
        final String assetName = "atemingo-mobile-fps-pack.zip";
        final String packName = "AtemingoLauncher.zip";
        final String legacyPackName = "atemingo-mobile-fps-pack.zip";
        final String packEntry = "\"file/" + packName + "\"";
        final String legacyEntry = "\"file/" + legacyPackName + "\"";
        try {
            File gameDir = getCurrentProfileDirectory();
            File rpDir = new File(gameDir, "resourcepacks");
            if (!rpDir.exists()) rpDir.mkdirs();

            // Eski isimdeki mobil paketi temizle
            File oldFile = new File(rpDir, legacyPackName);
            if (oldFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                oldFile.delete();
            }

            File packFile = new File(rpDir, packName);
            // Her başlatmada güncel zorunlu paketi yaz
            try (InputStream is = requireContext().getAssets().open(assetName);
                 FileOutputStream fos = new FileOutputStream(packFile)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = is.read(buf)) != -1) fos.write(buf, 0, n);
            }

            File optFile = new File(gameDir, "options.txt");
            String existing = "";
            if (optFile.exists()) {
                existing = Tools.read(optFile.getAbsolutePath());
            }
            StringBuilder out = new StringBuilder();
            boolean hasRp = false, hasParticles = false, hasShadows = false, hasClouds = false, hasGraphics = false;
            boolean hasMipmap = false, hasRenderDist = false, hasSimDist = false, hasBiomeBlend = false;
            for (String line : existing.split("\n")) {
                String trimmed = line.trim();
                if (trimmed.isEmpty()) continue;
                if (trimmed.startsWith("resourcePacks:[") && trimmed.endsWith("]")) {
                    hasRp = true;
                    String inner = trimmed.substring("resourcePacks:[".length(), trimmed.length() - 1).trim();
                    java.util.List<String> kept = new java.util.ArrayList<>();
                    if (!inner.isEmpty()) {
                        for (String item : inner.split(",")) {
                            String t = item.trim();
                            if (t.isEmpty() || t.equals(packEntry) || t.equals(legacyEntry)) continue;
                            kept.add(t);
                        }
                    }
                    if (kept.isEmpty()) kept.add("\"vanilla\"");
                    kept.add(packEntry);
                    trimmed = "resourcePacks:[" + android.text.TextUtils.join(",", kept) + "]";
                } else if (trimmed.startsWith("mipmapLevels:")) {
                    // Mobil GPU'larda kırmızı Mojang Studios ekranında VRAM taşmasını önler
                    hasMipmap = true;
                    trimmed = "mipmapLevels:0";
                } else if (trimmed.startsWith("renderDistance:")) {
                    hasRenderDist = true;
                    try {
                        int rd = Integer.parseInt(trimmed.substring("renderDistance:".length()).trim());
                        if (rd > 7) trimmed = "renderDistance:6";
                    } catch (Exception ignored) {
                        trimmed = "renderDistance:6";
                    }
                } else if (trimmed.startsWith("simulationDistance:")) {
                    hasSimDist = true;
                    try {
                        int sd = Integer.parseInt(trimmed.substring("simulationDistance:".length()).trim());
                        if (sd > 6) trimmed = "simulationDistance:5";
                    } catch (Exception ignored) {
                        trimmed = "simulationDistance:5";
                    }
                } else if (trimmed.startsWith("biomeBlendRadius:")) {
                    hasBiomeBlend = true;
                } else if (trimmed.startsWith("particles:")) {
                    hasParticles = true;
                } else if (trimmed.startsWith("entityShadows:")) {
                    hasShadows = true;
                } else if (trimmed.startsWith("renderClouds:")) {
                    hasClouds = true;
                } else if (trimmed.startsWith("graphicsMode:")) {
                    hasGraphics = true;
                }
                out.append(trimmed).append("\n");
            }
            if (!hasRp) out.append("resourcePacks:[\"vanilla\",").append(packEntry).append("]\n");
            if (!hasMipmap) out.append("mipmapLevels:0\n");
            if (!hasRenderDist) out.append("renderDistance:6\n");
            if (!hasSimDist) out.append("simulationDistance:5\n");
            if (!hasBiomeBlend) out.append("biomeBlendRadius:0\n");
            if (!hasParticles) out.append("particles:2\n");
            if (!hasShadows) out.append("entityShadows:false\n");
            if (!hasClouds) out.append("renderClouds:\"false\"\n");
            if (!hasGraphics) out.append("graphicsMode:0\n");
            Tools.write(optFile.getAbsolutePath(), out.toString());
        } catch (Exception ignored) {
        }
    }

    private File getCurrentProfileDirectory() {
        String currentProfile = LauncherPreferences.DEFAULT_PREF.getString(LauncherPreferences.PREF_KEY_CURRENT_PROFILE, null);
        if(!Tools.isValidString(currentProfile)) return new File(Tools.DIR_GAME_NEW);
        LauncherProfiles.load();
        MinecraftProfile profileObject = LauncherProfiles.mainProfileJson.profiles.get(currentProfile);
        if(profileObject == null) return new File(Tools.DIR_GAME_NEW);
        return Tools.getGameDirPath(profileObject);
    }

    private String currentStreakIdentity() {
        try {
            MinecraftAccount acc = PojavProfile.getCurrentProfileContent(requireContext(), null);
            if (acc != null && acc.username != null && !acc.username.trim().isEmpty()) {
                return acc.username.trim().toLowerCase(java.util.Locale.ROOT);
            }
        } catch (Exception ignored) {
        }
        return "guest";
    }

    private static String todayKey(long offsetDays) {
        java.util.Calendar cal = java.util.Calendar.getInstance();
        cal.add(java.util.Calendar.DAY_OF_YEAR, (int) offsetDays);
        return String.format(java.util.Locale.ROOT, "%04d-%02d-%02d",
            cal.get(java.util.Calendar.YEAR),
            cal.get(java.util.Calendar.MONTH) + 1,
            cal.get(java.util.Calendar.DAY_OF_MONTH));
    }

    private void refreshDailyStreakUi() {
        if (!isAdded() || mDailyStreakCount == null || mDailyStreakButton == null) return;
        try {
            android.content.SharedPreferences prefs = LauncherPreferences.DEFAULT_PREF;
            if (prefs == null) return;
            String id = currentStreakIdentity();
            String raw = prefs.getString("atemingo_daily_" + id, "");
            String jsonStr = net.kdt.pojavlaunch.utils.AtemingoDataProtection.unprotect(raw);
            int savedStreak = 0;
            String last = "";
            if (jsonStr != null && !jsonStr.isEmpty()) {
                JSONObject obj = new JSONObject(jsonStr);
                savedStreak = obj.optInt("streak", 0);
                last = obj.optString("last", "");
            }
            String today = todayKey(0);
            String yesterday = todayKey(-1);
            boolean claimedToday = today.equals(last);
            int activeStreak = (claimedToday || yesterday.equals(last)) ? savedStreak : 0;
            int dayInCycle = activeStreak == 0 ? 0 : ((activeStreak - 1) % 7) + 1;
            mDailyStreakCount.setText("🔥 " + activeStreak + " Gün" + (activeStreak > 0 ? " · " + dayInCycle + "/7" : ""));
            if (claimedToday) {
                mDailyStreakButton.setText("✓ Bugün İşaretlendi");
                mDailyStreakButton.setTextColor(android.graphics.Color.parseColor("#6EE7B7"));
            } else {
                mDailyStreakButton.setText("🔥 Minecraft'a girince işlenir");
                mDailyStreakButton.setTextColor(android.graphics.Color.parseColor("#FDE68A"));
            }
        } catch (Exception ignored) {
        }
    }

    private void claimDailyStreak(boolean silentIfAlready) {
        if (!isAdded()) return;
        try {
            android.content.SharedPreferences prefs = LauncherPreferences.DEFAULT_PREF;
            if (prefs == null) return;
            String id = currentStreakIdentity();
            String key = "atemingo_daily_" + id;
            String raw = prefs.getString(key, "");
            String jsonStr = net.kdt.pojavlaunch.utils.AtemingoDataProtection.unprotect(raw);
            int savedStreak = 0;
            String last = "";
            if (jsonStr != null && !jsonStr.isEmpty()) {
                JSONObject obj = new JSONObject(jsonStr);
                savedStreak = obj.optInt("streak", 0);
                last = obj.optString("last", "");
            }
            String today = todayKey(0);
            String yesterday = todayKey(-1);
            if (today.equals(last)) {
                if (!silentIfAlready) {
                    Toast.makeText(requireContext(), "Bugünkü serini zaten işaretledin!", Toast.LENGTH_SHORT).show();
                }
                return;
            }
            int nextStreak = yesterday.equals(last) ? savedStreak + 1 : 1;
            JSONObject next = new JSONObject();
            next.put("streak", nextStreak);
            next.put("last", today);
            prefs.edit().putString(key, net.kdt.pojavlaunch.utils.AtemingoDataProtection.protect(next.toString())).apply();
            refreshDailyStreakUi();
            Toast.makeText(requireContext(), "🔥 " + nextStreak + " günlük seri işlendi!", Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        mVersionSpinner.reloadProfiles();
        refreshPlayerPreview();
        refreshDailyStreakUi();
    }

    private void copyPickedModToProfile(@Nullable Uri uri) {
        if (uri == null || !isAdded()) return;
        String fileName = "mod-" + System.currentTimeMillis() + ".jar";
        try (Cursor cursor = requireContext().getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String n = cursor.getString(idx);
                    if (n != null && !n.trim().isEmpty()) fileName = n.trim();
                }
            }
        } catch (Exception ignored) {}

        if (!fileName.toLowerCase().endsWith(".jar")) {
            Toast.makeText(requireContext(), "Lütfen bir .jar mod dosyası seçin.", Toast.LENGTH_LONG).show();
            return;
        }
        String finalName = fileName;
        PojavApplication.sExecutorService.execute(() -> {
            try {
                File gameDir = getCurrentProfileDirectory();
                File modsDir = new File(gameDir, "mods");
                if (!modsDir.exists()) modsDir.mkdirs();
                File dest = new File(modsDir, finalName);
                try (InputStream is = requireContext().getContentResolver().openInputStream(uri);
                     FileOutputStream fos = new FileOutputStream(dest)) {
                    if (is == null) throw new RuntimeException("Dosya okunamadı");
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = is.read(buf)) != -1) fos.write(buf, 0, n);
                }
                requireActivity().runOnUiThread(() -> {
                    if (isAdded()) {
                        Toast.makeText(requireContext(), "Mod kuruldu: " + finalName, Toast.LENGTH_LONG).show();
                    }
                });
            } catch (Exception e) {
                requireActivity().runOnUiThread(() -> {
                    if (isAdded()) {
                        Toast.makeText(requireContext(), "Mod kurulamadı: " + e.getMessage(), Toast.LENGTH_LONG).show();
                    }
                });
            }
        });
    }

    private void runInstallerWithConfirmation(boolean isCustomArgs) {
        if (ProgressKeeper.getTaskCount() == 0)
            Tools.installMod(requireActivity(), isCustomArgs);
        else
            Toast.makeText(requireContext(), R.string.tasks_ongoing, Toast.LENGTH_LONG).show();
    }
}
