import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Puzzle, Search, SlidersHorizontal, ToggleLeft, Shield, ShieldAlert, ShieldCheck, RefreshCw, GitCompareArrows, HardDrive, Download, ArrowRight } from 'lucide-react';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { SkeletonCards } from '../components/Skeleton';
import ModThumb from '../components/ModThumb';
import { applyModUpdate, checkModUpdates } from '../lib/modUpdates';

const FILTERS = (counts = {}) => [
  { id: 'all', label: t('mods.all'), count: counts.all },
  { id: 'on', label: t('mods.on'), count: counts.on },
  { id: 'off', label: t('mods.off'), count: counts.off },
];

export default function Mods({ rootDir, onRefresh, previewMods, previewUpdates, selected }) {
  const [mods, setMods] = useState(previewMods ?? null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [err, setErr] = useState('');
  const [scanResults, setScanResults] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [conflictResults, setConflictResults] = useState(null);
  const [checkingConflicts, setCheckingConflicts] = useState(false);
  const [conflictError, setConflictError] = useState('');
  const [updates, setUpdates] = useState(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const [updateBusy, setUpdateBusy] = useState({});
  const [bulk, setBulk] = useState(null);
  const [flash, setFlash] = useState('');

  async function load() {
    try {
      setMods(await api.mods(rootDir));
    } catch (e) {
      setErr(String(e));
    }
  }

  useEffect(() => {
    setScanResults(null);
    setScanError('');
    setConflictResults(null);
    setConflictError('');
    setUpdates(null);
    setUpdateError('');
    setFlash('');
    if (previewMods) {
      setMods(previewMods);
      return;
    }
    if (rootDir) load();
  }, [rootDir, previewMods]);

  async function toggle(m) {
    if (previewMods) {
      setMods((current) => current.map((item) => item.file === m.file ? { ...item, enabled: !item.enabled } : item));
      return;
    }
    try {
      await api.toggleMod(rootDir, m.file, !m.enabled);
      await load();
      setScanResults(null);
      setConflictResults(null);
      setUpdates(null);
      onRefresh?.();
    } catch (e) {
      setErr(String(e));
    }
  }

  async function scan() {
    if (previewMods) return;
    setScanning(true);
    setScanError('');
    try {
      setScanResults(await api.scanMods(rootDir));
    } catch (e) {
      setScanError(String(e));
    } finally {
      setScanning(false);
    }
  }

  async function checkConflicts() {
    if (previewMods) return;
    setCheckingConflicts(true);
    setConflictError('');
    try {
      setConflictResults(await api.checkModConflicts(rootDir));
    } catch (e) {
      setConflictError(String(e));
    } finally {
      setCheckingConflicts(false);
    }
  }

  async function checkUpdates() {
    setFlash('');
    setUpdateError('');
    if (previewMods) {
      setUpdates(
        previewUpdates ?? {
          updates: [
            { file: 'sodium-fabric-0.5.11+mc1.20.1.jar', name: 'Sodium', current: '0.5.11', latest: '0.6.9', enabled: true },
            { file: 'lithium-fabric-0.13.0+mc1.21.1.jar', name: 'Lithium', current: '0.13.0', latest: '0.14.3', enabled: true },
          ],
          checked: 3,
          skipped: 1,
          failed: 0,
          total: 6,
        },
      );
      return;
    }
    if (!rootDir || !selected) return;
    setCheckingUpdates(true);
    try {
      setUpdates(await checkModUpdates(mods, selected));
    } catch (e) {
      setUpdateError(String(e));
    } finally {
      setCheckingUpdates(false);
    }
  }

  function dropUpdate(file) {
    setUpdates((current) =>
      current ? { ...current, updates: current.updates.filter((item) => item.file !== file) } : current,
    );
  }

  async function applyOne(update) {
    if (previewMods) {
      dropUpdate(update.file);
      setFlash(t('mods.updates.doneOne', { name: update.name }));
      return;
    }
    setUpdateBusy((current) => ({ ...current, [update.file]: true }));
    setUpdateError('');
    try {
      await applyModUpdate(rootDir, update);
      dropUpdate(update.file);
      await load();
      onRefresh?.();
      setFlash(t('mods.updates.doneOne', { name: update.name }));
    } catch (e) {
      setUpdateError(String(e));
    } finally {
      setUpdateBusy((current) => {
        const next = { ...current };
        delete next[update.file];
        return next;
      });
    }
  }

  async function applyAll() {
    const list = updates?.updates ?? [];
    if (!list.length || bulk) return;
    setUpdateError('');
    setFlash('');
    if (previewMods) {
      setUpdates({ ...updates, updates: [] });
      setFlash(t(list.length === 1 ? 'mods.updates.doneManyOne' : 'mods.updates.doneMany', { n: list.length }));
      return;
    }
    setBulk({ done: 0, total: list.length });
    let done = 0;
    for (const update of list) {
      try {
        await applyModUpdate(rootDir, update);
        dropUpdate(update.file);
        done += 1;
        setBulk({ done, total: list.length });
      } catch (e) {
        setUpdateError(String(e));
        break;
      }
    }
    await load();
    onRefresh?.();
    setBulk(null);
    if (done) setFlash(t(done === 1 ? 'mods.updates.doneManyOne' : 'mods.updates.doneMany', { n: done }));
  }

  const shown = useMemo(() => {
    if (!mods) return [];
    const searchTerm = query.trim().toLowerCase();
    return mods.filter((mod) => {
      const matchesFilter = filter === 'all' || mod.enabled === (filter === 'on');
      const matchesQuery = !searchTerm || `${mod.name} ${mod.file}`.toLowerCase().includes(searchTerm);
      return matchesFilter && matchesQuery;
    });
  }, [mods, filter, query]);

  const counts = useMemo(() => {
    const list = mods || [];
    const on = list.filter((m) => m.enabled).length;
    return { all: list.length, on, off: list.length - on };
  }, [mods]);

  const updateMap = useMemo(
    () => new Map((updates?.updates ?? []).map((item) => [item.file, item])),
    [updates],
  );

  if (!mods) {
    return (
      <div className="flex flex-col gap-3">
        <SkeletonCards count={8} className="h-16" />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-4">
      <header className="relative overflow-hidden rounded-2xl border border-white/10 hero-panel px-5 py-5">
        <div className="absolute -right-8 -top-20 h-48 w-48 rounded-full border border-white/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[color:var(--muted)]">{t('mods.eyebrow')}</p>
            <h2 className="mt-2 flex items-center gap-2.5 text-2xl font-black">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color:var(--accent-a)] text-[color:var(--accent-ink)] shadow-[0_10px_24px_-16px_rgba(12,17,22,.9)]">
                <Puzzle size={18} strokeWidth={2.4} />
              </span>
              {t('nav.content')}
            </h2>
            <p className="mt-1 text-sm text-zinc-400">{t('mods.desc')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.03] px-3 py-2 text-xs text-zinc-300">
              <ToggleLeft size={16} className="text-[color:var(--accent-b)]" />
              {t('mods.count', { total: mods.length, on: mods.filter((m) => m.enabled).length })}
            </span>
            <span className="hidden items-center gap-2 rounded-xl border border-white/10 bg-white/[.03] px-3 py-2 text-xs text-zinc-400 sm:flex">
              <HardDrive size={15} className="text-[color:var(--muted)]" />
              {(mods.reduce((sum, m) => sum + m.size, 0) / (1024 * 1024)).toFixed(0)} MB
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={checkUpdates}
              disabled={checkingUpdates || (!previewMods && (!selected || selected.loader === 'vanilla'))}
              title={!previewMods && selected?.loader === 'vanilla' ? t('mods.updates.vanillaHint') : undefined}
              className="flex items-center gap-2 rounded-xl border border-amber-300/20 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-100 transition hover:bg-amber-400/15 disabled:opacity-50"
            >
              {checkingUpdates ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />}
              {checkingUpdates ? t('mods.updates.running') : t('mods.updates.button')}
            </button>
            <button
              type="button"
              onClick={checkConflicts}
              disabled={checkingConflicts || Boolean(previewMods)}
              className="flex items-center gap-2 rounded-xl border border-cyan-300/15 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-400/15 disabled:opacity-50"
            >
              {checkingConflicts ? <RefreshCw size={14} className="animate-spin" /> : <GitCompareArrows size={14} />}
              {checkingConflicts ? t('mods.conflicts.running') : t('mods.conflicts.button')}
            </button>
            <button
              type="button"
              onClick={scan}
              disabled={scanning || Boolean(previewMods)}
              className="flex items-center gap-2 rounded-xl border border-emerald-300/15 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-400/15 disabled:opacity-50"
            >
              {scanning ? <RefreshCw size={14} className="animate-spin" /> : <Shield size={14} />}
              {scanning ? t('mods.scan.running') : t('mods.scan.button')}
            </button>
          </div>
        </div>
      </header>

      {updates && (
        <section className="overflow-hidden rounded-2xl border border-amber-300/20 bg-amber-400/[.04]">
          <div className="flex flex-wrap items-center gap-3 border-b border-white/[.06] px-4 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-300/15 text-amber-100">
              <Download size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-amber-50">{t('mods.updates.title')}</h3>
              <p className="mt-0.5 text-[11px] leading-relaxed text-amber-100/60">{t('mods.updates.desc')}</p>
            </div>
            <span className="rounded-full border border-amber-200/25 bg-amber-300/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-[.12em] text-amber-100">
              {t(updates.updates.length === 1 ? 'mods.updates.foundOne' : 'mods.updates.found', { n: updates.updates.length })}
            </span>
            {updates.updates.length > 0 && (
              <button
                type="button"
                onClick={applyAll}
                disabled={Boolean(bulk)}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-amber-300 px-3 text-[10px] font-black uppercase tracking-[.1em] text-[#2a1c04] transition hover:brightness-110 disabled:opacity-60"
              >
                {bulk ? <RefreshCw size={12} className="animate-spin" /> : <Download size={12} />}
                {bulk ? t('mods.updates.bulk', { done: bulk.done, total: bulk.total }) : t('mods.updates.applyAll')}
              </button>
            )}
          </div>
          {updates.updates.length === 0 ? (
            <p className="px-4 py-4 text-xs font-semibold text-emerald-200">{t('mods.updates.none')}</p>
          ) : (
            <div className="divide-y divide-white/[.05]">
              {updates.updates.map((update) => (
                <div key={update.file} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-100">{update.name}</span>
                  <span className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-500">
                    v{update.current}
                    <ArrowRight size={11} className="text-amber-200/70" />
                    <span className="font-bold text-amber-100">v{update.latest}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => applyOne(update)}
                    disabled={Boolean(updateBusy[update.file]) || Boolean(bulk)}
                    className="flex h-8 items-center gap-1.5 rounded-lg border border-amber-200/25 bg-amber-300/10 px-3 text-[10px] font-bold text-amber-100 transition hover:bg-amber-300/20 disabled:opacity-50"
                  >
                    {updateBusy[update.file] ? <RefreshCw size={12} className="animate-spin" /> : <Download size={12} />}
                    {updateBusy[update.file] ? t('mods.updates.updating') : t('mods.updates.apply')}
                  </button>
                </div>
              ))}
            </div>
          )}
          {(updates.skipped > 0 || updates.failed > 0) && (
            <p className="px-4 pb-3 text-[10px] text-amber-100/50">
              {t('mods.updates.skipped', { n: updates.skipped + updates.failed })}
            </p>
          )}
        </section>
      )}

      <div className="glass flex flex-wrap items-center gap-2 rounded-2xl p-2.5">
        <div className="mr-1 flex items-center gap-2 px-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          <SlidersHorizontal size={14} /> {t('mods.filter')}
        </div>
        {FILTERS(counts).map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              filter === f.id
                ? 'bg-[color:var(--accent-a)] text-[color:var(--accent-ink)]'
                : 'bg-white/5 text-zinc-300 hover:bg-white/10'
            }`}
          >
            {f.label}
            <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-black ${filter === f.id ? 'bg-white/[.06] text-[color:var(--accent-ink)]' : 'bg-white/[.06] text-zinc-500'}`}>
              {f.count}
            </span>
          </button>
        ))}
        <div className="relative ml-auto hidden min-w-[180px] sm:block">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t('mods.search')} placeholder={t('mods.search')} className="w-full rounded-xl border border-white/5 bg-white/[.03] py-2 pl-9 pr-3 text-xs text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[color:var(--accent-a)]" />
        </div>
      </div>

      {err && <p className="text-sm text-red-300">{err}</p>}
      {flash && <p className="text-xs font-semibold text-emerald-300">{flash}</p>}
      {updateError && <p role="alert" className="text-sm text-red-300">{updateError}</p>}
      {scanError && <p role="alert" className="text-sm text-red-300">{scanError}</p>}
      {conflictError && <p role="alert" className="text-sm text-red-300">{conflictError}</p>}
      {conflictResults && (
        <section className="glass space-y-3 rounded-2xl p-4">
          <div className="flex items-start gap-3">
            <GitCompareArrows size={18} className="mt-0.5 shrink-0 text-cyan-200" />
            <div>
              <h3 className="text-sm font-bold">{t('mods.conflicts.title')}</h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t('mods.conflicts.caveat')}</p>
            </div>
          </div>
          <div className="space-y-2">
            {conflictResults.map((result) => {
              const risky = result.issues.length > 0;
              return (
                <div key={result.file} className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 ${!result.checked ? 'border-white/10 bg-white/5 text-zinc-300' : risky ? 'border-amber-300/20 bg-amber-400/10 text-amber-100' : 'border-emerald-300/15 bg-emerald-400/5 text-emerald-100'}`}>
                  {!result.checked ? <Shield size={15} /> : risky ? <ShieldAlert size={15} /> : <ShieldCheck size={15} />}
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold">{result.file}</span>
                  {!result.checked ? (
                    <span className="text-[10px]">{t('mods.conflicts.unsupported')}</span>
                  ) : risky ? (
                    result.issues.map((issue) => {
                      const [kind, value] = issue.split(':', 2);
                      return <span key={issue} className="rounded-full bg-white/[.06] px-2 py-1 text-[9px]">{t(`mods.conflicts.${kind}`, { id: value || '' })}</span>;
                    })
                  ) : (
                    <span className="text-[10px] font-bold">{t('mods.conflicts.ok')}</span>
                  )}
                </div>
              );
            })}
            {conflictResults.length === 0 && <p className="text-xs text-zinc-400">{t('mods.scan.noMods')}</p>}
          </div>
        </section>
      )}
      {scanResults && (
        <section className="glass space-y-3 rounded-2xl p-4">
          <div className="flex items-start gap-3">
            <Shield size={18} className="mt-0.5 shrink-0 text-emerald-200" />
            <div>
              <h3 className="text-sm font-bold">{t('mods.scan.title')}</h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t('mods.scan.caveat')}</p>
            </div>
          </div>
          <div className="space-y-2">
            {scanResults.map((result) => {
              const risky = result.status === 'high' || result.status === 'review';
              const color = result.status === 'high'
                ? 'border-red-300/20 bg-red-400/10 text-red-100'
                : result.status === 'review'
                  ? 'border-amber-300/20 bg-amber-400/10 text-amber-100'
                  : result.status === 'unscannable'
                    ? 'border-white/10 bg-white/5 text-zinc-300'
                    : 'border-emerald-300/15 bg-emerald-400/5 text-emerald-100';
              return (
                <div key={result.file} className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 ${color}`}>
                  {result.status === 'high' ? <ShieldAlert size={15} /> : result.status === 'clear' ? <ShieldCheck size={15} /> : <Shield size={15} />}
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold">{result.file}</span>
                  <span className="text-[10px] font-bold">{t(`mods.scan.status.${result.status}`)}</span>
                  {risky && result.signals.map((signal) => (
                    <span key={signal} className="rounded-full bg-white/[.06] px-2 py-1 text-[9px]">{t(`mods.scan.signal.${signal}`)}</span>
                  ))}
                </div>
              );
            })}
            {scanResults.length === 0 && <p className="text-xs text-zinc-400">{t('mods.scan.noMods')}</p>}
          </div>
        </section>
      )}
      {mods.length === 0 && <div className="glass rounded-2xl px-6 py-10 text-center text-zinc-400">{t('mods.empty')}</div>}

      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {shown.map((m) => (
          <motion.div
            key={m.file}
            layout
            className={`glass group relative flex min-w-0 items-center gap-3.5 overflow-hidden rounded-2xl border p-3 transition-all hover:-translate-y-0.5 hover:border-white/20 hover:shadow-[0_18px_40px_-28px_rgba(9,12,16,.6)] ${m.enabled ? 'border-white/10' : 'border-white/5 opacity-60'}`}
          >
            <span className="pointer-events-none absolute inset-0 bg-white/[.025] opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
            <ModThumb mod={m} />
            <div className="relative min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate font-semibold">{m.name}</p>
                {updateMap.has(m.file) && (
                  <span className="shrink-0 rounded-full bg-amber-300/15 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[.1em] text-amber-100">
                    {t('mods.updates.chip', { v: updateMap.get(m.file).latest })}
                  </span>
                )}
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${m.enabled ? 'bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,.9)]' : 'bg-zinc-600'}`} />
              </div>
              <p className="mt-1 truncate text-[10px] text-zinc-500">
                {m.file} · {(m.size / 1024).toFixed(0)} KB
              </p>
            </div>
            <button
              onClick={() => toggle(m)}
              className={`relative shrink-0 rounded-lg border px-3 py-2 text-[10px] font-bold transition-colors ${
                m.enabled
                  ? 'border-emerald-300/15 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/20'
                  : 'border-white/5 bg-zinc-700/40 text-zinc-300 hover:bg-zinc-600/50'
              }`}
            >
              {m.enabled ? t('mods.disable') : t('mods.enable')}
            </button>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
