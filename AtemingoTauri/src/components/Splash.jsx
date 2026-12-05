import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { getSettings } from '../lib/settings';
import { appVersion } from '../lib/tauri';
import { t } from '../lib/i18n';
import Snowfall from './Snowfall';

// Kasım–Aralık'ta gelecek yıl, diğer aylarda içinde bulunulan yıl.
const seasonYear = () => {
  const now = new Date();
  return now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
};

const STARS = [
  { x: 9, y: 14, r: 1.5, d: 0.2 },
  { x: 18, y: 26, r: 1.2, d: 1.1 },
  { x: 25, y: 12, r: 1.8, d: 0.5 },
  { x: 33, y: 31, r: 1.1, d: 1.6 },
  { x: 42, y: 16, r: 1.3, d: 0.8 },
  { x: 58, y: 11, r: 1.5, d: 0.4 },
  { x: 67, y: 24, r: 1.2, d: 1.3 },
  { x: 76, y: 15, r: 1.7, d: 0.7 },
  { x: 84, y: 29, r: 1.3, d: 1.5 },
  { x: 91, y: 18, r: 1.5, d: 0.9 },
  { x: 14, y: 44, r: 1.1, d: 1.2 },
  { x: 87, y: 46, r: 1.2, d: 0.6 },
  { x: 29, y: 52, r: 1.0, d: 1.8 },
  { x: 72, y: 49, r: 1.1, d: 1.0 },
];

const TREES = [
  { x: 38, y: 130, s: 1.15, back: false },
  { x: 112, y: 108, s: 0.72, back: true },
  { x: 196, y: 120, s: 0.96, back: false },
  { x: 342, y: 102, s: 0.62, back: true },
  { x: 468, y: 116, s: 0.86, back: false },
  { x: 572, y: 104, s: 0.68, back: true },
  { x: 668, y: 112, s: 1.02, back: false },
  { x: 758, y: 118, s: 0.78, back: true },
  { x: 856, y: 126, s: 1.08, back: false },
];

function PineTree({ x, y, s = 1, back = false }) {
  const dark = back ? '#16232e' : '#0f1923';
  const snow = back ? '#bfd8e8' : '#e6f3fb';
  return (
    <g transform={`translate(${x}, ${y}) scale(${s})`}>
      <rect x="-2.2" y="14" width="4.4" height="10" rx="1" fill="#1b1b22" />
      <polygon points="0,-24 -13,-4 13,-4" fill={dark} />
      <polygon points="0,-24 -8,-11 8,-11" fill={snow} opacity="0.92" />
      <polygon points="0,-13 -16,6 16,6" fill={dark} />
      <polygon points="0,-13 -10,-1 10,-1" fill={snow} opacity="0.88" />
      <polygon points="0,-2 -19,16 19,16" fill={dark} />
      <polygon points="0,-2 -11,8 11,8" fill={snow} opacity="0.82" />
    </g>
  );
}

function CornerFrost({ flip = false }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 180 120"
      className={`pointer-events-none absolute top-0 h-28 w-44 opacity-25 ${flip ? 'right-0 -scale-x-100' : 'left-0'}`}
    >
      <g stroke="#bae6fd" strokeWidth="1" fill="none" strokeLinecap="round">
        <path d="M 0,0 L 66,42 M 26,17 L 36,4 M 44,28 L 62,22 M 44,28 L 40,46" />
        <path d="M 0,18 L 38,56 M 18,36 L 8,52 M 18,36 L 34,34" />
        <path d="M 32,0 L 82,20 M 58,10 L 72,2 M 58,10 L 64,24" />
      </g>
    </svg>
  );
}

function MoonSnowflakeEmblem({ winterTheme }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.86 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
      className="relative grid h-40 w-40 place-items-center"
    >
      {/* Yumuşak ay ışığı halesi */}
      <motion.div
        aria-hidden
        animate={{ opacity: [0.45, 0.78, 0.45], scale: [0.95, 1.06, 0.95] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute h-32 w-32 rounded-full blur-2xl"
        style={{
          background: winterTheme
            ? 'radial-gradient(circle, rgba(254,240,199,.38) 0%, rgba(125,211,252,.22) 52%, transparent 74%)'
            : 'radial-gradient(circle, color-mix(in srgb, var(--accent-a) 38%, transparent) 0%, transparent 72%)',
        }}
      />

      {/* Yavaş dönen geometrik kar kristali */}
      <motion.svg
        viewBox="0 0 180 180"
        animate={{ rotate: 360 }}
        transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
        className="pointer-events-none absolute h-40 w-40"
      >
        <g stroke={winterTheme ? 'rgba(186,230,253,0.48)' : 'rgba(255,255,255,0.28)'} strokeWidth="1.25" fill="none" strokeLinecap="round">
          <circle cx="90" cy="90" r="54" strokeOpacity="0.45" />
          <circle cx="90" cy="90" r="42" strokeDasharray="3 5" strokeOpacity="0.55" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 90 90)`}>
              <line x1="90" y1="14" x2="90" y2="48" />
              <polyline points="82,24 90,32 98,24" />
              <polyline points="84,36 90,42 96,36" />
              <circle cx="90" cy="12" r="1.8" fill={winterTheme ? '#e0f2fe' : '#ffffff'} stroke="none" />
            </g>
          ))}
        </g>
      </motion.svg>

      {/* Merkez hilal ay */}
      <motion.svg
        viewBox="0 0 100 100"
        animate={{ y: [0, -2.5, 0] }}
        transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
        className="relative h-20 w-20 drop-shadow-[0_0_20px_rgba(254,240,199,.55)]"
      >
        <defs>
          <linearGradient id="atgMoonGrad" x1="18%" y1="10%" x2="88%" y2="90%">
            <stop offset="0%" stopColor="#fffbeb" />
            <stop offset="55%" stopColor="#fde68a" />
            <stop offset="100%" stopColor="#f5c97b" />
          </linearGradient>
          <mask id="atgCrescentMask">
            <rect width="100" height="100" fill="black" />
            <circle cx="50" cy="50" r="31" fill="white" />
            <circle cx="64" cy="43" r="24" fill="black" />
          </mask>
        </defs>
        <circle cx="50" cy="50" r="31" fill="rgba(148,184,210,0.22)" stroke="rgba(224,242,254,0.28)" strokeWidth="1" />
        <g mask="url(#atgCrescentMask)">
          <circle cx="50" cy="50" r="31" fill="url(#atgMoonGrad)" />
          <circle cx="37" cy="40" r="4.2" fill="rgba(217,160,82,0.22)" />
          <circle cx="44" cy="60" r="3" fill="rgba(217,160,82,0.18)" />
          <circle cx="31" cy="54" r="2.2" fill="rgba(217,160,82,0.2)" />
        </g>
      </motion.svg>
    </motion.div>
  );
}

export default function Splash({ onDone }) {
  const [winterTheme] = useState(() => getSettings().newYearTheme !== false);
  const [version, setVersion] = useState('');
  const [pct, setPct] = useState(0);

  useEffect(() => {
    appVersion().then((v) => { if (v) setVersion(v); }).catch(() => {});
  }, []);

  useEffect(() => {
    const start = performance.now();
    const duration = 2400;
    let raf = 0;
    const step = (now) => {
      const p = Math.min(1, (now - start) / duration);
      // Yumuşak easeOutCubic ilerleme
      const eased = 1 - Math.pow(1 - p, 3);
      setPct(Math.round(eased * 100));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);

    if (getSettings().greetingSound) {
      const tryPlay = (files) => {
        if (!files.length) return;
        const a = new Audio(files[0]);
        a.volume = 0.8;
        a.play().catch(() => tryPlay(files.slice(1)));
      };
      tryPlay(['/hosgeldin.mp3', '/hosgeldin.mp4']);
    }

    const timer = setTimeout(onDone, 2550);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [onDone]);

  const year = useMemo(() => seasonYear(), []);

  return (
    <div
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden select-none ${winterTheme ? 'winter-splash' : ''}`}
      style={{
        background: winterTheme
          ? 'radial-gradient(ellipse at 50% 28%, #22323f 0%, #16212a 48%, #0c131a 100%)'
          : 'radial-gradient(ellipse at 50% 30%, color-mix(in srgb, var(--accent-a) 18%, #121722) 0%, #0b0f17 65%, #070a10 100%)',
      }}
    >
      {/* Yumuşak kuzey ışığı parıltısı */}
      <motion.div
        aria-hidden
        animate={{ opacity: [0.16, 0.3, 0.16], x: [-18, 18, -18] }}
        transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[560px] -translate-x-1/2 rounded-full blur-3xl"
        style={{
          background: winterTheme
            ? 'linear-gradient(90deg, rgba(56,189,248,.22), rgba(254,240,199,.18), rgba(125,211,252,.22))'
            : 'linear-gradient(90deg, color-mix(in srgb, var(--accent-a) 26%, transparent), color-mix(in srgb, var(--accent-b) 20%, transparent))',
        }}
      />

      {/* Parıldayan gece yıldızları */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {STARS.map((st, idx) => (
          <motion.span
            key={idx}
            animate={{ opacity: [0.22, 0.9, 0.22], scale: [0.85, 1.2, 0.85] }}
            transition={{ duration: 2.6 + (idx % 3) * 0.6, delay: st.d, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute rounded-full bg-sky-100"
            style={{
              left: `${st.x}%`,
              top: `${st.y}%`,
              width: st.r * 2,
              height: st.r * 2,
              boxShadow: '0 0 8px rgba(224,242,254,0.8)',
            }}
          />
        ))}
      </div>

      {/* Köşe buz kristalleri ve sakin kar yağışı */}
      {winterTheme && (
        <>
          <CornerFrost />
          <CornerFrost flip />
          <Snowfall className="pointer-events-none absolute inset-0 h-full w-full" density={0.75} />
        </>
      )}

      {/* Merkez içerik */}
      <div className="relative z-10 -mt-12 flex flex-col items-center px-6 text-center">
        <MoonSnowflakeEmblem winterTheme={winterTheme} />

        {/* Kar şapkalı ATEMINGO başlığı */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
          className="relative mt-2 flex flex-col items-center"
        >
          {winterTheme && (
            <svg
              aria-hidden
              viewBox="0 0 320 14"
              className="pointer-events-none -mb-1.5 h-3.5 w-[270px] sm:w-[320px]"
            >
              <path
                d="M 8,11 C 28,2 64,2 96,6 C 128,10 156,1 196,4 C 234,7 272,2 312,11 C 276,12 224,10 160,11 C 96,12 44,12 8,11 Z"
                fill="rgba(240,249,255,0.92)"
              />
            </svg>
          )}
          <div className="relative overflow-hidden px-2">
            <h1
              className="bg-clip-text text-[2.7rem] font-black leading-none tracking-[0.14em] text-transparent drop-shadow-[0_4px_24px_rgba(125,211,252,.22)] sm:text-[3.35rem]"
              style={{
                backgroundImage: winterTheme
                  ? 'linear-gradient(180deg, #ffffff 20%, #dbeafe 72%, #bae6fd 100%)'
                  : 'linear-gradient(180deg, #ffffff 20%, color-mix(in srgb, var(--accent-b) 65%, white) 100%)',
              }}
            >
              ATEMINGO
            </h1>
            <motion.span
              aria-hidden
              initial={{ x: '-130%' }}
              animate={{ x: '240%' }}
              transition={{ duration: 1.4, delay: 0.55, ease: 'easeInOut' }}
              className="pointer-events-none absolute inset-y-0 w-24 -skew-x-24 bg-gradient-to-r from-transparent via-white/35 to-transparent"
            />
          </div>
          <p className="mt-1.5 text-[13px] font-black tracking-[0.58em] text-sky-100/90 pl-[0.58em]">
            LAUNCHER
          </p>
        </motion.div>

        {/* Slogan */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.28 }}
          className="mt-4 flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.34em] text-slate-300/70"
        >
          <span className="h-px w-8 bg-gradient-to-r from-transparent to-sky-200/35" />
          <span>{t('splash.tagline')}</span>
          <span className="h-px w-8 bg-gradient-to-l from-transparent to-sky-200/35" />
        </motion.div>

        {/* Yeni Yıl Sezonu rozeti */}
        {winterTheme && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.36 }}
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-sky-200/20 bg-[#0d1824]/70 px-4 py-1.5 text-[10px] font-black uppercase tracking-[0.24em] text-sky-100 shadow-[0_8px_24px_-10px_rgba(0,0,0,.7)] backdrop-blur-md"
          >
            <span className="text-sky-300">❄</span>
            <span>{t('ny.season')}</span>
            <span className="text-amber-300">{year}</span>
            <span className="text-sky-300">❄</span>
          </motion.div>
        )}

        {/* Temiz ilerleme çubuğu + Hazırlanıyor */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.42 }}
          className="mt-6 flex w-[230px] flex-col items-center gap-2.5"
        >
          <div className="h-[3.5px] w-full overflow-hidden rounded-full bg-white/12">
            <div
              className="h-full rounded-full transition-[width] duration-100 ease-out"
              style={{
                width: `${pct}%`,
                background: winterTheme
                  ? 'linear-gradient(90deg, #38bdf8 0%, #bae6fd 65%, #fde68a 100%)'
                  : 'linear-gradient(90deg, var(--accent-a), var(--accent-b))',
                boxShadow: winterTheme
                  ? '0 0 12px rgba(125,211,252,0.75)'
                  : '0 0 12px var(--accent-glow)',
              }}
            />
          </div>
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.26em] text-slate-300/75">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300" />
            <span>{t('splash.hint')}</span>
          </p>
        </motion.div>
      </div>

      {/* Alt karlı tepeler ve çam ağaçları manzarası */}
      {winterTheme && (
        <svg
          aria-hidden
          viewBox="0 0 900 170"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[27%] min-h-[125px] w-full"
        >
          <defs>
            <linearGradient id="atgHillBack" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6c8499" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#2c3e4f" stopOpacity="0.72" />
            </linearGradient>
            <linearGradient id="atgHillFront" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#dcebf5" stopOpacity="0.96" />
              <stop offset="45%" stopColor="#b7cde0" stopOpacity="0.94" />
              <stop offset="100%" stopColor="#8fa8be" stopOpacity="0.95" />
            </linearGradient>
          </defs>

          {/* Arka tepe */}
          <path
            d="M 0,112 Q 165,78 330,104 T 660,96 T 900,110 L 900,170 L 0,170 Z"
            fill="url(#atgHillBack)"
          />

          {/* Arka ağaçlar */}
          {TREES.filter((tr) => tr.back).map((tr, i) => (
            <PineTree key={`b-${i}`} {...tr} />
          ))}

          {/* Ön karlı tepe */}
          <path
            d="M 0,126 Q 190,104 395,128 T 790,118 T 900,126 L 900,170 L 0,170 Z"
            fill="url(#atgHillFront)"
          />
          <path
            d="M 0,126 Q 190,104 395,128 T 790,118 T 900,126"
            fill="none"
            stroke="rgba(255,255,255,0.75)"
            strokeWidth="1.5"
          />

          {/* Ön ağaçlar */}
          {TREES.filter((tr) => !tr.back).map((tr, i) => (
            <PineTree key={`f-${i}`} {...tr} />
          ))}
        </svg>
      )}

      {/* Alt sürüm bilgisi */}
      {version && (
        <p className="pointer-events-none absolute bottom-3.5 z-10 text-[10px] font-black tracking-[0.26em] text-slate-700/80">
          • V{version} •
        </p>
      )}
    </div>
  );
}
