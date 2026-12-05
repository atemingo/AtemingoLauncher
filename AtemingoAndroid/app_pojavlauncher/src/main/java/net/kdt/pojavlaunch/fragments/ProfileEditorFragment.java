package net.kdt.pojavlaunch.fragments;

import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.util.Base64OutputStream;
import android.util.Log;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

import net.kdt.pojavlaunch.PojavApplication;
import net.kdt.pojavlaunch.PojavProfile;
import net.kdt.pojavlaunch.R;
import net.kdt.pojavlaunch.Tools;
import net.kdt.pojavlaunch.extra.ExtraConstants;
import net.kdt.pojavlaunch.extra.ExtraCore;
import net.kdt.pojavlaunch.multirt.MultiRTUtils;
import net.kdt.pojavlaunch.multirt.RTSpinnerAdapter;
import net.kdt.pojavlaunch.multirt.Runtime;
import net.kdt.pojavlaunch.prefs.LauncherPreferences;
import net.kdt.pojavlaunch.profiles.ProfileIconCache;
import net.kdt.pojavlaunch.profiles.VersionSelectorDialog;
import net.kdt.pojavlaunch.utils.AtemingoDataProtection;
import net.kdt.pojavlaunch.utils.CropperUtils;
import net.kdt.pojavlaunch.value.MinecraftAccount;
import net.kdt.pojavlaunch.value.launcherprofiles.LauncherProfiles;
import net.kdt.pojavlaunch.value.launcherprofiles.MinecraftProfile;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

public class ProfileEditorFragment extends Fragment implements CropperUtils.CropperListener{
    public static final String TAG = "ProfileEditorFragment";
    public static final String DELETED_PROFILE = "deleted_profile";

    private String mProfileKey;
    private MinecraftProfile mTempProfile = null;
    private String mValueToConsume = "";
    private Button mSaveButton, mDeleteButton, mControlSelectButton, mGameDirButton, mVersionSelectButton;
    private Spinner mDefaultRuntime, mDefaultRenderer;
    private EditText mDefaultName, mDefaultJvmArgument;
    private TextView mDefaultPath, mDefaultVersion, mDefaultControl;
    private ImageView mProfileIcon;
    private final ActivityResultLauncher<?> mCropperLauncher = CropperUtils.registerCropper(this, this);

    private List<String> mRenderNames;

    public ProfileEditorFragment(){
        super(R.layout.fragment_profile_editor);
    }

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        // Paths, which can be changed
        String value = (String) ExtraCore.consumeValue(ExtraConstants.FILE_SELECTOR);
        if(value != null){
            if(mValueToConsume.equals(FileSelectorFragment.BUNDLE_SELECT_FOLDER)){
                mTempProfile.gameDir = value;
            }else{
                mTempProfile.controlFile = value;
            }
        }
        return super.onCreateView(inflater, container, savedInstanceState);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        bindViews(view);

        Tools.RenderersList renderersList = Tools.getCompatibleRenderers(view.getContext());
        mRenderNames = renderersList.rendererIds;
        List<String> renderList = new ArrayList<>(renderersList.rendererDisplayNames.length + 1);
        renderList.addAll(Arrays.asList(renderersList.rendererDisplayNames));
        renderList.add(view.getContext().getString(R.string.global_default));
        mDefaultRenderer.setAdapter(new ArrayAdapter<>(getContext(), R.layout.item_simple_list_1, renderList));

        // Set up behaviors
        mSaveButton.setOnClickListener(v -> {
            ProfileIconCache.dropIcon(mProfileKey);
            save();
            Tools.backToMainMenu(requireActivity());
        });

        mDeleteButton.setOnClickListener(v -> {
            if(LauncherProfiles.mainProfileJson.profiles.size() > 1){
                ProfileIconCache.dropIcon(mProfileKey);
                LauncherProfiles.mainProfileJson.profiles.remove(mProfileKey);
                LauncherProfiles.write();
                ExtraCore.setValue(ExtraConstants.REFRESH_VERSION_SPINNER, DELETED_PROFILE);
            }

            Tools.removeCurrentFragment(requireActivity());
        });


        View.OnClickListener gameDirListener = getGameDirListener();
        mGameDirButton.setOnClickListener(gameDirListener);
        mDefaultPath.setOnClickListener(gameDirListener);

        View.OnClickListener controlSelectListener = getControlSelectListener();
        mControlSelectButton.setOnClickListener(controlSelectListener);
        mDefaultControl.setOnClickListener(controlSelectListener);

        // Setup the expendable list behavior
        View.OnClickListener versionSelectListener = getVersionSelectListener();
        mVersionSelectButton.setOnClickListener(versionSelectListener);
        mDefaultVersion.setOnClickListener(versionSelectListener);

        // Set up the icon change click listener
        mProfileIcon.setOnClickListener(v -> CropperUtils.startCropper(mCropperLauncher));

        View shareBtn = view.findViewById(R.id.vprof_editor_share_button);
        if (shareBtn != null) {
            shareBtn.setOnClickListener(v -> openShareWithFriendsDialog());
        }

        loadValues(LauncherPreferences.DEFAULT_PREF.getString(LauncherPreferences.PREF_KEY_CURRENT_PROFILE, ""), view.getContext());
    }

    private String resolveSocialBearerToken() {
        Context ctx = getContext();
        if (ctx == null) return "";
        try {
            MinecraftAccount mcAcc = PojavProfile.getCurrentProfileContent(ctx, null);
            if (mcAcc != null && mcAcc.isMicrosoft && mcAcc.accessToken != null
                    && !mcAcc.accessToken.trim().isEmpty() && !"0".equals(mcAcc.accessToken.trim())) {
                return mcAcc.accessToken.trim();
            }
        } catch (Exception ignored) {}
        SharedPreferences sp = ctx.getSharedPreferences("atemingo_social_prefs", Context.MODE_PRIVATE);
        String raw = sp.getString("session_token", "");
        return raw.isEmpty() ? "" : AtemingoDataProtection.unprotect(raw);
    }

    private JSONObject shareHttpJson(String method, String path, @Nullable JSONObject body, String token) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL("https://atemingo-friends.vercel.app" + path).openConnection();
        conn.setRequestMethod(method);
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(12000);
        conn.setRequestProperty("Accept", "application/json");
        if (token != null && !token.isEmpty()) {
            conn.setRequestProperty("Authorization", "Bearer " + token);
        }
        if (body != null) {
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.toString().getBytes(StandardCharsets.UTF_8));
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
        JSONObject obj = raw.startsWith("{") ? new JSONObject(raw) : new JSONObject();
        if (code < 200 || code >= 300) {
            throw new IOException(obj.optString("error", "Sunucu hatası (" + code + ")"));
        }
        return obj;
    }

    private void openShareWithFriendsDialog() {
        Context ctx = getContext();
        if (ctx == null) return;
        String token = resolveSocialBearerToken();
        if (token.isEmpty()) {
            Toast.makeText(ctx, "Profil paylaşmak için önce Arkadaşlar sekmesinden giriş yap.", Toast.LENGTH_LONG).show();
            return;
        }
        String profName = mDefaultName != null ? mDefaultName.getText().toString().trim() : "";
        if (profName.isEmpty()) profName = (mTempProfile != null && mTempProfile.name != null) ? mTempProfile.name : "Profil";
        String rawVer = mDefaultVersion != null ? mDefaultVersion.getText().toString().trim() : "";
        if (rawVer.isEmpty() && mTempProfile != null && mTempProfile.lastVersionId != null) rawVer = mTempProfile.lastVersionId;
        if (rawVer.isEmpty()) rawVer = "1.21.1";
        final String loader = rawVer.toLowerCase().contains("fabric") ? "fabric" : "vanilla";
        String cleanMc = rawVer.replaceAll("(?i)^fabric-loader-[^-]+-", "").replaceAll("[^0-9A-Za-z._-]", "");
        if (cleanMc.isEmpty()) cleanMc = "1.21.1";
        final String finalName = profName.replaceAll("[|\\[\\]\\r\\n]+", " ").trim();
        final String finalMc = cleanMc;

        LinearLayout root = new LinearLayout(ctx);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(42, 28, 42, 16);

        TextView codeTv = new TextView(ctx);
        codeTv.setText("Paylaşım kodu oluşturuluyor...");
        codeTv.setTextColor(Color.parseColor("#38BDF8"));
        codeTv.setTextSize(16f);
        codeTv.setTypeface(null, Typeface.BOLD);
        root.addView(codeTv);

        Button copyBtn = new Button(ctx);
        copyBtn.setText("Kodu Kopyala");
        copyBtn.setEnabled(false);
        root.addView(copyBtn);

        TextView friendsLabel = new TextView(ctx);
        friendsLabel.setText("\nArkadaşlara DM ile Gönder (Tekli / Toplu):");
        friendsLabel.setTypeface(null, Typeface.BOLD);
        friendsLabel.setTextColor(Color.WHITE);
        root.addView(friendsLabel);

        Button selectAllBtn = new Button(ctx);
        selectAllBtn.setText("Tümünü Seç");
        selectAllBtn.setEnabled(false);
        root.addView(selectAllBtn);

        ScrollView scroll = new ScrollView(ctx);
        LinearLayout friendsBox = new LinearLayout(ctx);
        friendsBox.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(friendsBox);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 420);
        scroll.setLayoutParams(slp);
        root.addView(scroll);

        final String[] generatedCode = { "" };
        final List<CheckBox> boxes = new ArrayList<>();
        final Set<String> selected = new LinkedHashSet<>();

        AlertDialog dlg = new AlertDialog.Builder(ctx)
                .setTitle("Profili Paylaş: " + finalName)
                .setView(root)
                .setPositiveButton("Seçilenlere DM Gönder", null)
                .setNegativeButton("Kapat", null)
                .create();
        dlg.show();

        Button sendBtn = dlg.getButton(AlertDialog.BUTTON_POSITIVE);
        sendBtn.setEnabled(false);

        copyBtn.setOnClickListener(v -> {
            if (generatedCode[0].isEmpty()) return;
            ClipboardManager cm = (ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) {
                cm.setPrimaryClip(ClipData.newPlainText("Atemingo Profil Kodu", generatedCode[0]));
                Toast.makeText(ctx, "Kod kopyalandı: " + generatedCode[0], Toast.LENGTH_SHORT).show();
            }
        });

        selectAllBtn.setOnClickListener(v -> {
            boolean allChecked = !boxes.isEmpty() && selected.size() == boxes.size();
            selected.clear();
            for (CheckBox cb : boxes) {
                cb.setChecked(!allChecked);
                if (!allChecked) selected.add(String.valueOf(cb.getTag()));
            }
            selectAllBtn.setText(allChecked ? "Tümünü Seç" : "Seçimi Temizle");
            sendBtn.setEnabled(!selected.isEmpty() && !generatedCode[0].isEmpty());
        });

        sendBtn.setOnClickListener(v -> {
            if (selected.isEmpty() || generatedCode[0].isEmpty()) return;
            sendBtn.setEnabled(false);
            sendBtn.setText("Gönderiliyor...");
            final List<String> targets = new ArrayList<>(selected);
            final String msg = "[[ATEMINGO_PROFILE|" + generatedCode[0] + "|" + finalName + "|" + finalMc + "|" + loader + "|0]]";
            Handler ui = new Handler(Looper.getMainLooper());
            PojavApplication.sExecutorService.execute(() -> {
                int ok = 0;
                for (String friend : targets) {
                    try {
                        JSONObject body = new JSONObject();
                        body.put("to", friend);
                        body.put("text", msg);
                        shareHttpJson("POST", "/chat/send", body, token);
                        ok++;
                    } catch (Exception ignored) {}
                }
                final int sentCount = ok;
                ui.post(() -> {
                    Toast.makeText(ctx, sentCount + " arkadaşa DM ile gönderildi!", Toast.LENGTH_LONG).show();
                    dlg.dismiss();
                });
            });
        });

        Handler ui = new Handler(Looper.getMainLooper());
        PojavApplication.sExecutorService.execute(() -> {
            String codeOut = "";
            String codeErr = null;
            List<String> friendNames = new ArrayList<>();
            try {
                JSONObject prof = new JSONObject();
                prof.put("name", finalName);
                prof.put("mc", finalMc);
                prof.put("loader", loader);
                prof.put("mods", new JSONArray());
                JSONObject req = new JSONObject();
                req.put("kind", "profile");
                req.put("profile", prof);
                JSONObject res = shareHttpJson("POST", "/share", req, token);
                codeOut = res.optString("code", "");
            } catch (Exception e) {
                codeErr = e.getMessage();
            }
            try {
                JSONObject st = shareHttpJson("GET", "/friends", null, token);
                JSONArray arr = st.optJSONArray("friends");
                if (arr != null) {
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject f = arr.optJSONObject(i);
                        if (f != null && !f.optString("name", "").isEmpty()) {
                            friendNames.add(f.optString("name"));
                        }
                    }
                }
            } catch (Exception ignored) {}

            final String fCode = codeOut;
            final String fErr = codeErr;
            ui.post(() -> {
                if (fErr != null || fCode.isEmpty()) {
                    codeTv.setText("Kod hatası: " + (fErr != null ? fErr : "Bilinmeyen hata"));
                    codeTv.setTextColor(Color.parseColor("#FDA4AF"));
                } else {
                    generatedCode[0] = fCode;
                    codeTv.setText("Kod: " + fCode);
                    copyBtn.setEnabled(true);
                }
                friendsBox.removeAllViews();
                boxes.clear();
                if (friendNames.isEmpty()) {
                    TextView empty = new TextView(ctx);
                    empty.setText("Henüz arkadaş bulunamadı.");
                    empty.setTextColor(Color.parseColor("#94A3B8"));
                    friendsBox.addView(empty);
                } else {
                    selectAllBtn.setEnabled(true);
                    for (String fname : friendNames) {
                        CheckBox cb = new CheckBox(ctx);
                        cb.setText(fname);
                        cb.setTag(fname);
                        cb.setTextColor(Color.WHITE);
                        cb.setOnCheckedChangeListener((buttonView, isChecked) -> {
                            if (isChecked) selected.add(fname);
                            else selected.remove(fname);
                            sendBtn.setEnabled(!selected.isEmpty() && !generatedCode[0].isEmpty());
                        });
                        boxes.add(cb);
                        friendsBox.addView(cb);
                    }
                }
            });
        });
    }

    private View.OnClickListener getGameDirListener() {
        return v -> {
            Bundle bundle = new Bundle(2);
            bundle.putBoolean(FileSelectorFragment.BUNDLE_SELECT_FOLDER, true);
            bundle.putString(FileSelectorFragment.BUNDLE_ROOT_PATH, Tools.DIR_GAME_HOME);
            bundle.putBoolean(FileSelectorFragment.BUNDLE_SHOW_FILE, false);
            mValueToConsume = FileSelectorFragment.BUNDLE_SELECT_FOLDER;

            Tools.swapFragment(requireActivity(),
                    FileSelectorFragment.class, FileSelectorFragment.TAG, bundle);
        };
    }

    private View.OnClickListener getControlSelectListener() {
        return v -> {
            Bundle bundle = new Bundle(3);
            bundle.putBoolean(FileSelectorFragment.BUNDLE_SELECT_FOLDER, false);
            bundle.putString(FileSelectorFragment.BUNDLE_ROOT_PATH, Tools.CTRLMAP_PATH);
            mValueToConsume = FileSelectorFragment.BUNDLE_SELECT_FILE;

            Tools.swapFragment(requireActivity(),
                    FileSelectorFragment.class, FileSelectorFragment.TAG, bundle);
        };
    }

    private View.OnClickListener getVersionSelectListener() {
        return v -> VersionSelectorDialog.open(v.getContext(), false, (id, snapshot)-> {
            mTempProfile.lastVersionId = id;
            mDefaultVersion.setText(id);
        });
    }


    private void loadValues(@NonNull String profile, @NonNull Context context){
        if(mTempProfile == null){
            mTempProfile = getProfile(profile);
        }
        mProfileIcon.setImageDrawable(
                ProfileIconCache.fetchIcon(getResources(), mProfileKey, mTempProfile.icon)
        );

        // Runtime spinner
        List<Runtime> runtimes = MultiRTUtils.getRuntimes();
        int jvmIndex = runtimes.indexOf(new Runtime("<Default>"));
        if (mTempProfile.javaDir != null) {
            String selectedRuntime = mTempProfile.javaDir.substring(Tools.LAUNCHERPROFILES_RTPREFIX.length());
            int nindex = runtimes.indexOf(new Runtime(selectedRuntime));
            if (nindex != -1) jvmIndex = nindex;
        }
        mDefaultRuntime.setAdapter(new RTSpinnerAdapter(context, runtimes));
        if(jvmIndex == -1) jvmIndex = runtimes.size() - 1;
        mDefaultRuntime.setSelection(jvmIndex);

        // Renderer spinner
        int rendererIndex = mDefaultRenderer.getAdapter().getCount() - 1;
        if(mTempProfile.pojavRendererName != null) {
            int nindex = mRenderNames.indexOf(mTempProfile.pojavRendererName);
            if(nindex != -1) rendererIndex = nindex;
        }
        mDefaultRenderer.setSelection(rendererIndex);

        mDefaultVersion.setText(mTempProfile.lastVersionId);
        mDefaultJvmArgument.setText(mTempProfile.javaArgs == null ? "" : mTempProfile.javaArgs);
        mDefaultName.setText(mTempProfile.name);
        mDefaultPath.setText(mTempProfile.gameDir == null ? "" : mTempProfile.gameDir);
        mDefaultControl.setText(mTempProfile.controlFile == null ? "" : mTempProfile.controlFile);
    }

    private MinecraftProfile getProfile(@NonNull String profile){
        MinecraftProfile minecraftProfile;
        if(getArguments() == null) {
            // EDGE CASE: User leaves Pojav in background. Pojav gets terminated in the background.
            // Current selected fragment and its arguments are saved.
            // User returns to Pojav. Android restarts process and reinitializes fragment without
            // going to the main screen. mainProfileJson and profiles left uninitialized, which
            // results in a crash.
            // Reload the profiles to avoid this edge case.
            LauncherProfiles.load();
            MinecraftProfile originalProfile = LauncherProfiles.mainProfileJson.profiles.get(profile);
            // EDGE CASE: User edits the JSON, so the profile that was edited no longer exists.
            // Create a brand new profile as a fallback for this case.
            if(originalProfile != null) minecraftProfile = new MinecraftProfile(originalProfile);
            else minecraftProfile = MinecraftProfile.createTemplate();
            mProfileKey = profile;
        }else{
            minecraftProfile = MinecraftProfile.createTemplate();
            mProfileKey = LauncherProfiles.getFreeProfileKey();
        }
        return minecraftProfile;
    }


    private void bindViews(@NonNull View view){
        mDefaultControl = view.findViewById(R.id.vprof_editor_ctrl_spinner);
        mDefaultRuntime = view.findViewById(R.id.vprof_editor_spinner_runtime);
        mDefaultRenderer = view.findViewById(R.id.vprof_editor_profile_renderer);
        mDefaultVersion = view.findViewById(R.id.vprof_editor_version_spinner);

        mDefaultPath = view.findViewById(R.id.vprof_editor_path);
        mDefaultName = view.findViewById(R.id.vprof_editor_profile_name);
        mDefaultJvmArgument = view.findViewById(R.id.vprof_editor_jre_args);

        mSaveButton = view.findViewById(R.id.vprof_editor_save_button);
        mDeleteButton = view.findViewById(R.id.vprof_editor_delete_button);
        mControlSelectButton = view.findViewById(R.id.vprof_editor_ctrl_button);
        mVersionSelectButton = view.findViewById(R.id.vprof_editor_version_button);
        mGameDirButton = view.findViewById(R.id.vprof_editor_path_button);
        mProfileIcon = view.findViewById(R.id.vprof_editor_profile_icon);
    }

    private void save(){
        //First, check for potential issues in the inputs
        mTempProfile.lastVersionId = mDefaultVersion.getText().toString();
        mTempProfile.controlFile = mDefaultControl.getText().toString();
        mTempProfile.name = mDefaultName.getText().toString();
        mTempProfile.javaArgs = mDefaultJvmArgument.getText().toString();
        mTempProfile.gameDir = mDefaultPath.getText().toString();

        if(mTempProfile.controlFile.isEmpty()) mTempProfile.controlFile = null;
        if(mTempProfile.javaArgs.isEmpty()) mTempProfile.javaArgs = null;
        if(mTempProfile.gameDir.isEmpty()) mTempProfile.gameDir = null;

        Runtime selectedRuntime = (Runtime) mDefaultRuntime.getSelectedItem();
        mTempProfile.javaDir = (selectedRuntime.name.equals("<Default>") || selectedRuntime.versionString == null)
                ? null : Tools.LAUNCHERPROFILES_RTPREFIX + selectedRuntime.name;

        if(mDefaultRenderer.getSelectedItemPosition() == mRenderNames.size()) mTempProfile.pojavRendererName = null;
        else mTempProfile.pojavRendererName = mRenderNames.get(mDefaultRenderer.getSelectedItemPosition());


        LauncherProfiles.mainProfileJson.profiles.put(mProfileKey, mTempProfile);
        LauncherProfiles.write();
        ExtraCore.setValue(ExtraConstants.REFRESH_VERSION_SPINNER, mProfileKey);
    }

    @Override
    public void onCropped(Bitmap contentBitmap) {
        mProfileIcon.setImageBitmap(contentBitmap);
        Log.i("bitmap", "w="+contentBitmap.getWidth() +" h="+contentBitmap.getHeight());
        ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
        try (Base64OutputStream base64OutputStream = new Base64OutputStream(byteArrayOutputStream, Base64.NO_WRAP)) {
            contentBitmap.compress(
                Build.VERSION.SDK_INT < Build.VERSION_CODES.R ?
                    // On Android < 30, there was no distinction between "lossy" and "lossless",
                    // and the type is picked by the quality parameter. We set the quality to 60.
                    // so it should be lossy,
                    Bitmap.CompressFormat.WEBP:
                    // On Android >= 30, we can explicitly specify that we want lossy compression
                    // with the visual quality of 60.
                    Bitmap.CompressFormat.WEBP_LOSSY,
                60,
                base64OutputStream
            );
            base64OutputStream.flush();
            byteArrayOutputStream.flush();
        }catch (IOException e) {
            Tools.showErrorRemote(e);
            return;
        }
        String iconLine = new String(byteArrayOutputStream.toByteArray(), StandardCharsets.UTF_8);
        mTempProfile.icon = "data:image/webp;base64," + iconLine;
    }

    @Override
    public void onFailed(Exception exception) {
        Tools.showErrorRemote(exception);
    }
}
