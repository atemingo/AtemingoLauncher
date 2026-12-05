package net.kdt.pojavlaunch.views;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.graphics.SurfaceTexture;
import android.media.MediaPlayer;
import android.util.AttributeSet;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import java.io.File;

/**
 * 4K / Orijinal tam çözünürlüklü hareketli video & fotoğraf arka plan oynatıcısı.
 * Seçilen dosyayı asla sıkıştırmadan/küçültmeden (144p olmadan) oynatır; ses aç/kapat destekler.
 */
public class AtemingoWallpaperView extends FrameLayout implements TextureView.SurfaceTextureListener {
    public static final String PREF_NAME = "atemingo_wallpaper";
    public static final String KEY_PATH = "bg_path";
    public static final String KEY_TYPE = "bg_type"; // "video", "image", ""
    public static final String KEY_SOUND = "bg_sound";

    private TextureView mTextureView;
    private ImageView mImageView;
    private MediaPlayer mMediaPlayer;
    private Surface mSurface;
    private int mVideoWidth = 0;
    private int mVideoHeight = 0;
    private boolean mHostActive = true;
    private String mCurrentVideoPath = "";

    public AtemingoWallpaperView(@NonNull Context context) {
        super(context);
        init(context);
    }

    public AtemingoWallpaperView(@NonNull Context context, @Nullable AttributeSet attrs) {
        super(context, attrs);
        init(context);
    }

    public AtemingoWallpaperView(@NonNull Context context, @Nullable AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
        init(context);
    }

    private void init(Context ctx) {
        mImageView = new ImageView(ctx);
        mImageView.setScaleType(ImageView.ScaleType.CENTER_CROP);
        mImageView.setVisibility(View.GONE);
        addView(mImageView, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));

        mTextureView = new TextureView(ctx);
        mTextureView.setSurfaceTextureListener(this);
        mTextureView.setVisibility(View.GONE);
        addView(mTextureView, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));

        reload();
    }

    public static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
    }

    public static boolean isSoundEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_SOUND, false);
    }

    public static void setSoundEnabled(Context ctx, boolean enabled) {
        prefs(ctx).edit().putBoolean(KEY_SOUND, enabled).apply();
    }

    public static void saveCustomWallpaper(Context ctx, String path, String type) {
        prefs(ctx).edit()
            .putString(KEY_PATH, path == null ? "" : path)
            .putString(KEY_TYPE, type == null ? "" : type)
            .apply();
    }

    public static void clearCustomWallpaper(Context ctx) {
        String old = prefs(ctx).getString(KEY_PATH, "");
        if (old != null && !old.isEmpty()) {
            try {
                //noinspection ResultOfMethodCallIgnored
                new File(old).delete();
            } catch (Exception ignored) {}
        }
        prefs(ctx).edit().remove(KEY_PATH).remove(KEY_TYPE).apply();
    }

    public void reload() {
        SharedPreferences sp = prefs(getContext());
        String path = sp.getString(KEY_PATH, "");
        String type = sp.getString(KEY_TYPE, "");
        File f = (path != null && !path.isEmpty()) ? new File(path) : null;
        if (f == null || !f.isFile() || f.length() == 0) {
            releasePlayer();
            mCurrentVideoPath = "";
            mTextureView.setVisibility(View.GONE);
            mImageView.setImageDrawable(null);
            mImageView.setVisibility(View.GONE);
            setVisibility(View.GONE);
            return;
        }

        setVisibility(View.VISIBLE);
        if ("video".equals(type)) {
            mImageView.setImageDrawable(null);
            mImageView.setVisibility(View.GONE);
            mTextureView.setVisibility(View.VISIBLE);
            mCurrentVideoPath = f.getAbsolutePath();
            if (mTextureView.isAvailable()) {
                startVideo(mTextureView.getSurfaceTexture());
            }
        } else {
            releasePlayer();
            mCurrentVideoPath = "";
            mTextureView.setVisibility(View.GONE);
            mImageView.setVisibility(View.VISIBLE);
            try {
                // Orijinal tam 4K/HD çözünürlükte yükle (asla 144p küçültme yapma)
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inScaled = false;
                opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
                Bitmap bmp = BitmapFactory.decodeFile(f.getAbsolutePath(), opts);
                if (bmp != null) {
                    mImageView.setImageBitmap(bmp);
                }
            } catch (Throwable ignored) {}
        }
    }

    public void updateVolume() {
        if (mMediaPlayer != null) {
            try {
                float vol = (mHostActive && isSoundEnabled(getContext())) ? 1.0f : 0.0f;
                mMediaPlayer.setVolume(vol, vol);
            } catch (Exception ignored) {}
        }
    }

    public void onHostResume() {
        mHostActive = true;
        if (mMediaPlayer != null) {
            try {
                updateVolume();
                if (!mMediaPlayer.isPlaying()) mMediaPlayer.start();
            } catch (Exception ignored) {}
        } else if (!mCurrentVideoPath.isEmpty() && mTextureView.isAvailable()) {
            startVideo(mTextureView.getSurfaceTexture());
        }
    }

    public void onHostPause() {
        mHostActive = false;
        if (mMediaPlayer != null) {
            try {
                mMediaPlayer.setVolume(0f, 0f);
                if (mMediaPlayer.isPlaying()) mMediaPlayer.pause();
            } catch (Exception ignored) {}
        }
    }

    private void startVideo(SurfaceTexture st) {
        if (st == null || mCurrentVideoPath.isEmpty()) return;
        releasePlayer();
        try {
            mSurface = new Surface(st);
            mMediaPlayer = new MediaPlayer();
            mMediaPlayer.setDataSource(mCurrentVideoPath);
            mMediaPlayer.setSurface(mSurface);
            mMediaPlayer.setLooping(true);
            mMediaPlayer.setVideoScalingMode(MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING);
            mMediaPlayer.setOnVideoSizeChangedListener((mp, width, height) -> {
                mVideoWidth = width;
                mVideoHeight = height;
                applyCenterCropTransform();
            });
            mMediaPlayer.setOnPreparedListener(mp -> {
                mVideoWidth = mp.getVideoWidth();
                mVideoHeight = mp.getVideoHeight();
                applyCenterCropTransform();
                updateVolume();
                if (mHostActive) mp.start();
            });
            mMediaPlayer.prepareAsync();
        } catch (Exception e) {
            releasePlayer();
        }
    }

    private void applyCenterCropTransform() {
        int vw = mTextureView.getWidth();
        int vh = mTextureView.getHeight();
        if (vw <= 0 || vh <= 0 || mVideoWidth <= 0 || mVideoHeight <= 0) return;
        float viewRatio = (float) vw / (float) vh;
        float videoRatio = (float) mVideoWidth / (float) mVideoHeight;
        float sx = 1f;
        float sy = 1f;
        if (videoRatio > viewRatio) {
            sx = videoRatio / viewRatio;
        } else {
            sy = viewRatio / videoRatio;
        }
        Matrix matrix = new Matrix();
        matrix.setScale(sx, sy, vw / 2f, vh / 2f);
        mTextureView.setTransform(matrix);
    }

    private void releasePlayer() {
        if (mMediaPlayer != null) {
            try { mMediaPlayer.stop(); } catch (Exception ignored) {}
            try { mMediaPlayer.release(); } catch (Exception ignored) {}
            mMediaPlayer = null;
        }
        if (mSurface != null) {
            try { mSurface.release(); } catch (Exception ignored) {}
            mSurface = null;
        }
    }

    @Override
    public void onSurfaceTextureAvailable(@NonNull SurfaceTexture surface, int width, int height) {
        if (!mCurrentVideoPath.isEmpty()) {
            startVideo(surface);
        }
    }

    @Override
    public void onSurfaceTextureSizeChanged(@NonNull SurfaceTexture surface, int width, int height) {
        applyCenterCropTransform();
    }

    @Override
    public boolean onSurfaceTextureDestroyed(@NonNull SurfaceTexture surface) {
        releasePlayer();
        return true;
    }

    @Override
    public void onSurfaceTextureUpdated(@NonNull SurfaceTexture surface) {
    }

    @Override
    protected void onDetachedFromWindow() {
        releasePlayer();
        super.onDetachedFromWindow();
    }
}
