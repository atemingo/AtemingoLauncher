package net.kdt.pojavlaunch.fragments;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

import net.kdt.pojavlaunch.PojavApplication;
import net.kdt.pojavlaunch.R;
import net.kdt.pojavlaunch.Tools;
import net.kdt.pojavlaunch.prefs.LauncherPreferences;
import net.kdt.pojavlaunch.value.launcherprofiles.LauncherProfiles;
import net.kdt.pojavlaunch.value.launcherprofiles.MinecraftProfile;

import org.json.JSONArray;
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
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class AtemingoModrinthFragment extends Fragment {
    public static final String TAG = "AtemingoModrinthFragment";
    private static final String MODRINTH_API = "https://api.modrinth.com/v2";
    private static final Pattern MC_VER_RE = Pattern.compile("(1\\.\\d+(?:\\.\\d+)?)");
    private static final LruCache<String, Bitmap> ICON_CACHE = new LruCache<>(64);

    private static final String[] SORT_KEYS = {"relevance", "downloads", "newest", "updated"};
    private static final String[] SORT_LABELS = {"Alaka (Modrinth)", "En Çok İndirilen", "En Yeni", "Son Güncellenen"};

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final List<MinecraftProfile> profileList = new ArrayList<>();
    private final List<String> profileLabels = new ArrayList<>();
    private MinecraftProfile selectedProfile = null;
    private String currentCategory = "mod";
    private String currentSort = "relevance";
    private boolean alive = false;

    private EditText searchInput;
    private TextView statusText;
    private LinearLayout resultsContainer;
    private TextView tabMod, tabResourcePack, tabShader, tabModpack;

    public AtemingoModrinthFragment() {
        super(R.layout.fragment_atemingo_modrinth);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        alive = true;
        searchInput = view.findViewById(R.id.modrinth_search_input);
        statusText = view.findViewById(R.id.modrinth_status_text);
        resultsContainer = view.findViewById(R.id.modrinth_results_container);
        Spinner profileSpinner = view.findViewById(R.id.modrinth_profile_spinner);
        Spinner sortSpinner = view.findViewById(R.id.modrinth_sort_spinner);

        tabMod = view.findViewById(R.id.tab_cat_mod);
        tabResourcePack = view.findViewById(R.id.tab_cat_resourcepack);
        tabShader = view.findViewById(R.id.tab_cat_shader);
        tabModpack = view.findViewById(R.id.tab_cat_modpack);

        view.findViewById(R.id.modrinth_back_btn).setOnClickListener(v ->
            requireActivity().getSupportFragmentManager().popBackStack()
        );

        tabMod.setOnClickListener(v -> selectCategory("mod"));
        tabResourcePack.setOnClickListener(v -> selectCategory("resourcepack"));
        tabShader.setOnClickListener(v -> selectCategory("shader"));
        tabModpack.setOnClickListener(v -> selectCategory("modpack"));

        ArrayAdapter<String> sortAdapter = new ArrayAdapter<>(requireContext(), android.R.layout.simple_spinner_item, SORT_LABELS);
        sortAdapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        sortSpinner.setAdapter(sortAdapter);
        sortSpinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View v, int position, long id) {
                if (v instanceof TextView) {
                    ((TextView) v).setTextColor(Color.parseColor("#E2E8F0"));
                    ((TextView) v).setTextSize(10f);
                }
                String next = SORT_KEYS[position];
                if (!next.equals(currentSort)) {
                    currentSort = next;
                    runSearch();
                }
            }
            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });

        loadProfiles(profileSpinner);

        view.findViewById(R.id.modrinth_search_btn).setOnClickListener(v -> runSearch());
        searchInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEARCH) {
                runSearch();
                return true;
            }
            return false;
        });

        updateCategoryTabs();
        runSearch();
    }

    @Override
    public void onDestroyView() {
        alive = false;
        super.onDestroyView();
    }

    private void selectCategory(String cat) {
        if (cat.equals(currentCategory)) return;
        currentCategory = cat;
        updateCategoryTabs();
        runSearch();
    }

    private void updateCategoryTabs() {
        styleTab(tabMod, "mod".equals(currentCategory));
        styleTab(tabResourcePack, "resourcepack".equals(currentCategory));
        styleTab(tabShader, "shader".equals(currentCategory));
        styleTab(tabModpack, "modpack".equals(currentCategory));
    }

    private void styleTab(TextView tv, boolean active) {
        if (tv == null) return;
        tv.setBackgroundResource(active ? R.drawable.mine_button_background : R.drawable.atemingo_glass_card);
        tv.setTextColor(active ? Color.parseColor("#06101B") : Color.parseColor("#E2E8F0"));
    }

    private void loadProfiles(Spinner spinner) {
        LauncherProfiles.load();
        profileList.clear();
        profileLabels.clear();
        String currentKey = LauncherPreferences.DEFAULT_PREF.getString(LauncherPreferences.PREF_KEY_CURRENT_PROFILE, "");
        int selectedIndex = 0;

        if (LauncherProfiles.mainProfileJson != null && LauncherProfiles.mainProfileJson.profiles != null) {
            int idx = 0;
            for (Map.Entry<String, MinecraftProfile> entry : LauncherProfiles.mainProfileJson.profiles.entrySet()) {
                MinecraftProfile p = entry.getValue();
                if (p == null) continue;
                profileList.add(p);
                String name = (p.name != null && !p.name.trim().isEmpty()) ? p.name.trim() : "Profil";
                String mcVer = extractMcVersion(p.lastVersionId);
                profileLabels.add(name + " (" + mcVer + ")");
                if (entry.getKey().equals(currentKey)) selectedIndex = idx;
                idx++;
            }
        }

        if (profileList.isEmpty()) {
            MinecraftProfile def = MinecraftProfile.getDefaultProfile();
            profileList.add(def);
            profileLabels.add(def.name + " (" + extractMcVersion(def.lastVersionId) + ")");
        }

        selectedProfile = profileList.get(selectedIndex);
        ArrayAdapter<String> adapter = new ArrayAdapter<>(requireContext(), android.R.layout.simple_spinner_item, profileLabels);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        spinner.setAdapter(adapter);
        spinner.setSelection(selectedIndex);
        spinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                if (view instanceof TextView) {
                    ((TextView) view).setTextColor(Color.WHITE);
                    ((TextView) view).setTextSize(10f);
                }
                if (position >= 0 && position < profileList.size()) {
                    selectedProfile = profileList.get(position);
                    runSearch();
                }
            }
            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });
    }

    private String extractMcVersion(@Nullable String versionId) {
        if (versionId == null || versionId.trim().isEmpty()) return "1.21.4";
        Matcher m = MC_VER_RE.matcher(versionId);
        String found = null;
        while (m.find()) found = m.group(1);
        return found != null ? found : "1.21.4";
    }

    private String categoryLabel(String cat) {
        switch (cat) {
            case "resourcepack": return "Kaynak Paketi";
            case "shader": return "Shader";
            case "modpack": return "Modpack";
            default: return "Fabric Mod";
        }
    }

    private void runSearch() {
        String mcVer = selectedProfile != null ? extractMcVersion(selectedProfile.lastVersionId) : "1.21.4";
        String q = searchInput != null ? searchInput.getText().toString().trim() : "";
        String cat = currentCategory;
        String sort = currentSort;
        statusText.setText("Modrinth aranıyor (" + categoryLabel(cat) + " · " + mcVer + ")...");
        resultsContainer.removeAllViews();

        PojavApplication.sExecutorService.execute(() -> {
            try {
                boolean useFabricLoader = "mod".equals(cat) || "modpack".equals(cat);
                String facets = useFabricLoader
                    ? "[[\"project_type:" + cat + "\"],[\"versions:" + mcVer + "\"],[\"categories:fabric\"]]"
                    : "[[\"project_type:" + cat + "\"],[\"versions:" + mcVer + "\"]]";
                String url = MODRINTH_API + "/search?limit=24&index=" + URLEncoder.encode(sort, "UTF-8")
                    + "&query=" + URLEncoder.encode(q, "UTF-8")
                    + "&facets=" + URLEncoder.encode(facets, "UTF-8");
                JSONObject data = new JSONObject(httpGetString(url));
                JSONArray hits = data.optJSONArray("hits");
                ui.post(() -> {
                    if (!alive || !cat.equals(currentCategory)) return;
                    renderHits(hits, mcVer, cat);
                });
            } catch (Exception e) {
                ui.post(() -> {
                    if (!alive) return;
                    statusText.setText("Modrinth hatası: " + e.getMessage());
                });
            }
        });
    }

    private void renderHits(@Nullable JSONArray hits, String mcVer, String cat) {
        resultsContainer.removeAllViews();
        Context ctx = getContext();
        if (ctx == null) return;
        if (hits == null || hits.length() == 0) {
            statusText.setText(mcVer + " için " + categoryLabel(cat) + " bulunamadı.");
            return;
        }
        String targetName = selectedProfile != null && selectedProfile.name != null ? selectedProfile.name : "Profil";
        statusText.setText(hits.length() + " " + categoryLabel(cat) + " · Hedef: " + targetName + " (" + mcVer + ")");

        int iconPx = (int) (46 * ctx.getResources().getDisplayMetrics().density);

        for (int i = 0; i < hits.length(); i++) {
            JSONObject h = hits.optJSONObject(i);
            if (h == null) continue;
            String projectId = h.optString("project_id", "");
            String title = h.optString("title", "İçerik");
            String desc = h.optString("description", "");
            String iconUrl = h.optString("icon_url", "");
            int downloads = h.optInt("downloads", 0);

            LinearLayout card = new LinearLayout(ctx);
            card.setOrientation(LinearLayout.HORIZONTAL);
            card.setGravity(Gravity.CENTER_VERTICAL);
            card.setBackgroundResource(R.drawable.atemingo_glass_card);
            card.setPadding(16, 12, 16, 12);
            LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
            );
            clp.setMargins(0, 0, 0, 10);
            card.setLayoutParams(clp);

            // Modrinth proje ikonu
            ImageView iconView = new ImageView(ctx);
            LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(iconPx, iconPx);
            ilp.setMargins(0, 0, 14, 0);
            iconView.setLayoutParams(ilp);
            iconView.setScaleType(ImageView.ScaleType.CENTER_CROP);
            iconView.setBackgroundResource(R.drawable.background_card);
            iconView.setImageResource(R.drawable.atemingo_logo);
            loadIconAsync(iconUrl, iconView);
            card.addView(iconView);

            LinearLayout info = new LinearLayout(ctx);
            info.setOrientation(LinearLayout.VERTICAL);
            info.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

            TextView tvTitle = new TextView(ctx);
            tvTitle.setText(title);
            tvTitle.setTextColor(Color.WHITE);
            tvTitle.setTextSize(12.5f);
            tvTitle.setTypeface(null, Typeface.BOLD);
            info.addView(tvTitle);

            TextView tvDesc = new TextView(ctx);
            tvDesc.setText(desc);
            tvDesc.setTextColor(Color.parseColor("#CBD5E1"));
            tvDesc.setTextSize(10f);
            tvDesc.setMaxLines(2);
            info.addView(tvDesc);

            TextView tvMeta = new TextView(ctx);
            tvMeta.setText(formatDownloads(downloads) + " indirme · " + categoryLabel(cat) + " · " + mcVer);
            tvMeta.setTextColor(Color.parseColor("#7DD3FC"));
            tvMeta.setTextSize(9f);
            tvMeta.setPadding(0, 3, 0, 0);
            info.addView(tvMeta);

            card.addView(info);

            Button btn = new Button(ctx);
            btn.setText("Yükle");
            btn.setAllCaps(false);
            btn.setTextColor(Color.parseColor("#06101B"));
            btn.setTextSize(10.5f);
            btn.setTypeface(null, Typeface.BOLD);
            btn.setBackgroundResource(R.drawable.mine_button_background);
            btn.setPadding(20, 6, 20, 6);
            LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
            );
            blp.setMargins(10, 0, 0, 0);
            btn.setLayoutParams(blp);
            btn.setOnClickListener(v -> installProject(projectId, title, mcVer, cat, btn));
            card.addView(btn);

            resultsContainer.addView(card);
        }
    }

    private void loadIconAsync(String urlStr, ImageView target) {
        if (urlStr == null || urlStr.isEmpty()) return;
        Bitmap cached = ICON_CACHE.get(urlStr);
        if (cached != null) {
            target.setImageBitmap(cached);
            return;
        }
        target.setTag(urlStr);
        PojavApplication.sExecutorService.execute(() -> {
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(8000);
                conn.setRequestProperty("User-Agent", "AtemingoLauncher-Android/0.1.0");
                try (InputStream is = conn.getInputStream()) {
                    Bitmap bmp = BitmapFactory.decodeStream(is);
                    if (bmp != null) {
                        ICON_CACHE.put(urlStr, bmp);
                        ui.post(() -> {
                            if (alive && urlStr.equals(target.getTag())) {
                                target.setImageBitmap(bmp);
                            }
                        });
                    }
                } finally {
                    conn.disconnect();
                }
            } catch (Exception ignored) {}
        });
    }

    private void installProject(String projectId, String title, String mcVer, String cat, Button btn) {
        if (selectedProfile == null) {
            Toast.makeText(requireContext(), "Önce bir profil seç.", Toast.LENGTH_SHORT).show();
            return;
        }
        btn.setEnabled(false);
        btn.setText("İndiriliyor...");
        MinecraftProfile targetProfile = selectedProfile;

        PojavApplication.sExecutorService.execute(() -> {
            try {
                boolean useFabricLoader = "mod".equals(cat) || "modpack".equals(cat);
                String url = MODRINTH_API + "/project/" + URLEncoder.encode(projectId, "UTF-8")
                    + "/version?game_versions=" + URLEncoder.encode("[\"" + mcVer + "\"]", "UTF-8")
                    + (useFabricLoader ? "&loaders=" + URLEncoder.encode("[\"fabric\"]", "UTF-8") : "");
                JSONArray versions = new JSONArray(httpGetString(url));
                if (versions.length() == 0) {
                    throw new RuntimeException(mcVer + " için uyumlu dosya bulunamadı.");
                }
                JSONObject latest = versions.getJSONObject(0);
                JSONArray files = latest.getJSONArray("files");
                JSONObject chosen = files.getJSONObject(0);
                for (int i = 0; i < files.length(); i++) {
                    JSONObject f = files.getJSONObject(i);
                    if (f.optBoolean("primary", false)) {
                        chosen = f;
                        break;
                    }
                }
                String downloadUrl = chosen.getString("url");
                String filename = chosen.getString("filename");

                String subFolder;
                if ("resourcepack".equals(cat)) subFolder = "resourcepacks";
                else if ("shader".equals(cat)) subFolder = "shaderpacks";
                else if ("modpack".equals(cat)) subFolder = "modpacks";
                else subFolder = "mods";

                File gameDir = Tools.getGameDirPath(targetProfile);
                File destDir = new File(gameDir, subFolder);
                if (!destDir.exists()) destDir.mkdirs();
                File outFile = new File(destDir, filename);

                downloadToFile(downloadUrl, outFile);

                ui.post(() -> {
                    if (!alive) return;
                    btn.setText("Kuruldu ✓");
                    Toast.makeText(requireContext(), title + " → " + subFolder + "/" + filename, Toast.LENGTH_SHORT).show();
                });
            } catch (Exception e) {
                ui.post(() -> {
                    if (!alive) return;
                    btn.setEnabled(true);
                    btn.setText("Tekrar Dene");
                    Toast.makeText(requireContext(), "Hata: " + e.getMessage(), Toast.LENGTH_LONG).show();
                });
            }
        });
    }

    private String formatDownloads(int n) {
        if (n >= 1_000_000) return String.format("%.1fM", n / 1_000_000.0);
        if (n >= 1_000) return String.format("%.1fK", n / 1_000.0);
        return String.valueOf(n);
    }

    private String httpGetString(String urlStr) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(15000);
        conn.setRequestProperty("User-Agent", "AtemingoLauncher-Android/0.1.0");
        try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            return sb.toString();
        } finally {
            conn.disconnect();
        }
    }

    private void downloadToFile(String urlStr, File dest) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        conn.setRequestProperty("User-Agent", "AtemingoLauncher-Android/0.1.0");
        try (InputStream is = conn.getInputStream(); FileOutputStream fos = new FileOutputStream(dest)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = is.read(buf)) != -1) fos.write(buf, 0, n);
        } finally {
            conn.disconnect();
        }
    }
}
