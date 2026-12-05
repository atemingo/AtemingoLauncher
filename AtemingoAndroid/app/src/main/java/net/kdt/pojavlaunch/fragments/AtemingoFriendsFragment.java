package net.kdt.pojavlaunch.fragments;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

import net.kdt.pojavlaunch.PojavApplication;
import net.kdt.pojavlaunch.PojavProfile;
import net.kdt.pojavlaunch.R;
import net.kdt.pojavlaunch.extra.ExtraConstants;
import net.kdt.pojavlaunch.extra.ExtraCore;
import net.kdt.pojavlaunch.value.MinecraftAccount;
import net.kdt.pojavlaunch.value.launcherprofiles.LauncherProfiles;
import net.kdt.pojavlaunch.value.launcherprofiles.MinecraftProfile;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

public class AtemingoFriendsFragment extends Fragment {
    public static final String TAG = "AtemingoFriendsFragment";
    private static final String SERVER_URL = "https://atemingo-friends.vercel.app";
    private static final String PREFS_NAME = "atemingo_social_prefs";
    private static final String KEY_SESSION = "session_token";
    private static final String KEY_NAME = "player_name";

    private final Handler ui = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private String sessionToken = "";
    private String myName = "";
    private String myDisplayName = "";
    private String myAvatarData = "";
    private boolean myAllowFriendRequests = true;
    private boolean myAllowNonFriendDm = true;
    private String activePeer = "";
    private boolean isMicrosoftSession = false;
    private boolean alive = false;
    private long lastResetRequestAt = 0L;

    private View authPanel;
    private View mainPanel;
    private Button privacyBtn;
    private Button logoutBtn;

    private final ActivityResultLauncher<String> pickAvatarLauncher =
        registerForActivityResult(new ActivityResultContracts.GetContent(), this::onAvatarPicked);
    private TextView headerTitle;
    private TextView authStatus;
    private EditText authDisplayNameInput;
    private EditText authNameInput;
    private EditText authEmailInput;
    private EditText authPassInput;
    private LinearLayout friendsListContainer;
    private LinearLayout messagesContainer;
    private ScrollView messagesScroll;
    private TextView chatPeerTitle;
    private EditText addFriendInput;
    private EditText msgInput;

    private final Runnable pollRunnable = new Runnable() {
        @Override
        public void run() {
            if (!alive || sessionToken.isEmpty()) return;
            refreshFriendsState();
            if (!activePeer.isEmpty()) refreshThread(activePeer);
            ui.postDelayed(this, 3500);
        }
    };

    public AtemingoFriendsFragment() {
        super(R.layout.fragment_atemingo_friends);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        prefs = requireContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        alive = true;

        // Microsoft hesabı açıksa şifre istemeden doğrudan Microsoft belirteciyle bağlan!
        MinecraftAccount mcAcc = null;
        try {
            mcAcc = PojavProfile.getCurrentProfileContent(requireContext(), null);
        } catch (Exception ignored) {}

        if (mcAcc != null && mcAcc.isMicrosoft && mcAcc.accessToken != null
                && !mcAcc.accessToken.trim().isEmpty() && !"0".equals(mcAcc.accessToken.trim())) {
            isMicrosoftSession = true;
            sessionToken = mcAcc.accessToken.trim();
            myName = (mcAcc.username != null && !mcAcc.username.trim().isEmpty()) ? mcAcc.username.trim() : "Microsoft";
        } else {
            isMicrosoftSession = false;
            String rawSession = prefs.getString(KEY_SESSION, "");
            sessionToken = net.kdt.pojavlaunch.utils.AtemingoDataProtection.unprotect(rawSession);
            if (!rawSession.isEmpty() && !net.kdt.pojavlaunch.utils.AtemingoDataProtection.isProtected(rawSession)) {
                prefs.edit().putString(KEY_SESSION, net.kdt.pojavlaunch.utils.AtemingoDataProtection.protect(sessionToken)).apply();
            }
            myName = prefs.getString(KEY_NAME, "");
        }

        authPanel = view.findViewById(R.id.friends_auth_panel);
        mainPanel = view.findViewById(R.id.friends_main_panel);
        privacyBtn = view.findViewById(R.id.friends_privacy_btn);
        logoutBtn = view.findViewById(R.id.friends_logout_btn);
        headerTitle = view.findViewById(R.id.friends_header_title);
        authStatus = view.findViewById(R.id.friends_auth_status);
        authDisplayNameInput = view.findViewById(R.id.friends_auth_display_name);
        authNameInput = view.findViewById(R.id.friends_auth_name);
        authEmailInput = view.findViewById(R.id.friends_auth_email);
        authPassInput = view.findViewById(R.id.friends_auth_pass);
        friendsListContainer = view.findViewById(R.id.friends_list_container);
        messagesContainer = view.findViewById(R.id.friends_messages_container);
        messagesScroll = view.findViewById(R.id.friends_messages_scroll);
        chatPeerTitle = view.findViewById(R.id.friends_chat_peer);
        addFriendInput = view.findViewById(R.id.friends_add_input);
        msgInput = view.findViewById(R.id.friends_msg_input);

        view.findViewById(R.id.friends_back_btn).setOnClickListener(v ->
            requireActivity().getSupportFragmentManager().popBackStack()
        );

        View loginBtn = view.findViewById(R.id.friends_login_btn);
        View registerBtn = view.findViewById(R.id.friends_register_btn);
        TextView tabLogin = view.findViewById(R.id.friends_tab_login);
        TextView tabRegister = view.findViewById(R.id.friends_tab_register);
        View forgotBtn = view.findViewById(R.id.friends_forgot_btn);

        Runnable selectLoginTab = () -> {
            if (tabLogin != null) {
                tabLogin.setBackgroundResource(R.drawable.atemingo_zl_rail_active);
                tabLogin.setTextColor(Color.WHITE);
            }
            if (tabRegister != null) {
                tabRegister.setBackground(null);
                tabRegister.setTextColor(Color.parseColor("#BAE6FD"));
            }
            if (authDisplayNameInput != null) authDisplayNameInput.setVisibility(View.GONE);
            if (authEmailInput != null) authEmailInput.setVisibility(View.GONE);
            if (authNameInput != null) authNameInput.setHint("Kullanıcı adı veya e-posta");
            if (authPassInput != null) authPassInput.setHint("Sohbet parolası");
            if (loginBtn != null) loginBtn.setVisibility(View.VISIBLE);
            if (registerBtn != null) registerBtn.setVisibility(View.GONE);
            if (forgotBtn != null) forgotBtn.setVisibility(View.VISIBLE);
            if (authStatus != null) authStatus.setVisibility(View.GONE);
        };
        Runnable selectRegisterTab = () -> {
            if (tabRegister != null) {
                tabRegister.setBackgroundResource(R.drawable.atemingo_zl_rail_active);
                tabRegister.setTextColor(Color.WHITE);
            }
            if (tabLogin != null) {
                tabLogin.setBackground(null);
                tabLogin.setTextColor(Color.parseColor("#BAE6FD"));
            }
            if (authDisplayNameInput != null) authDisplayNameInput.setVisibility(View.VISIBLE);
            if (authEmailInput != null) authEmailInput.setVisibility(View.VISIBLE);
            if (authNameInput != null) authNameInput.setHint("@kullanıcıadı (benzersiz, örn. @atemingo)");
            if (authPassInput != null) authPassInput.setHint("Sohbet parolası (en az 6 karakter)");
            if (loginBtn != null) loginBtn.setVisibility(View.GONE);
            if (registerBtn != null) registerBtn.setVisibility(View.VISIBLE);
            if (forgotBtn != null) forgotBtn.setVisibility(View.GONE);
            if (authStatus != null) authStatus.setVisibility(View.GONE);
        };
        if (tabLogin != null) tabLogin.setOnClickListener(v -> selectLoginTab.run());
        if (tabRegister != null) tabRegister.setOnClickListener(v -> selectRegisterTab.run());
        selectLoginTab.run();

        if (loginBtn != null) loginBtn.setOnClickListener(v -> doAuth("/mp/login"));
        if (registerBtn != null) registerBtn.setOnClickListener(v -> doAuth("/mp/register"));
        if (forgotBtn != null) forgotBtn.setOnClickListener(v -> showPasswordResetDialog());

        logoutBtn.setOnClickListener(v -> {
            sessionToken = "";
            myName = "";
            activePeer = "";
            prefs.edit().remove(KEY_SESSION).remove(KEY_NAME).apply();
            updatePanels();
        });

        if (privacyBtn != null) {
            privacyBtn.setOnClickListener(v -> showProfilePrivacyDialog());
        }

        view.findViewById(R.id.friends_add_btn).setOnClickListener(v -> {
            String target = addFriendInput.getText().toString().trim().replaceFirst("^@+", "");
            if (target.length() < 3) return;
            addFriendInput.setText("");
            sendFriendAction("/friends/request", target);
        });

        view.findViewById(R.id.friends_send_btn).setOnClickListener(v -> sendMessage());

        updatePanels();
        if (!sessionToken.isEmpty()) {
            ui.post(pollRunnable);
        }
    }

    @Override
    public void onDestroyView() {
        alive = false;
        ui.removeCallbacks(pollRunnable);
        super.onDestroyView();
    }

    private void updatePanels() {
        boolean loggedIn = !sessionToken.isEmpty();
        authPanel.setVisibility(loggedIn ? View.GONE : View.VISIBLE);
        mainPanel.setVisibility(loggedIn ? View.VISIBLE : View.GONE);
        if (privacyBtn != null) privacyBtn.setVisibility(loggedIn ? View.VISIBLE : View.GONE);
        logoutBtn.setVisibility((loggedIn && !isMicrosoftSession) ? View.VISIBLE : View.GONE);
        String label = (!myDisplayName.isEmpty() && !myDisplayName.equals(myName))
            ? (myDisplayName + " (@" + myName + ")")
            : ("@" + myName);
        headerTitle.setText(loggedIn
            ? ("ARKADAŞLAR · " + label + (isMicrosoftSession ? " (MS)" : ""))
            : "ATEMINGO ARKADAŞLAR & SOHBET");
    }

    @Nullable
    private static Bitmap decodeDataUrlBitmap(@Nullable String dataUrl) {
        if (dataUrl == null || !dataUrl.startsWith("data:image/")) return null;
        int comma = dataUrl.indexOf(',');
        if (comma < 0) return null;
        try {
            byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (Exception ignored) {
            return null;
        }
    }

    private void onAvatarPicked(@Nullable Uri uri) {
        if (uri == null || !alive || sessionToken.isEmpty()) return;
        Context ctx = getContext();
        if (ctx == null) return;
        Toast.makeText(ctx, "Profil fotoğrafı yükleniyor...", Toast.LENGTH_SHORT).show();
        PojavApplication.sExecutorService.execute(() -> {
            try (InputStream is = ctx.getContentResolver().openInputStream(uri)) {
                Bitmap src = BitmapFactory.decodeStream(is);
                if (src == null) throw new Exception("Görsel okunamadı.");
                int side = Math.min(src.getWidth(), src.getHeight());
                int sx = (src.getWidth() - side) / 2;
                int sy = (src.getHeight() - side) / 2;
                Bitmap cropped = Bitmap.createBitmap(src, sx, sy, side, side);
                Bitmap scaled = Bitmap.createScaledBitmap(cropped, 128, 128, true);
                java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
                scaled.compress(Bitmap.CompressFormat.JPEG, 82, baos);
                String dataUrl = "data:image/jpeg;base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                JSONObject body = new JSONObject();
                body.put("avatar", dataUrl);
                JSONObject res = requestJson("POST", "/mp/avatar", body, true);
                boolean ok = res.optBoolean("ok", false);
                if (ok) myAvatarData = dataUrl;
                ui.post(() -> {
                    if (!alive) return;
                    Toast.makeText(ctx, ok ? "Profil fotoğrafı güncellendi!" : res.optString("error", "Yüklenemedi."), Toast.LENGTH_LONG).show();
                    if (ok) refreshFriendsState();
                });
            } catch (Exception e) {
                ui.post(() -> {
                    if (!alive) return;
                    Toast.makeText(ctx, "Hata: " + e.getMessage(), Toast.LENGTH_LONG).show();
                });
            }
        });
    }

    private void showProfilePrivacyDialog() {
        Context ctx = getContext();
        if (ctx == null) return;
        LinearLayout box = new LinearLayout(ctx);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(42, 24, 42, 12);

        TextView handleTv = new TextView(ctx);
        handleTv.setText("Kullanıcı Adın: @" + myName);
        handleTv.setTextColor(Color.parseColor("#38BDF8"));
        handleTv.setTypeface(null, Typeface.BOLD);
        box.addView(handleTv);

        Bitmap myBmp = decodeDataUrlBitmap(myAvatarData);
        if (myBmp != null) {
            ImageView preview = new ImageView(ctx);
            preview.setImageBitmap(myBmp);
            preview.setScaleType(ImageView.ScaleType.CENTER_CROP);
            int sz = (int) (72 * getResources().getDisplayMetrics().density);
            LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(sz, sz);
            plp.gravity = Gravity.CENTER_HORIZONTAL;
            plp.setMargins(0, 14, 0, 10);
            preview.setLayoutParams(plp);
            box.addView(preview);
        }

        Button photoBtn = new Button(ctx);
        photoBtn.setText("📷 Profil Fotoğrafı Seç");
        photoBtn.setOnClickListener(v -> pickAvatarLauncher.launch("image/*"));
        box.addView(photoBtn);

        EditText dnInput = new EditText(ctx);
        dnInput.setHint("Görünen Ad");
        dnInput.setText(myDisplayName.isEmpty() ? myName : myDisplayName);
        box.addView(dnInput);

        CheckBox reqCb = new CheckBox(ctx);
        reqCb.setText("Arkadaşlık isteklerine izin ver");
        reqCb.setChecked(myAllowFriendRequests);
        box.addView(reqCb);

        CheckBox dmCb = new CheckBox(ctx);
        dmCb.setText("Arkadaş olmayanlardan mesaj al");
        dmCb.setChecked(myAllowNonFriendDm);
        box.addView(dmCb);

        new android.app.AlertDialog.Builder(ctx)
            .setTitle("Profil & Gizlilik Ayarları")
            .setView(box)
            .setPositiveButton("Kaydet", (d, w) -> {
                String dn = dnInput.getText().toString().trim();
                boolean allowReq = reqCb.isChecked();
                boolean allowDm = dmCb.isChecked();
                PojavApplication.sExecutorService.execute(() -> {
                    try {
                        JSONObject body = new JSONObject();
                        if (!dn.isEmpty()) body.put("displayName", dn);
                        body.put("allowFriendRequests", allowReq);
                        body.put("allowNonFriendDm", allowDm);
                        JSONObject res = requestJson("POST", "/mp/profile", body, true);
                        myDisplayName = res.optString("displayName", dn);
                        myAllowFriendRequests = res.optBoolean("allowFriendRequests", allowReq);
                        myAllowNonFriendDm = res.optBoolean("allowNonFriendDm", allowDm);
                        ui.post(() -> {
                            if (!alive) return;
                            updatePanels();
                            Toast.makeText(ctx, "Profil ve gizlilik ayarları kaydedildi!", Toast.LENGTH_SHORT).show();
                        });
                    } catch (Exception e) {
                        ui.post(() -> {
                            if (!alive) return;
                            Toast.makeText(ctx, "Hata: " + e.getMessage(), Toast.LENGTH_LONG).show();
                        });
                    }
                });
            })
            .setNegativeButton("Kapat", null)
            .show();
    }

    private void doAuth(String endpoint) {
        String rawName = authNameInput.getText().toString().trim();
        String name = rawName.startsWith("@") ? rawName.substring(1).trim() : rawName;
        String displayName = authDisplayNameInput != null ? authDisplayNameInput.getText().toString().trim() : "";
        String email = authEmailInput != null ? authEmailInput.getText().toString().trim() : "";
        String pass = authPassInput.getText().toString();
        if (name.length() < 3 || pass.length() < 6) {
            authStatus.setText("Kullanıcı adı (@) en az 3, parola en az 6 karakter olmalı.");
            authStatus.setVisibility(View.VISIBLE);
            return;
        }
        authStatus.setVisibility(View.GONE);
        PojavApplication.sExecutorService.execute(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("name", name);
                body.put("password", pass);
                if ("/mp/register".equals(endpoint)) {
                    body.put("displayName", displayName.isEmpty() ? name : displayName);
                    if (!email.isEmpty()) body.put("email", email);
                }
                JSONObject res = requestJson("POST", endpoint, body, false);
                String token = res.optString("session", "");
                String savedName = res.optString("name", name);
                if (!token.isEmpty()) {
                    sessionToken = token;
                    myName = savedName;
                    prefs.edit()
                        .putString(KEY_SESSION, net.kdt.pojavlaunch.utils.AtemingoDataProtection.protect(token))
                        .putString(KEY_NAME, savedName)
                        .apply();
                    ui.post(() -> {
                        if (!alive) return;
                        updatePanels();
                        ui.removeCallbacks(pollRunnable);
                        ui.post(pollRunnable);
                    });
                } else {
                    String err = res.optString("error", "Giriş başarısız.");
                    ui.post(() -> {
                        if (!alive) return;
                        authStatus.setText(err);
                        authStatus.setVisibility(View.VISIBLE);
                    });
                }
            } catch (Exception e) {
                ui.post(() -> {
                    if (!alive) return;
                    authStatus.setText("Bağlantı hatası: " + e.getMessage());
                    authStatus.setVisibility(View.VISIBLE);
                });
            }
        });
    }

    private void showPasswordResetDialog() {
        Context ctx = getContext();
        if (ctx == null) return;
        LinearLayout step1 = new LinearLayout(ctx);
        step1.setOrientation(LinearLayout.VERTICAL);
        step1.setPadding(42, 24, 42, 12);

        EditText handleIn = new EditText(ctx);
        handleIn.setHint("@kullanıcıadı (örn. @atemingo)");
        handleIn.setText(authNameInput != null ? authNameInput.getText().toString().trim() : "");
        step1.addView(handleIn);

        EditText emailIn = new EditText(ctx);
        emailIn.setHint("Kayıtlı e-posta adresin");
        emailIn.setText(authEmailInput != null ? authEmailInput.getText().toString().trim() : "");
        step1.addView(emailIn);

        android.app.AlertDialog d1 = new android.app.AlertDialog.Builder(ctx)
            .setTitle("1/3 · Şifre Sıfırlama Kodu İste")
            .setView(step1)
            .setPositiveButton("6 Haneli Kodu Gönder", null)
            .setNegativeButton("Kapat", null)
            .create();
        d1.show();

        d1.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            long elapsed = System.currentTimeMillis() - lastResetRequestAt;
            if (elapsed < 60_000L) {
                long waitSec = Math.max(1L, (60_000L - elapsed + 999L) / 1000L);
                Toast.makeText(ctx, "Spam koruması: Yeni kod istemek için " + waitSec + " saniye bekleyin.", Toast.LENGTH_SHORT).show();
                return;
            }
            String h = handleIn.getText().toString().trim().replaceFirst("^@+", "");
            String em = emailIn.getText().toString().trim();
            if (em.isEmpty()) {
                Toast.makeText(ctx, "Kayıtlı e-posta adresini gir.", Toast.LENGTH_SHORT).show();
                return;
            }
            v.setEnabled(false);
            PojavApplication.sExecutorService.execute(() -> {
                try {
                    JSONObject body = new JSONObject();
                    body.put("name", h);
                    body.put("email", em);
                    JSONObject res = requestJson("POST", "/mp/reset-request", body, false);
                    boolean ok = res.optBoolean("ok", false);
                    String msg = res.optString("message", res.optString("error", "İşlem tamamlandı."));
                    if (ok) lastResetRequestAt = System.currentTimeMillis();
                    ui.post(() -> {
                        v.setEnabled(true);
                        Toast.makeText(ctx, msg, Toast.LENGTH_LONG).show();
                        if (ok) {
                            d1.dismiss();
                            showPasswordResetCodeStep(h, em);
                        }
                    });
                } catch (Exception e) {
                    ui.post(() -> {
                        v.setEnabled(true);
                        Toast.makeText(ctx, "Hata: " + e.getMessage(), Toast.LENGTH_LONG).show();
                    });
                }
            });
        });
    }

    private void showPasswordResetCodeStep(String handle, String email) {
        Context ctx = getContext();
        if (ctx == null) return;
        LinearLayout step2 = new LinearLayout(ctx);
        step2.setOrientation(LinearLayout.VERTICAL);
        step2.setPadding(42, 24, 42, 12);

        EditText codeIn = new EditText(ctx);
        codeIn.setHint("E-postaya gelen 6 haneli kod");
        codeIn.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        step2.addView(codeIn);

        android.app.AlertDialog d2 = new android.app.AlertDialog.Builder(ctx)
            .setTitle("2/3 · Doğrulama Kodunu Gir")
            .setMessage("E-postana (veya spam klasörüne) gelen 6 haneli kodu yazıp Devam Et'e bas.")
            .setView(step2)
            .setPositiveButton("Devam Et →", null)
            .setNegativeButton("Geri", (d, w) -> showPasswordResetDialog())
            .create();
        d2.show();

        d2.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String code = codeIn.getText().toString().trim();
            if (code.length() != 6) {
                Toast.makeText(ctx, "6 haneli doğrulama kodunu gir.", Toast.LENGTH_SHORT).show();
                return;
            }
            d2.dismiss();
            showPasswordResetNewPassStep(handle, email, code);
        });
    }

    private void showPasswordResetNewPassStep(String handle, String email, String code) {
        Context ctx = getContext();
        if (ctx == null) return;
        LinearLayout step3 = new LinearLayout(ctx);
        step3.setOrientation(LinearLayout.VERTICAL);
        step3.setPadding(42, 24, 42, 12);

        EditText newPassIn = new EditText(ctx);
        newPassIn.setHint("Yeni parola (en az 6 karakter)");
        newPassIn.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        step3.addView(newPassIn);

        EditText confirmIn = new EditText(ctx);
        confirmIn.setHint("Yeni parola (tekrar)");
        confirmIn.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        step3.addView(confirmIn);

        android.app.AlertDialog d3 = new android.app.AlertDialog.Builder(ctx)
            .setTitle("3/3 · Yeni Şifreni Belirle")
            .setView(step3)
            .setPositiveButton("Şifreyi Sıfırla ve Giriş Yap", null)
            .setNegativeButton("Kodu Değiştir", (d, w) -> showPasswordResetCodeStep(handle, email))
            .create();
        d3.show();

        d3.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String np = newPassIn.getText().toString();
            String cf = confirmIn.getText().toString();
            if (np.length() < 6) {
                Toast.makeText(ctx, "Yeni parola en az 6 karakter olmalı.", Toast.LENGTH_SHORT).show();
                return;
            }
            if (!np.equals(cf)) {
                Toast.makeText(ctx, "Parolalar eşleşmiyor.", Toast.LENGTH_SHORT).show();
                return;
            }
            v.setEnabled(false);
            PojavApplication.sExecutorService.execute(() -> {
                try {
                    JSONObject body = new JSONObject();
                    body.put("name", handle);
                    body.put("email", email);
                    body.put("code", code);
                    body.put("newPassword", np);
                    JSONObject res = requestJson("POST", "/mp/reset-confirm", body, false);
                    String token = res.optString("session", "");
                    String savedName = res.optString("name", handle);
                    if (!token.isEmpty()) {
                        sessionToken = token;
                        myName = savedName;
                        prefs.edit()
                            .putString(KEY_SESSION, net.kdt.pojavlaunch.utils.AtemingoDataProtection.protect(token))
                            .putString(KEY_NAME, savedName)
                            .apply();
                        ui.post(() -> {
                            Toast.makeText(ctx, "Şifren güncellendi ve giriş yapıldı!", Toast.LENGTH_LONG).show();
                            d3.dismiss();
                            updatePanels();
                            ui.removeCallbacks(pollRunnable);
                            ui.post(pollRunnable);
                        });
                    } else {
                        String err = res.optString("error", "Kod hatalı.");
                        ui.post(() -> {
                            v.setEnabled(true);
                            Toast.makeText(ctx, err, Toast.LENGTH_LONG).show();
                        });
                    }
                } catch (Exception e) {
                    ui.post(() -> {
                        v.setEnabled(true);
                        Toast.makeText(ctx, "Hata: " + e.getMessage(), Toast.LENGTH_LONG).show();
                    });
                }
            });
        });
    }

    private void refreshFriendsState() {
        PojavApplication.sExecutorService.execute(() -> {
            try {
                JSONObject res = requestJson("POST", "/friends/state", new JSONObject(), true);
                myDisplayName = res.optString("meDisplayName", myName);
                myAvatarData = res.optString("meAvatar", "");
                myAllowFriendRequests = res.optBoolean("meAllowFriendRequests", true);
                myAllowNonFriendDm = res.optBoolean("meAllowNonFriendDm", true);
                JSONArray friends = res.optJSONArray("friends");
                JSONArray incoming = res.optJSONArray("incoming");
                ui.post(() -> {
                    if (!alive) return;
                    updatePanels();
                    renderFriendsList(friends, incoming);
                });
            } catch (Exception ignored) {
            }
        });
    }

    private void renderFriendsList(@Nullable JSONArray friends, @Nullable JSONArray incoming) {
        friendsListContainer.removeAllViews();
        Context ctx = getContext();
        if (ctx == null) return;

        if (incoming != null && incoming.length() > 0) {
            TextView lbl = new TextView(ctx);
            lbl.setText("GELEN İSTEKLER");
            lbl.setTextColor(Color.parseColor("#FBBF24"));
            lbl.setTextSize(10f);
            lbl.setTypeface(null, Typeface.BOLD);
            lbl.setPadding(6, 6, 6, 4);
            friendsListContainer.addView(lbl);
            for (int i = 0; i < incoming.length(); i++) {
                String reqName = incoming.optString(i, "");
                if (reqName.isEmpty()) continue;
                LinearLayout row = new LinearLayout(ctx);
                row.setOrientation(LinearLayout.HORIZONTAL);
                row.setGravity(Gravity.CENTER_VERTICAL);
                row.setPadding(6, 4, 6, 4);

                TextView tv = new TextView(ctx);
                tv.setText(reqName);
                tv.setTextColor(Color.WHITE);
                tv.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
                row.addView(tv);

                Button accept = new Button(ctx);
                accept.setText("Kabul");
                accept.setAllCaps(false);
                accept.setTextSize(10f);
                accept.setTextColor(Color.parseColor("#06101B"));
                accept.setBackgroundResource(R.drawable.mine_button_background);
                accept.setOnClickListener(v -> sendFriendAction("/friends/accept", reqName));
                row.addView(accept);
                friendsListContainer.addView(row);
            }
        }

        if (friends == null || friends.length() == 0) {
            TextView empty = new TextView(ctx);
            empty.setText("Henüz arkadaş yok.\nYukarıdan oyuncu adı yazıp ekle.");
            empty.setTextColor(Color.parseColor("#94A3B8"));
            empty.setTextSize(11f);
            empty.setPadding(8, 16, 8, 8);
            friendsListContainer.addView(empty);
            return;
        }

        for (int i = 0; i < friends.length(); i++) {
            JSONObject f = friends.optJSONObject(i);
            if (f == null) continue;
            String fname = f.optString("name", "");
            String fdisp = f.optString("displayName", fname);
            String favatar = f.optString("avatar", "");
            boolean online = f.optBoolean("online", false);
            if (fname.isEmpty()) continue;

            LinearLayout itemRow = new LinearLayout(ctx);
            itemRow.setOrientation(LinearLayout.HORIZONTAL);
            itemRow.setGravity(Gravity.CENTER_VERTICAL);
            itemRow.setPadding(12, 10, 12, 10);
            itemRow.setBackgroundResource(fname.equals(activePeer) ? R.drawable.atemingo_hero_card : R.drawable.background_card);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
            );
            lp.setMargins(0, 0, 0, 8);
            itemRow.setLayoutParams(lp);

            Bitmap bmp = decodeDataUrlBitmap(favatar);
            if (bmp != null) {
                ImageView av = new ImageView(ctx);
                av.setImageBitmap(bmp);
                av.setScaleType(ImageView.ScaleType.CENTER_CROP);
                int avSz = (int) (30 * getResources().getDisplayMetrics().density);
                LinearLayout.LayoutParams alp = new LinearLayout.LayoutParams(avSz, avSz);
                alp.setMargins(0, 0, 12, 0);
                av.setLayoutParams(alp);
                itemRow.addView(av);
            }

            TextView btn = new TextView(ctx);
            String displayLabel = (!fdisp.isEmpty() && !fdisp.equals(fname)) ? (fdisp + " (@" + fname + ")") : fname;
            btn.setText((online ? "● " : "○ ") + displayLabel);
            btn.setTextColor(online ? Color.parseColor("#6EE7B7") : Color.parseColor("#CBD5E1"));
            btn.setTextSize(12f);
            btn.setTypeface(null, fname.equals(activePeer) ? Typeface.BOLD : Typeface.NORMAL);
            btn.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            itemRow.addView(btn);

            itemRow.setOnClickListener(v -> {
                activePeer = fname;
                chatPeerTitle.setText("Sohbet: " + displayLabel);
                refreshThread(fname);
                refreshFriendsState();
            });
            friendsListContainer.addView(itemRow);
        }
    }

    private void sendFriendAction(String endpoint, String target) {
        PojavApplication.sExecutorService.execute(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("name", target);
                requestJson("POST", endpoint, body, true);
                ui.post(() -> {
                    if (!alive) return;
                    Toast.makeText(requireContext(), "İşlem gönderildi: " + target, Toast.LENGTH_SHORT).show();
                    refreshFriendsState();
                });
            } catch (Exception e) {
                ui.post(() -> {
                    if (!alive) return;
                    Toast.makeText(requireContext(), "Hata: " + e.getMessage(), Toast.LENGTH_SHORT).show();
                });
            }
        });
    }

    private void refreshThread(String peer) {
        PojavApplication.sExecutorService.execute(() -> {
            try {
                String encoded = URLEncoder.encode(peer, "UTF-8");
                JSONObject res = requestJson("GET", "/chat/thread?with=" + encoded + "&since=0", null, true);
                JSONArray msgs = res.optJSONArray("messages");
                ui.post(() -> {
                    if (!alive || !peer.equals(activePeer)) return;
                    renderMessages(msgs);
                });
            } catch (Exception ignored) {
            }
        });
    }

    private void renderMessages(@Nullable JSONArray msgs) {
        messagesContainer.removeAllViews();
        Context ctx = getContext();
        if (ctx == null) return;
        if (msgs == null || msgs.length() == 0) {
            TextView empty = new TextView(ctx);
            empty.setText("Henüz mesaj yok. İlk mesajı sen gönder!");
            empty.setTextColor(Color.parseColor("#94A3B8"));
            empty.setTextSize(11f);
            empty.setPadding(8, 12, 8, 8);
            messagesContainer.addView(empty);
            return;
        }
        for (int i = 0; i < msgs.length(); i++) {
            JSONObject m = msgs.optJSONObject(i);
            if (m == null) continue;
            String from = m.optString("from", "");
            String text = m.optString("text", "");
            boolean mine = from.equalsIgnoreCase(myName);

            LinearLayout wrap = new LinearLayout(ctx);
            wrap.setOrientation(LinearLayout.VERTICAL);
            wrap.setGravity(mine ? Gravity.END : Gravity.START);
            LinearLayout.LayoutParams wlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
            );
            wlp.setMargins(0, 0, 0, 8);
            wrap.setLayoutParams(wlp);

            if (text.startsWith("[[ATEMINGO_PROFILE|") && text.endsWith("]]")) {
                String inner = text.substring("[[ATEMINGO_PROFILE|".length(), text.length() - 2);
                String[] parts = inner.split("\\|", -1);
                String pCode = parts.length > 0 ? parts[0].trim() : "";
                String pName = parts.length > 1 ? parts[1].trim() : "Profil";
                String pMc = parts.length > 2 ? parts[2].trim() : "";
                String pLoader = parts.length > 3 ? parts[3].trim() : "vanilla";
                String pMods = parts.length > 4 ? parts[4].trim() : "0";

                LinearLayout card = new LinearLayout(ctx);
                card.setOrientation(LinearLayout.VERTICAL);
                card.setBackgroundResource(R.drawable.atemingo_hero_card);
                card.setPadding(20, 14, 20, 14);

                TextView tag = new TextView(ctx);
                tag.setText("📦 PAYLAŞILAN PROFİL / MODPACK");
                tag.setTextColor(Color.parseColor("#6EE7B7"));
                tag.setTextSize(10f);
                tag.setTypeface(null, Typeface.BOLD);
                card.addView(tag);

                TextView title = new TextView(ctx);
                title.setText(pName);
                title.setTextColor(Color.WHITE);
                title.setTextSize(14f);
                title.setTypeface(null, Typeface.BOLD);
                card.addView(title);

                TextView meta = new TextView(ctx);
                meta.setText((pLoader.equalsIgnoreCase("fabric") ? "Fabric" : "Vanilla")
                        + (pMc.isEmpty() ? "" : " · " + pMc)
                        + (!pMods.equals("0") && !pMods.isEmpty() ? " · " + pMods + " mod" : "")
                        + " · " + pCode);
                meta.setTextColor(Color.parseColor("#CBD5E1"));
                meta.setTextSize(11f);
                card.addView(meta);

                LinearLayout btnRow = new LinearLayout(ctx);
                btnRow.setOrientation(LinearLayout.HORIZONTAL);
                btnRow.setPadding(0, 10, 0, 0);

                Button addBtn = new Button(ctx);
                addBtn.setText("Profili Ekle");
                addBtn.setAllCaps(false);
                addBtn.setTextSize(11f);
                addBtn.setOnClickListener(v -> {
                    addBtn.setEnabled(false);
                    addBtn.setText("Ekleniyor...");
                    importSharedProfile(pCode, pName, pMc, addBtn);
                });
                btnRow.addView(addBtn);

                Button copyBtn = new Button(ctx);
                copyBtn.setText("Kopyala");
                copyBtn.setAllCaps(false);
                copyBtn.setTextSize(11f);
                copyBtn.setOnClickListener(v -> {
                    ClipboardManager cm = (ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) {
                        cm.setPrimaryClip(ClipData.newPlainText("Profil Kodu", pCode));
                        Toast.makeText(ctx, "Kod kopyalandı: " + pCode, Toast.LENGTH_SHORT).show();
                    }
                });
                btnRow.addView(copyBtn);

                card.addView(btnRow);
                wrap.addView(card);
                messagesContainer.addView(wrap);
                continue;
            }

            TextView bubble = new TextView(ctx);
            bubble.setText(text);
            bubble.setTextSize(12f);
            bubble.setTextColor(mine ? Color.parseColor("#06101B") : Color.WHITE);
            bubble.setBackgroundResource(mine ? R.drawable.mine_button_background : R.drawable.background_card);
            bubble.setPadding(16, 10, 16, 10);
            wrap.addView(bubble);

            messagesContainer.addView(wrap);
        }
        messagesScroll.post(() -> messagesScroll.fullScroll(View.FOCUS_DOWN));
    }

    private void importSharedProfile(String code, String fallbackName, String fallbackMc, Button btn) {
        PojavApplication.sExecutorService.execute(() -> {
            try {
                JSONObject res = requestJson("GET", "/share/" + URLEncoder.encode(code, "UTF-8"), null, false);
                JSONObject prof = res.optJSONObject("profile");
                if (prof == null) throw new Exception(res.optString("error", "Profil bulunamadı veya süresi doldu."));
                String name = prof.optString("name", fallbackName);
                String mc = prof.optString("mc", fallbackMc);
                final String finalMc = mc.isEmpty() ? "1.21.1" : mc;

                LauncherProfiles.load();
                MinecraftProfile mp = new MinecraftProfile();
                mp.name = name;
                mp.lastVersionId = finalMc;
                String key = "shared_" + code.replaceAll("[^A-Za-z0-9]", "");
                LauncherProfiles.mainProfileJson.profiles.put(key, mp);
                LauncherProfiles.write();
                ExtraCore.setValue(ExtraConstants.REFRESH_VERSION_SPINNER, key);

                ui.post(() -> {
                    if (!alive) return;
                    btn.setText("Eklendi ✓");
                    Toast.makeText(requireContext(), "Profil eklendi: " + name + " (" + finalMc + ")", Toast.LENGTH_LONG).show();
                });
            } catch (Exception e) {
                ui.post(() -> {
                    if (!alive) return;
                    btn.setEnabled(true);
                    btn.setText("Profili Ekle");
                    Toast.makeText(requireContext(), "Hata: " + e.getMessage(), Toast.LENGTH_LONG).show();
                });
            }
        });
    }

    private void sendMessage() {
        if (activePeer.isEmpty()) {
            Toast.makeText(requireContext(), "Önce soldan bir arkadaş seç.", Toast.LENGTH_SHORT).show();
            return;
        }
        String text = msgInput.getText().toString().trim();
        if (text.isEmpty()) return;
        msgInput.setText("");
        String peer = activePeer;
        PojavApplication.sExecutorService.execute(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("to", peer);
                body.put("text", text);
                requestJson("POST", "/chat/send", body, true);
                refreshThread(peer);
            } catch (Exception e) {
                ui.post(() -> {
                    if (!alive) return;
                    Toast.makeText(requireContext(), "Gönderilemedi: " + e.getMessage(), Toast.LENGTH_SHORT).show();
                });
            }
        });
    }

    private JSONObject requestJson(String method, String path, @Nullable JSONObject body, boolean auth) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(SERVER_URL + path).openConnection();
        conn.setRequestMethod(method);
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(12000);
        conn.setRequestProperty("Accept", "application/json");
        if (auth && !sessionToken.isEmpty()) {
            conn.setRequestProperty("Authorization", "Bearer " + sessionToken);
        }
        if (body != null) {
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
            }
        }
        int code = conn.getResponseCode();
        InputStream is = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
        StringBuilder sb = new StringBuilder();
        if (is != null) {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
            }
        }
        conn.disconnect();
        String raw = sb.toString().trim();
        return raw.startsWith("{") ? new JSONObject(raw) : new JSONObject();
    }
}
