import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Globe, Play, RefreshCw, ShieldCheck, Signal, UserRound, Users, WifiOff, Zap } from 'lucide-react';
import { t } from '../lib/i18n';
import { api } from '../lib/api';
import { getSettings } from '../lib/settings';
import { normalizeStatus, serverStatus } from '../lib/serverStatus';
import MyServers from './MyServers';

// Sunucu listesi arkadaş sunucusunun /config cevabından (yönetim paneli) gelir;
// panelde eklenen/silinen sunucu burada anında görünür. Sunucuya ulaşılamazsa
// sitedeki updates/servers.json, o da yoksa yerleşik liste kullanılır.
const FALLBACK_SERVERS = [{ name: 'TR CENTRAL', ip: 'trcentral.net' }];

function cleanServers(list) {
  return (Array.isArray(list) ? list : [])
    .map((s) => ({
      name: String(s?.name || '').trim(),
      ip: String(s?.ip || '').trim(),
      icon: String(s?.icon || '').trim(),
    }))
    .filter((s) => s.name && s.ip);
}

function StatusPill({ status }) {
  if (!status) {
    return (
      <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[8px] font-black uppercase tracking-[.14em] text-zinc-400">
        <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
        {t('srv.status.unknown')}
      </span>
    );
  }
  if (!status.online) {
    return (
      <span className="flex items-center gap-1.5 rounded-full border border-red-300/20 bg-red-400/10 px-2 py-0.5 text-[8px] font-black uppercase tracking-[.14em] text-red-200">
        <WifiOff size={10} />
        {t('srv.status.offline')}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2 py-0.5 text-[8px] font-black uppercase tracking-[.14em] text-emerald-200">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,.9)]" />
      {t('srv.status.online')}
    </span>
  );
}

function ServerLogo({ s, status }) {
  const src = status?.icon || s.icon;
  if (src) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-inset ring-white/15"
      />
    );
  }
  return (
    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,color-mix(in_srgb,var(--accent-a)_55%,transparent),color-mix(in_srgb,var(--accent-b)_35%,transparent))] text-white ring-1 ring-inset ring-white/20">
      <span className="text-[16px] font-black">{(s.name || '?').slice(0, 1).toUpperCase()}</span>
    </span>
  );
}

function ConnectButton({ ip, selected, loading, onPlay }) {
  return (
    <button
      onClick={() => onPlay(selected.id, ip)}
      disabled={!selected || loading}
      className="flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[color:var(--accent-a)] px-3.5 text-[10px] font-black uppercase tracking-[.14em] text-[color:var(--accent-ink)] ring-1 ring-inset ring-white/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Play size={12} fill="currentColor" />
      {t('srv.connect')}
    </button>
  );
}

function ServerRow({ s, status, selected, loading, onPlay }) {
  const motd = status?.motd?.trim();
  return (
    <motion.div whileHover={{ y: -1 }} className="glass-card relative overflow-hidden">
      <div className="flex min-h-[76px] items-center gap-3 px-3.5 py-3">
        <ServerLogo s={s} status={status} />

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <p className="truncate text-[14px] font-black tracking-tight text-white">{s.name}</p>
            <span className="hidden shrink-0 rounded-full border border-white/10 bg-white/5 px-1.5 py-px text-[7px] font-black uppercase tracking-[.14em] text-zinc-400 sm:inline">
              {t('srv.partner')}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-zinc-400">{motd || s.ip}</p>
          {motd && (
            <p className="mt-0.5 truncate font-mono text-[9px] tracking-wide text-zinc-500">{s.ip}</p>
          )}
        </div>

        <div className="hidden shrink-0 items-center gap-1.5 md:flex">
          <StatusPill status={status} />
          {status?.online && status.max > 0 && (
            <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[9px] font-bold text-zinc-200">
              <Users size={10} className="text-cyan-200/80" />
              {status.players}/{status.max}
            </span>
          )}
          {status?.online && status.version && (
            <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[9px] font-bold text-zinc-300">
              {status.version}
            </span>
          )}
        </div>
        <div className="shrink-0 md:hidden">
          <StatusPill status={status} />
        </div>

        <ConnectButton ip={s.ip} selected={selected} loading={loading} onPlay={onPlay} />
      </div>
    </motion.div>
  );
}

export default function Servers({ selected, onPlay, loading, previewStatus, remote }) {
  const [tab, setTab] = useState('partner');
  const [servers, setServers] = useState(null);
  const [statuses, setStatuses] = useState({});
  const [refreshing, setRefreshing] = useState(false);

  const remoteServers = Array.isArray(remote?.servers) ? remote.servers : null;
  const remoteKey = remoteServers ? JSON.stringify(remoteServers) : '';

  useEffect(() => {
    if (remoteServers) {
      setServers(cleanServers(remoteServers));
      return undefined;
    }
    let alive = true;
    (async () => {
      try {
        const c = await api.serverConfig(getSettings().friendServer);
        if (Array.isArray(c?.servers)) {
          if (alive) setServers(cleanServers(c.servers));
          return;
        }
      } catch {}
      try {
        const j = await api.serverList();
        if (alive) setServers(cleanServers(j?.servers).length ? cleanServers(j.servers) : FALLBACK_SERVERS);
      } catch {
        if (alive) setServers(FALLBACK_SERVERS);
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteKey]);

  async function loadStatuses(list) {
    const ips = [...new Set((list || []).map((s) => s.ip).filter(Boolean))];
    if (!ips.length) return;
    setRefreshing(true);
    const entries = await Promise.all(
      ips.map(async (ip) => {
        const value = previewStatus
          ? normalizeStatus(previewStatus[ip])
          : await serverStatus(ip).catch(() => null);
        return [ip, value];
      }),
    );
    setStatuses(Object.fromEntries(entries));
    setRefreshing(false);
  }

  useEffect(() => {
    if (servers) loadStatuses(servers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servers, previewStatus]);

  return (
    <div className="flex h-full min-h-full flex-col gap-3.5 pb-4">
      <div className="hero-panel relative flex shrink-0 flex-wrap items-center justify-between gap-4 overflow-hidden border border-white/10 px-5 py-4">
        <div className="relative z-[1] min-w-0">
          <p className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[.28em] text-cyan-200/75">
            <Signal size={12} />
            {t('srv.network')}
          </p>
          <h2 className="mt-1 text-[clamp(20px,2.4vw,26px)] font-black tracking-tight">{t('srv.title')}</h2>
          <p className="mt-1 max-w-xl text-[12px] text-zinc-400">{t('srv.desc')}</p>
        </div>

        <div className="relative z-[1] flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="flex max-w-[220px] items-center gap-1.5 truncate rounded-full border border-cyan-200/20 bg-cyan-400/10 px-2.5 py-1 font-bold text-cyan-100">
            <UserRound size={11} />
            {selected?.name ?? t('srv.noProfile')}
          </span>
          {tab === 'partner' && (
            <>
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-bold uppercase tracking-[.14em] text-zinc-300">
                {servers?.length ?? 0} {t('srv.servers')}
              </span>
              <button
                type="button"
                onClick={() => loadStatuses(servers)}
                disabled={refreshing || !servers}
                className="flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 font-bold uppercase tracking-[.14em] text-emerald-100 transition hover:bg-emerald-400/15 disabled:opacity-50"
              >
                <RefreshCw size={11} className={refreshing ? 'animate-spin' : ''} />
                {t('srv.status.refresh')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Alt sayfa sekmeleri: Partner Sunucular | MyServers */}
      <div className="flex shrink-0 items-center gap-1.5 self-start rounded-2xl border border-white/10 bg-white/[.03] p-1">
        <button
          type="button"
          onClick={() => setTab('partner')}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-black uppercase tracking-[.12em] transition ${
            tab === 'partner'
              ? 'bg-[color:var(--accent-a)] text-[color:var(--accent-ink)] shadow-[0_0_16px_var(--accent-glow)]'
              : 'text-zinc-400 hover:bg-white/[.05] hover:text-white'
          }`}
        >
          <Signal size={13} />
          {t('srv.tabPartner')}
        </button>
        <button
          type="button"
          onClick={() => setTab('myservers')}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-black uppercase tracking-[.12em] transition ${
            tab === 'myservers'
              ? 'bg-[color:var(--accent-a)] text-[color:var(--accent-ink)] shadow-[0_0_16px_var(--accent-glow)]'
              : 'text-zinc-400 hover:bg-white/[.05] hover:text-white'
          }`}
        >
          <Globe size={13} />
          {t('srv.tabMyServers')}
        </button>
      </div>

      {!selected && (
        <p className="rounded-xl border border-amber-300/20 bg-amber-400/10 px-4 py-2.5 text-[12px] text-amber-100">{t('srv.noProfile')}</p>
      )}

      {tab === 'myservers' ? (
        <MyServers embedded selected={selected} onPlay={onPlay} loading={loading} />
      ) : (
        <>
          {servers === null ? (
            <div className="space-y-2.5">
              <div className="glass-card h-[76px] animate-pulse" />
              <div className="glass-card h-[76px] animate-pulse" />
              <div className="glass-card h-[76px] animate-pulse" />
            </div>
          ) : servers.length === 0 ? (
            <div className="glass-card p-10 text-center text-zinc-400">{t('srv.empty')}</div>
          ) : (
            <div className="shrink-0 space-y-2.5">
              {servers.map((s) => (
                <ServerRow
                  key={`${s.name}-${s.ip}`}
                  s={s}
                  status={statuses[s.ip]}
                  selected={selected}
                  loading={loading}
                  onPlay={onPlay}
                />
              ))}
            </div>
          )}

          <div className="mt-1 grid shrink-0 gap-2.5 pt-1 sm:grid-cols-3">
            {[
              { icon: Zap, title: t('srv.oneClick'), desc: t('srv.oneClickDesc') },
              { icon: UserRound, title: t('srv.withProfile'), desc: t('srv.withProfileDesc') },
              { icon: ShieldCheck, title: t('srv.secureSession'), desc: t('srv.secureSessionDesc') },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="glass-card flex items-start gap-2.5 p-3.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[.05] text-cyan-200/90 ring-1 ring-inset ring-white/10">
                  <Icon size={14} strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-zinc-100">{title}</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-zinc-500">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
