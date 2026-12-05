import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Flame,
  Gift,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  PartyPopper,
  Play,
  Plus,
  Server,
  Shirt,
  Sparkles,
  UserRound,
  Zap,
} from 'lucide-react';
import CharacterViewer from '../components/CharacterViewer';
import Snowfall from '../components/Snowfall';
import ProfileAvatar from '../components/ProfileAvatar';
import { api } from '../lib/api';
import { lang, t } from '../lib/i18n';
import { DISCORD_INVITE, DOWNLOAD_URL } from '../lib/links';
import { STREAK_DAYS, claimDaily, readDaily } from '../lib/dailyReward';
import { playtimeIdentity } from '../lib/playtime';
import { getSettings } from '../lib/settings';
import { playNotify } from '../lib/uiSound';
import { useWallpaper } from '../lib/wallpaper';

const WORLD_BG = '/backgrounds/atemingo-world-4k.jpg';
const MOTION_BG = '/videos/atemingo-background.mp4';
const BG_KEY = 'atemingo.home.bgmotion';

const locale = () => (document.documentElement.lang === 'en' ? 'en-US' : 'tr-TR');
const num = (value) => Math.floor(value || 0).toLocaleString(locale());

const timeAgo = (ts) => {
  if (!ts) return t('prof.notPlayed');
  const m = Math.floor((Date.now() / 1000 - ts) / 60);
  if (m < 1) return t('prof.justNow');
  if (m < 60) return t('prof.minAgo', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('prof.hourAgo', { n: h });
  return t('prof.dayAgo', { n: Math.floor(h / 24) });
};

// Yeni yıl geri sayımı: Kasım–Aralık'ta kalan süre, 1–7 Ocak'ta kutlama; diğer aylarda gizli.
function newYearInfo(now) {
  const month = now.getMonth();
  if (month === 0 && now.getDate() <= 7) return { kind: 'happy', year: now.getFullYear() };
  if (month !== 10 && month !== 11) return null;
  const year = now.getFullYear() + 1;
  const left = Math.max(0, new Date(year, 0, 1).getTime() - now.getTime());
  const days = Math.floor(left / 86400000);
  const hours = Math.floor((left % 86400000) / 3600000);
  const minutes = Math.floor((left % 3600000) / 60000);
  return {
    kind: 'countdown',
    year,
    text: days > 0 ? t('ny.days', { d: days, h: hours }) : t('ny.hours', { h: hours, m: minutes }),
  };
}

function NewYearChip({ now }) {
  const info = newYearInfo(now);
  if (!info) return null;
  return (
    <div className="ny-chip pointer-events-none flex items-center gap-2 rounded-full py-1.5 pl-2 pr-3.5">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[linear-gradient(160deg,#ff7a85,#c93a4b)] text-white shadow-[0_0_12px_rgba(255,93,108,.35)]">
        {info.kind === 'happy' ? <PartyPopper size={12} /> : <Gift size={12} />}
      </span>
      {info.kind === 'happy' ? (
        <span className="text-[11px] font-black tracking-[.04em] text-white">
          {t('ny.happy')} <span className="ny-year">{info.year}</span>
        </span>
      ) : (
        <span className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-[8.5px] font-black uppercase tracking-[.22em] text-sky-100/70">{t('ny.countdown')}</span>
          <span className="text-[12px] font-black tabular-nums text-white">{info.text}</span>
          <span className="ny-year text-[12px] font-black">{info.year}</span>
        </span>
      )}
    </div>
  );
}

// Kutuların kış süsleri: üstte kar, altta buz sarkıtları, üzerine gelince buz parıltısı.
// Yalnızca yeni yıl temasında CSS ile görünür; tema kapalıyken hiç yer kaplamaz.
function PanelFrost() {
  return (
    <>
      <span aria-hidden className="wp-glint" />
      <span aria-hidden className="wp-cap" />
      <span aria-hidden className="wp-icicles" />
    </>
  );
}

function Panel({ className = '', children }) {
  return (
    <div
          className={`winter-panel relative rounded-[20px] border border-white/[.11] bg-[linear-gradient(165deg,rgba(56,54,51,.62),rgba(25,25,25,.78))] shadow-[0_18px_44px_-30px_rgba(0,0,0,.85),inset_0_1px_0_rgba(255,255,255,.10),inset_0_-1px_0_rgba(0,0,0,.22)] backdrop-blur-2xl backdrop-saturate-150 ${className}`}
    >
      <PanelFrost />
      {children}
    </div>
  );
}

function Head({ label, action, onClick }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <p className="flex min-w-0 items-center gap-1.5 text-[9px] font-black uppercase tracking-[.24em] text-zinc-400">
        <span className="h-1 w-1 shrink-0 rounded-full bg-[var(--accent-b)] shadow-[0_0_8px_var(--accent-glow)]" />
        <span className="truncate">{label}</span>
      </p>
      {action && (
        <button
          type="button"
          onClick={onClick}
          className="shrink-0 rounded-full border border-white/10 bg-white/[.04] px-2.5 py-1 text-[8.5px] font-bold text-zinc-300 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white"
        >
          {action}
        </button>
      )}
    </div>
  );
}

function DiscordMark({ size = 13 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
      <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.099.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.331c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

function SkinHead({ username, skinUrl }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !username) return undefined;
    let active = true;
    const image = new Image();
    const fallbackUrl = `https://minotar.net/skin/${encodeURIComponent(username)}`;

    const drawSkin = (src, isFallback = false) => {
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        if (!active || !image.naturalWidth) return;
        const scale = image.naturalWidth / 64;
        const context = canvas.getContext('2d');
        if (!context || scale < 1) return;
        canvas.width = 64;
        canvas.height = 64;
        context.imageSmoothingEnabled = false;
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 8 * scale, 8 * scale, 8 * scale, 8 * scale, 0, 0, 64, 64);
        context.drawImage(image, 40 * scale, 8 * scale, 8 * scale, 8 * scale, 0, 0, 64, 64);
      };
      image.onerror = () => {
        if (active && !isFallback) drawSkin(fallbackUrl, true);
      };
      image.src = src;
    };

    drawSkin(skinUrl || fallbackUrl, !skinUrl);
    return () => {
      active = false;
      image.onload = null;
      image.onerror = null;
    };
  }, [skinUrl, username]);

  return <canvas ref={canvasRef} className="h-full w-full" style={{ imageRendering: 'pixelated' }} aria-hidden />;
}

export default function Dashboard({
  profiles, stats, selected, onPlay, loading, running, launchError, onNavigate, account, onAccountClick, playtime,
  winterTheme = false, appVersion = '', update = null, updating = false, onInstallUpdate,
}) {
  const identity = playtimeIdentity(account) || 'local';
  const [daily, setDaily] = useState(() => readDaily(identity));
  useEffect(() => setDaily(readDaily(identity)), [identity]);
  useEffect(() => {
    const refresh = () => setDaily(readDaily(identity));
    window.addEventListener('atemingo:daily-cape', refresh);
    return () => window.removeEventListener('atemingo:daily-cape', refresh);
  }, [identity]);
  // Seçili arka plan (hazır sahne veya kendi fotoğrafı) varsa dünya görseli yerine o çizilir.
  const wallpaper = useWallpaper(identity);
  const heroSrc = wallpaper.url || WORLD_BG;

  const [cosmetics, setCosmetics] = useState({ skin: null, cape: null });
  useEffect(() => {
    let active = true;
    const urls = [];
    setCosmetics({ skin: null, cape: null });
    const toUrl = (bytes) => {
      if (!bytes?.length) return null;
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
      urls.push(url);
      return url;
    };
    if (account?.name) {
      const safe = (fn) => {
        try {
          return Promise.resolve(fn()).catch(() => null);
        } catch {
          return Promise.resolve(null);
        }
      };
      Promise.all([safe(api.getSkinBase), safe(api.getSkin), safe(api.getCape)]).then(([skinBase, skin, cape]) => {
        if (active) setCosmetics({ skin: toUrl(skinBase?.length ? skinBase : skin), cape: toUrl(cape) });
      });
    }
    return () => {
      active = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [account?.name]);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  const h = now.getHours();
  const greeting = h < 6 ? t('home.night') : h < 12 ? t('home.morning') : h < 18 ? t('home.afternoon') : t('home.evening');
  const displayName = account?.name || t('acc.signin');
  const loader = selected ? (selected.loader === 'fabric' ? 'Fabric' : 'Vanilla') : null;
  const hours = (playtime?.seconds ?? 0) / 3600;
  const hourText = hours >= 10 ? String(Math.round(hours)) : hours.toFixed(1);
  const recent = [...(profiles ?? [])].sort((a, b) => (b.last_played ?? 0) - (a.last_played ?? 0)).slice(0, 4);

  const [motionBg, setMotionBg] = useState(() => {
    try {
      return localStorage.getItem(BG_KEY) === '1';
    } catch {
      return false;
    }
  });
  // Video gerçekten oynayabilene kadar sabit görsel görünür kalır.
  const [videoOk, setVideoOk] = useState(false);
  useEffect(() => setVideoOk(false), [motionBg]);
  const saveBgMotion = (on) => {
    try {
      localStorage.setItem(BG_KEY, on ? '1' : '0');
    } catch {}
  };
  const toggleBg = () => {
    setMotionBg((on) => {
      saveBgMotion(!on);
      return !on;
    });
  };

  const reduceMotion = useReducedMotion();
  // Performans modunda arka plan videosu hiç yüklenmez; sabit görsel kalır.
  const liteMode = getSettings().perfMode === true;
  const motionPlaying = !wallpaper.url && motionBg && videoOk && !reduceMotion && !liteMode;

  const claim = () => {
    const result = claimDaily(identity);
    if (result.claimed) {
      setDaily(result.state);
      playNotify();
    }
  };
  const playLabel = running ? t('play.inGame') : loading ? t('play.starting') : t('play.play');

  return (
    <section className={`${winterTheme ? 'winter-dashboard' : ''} relative flex min-h-full flex-col overflow-hidden min-[1100px]:h-full`}>
      {/* 4K voxel dünya arka planı; seçili kozmetik sahne ya da kendi fotoğrafı varsa o. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <img
          src={heroSrc}
          alt=""
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${motionPlaying ? 'opacity-0' : 'opacity-100'}`}
          style={{
            filter: wallpaper.url
              ? 'brightness(.92) contrast(1.03) saturate(1.02)'
              : winterTheme
                ? 'saturate(1.16) brightness(.96) contrast(1.04)'
                : 'grayscale(.62) brightness(1.04) contrast(1.03)',
          }}
          draggable={false}
        />
        {!wallpaper.url && motionBg && !reduceMotion && !liteMode && (
          <video
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${videoOk ? 'opacity-100' : 'opacity-0'}`}
            style={{ filter: winterTheme ? 'saturate(1.16) brightness(.96) contrast(1.04)' : 'grayscale(.62) brightness(1.04) contrast(1.03)' }}
            src={MOTION_BG}
            autoPlay
            muted
            playsInline
            loop
            preload="auto"
            onCanPlay={() => setVideoOk(true)}
            onError={() => {
              // Klip açılamazsa sabit görselde kal ve tercihi kapat.
              setVideoOk(false);
              setMotionBg(false);
              saveBgMotion(false);
            }}
          />
        )}
        {/* Görselin rengini hafifçe sıcak tonuna çeker; özel arka planda renk korunur. */}
        {!wallpaper.url && <div className="winter-warm-tint absolute inset-0 bg-[#8a7f74] opacity-[.14] mix-blend-color" />}
        <div className="winter-shade-top absolute inset-0 bg-[linear-gradient(180deg,rgba(20,19,18,.5)_0%,rgba(20,19,18,.16)_26%,rgba(20,19,18,.12)_58%,rgba(16,16,15,.58)_100%)]" />
        <div className="winter-shade-side absolute inset-0 bg-[linear-gradient(90deg,rgba(10,10,10,.72)_0%,rgba(10,10,10,.34)_16%,transparent_34%,transparent_66%,rgba(10,10,10,.34)_84%,rgba(10,10,10,.74)_100%)]" />
        <div className="winter-shade-vignette absolute inset-0 bg-[radial-gradient(95%_75%_at_50%_42%,transparent_42%,rgba(16,16,15,.36)_100%)]" />
        {winterTheme && <div className="winter-aurora absolute inset-x-0 top-0 h-[60%]" />}
        {winterTheme && <div className="winter-ground absolute inset-x-0 bottom-0" />}
      </div>
      {/* Kar arayüzün önünde yağar: cam panellerin bulanıklığı her karede yeniden hesaplanmaz. */}
      {winterTheme && <Snowfall className="absolute inset-0 z-[4] h-full w-full" />}
      {winterTheme && <div aria-hidden className="winter-frost-edge pointer-events-none absolute inset-0 z-[4]" />}

      <div className="relative z-[1] flex min-h-full flex-1 flex-col px-4 pb-[104px] pt-4 [@media(max-height:840px)]:pt-3 lg:px-6">
        <div className="grid min-h-0 flex-1 gap-3.5 [@media(max-height:840px)]:gap-2.5 min-[1100px]:grid-cols-[250px_minmax(0,1fr)_300px] xl:grid-cols-[268px_minmax(0,1fr)_326px]">
          {/* Sol sütun */}
          <div className="fx-rise order-2 flex flex-col justify-center gap-3.5 [@media(max-height:840px)]:gap-2.5 min-[1100px]:order-1" style={{ animationDelay: '60ms' }}>
            <button
              type="button"
              onClick={() => onNavigate('performance')}
              className="winter-panel group relative rounded-[20px] border border-white/[.11] bg-[linear-gradient(120deg,rgba(58,54,49,.66)_0%,rgba(40,38,35,.62)_58%,rgba(24,24,24,.78)_100%)] p-4 text-left shadow-[0_18px_44px_-30px_rgba(0,0,0,.85),inset_0_1px_0_rgba(255,255,255,.10)] backdrop-blur-2xl backdrop-saturate-150 transition-transform hover:-translate-y-0.5 [@media(max-height:840px)]:p-3"
            >
              {/* Süs logosu kutu kenarında kırpılır; kar ve sarkıtlar dışarı taşabilsin diye kırpma yalnız burada. */}
              <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
                <img src="/logo.png" alt="" className="absolute -right-5 -top-4 h-28 w-28 rotate-12 opacity-[.10]" draggable={false} />
                <span className="absolute inset-0 bg-[radial-gradient(circle_at_15%_0%,rgba(255,255,255,.10),transparent_62%)]" />
              </span>
              <PanelFrost />
              <span className="relative flex items-center gap-1.5 text-[8px] font-black uppercase tracking-[.28em] text-[color:var(--accent-b)]">
                <Zap size={11} /> {t('home.fpsEyebrow')}
              </span>
              <span className="relative mt-1.5 flex items-end justify-between gap-2">
                <span className="min-w-0">
                  <span className="block text-[17px] font-black leading-tight text-white">{t('home.fpsTitle')}</span>
                  <span className="mt-0.5 block text-[10px] leading-snug text-zinc-300/75 [@media(max-height:840px)]:hidden">{t('home.fpsDesc')}</span>
                </span>
                <span aria-hidden className="flex shrink-0 items-end gap-1 pb-0.5">
                  {[7, 11, 15, 20, 26].map((bar, index) => (
                    <span key={bar} className="w-1.5 rounded-sm bg-gradient-to-t from-[color:var(--accent-a)] to-[color:var(--accent-b)]" style={{ height: bar, opacity: 0.45 + index * 0.14 }} />
                  ))}
                </span>
              </span>
              <span className="relative mt-3 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[9px] font-bold text-white transition-colors group-hover:bg-white/[.18] [@media(max-height:840px)]:mt-2">
                {t('home.fpsCta')} <ArrowRight size={11} />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('servers')}
              className="winter-panel group flex items-center gap-3 rounded-[20px] border border-white/[.11] bg-[linear-gradient(165deg,rgba(56,54,51,.62),rgba(25,25,25,.78))] px-3.5 py-3.5 text-left shadow-[0_20px_48px_-34px_rgba(0,0,0,.88),inset_0_1px_0_rgba(255,255,255,.10)] backdrop-blur-2xl backdrop-saturate-150 transition-colors hover:border-white/20 hover:bg-[linear-gradient(165deg,rgba(66,63,59,.68),rgba(31,31,31,.82))] [@media(max-height:840px)]:px-3 [@media(max-height:840px)]:py-2.5"
            >
              <PanelFrost />
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[color:var(--surface-3)] text-[color:var(--accent-b)] ring-1 ring-inset ring-white/10 [@media(max-height:840px)]:h-9 [@media(max-height:840px)]:w-9">
                <Server size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-black text-white">{t('home.serversTitle')}</span>
                <span className="mt-0.5 block truncate text-[9px] text-zinc-400">{t('home.serversShort')}</span>
              </span>
              <ChevronRight size={15} className="shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-cyan-200" />
            </button>

            <Panel className="p-3.5 [@media(max-height:840px)]:p-3">
              <Head label={t('daily.title')} action={t('nav.card')} onClick={() => onNavigate('card')} />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {STREAK_DAYS.map((day, index) => {
                    const done = index < daily.completedInCycle;
                    const next = index === daily.nextIndex && !daily.claimedToday;
                    return (
                      <span
                        key={day}
                        title={t('daily.dayLabel', { n: day })}
                        className={`grid h-6 w-6 place-items-center rounded-lg text-[8px] font-black ${
                          done
                            ? 'bg-amber-300/25 text-amber-100'
                            : next
                              ? 'border border-amber-200/60 bg-amber-300/10 text-amber-100 shadow-[0_0_12px_-2px_rgba(251,191,36,.55)]'
                              : 'border border-white/[.08] bg-white/[.03] text-zinc-600'
                        }`}
                      >
                        {done ? <Check size={10} /> : day}
                      </span>
                    );
                  })}
                </div>
                <span className="flex shrink-0 items-center gap-1 text-[9px] font-bold text-orange-200/80">
                  <Flame size={10} />
                  {t('home.streakShort', { n: daily.streak })}
                </span>
              </div>
              {daily.claimedToday ? (
                <p className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-emerald-400/10 px-2.5 py-2 text-[9.5px] font-bold text-emerald-300 [@media(max-height:840px)]:mt-2 [@media(max-height:840px)]:py-1.5">
                  <Check size={11} /> {t('daily.claimed')}
                </p>
              ) : (
                <p className="mt-2.5 flex items-center justify-center gap-1.5 rounded-xl border border-amber-200/20 bg-amber-300/10 px-2.5 py-2 text-[9.5px] font-bold text-amber-200 [@media(max-height:840px)]:mt-2 [@media(max-height:840px)]:py-1.5">
                  <Flame size={11} /> {lang() === 'en' ? 'Auto-claimed on Minecraft launch' : "Minecraft'a girince otomatik işlenir"}
                </p>
              )}
            </Panel>
          </div>

          {/* Sahne */}
          <div className="order-1 relative flex min-h-[460px] flex-col items-center justify-end [@media(max-height:840px)]:min-h-[400px] min-[1100px]:order-2">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(58%_48%_at_50%_58%,rgba(16,16,15,.46),transparent_74%)]" />
            {winterTheme && <div aria-hidden className="winter-stage-snow absolute bottom-[10%] left-1/2 z-0 -translate-x-1/2" />}
            {winterTheme && (
              <div className="absolute left-1/2 top-0 z-[3] -translate-x-1/2">
                <NewYearChip now={now} />
              </div>
            )}
            {[
              { left: '17%', top: '34%' },
              { left: '79%', top: '29%' },
              { left: '27%', top: '61%' },
              { left: '72%', top: '63%' },
              { left: '50%', top: '24%' },
            ].map((spot, index) => (
              <span
                key={`${spot.left}-${spot.top}`}
                aria-hidden
                className="stage-spark pointer-events-none absolute h-1 w-1 rounded-full bg-cyan-200"
                style={{ ...spot, animationDelay: `${index * 1.3}s` }}
              />
            ))}

            <div className="relative z-[1] mb-[60px] h-[clamp(300px,50vh,460px)] w-[min(420px,94%)] [@media(max-height:840px)]:mb-[44px] [@media(max-height:840px)]:h-[clamp(260px,44vh,360px)]">
              <span aria-hidden className="stage-beam pointer-events-none absolute bottom-[15%] left-1/2 h-[300px] w-[min(260px,56%)] -translate-x-1/2 translate-y-1/2 rounded-[50%] opacity-60 blur-3xl" />
              <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-[15%]">
                <span className="stage-aura absolute left-1/2 top-[-160px] h-[320px] w-[320px] -translate-x-1/2 scale-y-[.3] rounded-full blur-[3px]" />
                <span className="absolute left-1/2 top-[-140px] h-[280px] w-[280px] -translate-x-1/2 scale-y-[.3] rounded-full border border-cyan-200/35" />
                <span className="absolute left-1/2 top-[-190px] h-[380px] w-[380px] -translate-x-1/2 scale-y-[.3]">
                  <span className="home-ring home-ring-slow block h-full w-full rounded-full border border-dashed border-white/[.12]" />
                </span>
                <span className="absolute left-1/2 top-[-8px] h-[16px] w-[44%] -translate-x-1/2 rounded-[50%] bg-[#0f0f0f]/50 blur-md" />
              </span>
              {account?.name ? (
                <CharacterViewer
                  key={`${account.name}-${cosmetics.skin ?? ''}-${cosmetics.cape ?? ''}`}
                  username={account.name}
                  skinUrl={cosmetics.skin}
                  capeUrl={cosmetics.cape}
                  winterHat={winterTheme}
                  hint={false}
                  zoom={0.82}
                  perfMode={liteMode || running}
                />
              ) : (
                <div className="grid h-full place-items-center">
                  <UserRound size={72} strokeWidth={0.9} className="text-white/25" />
                </div>
              )}
            </div>

            <div className="relative z-[2] flex w-full flex-col items-center gap-2.5 px-4 pb-1">
              <button
                type="button"
                onClick={() => (selected ? onPlay?.(selected.id) : onNavigate?.('versions'))}
                disabled={loading || running}
                className="winter-play play-sheen group relative flex h-[58px] w-[min(380px,100%)] items-center justify-center gap-2.5 overflow-hidden rounded-xl border border-white/[.14] bg-[color:var(--accent-a)] text-[15px] font-bold tracking-[.08em] text-[color:var(--accent-ink)] shadow-[0_18px_40px_-22px_rgba(0,0,0,.85)] transition hover:brightness-[1.06] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 [@media(max-height:840px)]:h-[52px]"
              >
                <span className="relative z-[1] flex items-center gap-2.5">
                  {loading ? <Loader2 size={19} className="animate-spin" /> : running ? <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[color:var(--accent-ink)]" /> : selected ? <Play size={18} fill="currentColor" /> : <Plus size={19} />}
                  {selected ? playLabel : running || loading ? playLabel : t('prof.new')}
                </span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('versions')}
                  className="winter-cap group flex h-10 items-center gap-2.5 rounded-full border border-white/[.12] bg-[color:#232323]/90 pl-2 pr-3.5 shadow-[0_12px_30px_-18px_rgba(9,12,16,.8)] backdrop-blur-xl transition-colors hover:border-white/25 hover:bg-[color:#2c2c2c]/95"
                >
                  <ProfileAvatar
                    id={selected?.id}
                    className="h-6 w-6 rounded-full bg-[color:var(--accent-a)] text-[9px] font-bold text-[color:var(--accent-ink)]"
                    fallback={selected ? (selected.loader === 'fabric' ? 'F' : 'V') : '?'}
                  />
                  <span className="max-w-[180px] truncate text-[11px] font-bold text-white">{selected ? selected.name : t('dash.noProfile')}</span>
                  {selected && (
                    <span className="text-[10px] font-semibold text-zinc-400">
                      {selected.mc_version} · {loader}
                    </span>
                  )}
                  <ChevronDown size={13} className="text-zinc-500 transition-transform group-hover:translate-y-0.5" />
                </button>

                <button
                  type="button"
                  onClick={toggleBg}
                  title={`${t('home.background')} · ${motionBg ? t('home.bgMotion') : t('home.bgStatic')}`}
                  aria-label={`${t('home.background')} · ${motionBg ? t('home.bgMotion') : t('home.bgStatic')}`}
                  className="grid h-10 w-10 place-items-center rounded-full border border-white/[.12] bg-[color:#232323]/90 text-zinc-400 backdrop-blur-xl transition-colors hover:border-white/25 hover:bg-[color:#2c2c2c]/95 hover:text-white"
                >
                  <ImageIcon size={15} />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => api.openUrl(DISCORD_INVITE).catch(() => {})}
                  title={t('home.discordEvents')}
                  className="winter-social-link winter-cap flex h-9 items-center gap-2 rounded-full border border-white/15 bg-white/[.06] px-3.5 text-[10px] font-black uppercase tracking-[.12em] text-zinc-200 backdrop-blur-xl transition-colors hover:border-white/25 hover:bg-white/[.12] hover:text-white"
                >
                  <DiscordMark />
                  {t('home.discordJoin')}
                </button>
                <button
                  type="button"
                  onClick={() => api.openUrl(DOWNLOAD_URL).catch(() => {})}
                  title={DOWNLOAD_URL}
                  className="winter-social-link winter-cap flex h-9 items-center gap-2 rounded-full border border-white/[.12] bg-[color:#232323]/90 px-3.5 text-[10px] font-bold text-zinc-300 backdrop-blur-xl transition-colors hover:border-white/25 hover:bg-[color:#2c2c2c]/95 hover:text-white"
                >
                  <Download size={13} />
                  {t('home.download')}
                </button>
              </div>

              {launchError && (
                <p className="mt-1 line-clamp-3 max-w-md break-words rounded-xl border border-red-300/20 bg-red-950/70 px-3 py-1.5 text-center text-[11px] text-red-100">{launchError}</p>
              )}
            </div>
          </div>

          {/* Sağ sütun */}
          <div className="fx-rise order-3 flex flex-col justify-center gap-3.5 [@media(max-height:840px)]:gap-2.5" style={{ animationDelay: '140ms' }}>
            <Panel className="p-4 [@media(max-height:840px)]:p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[9px] font-black uppercase tracking-[.22em] text-zinc-400">{greeting}</p>
                <div className="flex shrink-0 items-center gap-1.5">
                  {(appVersion || update?.current) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (update?.available && !updating && onInstallUpdate) onInstallUpdate();
                      }}
                      title={
                        update?.available
                          ? t('home.updateReadyTip', { v: update.version })
                          : `Atemingo Launcher v${appVersion || update?.current}`
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black tracking-wider transition ${
                        update?.available
                          ? 'version-rgb-pill cursor-pointer hover:scale-105'
                          : 'cursor-default border border-white/10 bg-white/[.05] text-zinc-300'
                      }`}
                    >
                      <span className={update?.available ? 'version-rgb-text' : ''}>
                        {updating
                          ? t('home.updatingShort')
                          : `v${appVersion || update?.current}`}
                      </span>
                    </button>
                  )}
                  <span
                    className={`flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold ${
                      daily.streak > 0 ? 'border-orange-300/25 bg-orange-400/10 text-orange-200' : 'border-white/10 bg-white/5 text-zinc-400'
                    }`}
                  >
                    <Flame size={10} />
                    {daily.streak > 0 ? t('daily.streak', { days: daily.streak }) : t('home.noStreak')}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onAccountClick}
                className="mt-3 flex w-full items-center gap-3 text-left [@media(max-height:840px)]:mt-2.5"
              >
                <span className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl border border-white/15 bg-white/10 text-base font-black text-white ring-1 ring-inset ring-white/10">
                  {account?.kind === 'microsoft' && account.name ? (
                    <SkinHead username={account.name} skinUrl={cosmetics.skin} />
                  ) : account?.name ? (
                    account.name[0].toUpperCase()
                  ) : (
                    <UserRound size={20} />
                  )}
                  <span className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full border-2 border-[#0b1020] bg-emerald-400" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-black leading-tight text-white">{displayName}</span>
                  <span className="mt-0.5 block text-[9px] uppercase tracking-[.18em] text-zinc-400">
                    {account ? (account.kind === 'microsoft' ? t('acc.microsoft') : t('acc.guest')) : t('acc.pick')}
                  </span>
                </span>
                <ChevronRight size={14} className="shrink-0 text-zinc-500" />
              </button>

              <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl border border-amber-200/15 bg-[linear-gradient(120deg,rgba(251,191,36,.16),rgba(251,191,36,.04))] px-3 py-2.5 [@media(max-height:840px)]:mt-2.5 [@media(max-height:840px)]:py-2">
                <span className="flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-amber-300/15 text-amber-200">
                    <Flame size={14} />
                  </span>
                  <span className="text-sm font-black leading-none text-amber-50">
                    {t('daily.streak', { days: daily.streak })}
                  </span>
                </span>
                {daily.claimedToday ? (
                  <span className="flex items-center gap-1 rounded-full bg-emerald-400/10 px-2 py-1 text-[9px] font-bold text-emerald-300">
                    <Check size={10} /> {t('daily.claimed')}
                  </span>
                ) : (
                  <span className="flex items-center gap-1 rounded-full bg-amber-300/10 px-2 py-1 text-[9px] font-bold text-amber-200">
                    <Sparkles size={10} /> {t('daily.today')}
                  </span>
                )}
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-1.5 [@media(max-height:840px)]:mt-2">
                <Stat label={t('home.playtime')} value={hourText} unit={t('card.hourUnit')} />
                <Stat label={t('dash.activeMods')} value={stats?.mod_enabled ?? 0} />
                <Stat label={t('dash.worldsShort')} value={stats?.worlds ?? 0} />
              </div>

              <button
                type="button"
                onClick={() => onNavigate('card')}
                className="mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[.05] text-[10px] font-bold text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[.12] hover:text-white [@media(max-height:840px)]:hidden"
              >
                <Sparkles size={12} className="text-cyan-200" />
                {t('home.openCard')}
              </button>
            </Panel>

            <Panel className="flex flex-col p-3.5 [@media(max-height:840px)]:p-3">
              <Head label={t('home.recentProfiles')} action={t('home.all')} onClick={() => onNavigate('versions')} />
              <div className="flex flex-col gap-1.5">
                {recent.length ? recent.map((p) => (
                  <div key={p.id} className="winter-profile group flex items-center gap-2.5 rounded-xl border border-white/[.07] bg-white/[.03] px-2 py-1.5 transition-colors hover:border-white/15 hover:bg-white/[.06]">
                    <ProfileAvatar
                      id={p.id}
                      className="h-9 w-9 rounded-xl border border-[color:var(--border)] bg-[color:var(--surface-3)] text-[11px] font-bold text-white"
                      fallback={p.name.slice(0, 1).toUpperCase()}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-bold leading-tight text-white">{p.name}</p>
                      <p className="mt-0.5 truncate text-[8.5px] text-zinc-500">
                        {p.mc_version} · {p.loader === 'fabric' ? 'Fabric' : 'Vanilla'} · {timeAgo(p.last_played)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPlay?.(p.id)}
                      disabled={loading || running}
                      title={t('play.play')}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[.06] text-cyan-200 transition-colors hover:bg-cyan-300/25 hover:text-white disabled:opacity-40"
                    >
                      <Play size={12} fill="currentColor" />
                    </button>
                  </div>
                )) : (
                  <p className="py-1 text-[10px] leading-relaxed text-zinc-500">{t('home.noProfileDesc')}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('versions')}
                className="mt-2 flex h-9 items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-white/[.02] text-[10px] font-bold text-zinc-400 transition-colors hover:border-cyan-200/40 hover:bg-white/[.05] hover:text-zinc-200 [@media(max-height:840px)]:hidden"
              >
                <Plus size={12} /> {t('prof.new')}
              </button>
            </Panel>

            <Panel className="p-3.5 [@media(max-height:840px)]:p-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[color:var(--border)] bg-[color:var(--surface-3)] text-[color:var(--accent-b)]">
                  <MessageCircle size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10.5px] font-bold leading-tight text-white">{t('home.friendsTitle')}</p>
                  <p className="mt-0.5 truncate text-[8.5px] leading-tight text-zinc-500">{t('home.friendsShort')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('friends')}
                  className="shrink-0 rounded-full border border-white/10 bg-white/[.06] px-2.5 py-1 text-[9px] font-bold text-zinc-200 transition-colors hover:bg-white/[.12] hover:text-white"
                >
                  {t('home.friendsCta')}
                </button>
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value, unit }) {
  return (
    <div className="rounded-xl border border-white/[.07] bg-white/[.03] px-2 py-2 [@media(max-height:840px)]:py-1.5">
      <p className="flex items-baseline gap-0.5 text-[16px] font-black leading-none text-white">
        {value}
        {unit && <span className="text-[8px] font-bold text-zinc-500">{unit}</span>}
      </p>
      <p className="mt-1 truncate text-[7.5px] font-bold uppercase tracking-[.1em] text-zinc-500">{label}</p>
    </div>
  );
}
