package net.kdt.pojavlaunch.fragments;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AlertDialog;
import androidx.fragment.app.Fragment;

import net.kdt.pojavlaunch.PojavApplication;
import net.kdt.pojavlaunch.Tools;
import net.kdt.pojavlaunch.prefs.LauncherPreferences;
import net.kdt.pojavlaunch.utils.AtemingoDataProtection;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * PC'deki Sunucular sayfasının (Partner Sunucular + Sunucularım / MyServers) Android sürümü.
 */
public class AtemingoServersFragment extends Fragment {
    public static final String TAG = "AtemingoServersFragment";
    private static final String CONFIG_URL = "https://atemingo-friends.vercel.app/config";
    private static final String PREF_MY_SERVERS = "atemingo_my_servers_v1";

    private boolean showMine = false;
    private Button tabPartner;
    private Button tabMine;
    private LinearLayout listContainer;
    private final List<String[]> partnerServers = new ArrayList<>();
    private final List<String[]> myServers = new ArrayList<>();

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable cardBg(int fill, int stroke) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(14));
        d.setStroke(dp(1), stroke);
        return d;
    }

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        LinearLayout root = new LinearLayout(requireContext());
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#78060E1C"));
        root.setPadding(dp(14), dp(12), dp(14), dp(12));

        // Üst başlık + geri butonu
        LinearLayout header = new LinearLayout(requireContext());
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);

        Button backBtn = new Button(requireContext());
        backBtn.setText("‹ Geri");
        backBtn.setAllCaps(false);
        backBtn.setTextColor(Color.WHITE);
        backBtn.setBackground(cardBg(Color.parseColor("#18223A"), Color.parseColor("#334155")));
        backBtn.setPadding(dp(12), dp(4), dp(12), dp(4));
        backBtn.setOnClickListener(v -> Tools.backToMainMenu(requireActivity()));
        header.addView(backBtn);

        TextView title = new TextView(requireContext());
        title.setText("Sunucular");
        title.setTextColor(Color.WHITE);
        title.setTextSize(17);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        tlp.setMargins(dp(12), 0, dp(8), 0);
        title.setLayoutParams(tlp);
        header.addView(title);

        Button addBtn = new Button(requireContext());
        addBtn.setText("+ Ekle");
        addBtn.setAllCaps(false);
        addBtn.setTextColor(Color.parseColor("#06101B"));
        addBtn.setTypeface(null, android.graphics.Typeface.BOLD);
        addBtn.setBackground(cardBg(Color.parseColor("#34D399"), Color.parseColor("#6EE7B7")));
        addBtn.setPadding(dp(12), dp(4), dp(12), dp(4));
        addBtn.setOnClickListener(v -> showAddServerDialog());
        header.addView(addBtn);
        root.addView(header);

        // Sekmeler: Partner Sunucular | Sunucularım
        LinearLayout tabs = new LinearLayout(requireContext());
        tabs.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams tabRowLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tabRowLp.topMargin = dp(10);
        tabRowLp.bottomMargin = dp(10);
        tabs.setLayoutParams(tabRowLp);

        tabPartner = new Button(requireContext());
        tabPartner.setText("Partner Sunucular");
        tabPartner.setAllCaps(false);
        LinearLayout.LayoutParams lp1 = new LinearLayout.LayoutParams(0, dp(38), 1f);
        lp1.rightMargin = dp(6);
        tabPartner.setLayoutParams(lp1);
        tabPartner.setOnClickListener(v -> { showMine = false; renderList(); });
        tabs.addView(tabPartner);

        tabMine = new Button(requireContext());
        tabMine.setText("Sunucularım");
        tabMine.setAllCaps(false);
        LinearLayout.LayoutParams lp2 = new LinearLayout.LayoutParams(0, dp(38), 1f);
        lp2.leftMargin = dp(6);
        tabMine.setLayoutParams(lp2);
        tabMine.setOnClickListener(v -> { showMine = true; renderList(); });
        tabs.addView(tabMine);
        root.addView(tabs);

        ScrollView scroll = new ScrollView(requireContext());
        scroll.setLayoutParams(new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        listContainer = new LinearLayout(requireContext());
        listContainer.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(listContainer);
        root.addView(scroll);

        loadMyServers();
        renderList();
        fetchPartnerServers();
        return root;
    }

    private void loadMyServers() {
        myServers.clear();
        try {
            if (LauncherPreferences.DEFAULT_PREF == null) return;
            String raw = LauncherPreferences.DEFAULT_PREF.getString(PREF_MY_SERVERS, "");
            String jsonStr = AtemingoDataProtection.unprotect(raw);
            if (jsonStr == null || jsonStr.isEmpty()) return;
            JSONArray arr = new JSONArray(jsonStr);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                String name = o.optString("name", "").trim();
                String ip = o.optString("ip", "").trim();
                if (!ip.isEmpty()) myServers.add(new String[]{name.isEmpty() ? ip : name, ip});
            }
        } catch (Exception ignored) {
        }
    }

    private void saveMyServers() {
        try {
            if (LauncherPreferences.DEFAULT_PREF == null) return;
            JSONArray arr = new JSONArray();
            for (String[] s : myServers) {
                JSONObject o = new JSONObject();
                o.put("name", s[0]);
                o.put("ip", s[1]);
                arr.put(o);
            }
            LauncherPreferences.DEFAULT_PREF.edit()
                .putString(PREF_MY_SERVERS, AtemingoDataProtection.protect(arr.toString()))
                .apply();
        } catch (Exception ignored) {
        }
    }

    private void fetchPartnerServers() {
        PojavApplication.sExecutorService.execute(() -> {
            List<String[]> fetched = new ArrayList<>();
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL(CONFIG_URL).openConnection();
                conn.setConnectTimeout(7000);
                conn.setReadTimeout(8000);
                StringBuilder sb = new StringBuilder();
                try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                } finally {
                    conn.disconnect();
                }
                JSONObject cfg = new JSONObject(sb.toString());
                JSONArray arr = cfg.optJSONArray("servers");
                if (arr != null) {
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject o = arr.optJSONObject(i);
                        if (o == null) continue;
                        String name = o.optString("name", "").trim();
                        String ip = o.optString("ip", "").trim();
                        if (!ip.isEmpty()) fetched.add(new String[]{name.isEmpty() ? ip : name, ip});
                    }
                }
            } catch (Exception ignored) {
            }
            if (fetched.isEmpty()) {
                fetched.add(new String[]{"LUNEX VANİLLA", "lunexvanilla.com"});
            }
            if (isAdded()) {
                requireActivity().runOnUiThread(() -> {
                    if (!isAdded()) return;
                    partnerServers.clear();
                    partnerServers.addAll(fetched);
                    renderList();
                });
            }
        });
    }

    private void renderList() {
        if (!isAdded() || listContainer == null) return;
        tabPartner.setBackground(cardBg(
            !showMine ? Color.parseColor("#0EA5E9") : Color.parseColor("#11182C"),
            !showMine ? Color.parseColor("#38BDF8") : Color.parseColor("#1E293B")));
        tabPartner.setTextColor(!showMine ? Color.parseColor("#06101B") : Color.parseColor("#CBD5E1"));
        tabMine.setBackground(cardBg(
            showMine ? Color.parseColor("#10B981") : Color.parseColor("#11182C"),
            showMine ? Color.parseColor("#34D399") : Color.parseColor("#1E293B")));
        tabMine.setTextColor(showMine ? Color.parseColor("#06101B") : Color.parseColor("#CBD5E1"));

        listContainer.removeAllViews();
        List<String[]> items = showMine ? myServers : partnerServers;
        if (items.isEmpty()) {
            TextView empty = new TextView(requireContext());
            empty.setText(showMine ? "Henüz sunucu eklemedin. Sağ üstten '+ Ekle'ye dokun." : "Partner sunucular yükleniyor...");
            empty.setTextColor(Color.parseColor("#94A3B8"));
            empty.setPadding(dp(8), dp(20), dp(8), dp(20));
            listContainer.addView(empty);
            return;
        }

        for (int i = 0; i < items.size(); i++) {
            final int idx = i;
            final String name = items.get(i)[0];
            final String ip = items.get(i)[1];

            LinearLayout card = new LinearLayout(requireContext());
            card.setOrientation(LinearLayout.HORIZONTAL);
            card.setGravity(Gravity.CENTER_VERTICAL);
            card.setBackground(cardBg(Color.parseColor("#11182C"), Color.parseColor("#24324E")));
            card.setPadding(dp(14), dp(12), dp(12), dp(12));
            LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            clp.bottomMargin = dp(8);
            card.setLayoutParams(clp);

            LinearLayout info = new LinearLayout(requireContext());
            info.setOrientation(LinearLayout.VERTICAL);
            info.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

            TextView tvName = new TextView(requireContext());
            tvName.setText(name);
            tvName.setTextColor(Color.WHITE);
            tvName.setTextSize(15);
            tvName.setTypeface(null, android.graphics.Typeface.BOLD);
            info.addView(tvName);

            TextView tvIp = new TextView(requireContext());
            tvIp.setText(ip);
            tvIp.setTextColor(Color.parseColor("#7DD3FC"));
            tvIp.setTextSize(12);
            info.addView(tvIp);
            card.addView(info);

            Button copyBtn = new Button(requireContext());
            copyBtn.setText("IP Kopyala");
            copyBtn.setAllCaps(false);
            copyBtn.setTextSize(12);
            copyBtn.setTextColor(Color.parseColor("#06101B"));
            copyBtn.setTypeface(null, android.graphics.Typeface.BOLD);
            copyBtn.setBackground(cardBg(Color.parseColor("#38BDF8"), Color.parseColor("#7DD3FC")));
            copyBtn.setPadding(dp(10), dp(4), dp(10), dp(4));
            copyBtn.setOnClickListener(v -> {
                ClipboardManager cm = (ClipboardManager) requireContext().getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("server_ip", ip));
                Toast.makeText(requireContext(), "IP kopyalandı: " + ip, Toast.LENGTH_SHORT).show();
            });
            card.addView(copyBtn);

            if (showMine) {
                Button delBtn = new Button(requireContext());
                delBtn.setText("Sil");
                delBtn.setAllCaps(false);
                delBtn.setTextSize(12);
                delBtn.setTextColor(Color.parseColor("#FECDD3"));
                delBtn.setBackground(cardBg(Color.parseColor("#3B1622"), Color.parseColor("#F43F5E")));
                LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                dlp.leftMargin = dp(6);
                delBtn.setLayoutParams(dlp);
                delBtn.setPadding(dp(10), dp(4), dp(10), dp(4));
                delBtn.setOnClickListener(v -> {
                    myServers.remove(idx);
                    saveMyServers();
                    renderList();
                });
                card.addView(delBtn);
            }
            listContainer.addView(card);
        }
    }

    private void showAddServerDialog() {
        LinearLayout box = new LinearLayout(requireContext());
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(18), dp(10), dp(18), dp(4));

        EditText etName = new EditText(requireContext());
        etName.setHint("Sunucu adı (örn. Sunucum)");
        box.addView(etName);

        EditText etIp = new EditText(requireContext());
        etIp.setHint("Sunucu IP (örn. play.example.com)");
        box.addView(etIp);

        new AlertDialog.Builder(requireContext())
            .setTitle("Sunucu Ekle")
            .setView(box)
            .setNegativeButton("İptal", null)
            .setPositiveButton("Kaydet", (d, w) -> {
                String n = etName.getText().toString().trim();
                String ip = etIp.getText().toString().trim();
                if (ip.isEmpty()) {
                    Toast.makeText(requireContext(), "Sunucu IP gerekli.", Toast.LENGTH_SHORT).show();
                    return;
                }
                myServers.add(0, new String[]{n.isEmpty() ? ip : n, ip});
                saveMyServers();
                showMine = true;
                renderList();
                Toast.makeText(requireContext(), "Sunucu eklendi: " + (n.isEmpty() ? ip : n), Toast.LENGTH_SHORT).show();
            })
            .show();
    }
}
