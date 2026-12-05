package net.kdt.pojavlaunch.views;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.util.AttributeSet;
import android.view.View;
import android.view.animation.LinearInterpolator;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

/**
 * 60fps Mavimsi Liquid Glass Aurora + Yüzen Buz Parçacıkları arka planı.
 */
public class AtemingoLiquidGlassView extends View {
    private final Paint mBasePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mOrbPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mSheenPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mParticlePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mRingPaint = new Paint(Paint.ANTI_ALIAS_FLAG);

    private LinearGradient mBaseGradient;
    private LinearGradient mSheenGradient;
    private ValueAnimator mAnimator;
    private float mPhase = 0f;

    private static final float[][] PARTICLES = {
        {0.12f, 0.20f, 2.2f, 1.0f, 0.2f, 0.48f},
        {0.26f, 0.74f, 3.0f, 0.8f, 1.1f, 0.36f},
        {0.38f, 0.36f, 1.8f, 1.3f, 2.3f, 0.52f},
        {0.50f, 0.16f, 2.6f, 0.9f, 0.7f, 0.42f},
        {0.60f, 0.82f, 3.2f, 0.7f, 3.4f, 0.34f},
        {0.70f, 0.28f, 2.0f, 1.2f, 1.8f, 0.50f},
        {0.82f, 0.62f, 2.8f, 0.85f, 4.1f, 0.40f},
        {0.91f, 0.24f, 2.1f, 1.1f, 2.9f, 0.45f},
        {0.18f, 0.88f, 1.9f, 1.4f, 5.0f, 0.36f},
        {0.44f, 0.64f, 2.4f, 0.95f, 3.8f, 0.32f},
        {0.76f, 0.14f, 1.7f, 1.25f, 0.5f, 0.48f},
        {0.88f, 0.84f, 2.5f, 0.75f, 2.1f, 0.36f},
    };

    public AtemingoLiquidGlassView(Context context) {
        super(context);
        init();
    }

    public AtemingoLiquidGlassView(Context context, @Nullable AttributeSet attrs) {
        super(context, attrs);
        init();
    }

    public AtemingoLiquidGlassView(Context context, @Nullable AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
        init();
    }

    private void init() {
        setWillNotDraw(false);
        mRingPaint.setStyle(Paint.Style.STROKE);
        mRingPaint.setStrokeWidth(1.5f);
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        if (w <= 0 || h <= 0) return;
        // Derin buz-mavisi gece gradyanı
        mBaseGradient = new LinearGradient(
            0f, 0f, w, h,
            new int[]{
                Color.parseColor("#030917"),
                Color.parseColor("#071834"),
                Color.parseColor("#0B254A"),
                Color.parseColor("#040C1E")
            },
            new float[]{0f, 0.38f, 0.74f, 1f},
            Shader.TileMode.CLAMP
        );
        mBasePaint.setShader(mBaseGradient);

        mSheenGradient = new LinearGradient(
            0f, 0f, w * 0.85f, h * 0.7f,
            new int[]{
                Color.parseColor("#1EBAE6FD"),
                Color.parseColor("#0C38BDF8"),
                Color.TRANSPARENT
            },
            new float[]{0f, 0.45f, 1f},
            Shader.TileMode.CLAMP
        );
        mSheenPaint.setShader(mSheenGradient);
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        startAnim();
    }

    @Override
    protected void onDetachedFromWindow() {
        stopAnim();
        super.onDetachedFromWindow();
    }

    @Override
    protected void onVisibilityChanged(@NonNull View changedView, int visibility) {
        super.onVisibilityChanged(changedView, visibility);
        if (visibility == VISIBLE) startAnim();
        else stopAnim();
    }

    private void startAnim() {
        if (mAnimator != null && mAnimator.isRunning()) return;
        mAnimator = ValueAnimator.ofFloat(0f, (float) (Math.PI * 2.0));
        mAnimator.setDuration(15000L);
        mAnimator.setRepeatCount(ValueAnimator.INFINITE);
        mAnimator.setInterpolator(new LinearInterpolator());
        mAnimator.addUpdateListener(anim -> {
            mPhase = (float) anim.getAnimatedValue();
            postInvalidateOnAnimation();
        });
        mAnimator.start();
    }

    private void stopAnim() {
        if (mAnimator != null) {
            mAnimator.cancel();
            mAnimator = null;
        }
    }

    private void drawOrb(Canvas canvas, float cx, float cy, float radius, int centerColor, int midColor) {
        if (radius <= 1f) return;
        RadialGradient rg = new RadialGradient(
            cx, cy, radius,
            new int[]{centerColor, midColor, Color.TRANSPARENT},
            new float[]{0f, 0.46f, 1f},
            Shader.TileMode.CLAMP
        );
        mOrbPaint.setShader(rg);
        canvas.drawCircle(cx, cy, radius, mOrbPaint);
    }

    @Override
    protected void onDraw(@NonNull Canvas canvas) {
        int w = getWidth();
        int h = getHeight();
        if (w <= 0 || h <= 0) return;

        if (mBaseGradient != null) {
            canvas.drawRect(0, 0, w, h, mBasePaint);
        }

        float minDim = Math.min(w, h);
        float dp = getResources().getDisplayMetrics().density;
        double p = mPhase;

        // 1. Sol üst Parlak Buz Mavisi
        float c1x = w * (0.20f + 0.08f * (float) Math.sin(p));
        float c1y = h * (0.22f + 0.10f * (float) Math.cos(p * 1.1));
        drawOrb(canvas, c1x, c1y, minDim * 0.95f,
            Color.parseColor("#7338BDF8"), Color.parseColor("#260284C7"));

        // 2. Sağ alt Safir / Elektrik Mavi
        float c2x = w * (0.82f + 0.09f * (float) Math.cos(p * 0.9));
        float c2y = h * (0.74f + 0.10f * (float) Math.sin(p * 1.15));
        drawOrb(canvas, c2x, c2y, minDim * 0.92f,
            Color.parseColor("#6B3B82F6"), Color.parseColor("#221D4ED8"));

        // 3. Üst sağ Kristal Cyan/Turkuaz
        float c3x = w * (0.68f + 0.10f * (float) Math.sin(p * 0.8 + 1.5));
        float c3y = h * (0.20f + 0.08f * (float) Math.cos(p * 0.75 + 0.5));
        drawOrb(canvas, c3x, c3y, minDim * 0.76f,
            Color.parseColor("#5C22D3EE"), Color.parseColor("#1C0891B2"));

        // 4. Sol alt Derin Lacivert-İndigo parlama
        float c4x = w * (0.26f + 0.07f * (float) Math.cos(p * 0.65 + 2.2));
        float c4y = h * (0.84f + 0.07f * (float) Math.sin(p * 0.85 + 1.0));
        drawOrb(canvas, c4x, c4y, minDim * 0.64f,
            Color.parseColor("#4D60A5FA"), Color.parseColor("#162563EB"));

        // Sağ karakter vitrini arkasında zarif nefes alan buz-mavisi cam halka
        float ringR = minDim * (0.28f + 0.02f * (float) Math.sin(p * 2.0));
        mRingPaint.setColor(Color.parseColor("#287DD3FC"));
        canvas.drawCircle(w * 0.80f, h * 0.42f, ringR, mRingPaint);

        // Yüzen buz bokeh partikülleri
        for (float[] pt : PARTICLES) {
            float px = w * pt[0] + (float) Math.sin(p * pt[3] + pt[4]) * 14f * dp;
            float py = h * pt[1] + (float) Math.cos(p * pt[3] * 0.9 + pt[4]) * 12f * dp;
            float alpha = pt[5] * (0.55f + 0.45f * (float) Math.sin(p * 2.0 + pt[4]));
            mParticlePaint.setColor(Color.argb((int) (alpha * 255), 186, 230, 253));
            canvas.drawCircle(px, py, pt[2] * dp, mParticlePaint);
        }

        if (mSheenGradient != null) {
            canvas.drawRect(0, 0, w, h, mSheenPaint);
        }
    }
}
