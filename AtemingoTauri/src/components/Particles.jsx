import { useEffect, useRef } from 'react';

// Arka planda ay temalı parçacıklar: süzülen küçük hilaller ve parlayan yıldızlar.
const COLORS = ['147,197,253', '59,130,246', '147,197,253', '255,255,255'];

export default function Particles() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    let raf;
    const dpr = window.devicePixelRatio || 1;
    const size = () => {
      canvas.width = innerWidth * dpr;
      canvas.height = innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();

    const parts = Array.from({ length: 70 }, () => ({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight,
      r: Math.random() * 2.2 + 1,
      vy: -(Math.random() * 0.12 + 0.02),
      vx: Math.random() * 0.1 - 0.05,
      tw: Math.random() * Math.PI * 2,
      twSpeed: Math.random() * 0.03 + 0.01,
      c: COLORS[Math.floor(Math.random() * COLORS.length)],
      crescent: Math.random() < 0.22,
    }));

    // Dört köşeli yıldız (sparkle)
    const sparkle = (x, y, r, alpha, c) => {
      ctx.beginPath();
      ctx.fillStyle = `rgba(${c},${alpha})`;
      ctx.moveTo(x, y - r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y);
      ctx.quadraticCurveTo(x, y, x, y - r);
      ctx.fill();
    };

    // Hilal: iki dairenin farkı
    const crescent = (x, y, r, alpha, c) => {
      ctx.beginPath();
      ctx.fillStyle = `rgba(${c},${alpha})`;
      ctx.arc(x, y, r * 1.6, 0, Math.PI * 2);
      ctx.arc(x + r * 0.7, y - r * 0.35, r * 1.35, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
    };

    const frame = () => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of parts) {
        p.y += p.vy;
        p.x += p.vx + Math.sin(p.tw) * 0.05;
        p.tw += p.twSpeed;
        if (p.y < -12) {
          p.y = innerHeight + 12;
          p.x = Math.random() * innerWidth;
        }
        const alpha = 0.45 + Math.sin(p.tw) * 0.35;
        if (p.crescent) crescent(p.x, p.y, p.r * 1.4, alpha, p.c);
        else if (p.r > 2.4) sparkle(p.x, p.y, p.r * 2.2, alpha, p.c);
        else {
          ctx.beginPath();
          ctx.fillStyle = `rgba(${p.c},${alpha})`;
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(frame);
    };
    frame();
    addEventListener('resize', size);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', size);
    };
  }, []);

  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-0 h-full w-full" />;
}
