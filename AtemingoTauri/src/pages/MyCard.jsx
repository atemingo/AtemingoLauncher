import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Award,
  Camera,
  Check,
  Clock3,
  Flame,
  Gamepad2,
  Loader2,
  LockKeyhole,
  Sparkles,
  Shirt,
  Trophy,
  UserRound,
} from 'lucide-react';
import { api } from '../lib/api';
import { saveOwnAvatar, useOwnAvatar } from '../lib/avatarCache';
import { getSettings } from '../lib/settings';
import { lang, t } from '../lib/i18n';
import { playtimeIdentity } from '../lib/playtime';
import {
  METRIC_UNITS,
  achievementRows,
  achievementValues,
  readUnlocked,
  rewardSummary,
  syncUnlocked,
} from '../lib/achievements';
import { STREAK_DAYS, claimDaily, readDaily } from '../lib/dailyReward';

function formatTime(seconds) {
  const hours = seconds / 3600;
  const locale = lang() === 'en' ? 'en-US' : 'tr-TR';
  if (hours >= 1) return `${hours.toLocaleString(locale, { maximumFractionDigits: 1 })} ${t('card.hourUnit')}`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} ${t('card.minuteUnit')}`;
}

const formatValue = (metric, value) => {
  const locale = lang() === 'en' ? 'en-US' : 'tr-TR';
  if (metric === 'hours') return value.toLocaleString(locale, { maximumFractionDigits: value < 10 ? 1 : 0 });
  return Math.floor(value).toLocaleString(locale);
};

const formatDate = (ts) => {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString(lang() === 'en' ? 'en-US' : 'tr-TR', { day: '2-digit', month: 'short', year: 'numeric' });
};

const rewardLabel = (kind) => t(`ach.reward.${kind}`);

export default function MyCard({ account, profiles, selected, playtime, playtimeDetails, stats, running, onNavigate }) {
  const identity = playtimeIdentity(account) || 'local';
  const hours = playtime.seconds / 3600;

  const [daily, setDaily] = useState(() => readDaily(identity));
  const [claimFlash, setClaimFlash] = useState(null);
  const [unlocked, setUnlocked] = useState(() => readUnlocked(identity));
  const [socialInfo, setSocialInfo] = useState(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarErr, setAvatarErr] = useState('');
  const avatarInputRef = useRef(null);
  const ownAvatar = useOwnAvatar(account?.name);
  const serverUrl = String(getSettings().friendServer || '').trim().replace(/\/+$/, '');

  useEffect(() => {
    if (!serverUrl) return;
    let alive = true;
    api.friendsState(serverUrl).then((st) => {
      if (alive && st?.me) {
        const inlineAvatar = st.meAvatar || '';
        setSocialInfo({
          me: st.me,
          displayName: st.meDisplayName || st.me,
          avatarVer: st.meAvatarVer || 0,
          avatar: inlineAvatar,
        });
        if (inlineAvatar) saveOwnAvatar(st.me, inlineAvatar);
        else if (!st.meAvatarVer) saveOwnAvatar(st.me, '');
      }
    }).catch(() => {});
    return () => { alive = false; };
  }, [serverUrl, identity]);

  const onPickCardAvatar = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !serverUrl || avatarBusy) return;
    setAvatarBusy(true);
    setAvatarErr('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 128;
          canvas.height = 128;
          const ctx = canvas.getContext('2d');
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;
          ctx.drawImage(img, sx, sy, side, side, 0, 0, 128, 128);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          const res = await api.socialUploadAvatar(serverUrl, dataUrl);
          const savedAvatar = res?.avatar || dataUrl;
          saveOwnAvatar(socialInfo?.me || account?.name, savedAvatar);
          setSocialInfo((prev) => prev ? { ...prev, avatarVer: res?.avatarVer || Date.now(), avatar: savedAvatar } : prev);
        } catch (err) {
          setAvatarErr(String(err));
        } finally {
          setAvatarBusy(false);
        }
      };
      img.onerror = () => {
        setAvatarErr(lang() === 'en' ? 'Invalid image file.' : 'Geçersiz görsel dosyası.');
        setAvatarBusy(false);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    setDaily(readDaily(identity));
    setUnlocked(readUnlocked(identity));
    setClaimFlash(null);
  }, [identity]);

  useEffect(() => {
    const refresh = () => setDaily(readDaily(identity));
    window.addEventListener('atemingo:daily-cape', refresh);
    return () => window.removeEventListener('atemingo:daily-cape', refresh);
  }, [identity]);

  const rows = useMemo(() => {
    const values = achievementValues({
      playtime,
      playtimeDetails,
      profiles,
      stats,
      streak: daily.streak,
    });
    return achievementRows(values);
  }, [playtime, playtimeDetails, profiles, stats, daily.streak]);

  useEffect(() => {
    const next = syncUnlocked(identity, rows);
    setUnlocked((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
  }, [identity, rows]);

  const rewards = rewardSummary(rows);
  const unlockedCount = rows.filter((row) => row.done).length;
  const newestId = rows.reduce((best, row) => {
    const stamp = unlocked[row.id] || 0;
    if (!stamp) return best;
    return !best || stamp >= best.stamp ? { id: row.id, stamp } : best;
  }, null);
  const latestUnlock = newestId?.stamp ?? 0;
  const nextBadge = rows
    .filter((row) => !row.done)
    .reduce((best, row) => (best && best.ratio >= row.ratio ? best : row), null);
  const progress = nextBadge ? Math.min(100, nextBadge.ratio * 100) : 100;

  const claim = () => {
    const result = claimDaily(identity);
    if (!result.claimed) return;
    setDaily(result.state);
    setClaimFlash({ streak: result.streak });
    window.setTimeout(() => setClaimFlash(null), 2600);
  };

  const trackedProfiles = playtimeDetails?.profiles ?? [];
  const maxProfileSeconds = trackedProfiles[0]?.seconds || 1;
  const trackedServers = playtimeDetails?.servers ?? [];

  return (
    <section className="space-y-4 pb-2">
      <header className="hero-panel relative flex flex-wrap items-center justify-between gap-5 overflow-hidden border border-white/10 px-6 py-5">
        <div className="relative z-[1] min-w-0">
          <p className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[.28em] text-cyan-200/75">
            <Award size={12} />
            {t('card.eyebrow')}
          </p>
          <h2 className="mt-1.5 text-[clamp(24px,3vw,32px)] font-black tracking-tight text-white">{t('card.title')}</h2>
          <p className="mt-1.5 text-sm text-zinc-400">{t('card.description')}</p>
          <div className="mt-3 flex flex-wrap gap-2 text-[10px]">
            <span className="rounded-full border border-cyan-200/20 bg-cyan-400/10 px-2.5 py-1 font-bold text-cyan-100">
              {t('card.badgesCount', { earned: unlockedCount, total: rows.length })}
            </span>
            <span className="flex items-center gap-1.5 rounded-full border border-amber-200/20 bg-amber-300/10 px-2.5 py-1 font-bold text-amber-100">
              <Flame size={11} />
              {t('daily.streak', { days: daily.streak })}
            </span>
            <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-bold text-zinc-300">
              <UserRound size={11} />
              {socialInfo
                ? `${socialInfo.displayName} (@${socialInfo.me})`
                : (account?.name || t('card.guest'))}
            </span>
          </div>
          {avatarErr && <p className="mt-2 text-xs text-rose-300">{avatarErr}</p>}
        </div>

        <div className="relative grid h-28 w-28 shrink-0 place-items-center">
          <span className="absolute inset-0 rounded-full border border-white/10" />
          <span className="absolute inset-3 rounded-full border border-dashed border-cyan-200/25" />
          <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle,var(--accent-glow),transparent_66%)] opacity-70" />
          {socialInfo ? (
            <>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={onPickCardAvatar}
                className="hidden"
              />
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => avatarInputRef.current?.click()}
                title={lang() === 'en' ? 'Change profile photo' : 'Profil fotoğrafını değiştir'}
                className="group relative h-20 w-20 overflow-hidden rounded-full border-2 border-cyan-300/40 bg-zinc-900 shadow-lg transition hover:scale-105"
              >
                <img
                  src={socialInfo.avatar
                    || ownAvatar
                    || (socialInfo.avatarVer
                      ? `${serverUrl}/mp/avatar/${encodeURIComponent(socialInfo.me)}?v=${socialInfo.avatarVer}`
                      : `https://mc-heads.net/avatar/${encodeURIComponent(socialInfo.me)}/128`)}
                  alt=""
                  onError={(ev) => {
                    const fb = `https://mc-heads.net/avatar/${encodeURIComponent(socialInfo.me)}/128`;
                    if (ev.currentTarget.src !== fb) ev.currentTarget.src = fb;
                  }}
                  className="h-full w-full object-cover"
                />
                <span className="absolute inset-0 grid place-items-center bg-black/50 opacity-0 transition group-hover:opacity-100">
                  {avatarBusy ? <Loader2 size={18} className="animate-spin text-white" /> : <Camera size={18} className="text-white" />}
                </span>
              </button>
            </>
          ) : (
            <Trophy size={36} strokeWidth={1.2} className="relative text-cyan-100" />
          )}
        </div>
      </header>

      <section className="glass-card relative overflow-hidden p-5 sm:p-7">
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <div className={`relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl border text-cyan-100 ${rewards.frame ? 'ach-frame border-transparent bg-cyan-300/10' : 'border-cyan-100/20 bg-cyan-300/10'}`}>
              <span className="absolute inset-0 overflow-hidden rounded-2xl">
                {(socialInfo?.avatar || ownAvatar || (socialInfo?.avatarVer && serverUrl)) ? (
                  <img
                    src={socialInfo?.avatar || ownAvatar || `${serverUrl}/mp/avatar/${encodeURIComponent(socialInfo.me)}?v=${socialInfo.avatarVer}`}
                    alt=""
                    className="h-full w-full object-cover"
                    draggable={false}
                  />
                ) : account?.kind === 'microsoft' && account.name ? (
                  <img src={`https://mc-heads.net/avatar/${encodeURIComponent(account.name)}/96`} alt="" className="h-full w-full" style={{ imageRendering: 'pixelated' }} draggable={false} />
                ) : <span className="grid h-full w-full place-items-center"><UserRound size={30} /></span>}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-400">{t('card.player')}</p>
              <h3 className="mt-1 truncate text-2xl font-black text-white">{account?.name || t('card.guest')}</h3>
              <p className="mt-1 text-xs text-zinc-400">{selected?.name || t('dash.noProfile')} · {selected?.mc_version || '—'}</p>
            </div>
          </div>
          <div className="rounded-xl border border-cyan-200/15 bg-cyan-200/[.06] px-3 py-2 text-right">
            <p className="text-[9px] font-bold uppercase tracking-[.16em] text-cyan-100/70">{t('card.level')}</p>
            <p className="text-3xl font-black leading-none text-cyan-100">{String(Math.floor(hours / 10) + 1).padStart(2, '0')}</p>
          </div>
        </div>

        <div className="relative mt-7 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/[.04] p-4">
            <p className="text-[9px] font-bold uppercase tracking-[.15em] text-zinc-500">{t('card.totalTime')}</p>
            <p className="mt-2 text-2xl font-black text-white">{formatTime(playtime.seconds)}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[.04] p-4">
            <p className="text-[9px] font-bold uppercase tracking-[.15em] text-zinc-500">{t('card.sessions')}</p>
            <p className="mt-2 text-2xl font-black text-white">{playtime.sessions.toLocaleString()}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[.04] p-4">
            <p className="text-[9px] font-bold uppercase tracking-[.15em] text-zinc-500">{t('ach.statLabel')}</p>
            <p className="mt-2 flex items-baseline gap-1.5 text-2xl font-black text-white">
              {unlockedCount}
              <span className="text-xs font-bold text-zinc-500">/ {rows.length}</span>
            </p>
          </div>
        </div>

        <div className="relative mt-5 rounded-xl border border-white/10 bg-white/[.04] p-4">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-zinc-200">
              {running ? t('card.playingNow') : nextBadge ? t('card.nextBadge', { name: nextBadge.title }) : t('card.allBadges')}
            </span>
            <span className="shrink-0 text-zinc-400">
              {nextBadge
                ? `${formatValue(nextBadge.metric, nextBadge.value)} / ${formatValue(nextBadge.metric, nextBadge.target)} ${t(METRIC_UNITS[nextBadge.metric])}`
                : `${rows.length} / ${rows.length}`}
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-[color:var(--accent-a)] transition-[width]" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </section>

      <section className="glass-card relative overflow-hidden p-4 sm:p-5">
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-amber-200/85">
              <Flame size={12} />
              {t('daily.eyebrow')}
            </p>
            <h3 className="mt-1 text-lg font-bold">{t('daily.title')}</h3>
            <p className="mt-1 max-w-sm text-xs text-zinc-400">{t('daily.desc')}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px]">
              <span className="flex items-center gap-1.5 rounded-full border border-amber-200/20 bg-amber-300/10 px-2.5 py-1 font-bold text-amber-100">
                <Flame size={11} />
                {t('daily.streak', { days: daily.streak })}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-2">
            <button
              type="button"
              onClick={claim}
              disabled={daily.claimedToday}
              className="ach-claim flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-amber-200 to-accent-300 px-4 text-[10px] font-black uppercase tracking-[.18em] text-[#2a1a04] shadow-[0_16px_34px_-18px_rgba(251,191,36,.9)] transition hover:brightness-105 disabled:cursor-default disabled:bg-none disabled:bg-white/5 disabled:text-zinc-400 disabled:shadow-none"
            >
              {daily.claimedToday ? <Check size={13} /> : <Sparkles size={13} />}
              {daily.claimedToday ? t('daily.claimed') : t('daily.claim')}
            </button>
            <span className="h-4 text-[10px] font-semibold text-emerald-200">
              {claimFlash ? t('daily.claimToast', { days: claimFlash.streak }) : ''}
            </span>
          </div>
        </div>

        <div className="relative mt-4 grid grid-cols-7 gap-1.5 sm:gap-2">
          {STREAK_DAYS.map((day, index) => {
            const claimed = index < daily.completedInCycle;
            const isNext = !daily.claimedToday && index === daily.nextIndex;
            return (
              <motion.div
                key={day}
                animate={isNext ? { scale: [1, 1.03, 1] } : { scale: 1 }}
                transition={isNext ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
                className={`relative flex flex-col items-center gap-1 rounded-xl border px-1 py-2.5 text-center transition-colors ${
                  claimed
                    ? 'border-emerald-300/20 bg-emerald-400/[.08] text-emerald-100'
                    : isNext
                      ? 'border-amber-200/40 bg-amber-200/[.12] text-amber-50 shadow-[0_0_24px_-8px_rgba(251,191,36,.55)]'
                      : 'border-white/10 bg-white/[.03] text-zinc-500'
                }`}
              >
                <span className="text-[8px] font-black uppercase tracking-[.14em] opacity-70">{day}</span>
                {claimed ? <Check size={13} /> : <Flame size={13} />}
                <span className="max-w-full truncate text-[10px] font-black">{t('daily.dayLabel', { n: day })}</span>
                <span className="text-[7px] font-bold uppercase tracking-[.1em] text-amber-200/80">
                  {claimed ? t('daily.done') : isNext ? t('daily.today') : '—'}
                </span>
              </motion.div>
            );
          })}
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-cyan-200/80">{t('card.achievements')}</p>
            <h3 className="mt-1 text-lg font-bold text-white">{t('ach.collection')}</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[9px] font-bold uppercase tracking-[.12em]">
            <span className={`rounded-full border px-2.5 py-1 ${rewards.badge ? 'border-cyan-200/25 bg-cyan-400/10 text-cyan-100' : 'border-white/10 bg-white/[.03] text-zinc-500'}`}>
              {t('ach.reward.badge')}
            </span>
            <span className={`rounded-full border px-2.5 py-1 ${rewards.frame ? 'border-accent-300/30 bg-accent-300/10 text-accent-200' : 'border-white/10 bg-white/[.03] text-zinc-500'}`}>
              {t('ach.reward.frame')}
            </span>
            <button
              type="button"
              onClick={() => onNavigate?.('cape')}
              className={`rounded-full border px-2.5 py-1 transition-colors ${rewards.cape ? 'border-amber-200/30 bg-amber-300/10 text-amber-100 hover:bg-amber-300/15' : 'border-white/10 bg-white/[.03] text-zinc-500 hover:text-zinc-300'}`}
            >
              {t('ach.reward.cape')}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((row) => {
            const { Icon } = row;
            const unlockedAt = unlocked[row.id];
            const justUnlocked = row.id === newestId?.id && Date.now() - latestUnlock < 7 * 86400000;
            return (
              <article
                key={row.id}
                className={`group relative overflow-hidden rounded-2xl border p-4 transition-colors ${
                  row.done ? 'border-cyan-200/30 bg-cyan-200/[.055]' : 'border-white/10 bg-white/[.025] hover:border-white/15'
                }`}
              >
                {row.done && (
                  <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-200/50 to-transparent" />
                )}
                <div className="flex items-start justify-between gap-3">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${row.done ? 'border-cyan-200/25 bg-cyan-200/15 text-cyan-100' : 'border-white/10 bg-white/5 text-zinc-500'}`}>
                    {row.done ? <Icon size={18} /> : <LockKeyhole size={16} />}
                  </span>
                  <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[8px] font-black uppercase tracking-[.12em] ${row.done ? 'bg-cyan-200/15 text-cyan-100' : 'bg-white/5 text-zinc-500'}`}>
                    {row.done ? <Check size={9} /> : null}
                    {rewardLabel(row.reward)}
                  </span>
                </div>

                <h4 className={`mt-3 flex items-center gap-2 text-sm font-bold ${row.done ? 'text-white' : 'text-zinc-300'}`}>
                  {row.title}
                  {justUnlocked && <span className="rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[.12em] text-emerald-200">{t('ach.new')}</span>}
                </h4>
                <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{row.desc}</p>

                <div className="mt-3 flex items-center justify-between gap-2 text-[10px]">
                  <span className={row.done ? 'font-bold text-cyan-100' : 'text-zinc-400'}>
                    {row.done ? t('ach.unlocked') : `${formatValue(row.metric, row.value)} / ${formatValue(row.metric, row.target)} ${t(METRIC_UNITS[row.metric])}`}
                  </span>
                  <span className="shrink-0 text-[9px] text-zinc-500">{row.done ? formatDate(unlockedAt) : `${Math.round(row.ratio * 100)}%`}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full ${row.done ? 'bg-[color:var(--accent-b)]' : 'bg-white/25'}`}
                    style={{ width: `${Math.max(row.done ? 100 : 3, row.ratio * 100)}%` }}
                  />
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="glass-card p-4 sm:p-5">
          <div className="mb-4">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-cyan-200/80">{t('card.profileStats')}</p>
            <h3 className="mt-1 text-lg font-bold">{t('card.playtimeByProfile')}</h3>
          </div>
          {trackedProfiles.length ? (
            <div className="space-y-4">
              {trackedProfiles.slice(0, 8).map((profile) => (
                <div key={profile.id}>
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="min-w-0 truncate font-semibold text-zinc-200">{profile.name}</span>
                    <span className="shrink-0 text-zinc-400">{formatTime(profile.seconds)}</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-[color:var(--accent-a)]" style={{ width: `${Math.max(4, (profile.seconds / maxProfileSeconds) * 100)}%` }} />
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-zinc-500">
                    <span>{t('card.sessions')}: {profile.sessions}</span>
                    {(profile.versions || []).map((version) => (
                      <span key={version.id}>{version.id} · {formatTime(version.seconds)}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500">{t('card.noProfileStats')}</p>
          )}
        </div>

        <div className="glass rounded-2xl p-4 sm:p-5">
          <div className="mb-4">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-cyan-200/80">{t('card.serverStats')}</p>
            <h3 className="mt-1 text-lg font-bold">{t('card.mostPlayedServers')}</h3>
          </div>
          {trackedServers.length ? (
            <ol className="space-y-2.5">
              {trackedServers.slice(0, 8).map((server, index) => (
                <li key={server.address} className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[.025] px-3 py-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/[.06] text-xs font-black text-cyan-100">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-200">{server.address}</span>
                  <span className="shrink-0 text-[10px] text-zinc-400">{t('card.serverSessions', { count: server.sessions })}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-zinc-500">{t('card.noServerStats')}</p>
          )}
        </div>
      </section>

      <p className="flex items-center gap-2 px-1 text-[10px] text-zinc-500">
        <Gamepad2 size={11} />
        {t('ach.hint')}
      </p>
    </section>
  );
}
