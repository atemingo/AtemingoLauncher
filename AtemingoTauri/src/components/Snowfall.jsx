import { useEffect, useRef } from 'react';
import { getSettings } from '../lib/settings';

/*
  Gerçekçi kar yağışı (canvas).
  - Derinlik: her tanenin 0..1 arası bir derinliği var. Uzaktakiler küçük, soluk ve
    yavaş; yakındakiler büyük, parlak ve hızlı. En öndeki birkaç tane odak dışı
    (bokeh) gibi büyük ve yumuşak çizilir; bulanıklık filtresi kullanılmaz.
  - Hareket: rüzgâr birkaç yavaş sinüsün toplamıyla esintiler halinde değişir; her
    tane kendi frekansında salınır. Bazı yakın taneler altı kollu kristaldir ve döner.
  - Performans: tüm şekiller açılışta bir kez küçük tuvallere çizilir, her karede
    yalnızca drawImage yapılır. Çözünürlük düşük tutulur, düşük sistemlerde 30 FPS
    ve daha az tane kullanılır; kare süresi uzarsa tane sayısı kendiliğinden azalır.
    Pencere gizliyken döngü tamamen durur. Performans modunda / azaltılmış harekette
    canvas hiç kurulmaz, yerine sabit CSS karı gösterilir.
*/

const lowTier = () => {
  try {
    if (document.documentElement.dataset.tier === 'low') return true;
    const cores = navigator.hardwareConcurrency || 4;
    const memory = navigator.deviceMemory || 8;
    return cores <= 4 || memory <= 4;
  } catch {
    return false;
  }
};

const reducedMotion = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

// Yumuşak kenarlı yuvarlak tane. `soft` büyüdükçe kenar daha bulanık görünür.
function dotSprite(soft) {
  const size = 32;
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(Math.max(0.05, 0.5 - soft * 0.42), 'rgba(250,253,255,0.95)');
  grad.addColorStop(Math.min(0.95, 0.72 - soft * 0.12), `rgba(235,246,255,${0.55 - soft * 0.25})`);
  grad.addColorStop(1, 'rgba(225,240,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

// Altı kollu kar kristali.
function crystalSprite() {
  const size = 48;
  const c = makeCanvas(size);
  const g = c.getContext('2d');
  const r = size / 2;
  g.translate(r, r);
  g.strokeStyle = 'rgba(245,251,255,0.95)';
  g.lineCap = 'round';
  g.shadowColor = 'rgba(200,232,255,0.8)';
  g.shadowBlur = 3;
  for (let i = 0; i < 6; i += 1) {
    g.save();
    g.rotate((Math.PI / 3) * i);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -r + 4);
    g.stroke();
    g.lineWidth = 1.5;
    for (const [at, len] of [[0.42, 0.22], [0.68, 0.16]]) {
      const y = -(r - 4) * at;
      const l = (r - 4) * len;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(-l, y - l);
      g.moveTo(0, y);
      g.lineTo(l, y - l);
      g.stroke();
    }
    g.restore();
  }
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  g.arc(0, 0, 2.4, 0, Math.PI * 2);
  g.fill();
  return c;
}

let spriteCache = null;
const sprites = () => {
  if (!spriteCache) {
    spriteCache = {
      sharp: dotSprite(0),
      soft: dotSprite(0.6),
      bokeh: dotSprite(1),
      crystal: crystalSprite(),
    };
  }
  return spriteCache;
};

function spawn(w, h, anywhere) {
  // Derinlik dağılımı: çoğu tane uzakta, az sayıda tane yakında (gerçek kar gibi).
  const z = Math.random() ** 1.7;
  const bokeh = z > 0.94;
  const crystal = !bokeh && z > 0.62 && Math.random() < 0.2;
  const size = bokeh ? 12 + Math.random() * 10 : crystal ? 7 + z * 7 : 1.4 + z * z * 5.2;
  return {
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : -size - Math.random() * 40,
    z,
    size,
    bokeh,
    crystal,
    speed: bokeh ? 95 + Math.random() * 40 : 16 + z * 58 + Math.random() * 10,
    alpha: bokeh ? 0.22 + Math.random() * 0.14 : 0.3 + z * 0.62,
    swayAmp: 6 + z * 22 + Math.random() * 8,
    swayFreq: 0.35 + Math.random() * 0.75,
    phase: Math.random() * Math.PI * 2,
    rot: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 1.4,
    drift: 0,
  };
}

export default function Snowfall({ className = '', density = 1 }) {
  const canvasRef = useRef(null);
  const lite = getSettings().perfMode === true || reducedMotion();

  useEffect(() => {
    if (lite) return undefined;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !ctx) return undefined;

    const low = lowTier();
    const art = sprites();
    const frameGap = 1000 / (low ? 30 : 60);
    let dpr = 1;
    let w = 0;
    let h = 0;
    let flakes = [];
    let raf = 0;
    let last = 0;
    let lastDraw = 0;
    let clock = 0;
    let costSum = 0;
    let costFrames = 0;
    let budgetScale = 1;

    const targetCount = () => {
      const perArea = low ? 15000 : 8500;
      const cap = low ? 80 : 190;
      return Math.max(24, Math.min(cap, Math.round(((w * h) / perArea) * density * budgetScale)));
    };

    const fill = (anywhere) => {
      const want = targetCount();
      if (flakes.length > want) flakes.length = want;
      while (flakes.length < want) flakes.push(spawn(w, h, anywhere));
      // Uzaktan yakına çiz: yakın taneler öne gelsin.
      flakes.sort((a, b) => a.z - b.z);
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      // Kar için yüksek çözünürlük gerekmez; düşük sistemlerde 1x.
      dpr = low ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      fill(true);
    };

    const wind = (t) => 14 * Math.sin(t * 0.11) + 9 * Math.sin(t * 0.047 + 1.7) + 6 * Math.sin(t * 0.31 + 0.4) ** 3;

    const draw = (now) => {
      raf = requestAnimationFrame(draw);
      if (now - lastDraw < frameGap - 1) return;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      lastDraw = now;
      clock += dt;
      const started = performance.now();
      const gust = wind(clock);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < flakes.length; i += 1) {
        const f = flakes[i];
        f.y += f.speed * dt;
        f.drift += gust * (0.35 + f.z * 0.9) * dt;
        const sway = Math.sin(clock * f.swayFreq + f.phase) * f.swayAmp;
        let x = f.x + f.drift + sway;
        if (f.y - f.size > h) {
          Object.assign(f, spawn(w, h, false));
          continue;
        }
        // Yatayda sarmal: rüzgâr taneleri kenardan taşırsa öbür taraftan girer.
        const span = w + f.size * 2;
        x = ((((x + f.size) % span) + span) % span) - f.size;
        const s = f.size;
        ctx.globalAlpha = f.alpha;
        if (f.crystal) {
          f.rot += f.spin * dt;
          const c = Math.cos(f.rot) * dpr;
          const sn = Math.sin(f.rot) * dpr;
          ctx.setTransform(c, sn, -sn, c, x * dpr, f.y * dpr);
          ctx.drawImage(art.crystal, -s / 2, -s / 2, s, s);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        } else {
          const img = f.bokeh ? art.bokeh : f.z > 0.55 ? art.soft : art.sharp;
          const px = s * dpr;
          ctx.drawImage(img, x * dpr - px / 2, f.y * dpr - px / 2, px, px);
        }
      }
      ctx.globalAlpha = 1;

      // Uyarlanır kalite: çizim sürekli pahalıysa tane sayısını azalt.
      costSum += performance.now() - started;
      costFrames += 1;
      if (costFrames >= 90) {
        const avg = costSum / costFrames;
        if (avg > (low ? 5 : 4) && budgetScale > 0.35) {
          budgetScale *= 0.75;
          fill(false);
        }
        costSum = 0;
        costFrames = 0;
      }
    };

    const paused = () => document.hidden || document.documentElement.dataset.game === '1';
    const start = () => {
      if (raf || paused()) return;
      last = 0;
      lastDraw = 0;
      raf = requestAnimationFrame(draw);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onVisibility = () => (paused() ? stop() : start());

    resize();
    let ro;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(() => resize());
      ro.observe(canvas);
    } else {
      window.addEventListener('resize', resize);
    }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('atemingo:game-running', onVisibility);
    start();

    return () => {
      stop();
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('atemingo:game-running', onVisibility);
      flakes = [];
    };
  }, [lite, density]);

  if (lite) return <div aria-hidden className={`winter-snow ${className}`} />;
  return <canvas ref={canvasRef} aria-hidden className={`pointer-events-none ${className}`} />;
}
