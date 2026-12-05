import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import { t } from '../lib/i18n';

function targetNewYear() {
  const now = new Date();
  const nextYear = now.getMonth() === 0 && now.getDate() === 1 ? now.getFullYear() : now.getFullYear() + 1;
  return { year: nextYear, target: new Date(nextYear, 0, 1, 0, 0, 0, 0).getTime() };
}

function formatCountdown(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return d > 0 ? `${d}${t('ny.dayUnit')} ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function NewYearCountdownChip({ onCelebrate }) {
  const [{ year, target }] = useState(() => targetNewYear());
  const [remaining, setRemaining] = useState(() => Math.max(0, target - Date.now()));

  useEffect(() => {
    const tick = () => {
      const left = Math.max(0, target - Date.now());
      setRemaining(left);
      if (left === 0) {
        try {
          const key = `atemingo.nyCelebrated.${year}`;
          if (!localStorage.getItem(key)) {
            localStorage.setItem(key, '1');
            onCelebrate?.();
          }
        } catch {}
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target, year, onCelebrate]);

  return (
    <button
      type="button"
      onClick={onCelebrate}
      title={t('ny.chipTip', { year })}
      className="mr-1.5 hidden items-center gap-1.5 rounded-full border border-amber-200/25 bg-[linear-gradient(110deg,rgba(251,191,36,.16),rgba(56,189,248,.12))] px-2.5 py-1 text-[9.5px] font-black tracking-wider text-amber-100 transition hover:scale-[1.03] hover:border-amber-200/50 hover:brightness-110 sm:inline-flex"
    >
      <Sparkles size={11} className="text-amber-300" />
      <span className="tabular-nums">{remaining === 0 ? t('ny.happyShort', { year }) : `${year} · ${formatCountdown(remaining)}`}</span>
    </button>
  );
}

const PALETTES = [
  { outer: '#fbbf24', inner: '#fff7d6', flash: 'rgba(251,191,36,0.22)' },
  { outer: '#38bdf8', inner: '#e0f2fe', flash: 'rgba(56,189,248,0.22)' },
  { outer: '#fb7185', inner: '#fef08a', flash: 'rgba(251,113,133,0.20)' },
  { outer: '#34d399', inner: '#ecfdf5', flash: 'rgba(52,211,153,0.20)' },
  { outer: '#c084fc', inner: '#fae8ff', flash: 'rgba(192,132,252,0.20)' },
];

export default function NewYearCelebration({ open, onClose }) {
  const canvasRef = useRef(null);
  const burstRef = useRef(null);
  const { year } = targetNewYear();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;

    let raf = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const rockets = [];
    const sparks = [];
    const flashes = [];

    // Parlak metalik konfetiler (temiz clearRect ile sıfır bulanık iz!)
    const confetti = Array.from({ length: 58 }, () => ({
      x: Math.random() * window.innerWidth,
      y: -Math.random() * window.innerHeight,
      w: 5 + Math.random() * 4,
      h: 8 + Math.random() * 5,
      vy: 1.4 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 1.0,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.14,
      phase: Math.random() * Math.PI * 2,
      color: ['#fde68a', '#fbbf24', '#7dd3fc', '#ffffff', '#6ee7b7', '#fda4af'][Math.floor(Math.random() * 6)],
    }));

    const explodeAt = (x, y) => {
      const pal = PALETTES[Math.floor(Math.random() * PALETTES.length)];
      flashes.push({ x, y, r: 16, alpha: 0.9, color: pal.flash });

      // Dış şenlik halkası (kendi 5 noktalı pürüzsüz kuyruğuyla)
      const outerN = 32;
      for (let i = 0; i < outerN; i += 1) {
        const angle = (Math.PI * 2 * i) / outerN + (Math.random() - 0.5) * 0.1;
        const speed = 2.6 + Math.random() * 2.8;
        sparks.push({
          x, y,
          trail: [{ x, y }],
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 56 + Math.random() * 24,
          color: pal.outer,
          size: 2.0 + Math.random() * 1.1,
        });
      }
      // İç altın/beyaz parıltı halkası
      const innerN = 16;
      for (let i = 0; i < innerN; i += 1) {
        const angle = (Math.PI * 2 * i) / innerN;
        const speed = 1.1 + Math.random() * 1.4;
        sparks.push({
          x, y,
          trail: [{ x, y }],
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 42 + Math.random() * 16,
          color: pal.inner,
          size: 1.5,
        });
      }
    };

    const launchRocket = (targetX, targetY) => {
      rockets.push({
        x: targetX + (Math.random() - 0.5) * 70,
        y: window.innerHeight + 12,
        targetX,
        targetY,
        trail: [],
      });
    };

    burstRef.current = explodeAt;

    // Açılışta 3 koordineli roket fırlat!
    launchRocket(window.innerWidth * 0.22, window.innerHeight * 0.26);
    launchRocket(window.innerWidth * 0.78, window.innerHeight * 0.24);
    explodeAt(window.innerWidth * 0.5, window.innerHeight * 0.20);

    let nextAuto = 650;
    let last = 0;

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min((now - last) / 16.67, 2.5) : 1;
      const elapsed = last ? now - last : 16.67;
      last = now;
      const w = window.innerWidth;
      const h = window.innerHeight;

      // Tamamen temizle — asla kirli çamurlu iz bırakma!
      ctx.clearRect(0, 0, w, h);

      nextAuto -= elapsed;
      if (nextAuto <= 0) {
        launchRocket(w * (0.14 + Math.random() * 0.72), h * (0.14 + Math.random() * 0.36));
        nextAuto = 680 + Math.random() * 540;
      }

      // Gökyüzü patlama parıltıları
      for (let i = flashes.length - 1; i >= 0; i -= 1) {
        const fl = flashes[i];
        fl.r += 8.5 * dt;
        fl.alpha *= 0.89;
        if (fl.alpha < 0.02) {
          flashes.splice(i, 1);
          continue;
        }
        const grad = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, fl.r);
        grad.addColorStop(0, fl.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = fl.alpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Yükselen roketler
      for (let i = rockets.length - 1; i >= 0; i -= 1) {
        const rk = rockets[i];
        rk.trail.push({ x: rk.x, y: rk.y });
        if (rk.trail.length > 7) rk.trail.shift();
        rk.x += (rk.targetX - rk.x) * 0.08 * dt;
        rk.y += (rk.targetY - rk.y) * 0.11 * dt - 3.2 * dt;
        if (rk.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(rk.trail[0].x, rk.trail[0].y);
          for (let j = 1; j < rk.trail.length; j += 1) ctx.lineTo(rk.trail[j].x, rk.trail[j].y);
          ctx.strokeStyle = 'rgba(254, 240, 175, 0.9)';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        if (rk.y <= rk.targetY + 8) {
          explodeAt(rk.x, rk.y);
          rockets.splice(i, 1);
        }
      }

      // Pürüzsüz kuyruklu kıvılcımlar
      ctx.lineCap = 'round';
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.962;
        sp.vy = sp.vy * 0.962 + 0.042 * dt;
        sp.trail.push({ x: sp.x, y: sp.y });
        if (sp.trail.length > 6) sp.trail.shift();

        const fade = Math.max(0, 1 - sp.life / sp.maxLife);
        const twinkle = sp.life > sp.maxLife * 0.55 ? (Math.sin(sp.life * 2.1) > 0 ? 1 : 0.35) : 1;
        ctx.globalAlpha = fade * twinkle;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = sp.size * (0.5 + fade * 0.5);
        ctx.beginPath();
        ctx.moveTo(sp.trail[0].x, sp.trail[0].y);
        for (let j = 1; j < sp.trail.length; j += 1) ctx.lineTo(sp.trail[j].x, sp.trail[j].y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Metalik dönen konfetiler
      for (const c of confetti) {
        c.y += c.vy * dt;
        c.x += (c.vx + Math.sin(now * 0.002 + c.phase) * 0.65) * dt;
        c.rot += c.vrot * dt;
        if (c.y > h + 20) {
          c.y = -18;
          c.x = Math.random() * w;
        }
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, Math.max(1.5, c.h * Math.abs(Math.cos(c.rot * 1.6))));
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    raf = requestAnimationFrame(frame);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      burstRef.current = null;
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          onClick={(e) => burstRef.current?.(e.clientX, e.clientY)}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[radial-gradient(ellipse_at_50%_35%,rgba(16,24,46,.72),rgba(5,8,16,.90))] backdrop-blur-[6px]"
        >
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

          {/* Dönen altın-buz kenarlıklı lüks kutlama kartı */}
          <motion.div
            initial={{ opacity: 0, scale: 0.84, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 220, damping: 18 }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full max-w-[420px] overflow-hidden rounded-[30px] p-[2px] shadow-[0_36px_100px_-18px_rgba(0,0,0,.95),0_0_60px_-16px_rgba(251,191,36,.45)]"
          >
            <motion.span
              aria-hidden
              animate={{ rotate: 360 }}
              transition={{ duration: 5, repeat: Infinity, ease: 'linear' }}
              className="pointer-events-none absolute -inset-24"
              style={{
                background:
                  'conic-gradient(from 0deg, transparent 0deg, #fbbf24 55deg, #ffffff 95deg, #38bdf8 135deg, transparent 195deg, #fde68a 265deg, transparent 360deg)',
              }}
            />
            <div className="relative rounded-[28px] bg-[linear-gradient(160deg,rgba(18,22,36,.94),rgba(9,12,22,.97))] px-8 py-7 text-center backdrop-blur-2xl">
              <span className="mx-auto inline-flex items-center gap-2 rounded-full border border-amber-200/30 bg-amber-300/12 px-3.5 py-1 text-[9.5px] font-black uppercase tracking-[0.26em] text-amber-100">
                <Sparkles size={11} className="text-amber-300" />
                ATEMINGO LAUNCHER
                <Sparkles size={11} className="text-sky-300" />
              </span>

              <h2 className="mt-4 bg-gradient-to-b from-white via-amber-100 to-sky-200 bg-clip-text text-[2.45rem] font-black leading-none tracking-tight text-transparent drop-shadow-[0_0_24px_rgba(251,191,36,.4)]">
                {t('ny.happyYear', { year })}
              </h2>
              <p className="mt-3 text-xs leading-relaxed text-zinc-300/90">
                {t('ny.celebrationDesc')}
              </p>

              <div className="mt-6 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    burstRef.current?.(window.innerWidth * (0.18 + Math.random() * 0.64), window.innerHeight * (0.16 + Math.random() * 0.34));
                    burstRef.current?.(window.innerWidth * (0.18 + Math.random() * 0.64), window.innerHeight * (0.16 + Math.random() * 0.34));
                  }}
                  className="btn btn-ghost h-10 flex-1 justify-center text-[11px] font-bold text-amber-100 hover:border-amber-300/40 hover:bg-amber-400/10"
                >
                  <Sparkles size={13} />
                  {t('ny.launchFireworks')}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn btn-primary h-10 flex-1 justify-center text-[11px] font-black uppercase tracking-[0.12em]"
                >
                  <X size={14} />
                  {t('ny.close')}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
