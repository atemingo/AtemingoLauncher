import { motion } from 'framer-motion';
import { Compass, Home, Layers, Puzzle, Server, Settings, Shirt, ChevronDown, Play, Award } from 'lucide-react';
import { t } from '../lib/i18n';
import { useOwnAvatar } from '../lib/avatarCache';

const leftItems = [
  { id: 'home', Icon: Home },
  { id: 'versions', Icon: Layers },
  { id: 'mods', Icon: Puzzle },
  { id: 'discover', Icon: Compass },
];

const rightItems = [
  { id: 'servers', Icon: Server },
  { id: 'cape', Icon: Shirt },
  { id: 'card', Icon: Award },
  { id: 'settings', Icon: Settings },
];

const labels = () => ({
  home: t('nav.home'),
  versions: t('nav.profiles'),
  mods: t('nav.content'),
  discover: t('nav.modrinth'),
  servers: t('nav.servers'),
  cape: t('nav.cape'),
  card: t('nav.card'),
  settings: t('nav.settings'),
});

function DockItem({ id, page, onNavigate, Icon }) {
  const active = page === id;
  return (
    <button
      type="button"
      onClick={() => onNavigate(id)}
      title={labels()[id]}
      aria-current={active ? 'page' : undefined}
      className={`flex h-[54px] w-[58px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl border transition-all ${
        active
          ? 'border-white/15 bg-white/10 text-white shadow-[0_0_16px_var(--accent-glow)]'
          : 'border-transparent text-zinc-400 hover:border-white/10 hover:bg-white/5 hover:text-white'
      }`}
    >
      <Icon size={16} strokeWidth={1.8} />
      <span className="max-w-full truncate px-0.5 text-[9px] leading-none">{labels()[id]}</span>
    </button>
  );
}

export default function PlayBar({
  profiles, selectedId, onSelect, loading, error, progress, running,
  account, onAccountClick, onPlay, page, onNavigate,
}) {
  const selected = profiles?.find((profile) => profile.id === selectedId);
  const initial = account?.name?.[0]?.toUpperCase() ?? 'M';
  const ownAvatar = useOwnAvatar(account?.name);

  return (
    <footer className="relative z-20 shrink-0 px-3 pb-3 pt-1 sm:px-5">
      {error && (
        <p role="status" className="absolute bottom-full right-5 mb-2 max-w-md rounded-lg bg-red-500/15 px-3 py-2 text-xs text-red-200">
          {error}
        </p>
      )}
      {!error && loading && progress && (
        <p role="status" className="absolute bottom-full right-5 mb-2 max-w-md rounded-lg bg-white/10 px-3 py-2 text-xs text-zinc-200">
          {progress}
        </p>
      )}

      {page === 'home' ? (
      <div className="glass mx-auto flex min-h-[72px] w-full max-w-[480px] items-center gap-2 rounded-2xl border border-white/20 bg-[#232323]/90 p-2 shadow-[0_14px_50px_rgba(0,0,0,0.45)] backdrop-blur-2xl">
        <button
          type="button"
          onClick={onAccountClick}
          title={account?.name ?? t('acc.pick')}
          className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-white/5 font-bold text-white"
        >
          {ownAvatar ? (
            <img src={ownAvatar} alt="" className="h-full w-full object-cover" draggable={false} />
          ) : account?.kind === 'microsoft' ? (
            <img src={`https://mc-heads.net/avatar/${encodeURIComponent(account.name)}/64`} alt="" className="h-full w-full" style={{ imageRendering: 'pixelated' }} draggable={false} />
          ) : initial}
        </button>
        <div className="relative min-w-0 flex-1">
          <select
            aria-label={t('nav.profiles')}
            value={selectedId ?? ''}
            onChange={(event) => onSelect(event.target.value)}
            disabled={!profiles?.length}
            style={{ colorScheme: 'dark' }}
            className="h-11 w-full appearance-none rounded-xl border border-white/10 bg-white/5 py-1 pl-3 pr-7 text-xs font-semibold text-white outline-none hover:bg-white/10 focus:border-cyan-200/50 disabled:opacity-40 [&>option]:bg-[color:var(--surface)] [&>option]:text-white"
          >
            {(profiles ?? []).map((profile) => (
              <option key={profile.id} value={profile.id}>{profile.name} · {profile.mc_version}</option>
            ))}
          </select>
          <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
        </div>
        <motion.button
          type="button"
          onClick={() => (account ? onPlay(selectedId) : onAccountClick())}
          disabled={running || (!loading && !selectedId)}
          whileHover={{ y: -2, filter: 'brightness(1.08)' }}
          whileTap={{ scale: 0.96 }}
          className="wave flex h-[54px] w-[140px] shrink-0 flex-col items-center justify-center rounded-xl text-[color:var(--accent-ink)] shadow-[0_0_26px_var(--accent-glow)] transition-shadow hover:shadow-[0_0_34px_var(--accent-glow)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="flex items-center gap-2 text-sm font-black tracking-[.12em]">
            {!running && !loading && <Play size={14} fill="currentColor" />}
            {running ? t('play.inGame') : loading ? (progress ? t('play.installing') : t('play.starting')) : t('play.play')}
          </span>
          <span className="max-w-[128px] truncate text-[9px] font-semibold opacity-70">
            {selected ? `${selected.name} · ${selected.mc_version}` : t('dash.noProfile')}
          </span>
        </motion.button>
      </div>
      ) : (
      <nav aria-label="Launcher navigation" className="glass mx-auto flex min-h-[76px] w-full max-w-[920px] items-center justify-start gap-1.5 overflow-x-auto rounded-2xl border border-white/15 bg-[#232323]/92 px-2.5 shadow-[0_14px_50px_rgba(0,0,0,0.45)] backdrop-blur-2xl sm:justify-center sm:gap-2 sm:px-4">
        <div className="flex items-center gap-0.5 sm:gap-1">
          {leftItems.map((item) => <DockItem key={item.id} {...item} page={page} onNavigate={onNavigate} />)}
        </div>

        <div className="mx-1 h-9 w-px shrink-0 bg-white/10 sm:mx-2" />

        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <div className="relative hidden min-w-0 sm:block">
            <select
              aria-label={t('nav.profiles')}
              value={selectedId ?? ''}
              onChange={(event) => onSelect(event.target.value)}
              disabled={!profiles?.length}
              style={{ colorScheme: 'dark' }}
              className="h-10 w-[132px] appearance-none truncate rounded-lg border border-white/10 bg-white/5 py-2 pl-3 pr-7 text-xs text-zinc-200 outline-none transition-colors hover:bg-white/10 focus:border-accent-500 disabled:opacity-40 [&>option]:bg-[color:var(--surface)] [&>option]:text-white"
            >
              {(profiles ?? []).map((profile) => (
                <option key={profile.id} value={profile.id}>{profile.name} · {profile.mc_version}</option>
              ))}
            </select>
            <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          </div>

          <motion.button
            type="button"
            onClick={() => (account ? onPlay(selectedId) : onAccountClick())}
            disabled={running || (!loading && !selectedId)}
            whileHover={{ y: -2, filter: 'brightness(1.08)' }}
            whileTap={{ scale: 0.96 }}
            title={selected ? `${selected.name} · ${selected.mc_version}` : t('play.start')}
            className="flex h-[58px] w-[112px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-gradient-to-b from-accent-300 to-cyan-400 text-[#062016] shadow-[0_0_24px_var(--accent-glow)] transition-shadow hover:shadow-[0_0_30px_var(--accent-glow)] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[126px]"
          >
            <span className="flex items-center gap-1.5 text-[13px] font-black tracking-[0.12em]">
              {!running && !loading && <Play size={13} fill="currentColor" />}
              {running ? t('play.inGame') : loading ? (progress ? t('play.installing') : t('play.starting')) : t('play.play')}
            </span>
            <span className="max-w-[108px] truncate text-[9px] font-semibold opacity-70">
              {selected ? `${selected.name} · ${selected.mc_version}` : t('dash.noProfile')}
            </span>
          </motion.button>
        </div>

        <div className="mx-1 h-9 w-px shrink-0 bg-white/10 sm:mx-2" />

        <div className="flex items-center gap-0.5 sm:gap-1">
          {rightItems.map((item) => <DockItem key={item.id} {...item} page={page} onNavigate={onNavigate} />)}
        </div>

        <div className="mx-1 h-9 w-px shrink-0 bg-white/10" />

        <button
          type="button"
          onClick={onAccountClick}
          title={account?.name ?? t('acc.pick')}
          aria-label={account?.name ?? t('acc.pick')}
          className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-white/5 font-bold text-white transition-colors hover:bg-white/10"
        >
          {ownAvatar ? (
            <img src={ownAvatar} alt="" className="h-full w-full object-cover" draggable={false} />
          ) : account?.kind === 'microsoft' ? (
            <img src={`https://mc-heads.net/avatar/${encodeURIComponent(account.name)}/64`} alt="" className="h-full w-full" style={{ imageRendering: 'pixelated' }} draggable={false} />
          ) : initial}
        </button>
      </nav>
        )}
    </footer>
  );
}
