package net.kdt.pojavlaunch.customcontrols.handleview;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.util.AttributeSet;
import android.view.Choreographer;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewParent;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

/**
 * Oyun içi sabit, kaldırılamayan, sürüklenebilir (kaydırılabilir)
 * oval Liquid Glass Canlı FPS + 3 Çizgili Ayarlar Menüsü düğmesi.
 */
public class DrawerPullButton extends View {
    private static final String PREF_NAME = "atemingo_hud";
    private static final String KEY_POS_X = "drawer_pill_x_ratio";
    private static final String KEY_POS_Y = "drawer_pill_y_ratio";

    private final Paint mBgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mSheenPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mBorderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mLinePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mFpsPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF mRect = new RectF();
    private final RectF mSheenRect = new RectF();

    private int mFps = 0;
    private int mFrameCount = 0;
    private long mLastFpsTimeNs = 0L;
    private long mLastNativeFrames = -1L;
    private boolean mFpsRunning = false;

    private float mDownRawX = 0f;
    private float mDownRawY = 0f;
    private float mStartX = 0f;
    private float mStartY = 0f;
    private boolean mDragging = false;
    private boolean mRestoredPos = false;

    private final Choreographer.FrameCallback mFrameCallback = new Choreographer.FrameCallback() {
        @Override
        public void doFrame(long frameTimeNanos) {
            if (!mFpsRunning) return;
            if (mLastFpsTimeNs == 0L) {
                mLastFpsTimeNs = frameTimeNanos;
            }
            mFrameCount++;
            long elapsedNs = frameTimeNanos - mLastFpsTimeNs;
            if (elapsedNs >= 500_000_000L) {
                int measured = -1;
                try {
                    long curNative = net.kdt.pojavlaunch.utils.JREUtils.getNativeFrameCount();
                    if (mLastNativeFrames >= 0L && curNative > mLastNativeFrames) {
                        measured = Math.round(((curNative - mLastNativeFrames) * 1_000_000_000f) / (float) elapsedNs);
                    }
                    mLastNativeFrames = curNative;
                } catch (Throwable ignored) {}
                if (measured >= 0) {
                    mFps = measured;
                } else {
                    mFps = Math.max(0, Math.round((mFrameCount * 1_000_000_000f) / (float) elapsedNs));
                }
                mFrameCount = 0;
                mLastFpsTimeNs = frameTimeNanos;
                invalidate();
            }
            Choreographer.getInstance().postFrameCallback(this);
        }
    };

    public DrawerPullButton(Context context) {
        super(context);
        init();
    }

    public DrawerPullButton(Context context, @Nullable AttributeSet attrs) {
        super(context, attrs);
        init();
    }

    private void init() {
        setAlpha(0.92f);
        setClickable(true);

        float dp = getResources().getDisplayMetrics().density;
        mBorderPaint.setStyle(Paint.Style.STROKE);
        mBorderPaint.setStrokeWidth(1.25f * dp);
        mBorderPaint.setColor(0x99E0F2FE);

        mLinePaint.setStyle(Paint.Style.STROKE);
        mLinePaint.setStrokeWidth(1.8f * dp);
        mLinePaint.setStrokeCap(Paint.Cap.ROUND);
        mLinePaint.setColor(Color.WHITE);

        mFpsPaint.setColor(Color.parseColor("#7DD3FC"));
        mFpsPaint.setTextSize(11f * dp);
        mFpsPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        mFpsPaint.setTextAlign(Paint.Align.LEFT);
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        if (w <= 0 || h <= 0) return;

        mBgPaint.setShader(new LinearGradient(
            0f, 0f, w, h,
            new int[]{0xAD0E274D, 0x99081833},
            null,
            Shader.TileMode.CLAMP
        ));
        mSheenPaint.setShader(new LinearGradient(
            0f, 0f, 0f, h * 0.55f,
            new int[]{0x48FFFFFF, 0x00FFFFFF},
            null,
            Shader.TileMode.CLAMP
        ));

        if (!mRestoredPos) {
            mRestoredPos = true;
            post(this::restoreSavedPosition);
        }
    }

    private void restoreSavedPosition() {
        ViewParent parent = getParent();
        if (!(parent instanceof View)) return;
        View pv = (View) parent;
        int pw = pv.getWidth();
        int ph = pv.getHeight();
        if (pw <= getWidth() || ph <= getHeight()) return;

        SharedPreferences sp = getContext().getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        if (sp.contains(KEY_POS_X) && sp.contains(KEY_POS_Y)) {
            float rx = sp.getFloat(KEY_POS_X, 0.5f);
            float ry = sp.getFloat(KEY_POS_Y, 0.02f);
            float x = Math.max(0f, Math.min(pw - getWidth(), rx * (pw - getWidth())));
            float y = Math.max(0f, Math.min(ph - getHeight(), ry * (ph - getHeight())));
            setX(x);
            setY(y);
        }
    }

    private void savePosition() {
        ViewParent parent = getParent();
        if (!(parent instanceof View)) return;
        View pv = (View) parent;
        int maxX = Math.max(1, pv.getWidth() - getWidth());
        int maxY = Math.max(1, pv.getHeight() - getHeight());
        float rx = Math.max(0f, Math.min(1f, getX() / maxX));
        float ry = Math.max(0f, Math.min(1f, getY() / maxY));
        getContext().getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
            .edit()
            .putFloat(KEY_POS_X, rx)
            .putFloat(KEY_POS_Y, ry)
            .apply();
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        startFpsCounter();
    }

    @Override
    protected void onDetachedFromWindow() {
        stopFpsCounter();
        super.onDetachedFromWindow();
    }

    @Override
    protected void onVisibilityChanged(@NonNull View changedView, int visibility) {
        super.onVisibilityChanged(changedView, visibility);
        if (visibility == VISIBLE) startFpsCounter();
        else stopFpsCounter();
    }

    private void startFpsCounter() {
        if (mFpsRunning) return;
        mFpsRunning = true;
        mFrameCount = 0;
        mLastFpsTimeNs = 0L;
        Choreographer.getInstance().postFrameCallback(mFrameCallback);
    }

    private void stopFpsCounter() {
        mFpsRunning = false;
        Choreographer.getInstance().removeFrameCallback(mFrameCallback);
    }

    @SuppressLint("ClickableViewAccessibility")
    @Override
    public boolean onTouchEvent(MotionEvent event) {
        float dp = getResources().getDisplayMetrics().density;
        float dragThreshold = 6f * dp;

        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                mDownRawX = event.getRawX();
                mDownRawY = event.getRawY();
                mStartX = getX();
                mStartY = getY();
                mDragging = false;
                animate().scaleX(0.95f).scaleY(0.95f).setDuration(80).start();
                return true;

            case MotionEvent.ACTION_MOVE: {
                float dx = event.getRawX() - mDownRawX;
                float dy = event.getRawY() - mDownRawY;
                if (!mDragging && (Math.abs(dx) > dragThreshold || Math.abs(dy) > dragThreshold)) {
                    mDragging = true;
                }
                if (mDragging) {
                    ViewParent parent = getParent();
                    float maxX = (parent instanceof View) ? ((View) parent).getWidth() - getWidth() : mStartX + dx;
                    float maxY = (parent instanceof View) ? ((View) parent).getHeight() - getHeight() : mStartY + dy;
                    float nx = Math.max(0f, Math.min(Math.max(0f, maxX), mStartX + dx));
                    float ny = Math.max(0f, Math.min(Math.max(0f, maxY), mStartY + dy));
                    setX(nx);
                    setY(ny);
                }
                return true;
            }

            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                animate().scaleX(1f).scaleY(1f).setDuration(140).start();
                if (mDragging) {
                    savePosition();
                } else if (event.getActionMasked() == MotionEvent.ACTION_UP) {
                    performClick();
                }
                mDragging = false;
                return true;
        }
        return super.onTouchEvent(event);
    }

    @Override
    protected void onDraw(@NonNull Canvas canvas) {
        int w = getWidth();
        int h = getHeight();
        if (w <= 0 || h <= 0) return;

        float dp = getResources().getDisplayMetrics().density;
        float inset = 1f * dp;
        float radius = h / 2f;

        // 1. Oval Liquid Glass gövde
        mRect.set(inset, inset, w - inset, h - inset);
        canvas.drawRoundRect(mRect, radius, radius, mBgPaint);

        // 2. Üst beyaz cam parlaması
        mSheenRect.set(inset + dp, inset, w - inset - dp, h * 0.54f);
        canvas.drawRoundRect(mSheenRect, radius, radius, mSheenPaint);

        // 3. Parlak beyaz-buz kenarlık
        canvas.drawRoundRect(mRect, radius, radius, mBorderPaint);

        // 4. Sol tarafta alta doğru 3 çizgi (ayarlar/menü ikonu)
        float lineX1 = 12f * dp;
        float lineX2 = 24f * dp;
        float cy = h / 2f;
        float gap = 4.2f * dp;
        canvas.drawLine(lineX1, cy - gap, lineX2, cy - gap, mLinePaint);
        canvas.drawLine(lineX1, cy, lineX2, cy, mLinePaint);
        canvas.drawLine(lineX1, cy + gap, lineX2, cy + gap, mLinePaint);

        // 5. Sağ tarafta CANLI FPS metni
        if (mFps >= 45) {
            mFpsPaint.setColor(Color.parseColor("#7DD3FC"));
        } else if (mFps >= 25) {
            mFpsPaint.setColor(Color.parseColor("#FDE68A"));
        } else {
            mFpsPaint.setColor(Color.parseColor("#FCA5A5"));
        }
        String label = mFps + " FPS";
        Paint.FontMetrics fm = mFpsPaint.getFontMetrics();
        float textY = cy - (fm.ascent + fm.descent) / 2f;
        canvas.drawText(label, 31f * dp, textY, mFpsPaint);
    }
}
