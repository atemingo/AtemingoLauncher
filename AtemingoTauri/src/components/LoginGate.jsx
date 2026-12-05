import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight, Layers, Loader2, Lock, Minus, Puzzle, ShieldCheck, Shirt, UserRound, X,
} from 'lucide-react';
import { appVersion, appWindow } from '../lib/tauri';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { DeviceCodePanel, useMicrosoftDeviceLogin } from './MsDeviceLogin';
import Snowfall from './Snowfall';

// İlk açılışta (ya da hesap yokken) gösterilen giriş ekranı. Hesap seçilmeden ana ekran açılmaz.

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.075, delayChildren: 0.08 } },
};

const rise = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: [0.2, 0.8, 0.2, 1] } },
};

const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100}%`,
  top: `${(i * 53 + 9) % 100}%`,
  size: 2 + (i % 3),
  delay: (i % 7) * 0.55,
  duration: 7 + (i % 5) * 1.6,
  drift: (i % 2 ? 1 : -1) * (10 + (i % 4) * 7),
}));

function StarField() {
  const reduce = useReducedMotion();
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {PARTICLES.map((p, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full bg-white"
          style={{ left: p.left, top: p.top, width: p.size, height: p.size, boxShadow: '0 0 10px rgba(235,241,247,.85)' }}
          initial={{ opacity: 0.2 }}
          animate={reduce ? { opacity: 0.35 } : { y: [0, -34, 0], x: [0, p.drift, 0], opacity: [0, 0.85, 0], scale: [0.6, 1.2, 0.6] }}
          transition={reduce ? {} : { duration: p.duration, delay: p.delay, repeat: Infinity, ease: 'easeInOut' }}
        />
      ))}
    </div>
  );
}

export default function LoginGate({ onLogin, winterTheme = false }) {
  const [name, setName] = useState('');
  const [avatarOk, setAvatarOk] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [version, setVersion] = useState('');
  const ms = useMicrosoftDeviceLogin();
  const cardRef = useRef(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    let active = true;
    appVersion()
      .then((value) => { if (active && value) setVersion(value); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const cleanName = name.trim();
  const validGuest = cleanName.length >= 3 && /^[A-Za-z0-9_]{3,16}$/.test(cleanName);

  useEffect(() => {
    setAvatarOk(true);
  }, [cleanName]);

  const windowAction = async (method) => {
    try {
      await appWindow()?.[method]?.();
    } catch {
      /* tarayıcı önizlemesinde pencere yok */
    }
  };

  async function microsoft() {
    setErr('');
    await ms.start((acc) => onLogin(acc), (message) => setErr(message));
  }

  async function guest(e) {
    e.preventDefault();
    if (cleanName.length < 3) return;
    setBusy(true);
    setErr('');
    try {
      onLogin(await api.setGuest(cleanName));
    } catch (ex) {
      setErr(String(ex));
    } finally {
      setBusy(false);
    }
  }

  const followPointer = (e) => {
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${((e.clientX - rect.left) / rect.width) * 100}%`);
    card.style.setProperty('--my', `${((e.clientY - rect.top) / rect.height) * 100}%`);
  };

  const featureCards = [
    { Icon: Layers, title: t('gate.chipProfiles'), accent: 'from-amber-400/20 to-amber-500/5 text-amber-200 border-amber-300/20' },
    { Icon: Puzzle, title: t('gate.chipMods'), accent: 'from-cyan-400/20 to-cyan-500/5 text-cyan-200 border-cyan-300/20' },
    { Icon: Shirt, title: t('gate.chipCosmetics'), accent: 'from-emerald-400/20 to-emerald-500/5 text-emerald-200 border-emerald-300/20' },
  ];

  const aWords = t('gate.heroA').split(' ');
  const bWords = t('gate.heroB').split(' ');

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.45 }}
      className={`${winterTheme ? 'winter-login' : ''} fixed inset-0 z-[55] overflow-hidden bg-[#121418]`}
    >
      {/* Sinematik dünya arka planı + derin vinyet + aurora ışıkları */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src="/backgrounds/atemingo-world-4k.jpg"
          alt=""
          className={`absolute inset-0 h-full w-full scale-[1.03] object-cover ${winterTheme ? 'winter-login-world opacity-60' : 'opacity-35 saturate-75'}`}
          draggable={false}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(125deg, rgba(11,13,18,.92) 0%, rgba(14,17,24,.76) 48%, rgba(11,13,18,.90) 100%)',
          }}
        />
        <div className="gate-aurora-a aurora left-[-12%] top-[-18%] h-[480px] w-[480px]" />
        <div className="gate-aurora-b aurora aurora-slow right-[-10%] top-[-8%] h-[440px] w-[440px]" />
        <div className="gate-aurora-c aurora left-[24%] bottom-[-28%] h-[540px] w-[540px]" />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 22% 30%, color-mix(in srgb, var(--accent-a) 22%, transparent), transparent 54%), radial-gradient(ellipse at 82% 85%, color-mix(in srgb, var(--accent-b) 16%, transparent), transparent 52%)',
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-56 opacity-[0.12]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.45) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.45) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            maskImage: 'linear-gradient(to top, #000, transparent)',
            WebkitMaskImage: 'linear-gradient(to top, #000, transparent)',
          }}
        />
      </div>

      {winterTheme && <Snowfall className="absolute inset-0 h-full w-full" density={0.85} />}
      {winterTheme && <div aria-hidden className="winter-ground winter-ground-login absolute inset-x-0 bottom-0" />}
      <StarField />

      <div className="relative z-10 flex h-full flex-col">
        {/* Üst sürüklenebilir başlık çubuğu */}
        <div className={`${winterTheme ? 'winter-login-bar' : ''} flex h-10 shrink-0 items-center gap-2 border-b border-white/[0.07] bg-black/25 px-3.5 backdrop-blur-xl`}>
          <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch">
            <img src="/icon.png" alt="" className="h-5 w-5 rounded-md ring-1 ring-white/15" draggable={false} />
            <span data-tauri-drag-region className="truncate text-[9px] font-black uppercase tracking-[0.3em] text-zinc-200/90">
              Atemingo Launcher
            </span>
            {version && (
              <span className="rounded-full border border-white/10 bg-white/[.05] px-2 py-0.5 text-[8.5px] font-bold text-zinc-300">
                v{version}
              </span>
            )}
          </div>
          <button
            onClick={() => windowAction('minimize')}
            className="grid h-10 w-11 place-items-center text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label={t('win.minimize')}
          >
            <Minus size={14} />
          </button>
          <button
            onClick={() => windowAction('close')}
            className="grid h-10 w-11 place-items-center text-zinc-400 transition-colors hover:bg-red-500 hover:text-white"
            aria-label={t('win.close')}
          >
            <X size={15} />
          </button>
        </div>

        {/* Ana iki sütunlu sahne */}
        <div className="mx-auto grid min-h-0 w-full max-w-[1160px] flex-1 items-center gap-8 overflow-y-auto px-6 py-6 md:grid-cols-[minmax(0,1.08fr)_minmax(350px,410px)] md:gap-10 md:px-10 lg:gap-16 lg:px-14">
          {/* Sol: Marka, başlık ve cam özellik kartları */}
          <motion.div
            variants={stagger}
            initial="hidden"
            animate="show"
            className="relative mx-auto w-full max-w-[560px] md:mx-0 md:max-w-none"
          >
            <motion.div variants={rise} className="inline-flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[.04] p-2 pr-4 backdrop-blur-xl">
              <span className="relative block h-11 w-11 shrink-0">
                <span className="gate-halo absolute -inset-1 rounded-[16px] opacity-75 blur-[6px]" />
                <motion.span
                  animate={reduce ? undefined : { y: [0, -2.5, 0] }}
                  transition={reduce ? undefined : { duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative grid h-11 w-11 place-items-center overflow-hidden rounded-xl border border-white/20 bg-black/50 shadow-[0_12px_30px_-14px_var(--accent-glow)]"
                >
                  <img src="/icon.png" alt="Atemingo" className="h-9 w-9 rounded-lg object-cover" draggable={false} />
                </motion.span>
              </span>
              <div>
                <p className="text-[9.5px] font-black uppercase tracking-[0.28em] text-zinc-100">Atemingo Launcher</p>
                <p className="mt-0.5 text-[10.5px] text-zinc-400">{t('gate.tagline')}</p>
              </div>
            </motion.div>

            <h1 className="mt-6 text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-[2.85rem] lg:text-[3.3rem]">
              {aWords.map((word, i) => (
                <span key={`a-${word}-${i}`} className="mr-[.25em] inline-block overflow-hidden pb-1 align-bottom">
                  <motion.span
                    className="inline-block"
                    initial={{ y: '115%' }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.7, delay: 0.14 + i * 0.06, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {word}
                  </motion.span>
                </span>
              ))}
              {bWords.map((word, i) => (
                <span key={`b-${word}-${i}`} className="mr-[.25em] inline-block overflow-hidden pb-1 align-bottom">
                  <motion.span
                    className="gate-word inline-block"
                    initial={{ y: '115%' }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.7, delay: 0.14 + (aWords.length + i) * 0.06, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {word}
                  </motion.span>
                </span>
              ))}
            </h1>

            <motion.p variants={rise} className="mt-3.5 max-w-md text-[13px] leading-relaxed text-zinc-300/85">
              {t('gate.heroDesc')}
            </motion.p>

            <motion.div variants={rise} className="mt-6 grid grid-cols-3 gap-2.5">
              {featureCards.map(({ Icon, title, accent }) => (
                <motion.div
                  key={title}
                  whileHover={reduce ? undefined : { y: -3 }}
                  className="group rounded-2xl border border-white/[.09] bg-white/[.04] p-3 backdrop-blur-xl transition-colors hover:border-white/20 hover:bg-white/[.07]"
                >
                  <span className={`grid h-8 w-8 place-items-center rounded-xl border bg-gradient-to-br ${accent} transition-transform duration-300 group-hover:scale-110`}>
                    <Icon size={15} />
                  </span>
                  <p className="mt-2.5 text-[10px] font-extrabold uppercase tracking-[.12em] text-zinc-200">{title}</p>
                </motion.div>
              ))}
            </motion.div>
          </motion.div>

          {/* Sağ: Lüks buzlu cam giriş kartı */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.1, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
            className="relative mx-auto w-full max-w-[440px] md:mx-0 md:max-w-none"
          >
            <div aria-hidden className="gate-border" />
            <div
              ref={cardRef}
              onPointerMove={followPointer}
              className={`${winterTheme ? 'winter-panel' : ''} group relative overflow-hidden rounded-[26px] border border-white/[.13] bg-[linear-gradient(165deg,rgba(32,34,42,.82),rgba(17,19,24,.90))] p-6 shadow-[0_36px_80px_-34px_rgba(0,0,0,.9),inset_0_1px_0_rgba(255,255,255,.16)] backdrop-blur-2xl`}
            >
              {/* Fare takip eden cam parıltısı */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                style={{
                  background:
                    'radial-gradient(280px circle at var(--mx, 50%) var(--my, 0%), color-mix(in srgb, var(--accent-a) 18%, transparent), transparent 68%)',
                }}
              />

              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase tracking-[.22em] text-[color:var(--accent-b)]">
                    ATEMINGO ID
                  </p>
                  <h2 className="mt-1 text-lg font-black leading-tight tracking-tight text-white">{t('gate.welcome')}</h2>
                  <p className="mt-1 text-[11.5px] leading-snug text-zinc-400">{t('gate.desc')}</p>
                </div>
                <span className="mt-0.5 flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[.14em] text-emerald-200">
                  <Lock size={10} />
                  DPAPI
                </span>
              </div>

              {/* Microsoft giriş butonu */}
              <motion.button
                type="button"
                onClick={microsoft}
                disabled={busy || ms.busy}
                whileHover={busy || ms.busy || reduce ? undefined : { y: -1.5 }}
                whileTap={busy || ms.busy || reduce ? undefined : { scale: 0.99 }}
                className="wave gate-sheen relative mt-5 flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-2xl py-3.5 text-[13.5px] font-black text-[color:var(--accent-ink)] shadow-[0_18px_36px_-18px_var(--accent-glow)] disabled:opacity-70"
              >
                {ms.busy ? <Loader2 size={16} className="animate-spin" /> : (
                  <span className="grid h-5 w-5 place-items-center rounded-[5px] bg-white/95 shadow-sm">
                    <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden>
                      <rect x="1" y="1" width="10" height="10" fill="#F25022" />
                      <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
                      <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
                      <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
                    </svg>
                  </span>
                )}
                <span className="relative">{ms.busy ? t('gate.signingIn') : t('gate.ms')}</span>
              </motion.button>
              <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[9.5px] text-zinc-400">
                <ShieldCheck size={12} className="text-emerald-300/80" />
                {t('gate.msHint')}
              </p>
              {ms.device ? <DeviceCodePanel device={ms.device} onCancel={ms.stop} /> : null}

              {/* Ayırıcı */}
              <div className="my-5 flex items-center gap-3 text-[9px] font-black uppercase tracking-[0.22em] text-zinc-500">
                <motion.span
                  className="h-px flex-1 origin-left bg-gradient-to-r from-transparent via-white/15 to-white/15"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.7, delay: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
                />
                {t('gate.or')}
                <motion.span
                  className="h-px flex-1 origin-right bg-gradient-to-l from-transparent via-white/15 to-white/15"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.7, delay: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
                />
              </div>

              {/* Çevrimdışı / Misafir girişi + canlı skin kafası önizlemesi */}
              <form onSubmit={guest} className="relative space-y-3">
                <label className="block">
                  <span className="flex items-center justify-between text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                    <span>{t('gate.guestLabel')}</span>
                    <span className="text-[9px] font-semibold tracking-normal text-zinc-500">{cleanName.length}/16</span>
                  </span>
                  <div className="mt-2 flex items-center gap-2.5">
                    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/12 bg-black/40">
                      {validGuest && avatarOk ? (
                        <img
                          src={`https://mc-heads.net/avatar/${encodeURIComponent(cleanName)}/64`}
                          alt=""
                          onError={() => setAvatarOk(false)}
                          className="h-full w-full object-cover [image-rendering:pixelated]"
                          draggable={false}
                        />
                      ) : (
                        <UserRound size={17} className="text-zinc-500" />
                      )}
                    </span>
                    <input
                      value={name}
                      onChange={(e) => { setName(e.target.value); setErr(''); }}
                      maxLength={16}
                      placeholder={t('gate.name')}
                      className="h-11 min-w-0 flex-1 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 text-[13px] font-semibold text-white outline-none transition placeholder:font-normal placeholder:text-zinc-500 focus:border-[color:var(--accent-a)] focus:bg-white/[.08] focus:ring-2 focus:ring-[color:var(--accent-a)]/20"
                    />
                  </div>
                </label>

                <motion.button
                  type="submit"
                  disabled={busy || cleanName.length < 3}
                  whileHover={busy || cleanName.length < 3 || reduce ? undefined : { y: -1 }}
                  whileTap={busy || cleanName.length < 3 || reduce ? undefined : { scale: 0.99 }}
                  className="group/btn flex w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[.07] py-3 text-xs font-extrabold tracking-wide text-white transition hover:border-white/25 hover:bg-white/[.13] disabled:opacity-35"
                >
                  {busy ? <Loader2 size={14} className="animate-spin" /> : null}
                  {t('gate.guest')}
                  <ArrowRight size={14} className="transition-transform duration-200 group-hover/btn:translate-x-1" />
                </motion.button>
                <p className="text-[9px] leading-relaxed text-zinc-500">{t('gate.guestHint')}</p>
              </form>

              <AnimatePresence initial={false}>
                {err && (
                  <motion.p
                    key="gate-error"
                    initial={{ opacity: 0, height: 0, marginTop: 0 }}
                    animate={{ opacity: 1, height: 'auto', marginTop: 14 }}
                    exit={{ opacity: 0, height: 0, marginTop: 0 }}
                    transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
                    className="relative overflow-hidden whitespace-pre-line rounded-xl border border-red-400/25 bg-red-500/12 p-3 text-[11px] text-red-200"
                  >
                    {err}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>

        {/* Alt durum çubuğu */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-t border-white/[0.05] bg-black/20 px-6 py-3 text-[8.5px] font-bold uppercase tracking-[0.22em] text-zinc-400 backdrop-blur">
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            Atemingo Launcher {version ? `v${version}` : ''}
          </span>
          <span className="flex items-center gap-1.5 text-zinc-500">
            <ShieldCheck size={11} className="text-emerald-300/80" />
            {t('gate.footer')}
          </span>
        </div>
      </div>
    </motion.div>
  );
}
