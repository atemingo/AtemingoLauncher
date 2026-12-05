import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check, Copy, Globe, Play, Plus, RefreshCw, Search, Star, Trash2, UserRound, Users, WifiOff,
} from 'lucide-react';
import { api } from '../lib/api';
import { isTauri } from '../lib/tauri';
import { serverStatus } from '../lib/serverStatus';
import { t } from '../lib/i18n';

const STORAGE_KEY = 'atemingo.myServers';

function readLocalServers() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .map((s) => ({
        id: String(s?.id || `${Date.now()}-${Math.random()}`),
        name: String(s?.name || '').trim(),
        ip: String(s?.ip || '').trim(),
        pinned: Boolean(s?.pinned),
        addedAt: Number(s?.addedAt) || 0,
      }))
      .filter((s) => s.name && s.ip);
  } catch {
    return [];
  }
}

function writeServers(list) {
  const raw = JSON.stringify(list);
  try {
    localStorage.setItem(STORAGE_KEY, raw);
  } catch {}
  if (isTauri()) {
    api.dpapiVaultSave('myServers', raw).catch(() => {});
  }
}

function StatusBadge({ status }) {
  if (!status) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[.12em] text-zinc-400">
        <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
        {t('mysrv.checking')}
      </span>
    );
  }
  if (!status.online) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-300/20 bg-red-400/10 px-2 py-0.5 text-[8.5px] font-black uppercase tracking-[.12em] text-red-200">
        <WifiOff size={10} />
        {t('srv.status.offline')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2 py-0.5 text-[8.5px] font-black uppercase tracking-[.12em] text-emerald-200">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
      {t('srv.status.online')}
      {status.players != null && status.max > 0 && (
        <span className="ml-0.5 inline-flex items-center gap-1 text-emerald-100">
          <Users size={9} />
          {status.players}/{status.max}
        </span>
      )}
    </span>
  );
}

export default function MyServers({ selected, onPlay, loading, embedded = false }) {
  const [servers, setServers] = useState(() => readLocalServers());
  const [name, setName] = useState('');
  const [ip, setIp] = useState('');
  const [query, setQuery] = useState('');
  const [statuses, setStatuses] = useState({});
  const [refreshing, setRefreshing] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [error, setError] = useState('');

  // DPAPI kasasından kayıtlı sunucuları geri yükle (localStorage boşsa).
  useEffect(() => {
    if (!isTauri()) return;
    api.dpapiVaultLoad('myServers')
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length && readLocalServers().length === 0) {
          setServers(parsed);
          try { localStorage.setItem(STORAGE_KEY, raw); } catch {}
        }
      })
      .catch(() => {});
  }, []);

  const refreshStatuses = async (list = servers) => {
    const ips = [...new Set(list.map((s) => s.ip).filter(Boolean))];
    if (!ips.length) return;
    setRefreshing(true);
    const entries = await Promise.all(
      ips.map(async (addr) => [addr, await serverStatus(addr).catch(() => ({ online: false }))]),
    );
    setStatuses(Object.fromEntries(entries));
    setRefreshing(false);
  };

  useEffect(() => {
    if (servers.length) refreshStatuses(servers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servers.length]);

  const addServer = (e) => {
    e.preventDefault();
    setError('');
    const cleanIp = ip.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    const cleanName = name.trim() || cleanIp;
    if (cleanIp.length < 3 || !/^[A-Za-z0-9._:-]+$/.test(cleanIp)) {
      setError(t('mysrv.invalidIp'));
      return;
    }
    if (servers.some((s) => s.ip.toLowerCase() === cleanIp.toLowerCase())) {
      setError(t('mysrv.duplicate'));
      return;
    }
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName.slice(0, 40),
      ip: cleanIp.slice(0, 128),
      pinned: false,
      addedAt: Date.now(),
    };
    const next = [entry, ...servers];
    setServers(next);
    writeServers(next);
    setName('');
    setIp('');
    serverStatus(entry.ip)
      .then((st) => setStatuses((prev) => ({ ...prev, [entry.ip]: st })))
      .catch(() => setStatuses((prev) => ({ ...prev, [entry.ip]: { online: false } })));
  };

  const togglePin = (id) => {
    const next = servers.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s));
    setServers(next);
    writeServers(next);
  };

  const removeServer = (id) => {
    const next = servers.filter((s) => s.id !== id);
    setServers(next);
    writeServers(next);
  };

  const copyIp = (srv) => {
    navigator.clipboard?.writeText(srv.ip).catch(() => {});
    setCopiedId(srv.id);
    setTimeout(() => setCopiedId((cur) => (cur === srv.id ? '' : cur)), 1600);
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...servers]
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.ip.toLowerCase().includes(q))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.addedAt - a.addedAt);
  }, [servers, query]);

  return (
    <div className={embedded ? 'flex flex-col gap-3' : 'flex h-full min-h-full flex-col gap-3.5 pb-4'}>
      {!embedded && (
        <div className="hero-panel relative flex shrink-0 flex-wrap items-center justify-between gap-4 overflow-hidden border border-white/10 px-5 py-4">
          <div className="relative z-[1] min-w-0">
            <p className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[.28em] text-amber-200/80">
              <Globe size={12} />
              {t('mysrv.eyebrow')}
            </p>
            <h2 className="mt-1 text-[clamp(20px,2.4vw,26px)] font-black tracking-tight">{t('srv.tabMyServers')}</h2>
            <p className="mt-1 max-w-xl text-[12px] text-zinc-400">
              {t('mysrv.desc')}
            </p>
          </div>

          <div className="relative z-[1] flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-bold uppercase tracking-[.14em] text-zinc-300">
              {t('mysrv.count', { n: servers.length })}
            </span>
            <span className="flex max-w-[220px] items-center gap-1.5 truncate rounded-full border border-cyan-200/20 bg-cyan-400/10 px-2.5 py-1 font-bold text-cyan-100">
              <UserRound size={11} />
              {selected?.name ?? t('srv.noProfile')}
            </span>
            <button
              type="button"
              onClick={() => refreshStatuses(servers)}
              disabled={refreshing || !servers.length}
              className="flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 font-bold uppercase tracking-[.14em] text-emerald-100 transition hover:bg-emerald-400/15 disabled:opacity-45"
            >
              <RefreshCw size={11} className={refreshing ? 'animate-spin' : ''} />
              {t('srv.status.refresh')}
            </button>
          </div>
        </div>
      )}

      {embedded && servers.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-0.5 text-[10px]">
          <span className="font-bold uppercase tracking-[.14em] text-zinc-400">
            {t('mysrv.savedCount', { n: servers.length })}
          </span>
          <button
            type="button"
            onClick={() => refreshStatuses(servers)}
            disabled={refreshing}
            className="flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 font-bold uppercase tracking-[.14em] text-emerald-100 transition hover:bg-emerald-400/15 disabled:opacity-45"
          >
            <RefreshCw size={11} className={refreshing ? 'animate-spin' : ''} />
            {t('srv.status.refresh')}
          </button>
        </div>
      )}

      {!embedded && !selected && (
        <p className="rounded-xl border border-amber-300/20 bg-amber-400/10 px-4 py-2.5 text-[12px] text-amber-100">
          {t('srv.noProfile')}
        </p>
      )}

      {/* Yeni Sunucu Ekleme Kartı */}
      <form onSubmit={addServer} className="glass-card flex flex-wrap items-center gap-2.5 p-3.5">
        <input
          value={name}
          onChange={(e) => { setName(e.target.value); setError(''); }}
          maxLength={40}
          placeholder={t('mysrv.namePh')}
          className="field min-w-[160px] flex-1"
        />
        <input
          value={ip}
          onChange={(e) => { setIp(e.target.value); setError(''); }}
          maxLength={128}
          placeholder={t('mysrv.ipPh')}
          className="field min-w-[200px] flex-[1.4]"
        />
        <button
          type="submit"
          disabled={ip.trim().length < 3}
          className="btn btn-primary h-10 shrink-0 !px-4 !py-0 text-[11px] font-black uppercase tracking-[.12em] disabled:opacity-40"
        >
          <Plus size={14} />
          {t('mysrv.addBtn')}
        </button>
      </form>

      {error && (
        <p className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
          {error}
        </p>
      )}

      {servers.length > 3 && (
        <div className="relative">
          <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('mysrv.searchPh')}
            className="field w-full !pl-8 text-xs"
          />
        </div>
      )}

      {visible.length === 0 ? (
        <div className="glass-card flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[.04] text-[color:var(--accent-b)]">
            <Globe size={22} />
          </span>
          <p className="text-sm font-bold text-white">
            {servers.length === 0 ? t('mysrv.empty') : t('mysrv.noMatch')}
          </p>
          <p className="max-w-sm text-xs text-zinc-400">
            {t('mysrv.emptyDesc')}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visible.map((srv) => {
            const st = statuses[srv.ip];
            return (
              <motion.div
                key={srv.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-card flex flex-wrap items-center gap-3.5 p-3.5 transition hover:border-white/20"
              >
                <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-black/40">
                  {st?.icon ? (
                    <img src={st.icon} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Globe size={20} className="text-[color:var(--accent-b)]" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-black text-white">{srv.name}</p>
                    <StatusBadge status={st} />
                    {st?.version && (
                      <span className="rounded-full border border-white/10 bg-white/[.04] px-2 py-0.5 text-[9px] font-semibold text-zinc-400">
                        {st.version}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs font-semibold text-zinc-400">{srv.ip}</p>
                  {st?.motd && (
                    <p className="mt-0.5 truncate text-[10.5px] text-zinc-500">{st.motd}</p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => togglePin(srv.id)}
                    title={srv.pinned ? t('mysrv.unpin') : t('mysrv.pin')}
                    className={`grid h-9 w-9 place-items-center rounded-xl border transition ${
                      srv.pinned
                        ? 'border-amber-300/35 bg-amber-400/15 text-amber-200'
                        : 'border-white/10 bg-white/[.04] text-zinc-400 hover:bg-white/[.09] hover:text-amber-200'
                    }`}
                  >
                    <Star size={14} fill={srv.pinned ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => copyIp(srv)}
                    title={t('mysrv.copyIp')}
                    className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[.04] text-zinc-300 transition hover:bg-white/[.09] hover:text-white"
                  >
                    {copiedId === srv.id ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeServer(srv.id)}
                    title={t('mysrv.delete')}
                    className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[.04] text-zinc-400 transition hover:border-rose-400/35 hover:bg-rose-500/15 hover:text-rose-200"
                  >
                    <Trash2 size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={!selected || loading}
                    onClick={() => onPlay?.(selected.id, srv.ip)}
                    className="btn btn-primary h-9 !px-3.5 !py-0 text-[11px] font-black uppercase tracking-[.1em] disabled:opacity-40"
                  >
                    <Play size={12} fill="currentColor" />
                    {t('mysrv.connect')}
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
