import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Layers, Package, Palette, Sparkles, Search, PackagePlus } from 'lucide-react';
import { CATEGORIES, gameVersions, search, latestFile } from '../lib/modrinth';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { SkeletonCards } from '../components/Skeleton';

const ICONS = { mod: Package, resourcepack: Palette, shader: Sparkles, modpack: Package };

function VersionDropdown({ value, options, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        disabled={disabled || !options.length}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-[42px] min-w-[124px] items-center justify-between gap-2.5 rounded-xl border px-3.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
          open
            ? 'border-[color:var(--accent-a)]/70 bg-white/[.08] text-white shadow-[0_0_16px_var(--accent-glow)]'
            : 'border-white/12 bg-[color:var(--surface)] text-zinc-100 hover:border-white/25 hover:bg-white/[.06]'
        }`}
      >
        <span className="truncate font-mono text-[13px]">{value || '—'}</span>
        <ChevronDown size={15} className={`shrink-0 text-zinc-400 transition-transform ${open ? 'rotate-180 text-[color:var(--accent-b)]' : ''}`} />
      </button>

      <AnimatePresence>
        {open && options.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="absolute right-0 top-[calc(100%+6px)] z-40 max-h-[260px] min-w-[152px] overflow-y-auto rounded-2xl border border-white/15 bg-[#141822]/96 p-1.5 shadow-[0_22px_50px_-14px_rgba(0,0,0,.95)] backdrop-blur-2xl"
          >
            {options.map((v) => {
              const active = v === value;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    onChange(v);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left font-mono text-xs font-bold transition ${
                    active
                      ? 'bg-[color:var(--accent-a)] text-[color:var(--accent-ink)]'
                      : 'text-zinc-200 hover:bg-white/[.08] hover:text-white'
                  }`}
                >
                  <span>{v}</span>
                  {active && <Check size={13} strokeWidth={3} />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ProfileDropdown({ profiles, valueId, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const current = profiles.find((p) => p.id === valueId) || null;

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        disabled={disabled || !profiles.length}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-[42px] min-w-[200px] max-w-[280px] items-center justify-between gap-2.5 rounded-xl border px-3.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
          open
            ? 'border-[color:var(--accent-a)]/70 bg-white/[.08] text-white shadow-[0_0_16px_var(--accent-glow)]'
            : 'border-white/12 bg-[color:var(--surface)] text-zinc-100 hover:border-white/25 hover:bg-white/[.06]'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[13px] font-bold text-white">{current?.name || '—'}</span>
          {current?.mc_version && (
            <span className="shrink-0 rounded-md bg-white/[.08] px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200">
              {current.mc_version}
            </span>
          )}
        </span>
        <ChevronDown size={15} className={`shrink-0 text-zinc-400 transition-transform ${open ? 'rotate-180 text-[color:var(--accent-b)]' : ''}`} />
      </button>

      <AnimatePresence>
        {open && profiles.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="absolute right-0 top-[calc(100%+6px)] z-40 max-h-[280px] min-w-[250px] overflow-y-auto rounded-2xl border border-white/15 bg-[#141822]/96 p-1.5 shadow-[0_22px_50px_-14px_rgba(0,0,0,.95)] backdrop-blur-2xl"
          >
            {profiles.map((p) => {
              const active = p.id === valueId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onChange(p.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                    active
                      ? 'bg-[color:var(--accent-a)] text-[color:var(--accent-ink)]'
                      : 'text-zinc-200 hover:bg-white/[.08] hover:text-white'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold">{p.name}</span>
                    <span className={`block font-mono text-[10px] ${active ? 'opacity-80' : 'text-zinc-400'}`}>
                      {p.mc_version} · {p.loader === 'fabric' ? 'Fabric' : 'Vanilla'}
                    </span>
                  </span>
                  {active && <Check size={13} strokeWidth={3} className="shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Discover({ rootDir, baseDir, profiles, selected, mcVersion, onRefresh, navArg }) {
  const allProfiles = useMemo(() => profiles ?? [], [profiles]);
  const [selectedProfileId, setSelectedProfileId] = useState(
    () => navArg ?? selected?.id ?? allProfiles[0]?.id ?? null,
  );
  const [category, setCategory] = useState('mod');
  const [query, setQuery] = useState('');
  const loader = 'fabric';
  const [modpackVersion, setModpackVersion] = useState(mcVersion ?? '');
  const [allModrinthVersions, setAllModrinthVersions] = useState([]);
  const [hits, setHits] = useState(null);
  const [states, setStates] = useState({});
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(null);

  const isMod = category === 'mod' || category === 'modpack';
  // Modlar ve shaderlar yalnızca Fabric profillerine kurulur; kaynak paketleri her profilde çalışır.
  const fabricOnly = category !== 'resourcepack';
  const pickable = useMemo(
    () => allProfiles.filter((p) => !fabricOnly || p.loader === 'fabric'),
    [allProfiles, fabricOnly],
  );

  // Seçili profil listeden silindiyse veya henüz yoksa ilk profile geç.
  useEffect(() => {
    if (!allProfiles.length) {
      setSelectedProfileId(null);
      return;
    }
    setSelectedProfileId((cur) => {
      if (cur && allProfiles.some((p) => p.id === cur)) return cur;
      if (selected?.id && allProfiles.some((p) => p.id === selected.id)) return selected.id;
      return allProfiles[0].id;
    });
  }, [allProfiles, selected?.id]);

  const activeProfile = useMemo(
    () => allProfiles.find((p) => p.id === selectedProfileId) || null,
    [allProfiles, selectedProfileId],
  );

  // Modpack kategorisi için Modrinth kararlı sürüm listesini bir kez çek.
  useEffect(() => {
    gameVersions()
      .then((list) => {
        setAllModrinthVersions(list);
        setModpackVersion((cur) => (cur && list.includes(cur) ? cur : list[0] ?? ''));
      })
      .catch((e) => setError(String(e)));
  }, []);

  const gameVersion = category === 'modpack' ? modpackVersion : (activeProfile?.mc_version ?? '');

  // Yazı durunca (350 ms) veya filtre değişince ara.
  useEffect(() => {
    if (!gameVersion) {
      setHits([]);
      return;
    }
    let alive = true;
    setError('');
    setHits(null);
    const timer = setTimeout(() => {
      search({ query: query.trim(), projectType: category, gameVersion, loader })
        .then((r) => alive && setHits(r))
        .catch((e) => {
          if (!alive) return;
          setError(String(e));
          setHits([]);
        });
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, category, gameVersion, loader]);

  // Modpack doğrudan yeni profil olur. Diğer kategorilerde üstten seçilen profil uygunsa
  // doğrudan ona kurulur; uygun değilse (ör. mod için Vanilla seçiliyse) Fabric profil seçtirir.
  function install(hit) {
    if (category === 'modpack') return installTo(hit, null);
    if (activeProfile && (!fabricOnly || activeProfile.loader === 'fabric')) {
      return installTo(hit, activeProfile);
    }
    setPicking(hit);
  }

  async function installTo(hit, profile) {
    setPicking(null);
    const id = hit.project_id;
    setStates((s) => ({ ...s, [id]: { status: 'loading' } }));
    try {
      const file = await latestFile(id, { gameVersion, loader, projectType: category });
      if (!file) throw new Error(t('disc.noFile'));
      if (category === 'modpack') {
        const saved = await api.download(baseDir, file);
        await api.importMrpack(baseDir, saved);
      } else {
        await api.download(profile.dir, file);
      }
      setStates((s) => ({ ...s, [id]: { status: category === 'resourcepack' ? 'applied' : 'done' } }));
      onRefresh?.();
    } catch (e) {
      setStates((s) => ({ ...s, [id]: { status: 'error', msg: String(e) } }));
    }
  }

  return (
    <div className="space-y-5">
      {/* Kategori sekmeleri (pembe seçili) */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => {
          const Icon = ICONS[c.id];
          const active = category === c.id;
          return (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm transition-colors ${
                active
                  ? 'bg-gradient-to-r from-accent-500 to-accent-500 font-semibold text-white shadow-[0_0_16px_rgba(147,197,253,0.4)]'
                  : 'bg-white/5 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <Icon size={15} />
              {t('cat.' + c.id)}
            </button>
          );
        })}
      </div>

      {/* Arama, sürüm ve Fabric etiketi */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('disc.search')}
            className="w-full rounded-xl bg-white/5 py-2.5 pl-9 pr-4 text-sm text-white outline-none ring-1 ring-white/10 focus:ring-accent-500"
          />
        </div>
        {category === 'modpack' ? (
          <VersionDropdown
            value={modpackVersion}
            options={allModrinthVersions}
            onChange={setModpackVersion}
            disabled={!allModrinthVersions.length}
          />
        ) : (
          <ProfileDropdown
            profiles={allProfiles}
            valueId={selectedProfileId}
            onChange={setSelectedProfileId}
            disabled={!allProfiles.length}
          />
        )}
        {isMod && (
          <span
            title={t('disc.loaderTitle')}
            className="inline-flex h-[42px] items-center gap-1.5 rounded-xl border border-[color:var(--accent-a)]/30 bg-[color:var(--accent-a)]/10 px-3.5 text-xs font-black uppercase tracking-[.12em] text-[color:var(--accent-b)]"
          >
            <Layers size={13} />
            Fabric
          </span>
        )}
      </div>

      {!allProfiles.length && category !== 'modpack' && (
        <p className="rounded-xl border border-amber-300/20 bg-amber-400/10 px-4 py-2.5 text-xs font-semibold text-amber-100">
          {t('disc.noProfiles')}
        </p>
      )}

      {error && <p className="text-sm text-red-300">{error}</p>}

      {activeProfile && category !== 'modpack' && (
        !fabricOnly || activeProfile.loader === 'fabric' ? (
          <p className="flex items-center gap-2 rounded-xl border border-cyan-200/20 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-100">
            <PackagePlus size={13} /> {t('disc.target', { name: `${activeProfile.name} (${activeProfile.mc_version})` })}
          </p>
        ) : (
          <p className="rounded-xl border border-amber-300/20 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-100">
            {t('disc.fabricOnly')}
          </p>
        )
      )}

      {hits === null ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <SkeletonCards count={6} className="h-32" />
        </div>
      ) : hits.length === 0 ? (
        <p className="text-zinc-500">{t('disc.none')}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {hits.map((h) => {
            const st = states[h.project_id] ?? {};
            const loading = st.status === 'loading';
            return (
              <motion.div
                key={h.project_id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="group glass flex gap-4 overflow-hidden rounded-2xl p-4 transition-shadow hover:shadow-[0_0_22px_rgba(147,197,253,0.3)]"
              >
                {/* Kare küçük görsel: büyütülmediği için pikselleşmez */}
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-white/5">
                  {h.icon_url ? (
                    <img
                      src={h.icon_url}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="grid h-full place-items-center text-4xl font-black text-zinc-600">{h.title[0]}</div>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="truncate font-semibold">{h.title}</p>
                  <p className="mt-1 line-clamp-2 flex-1 text-xs text-zinc-400">{h.description}</p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span
                      className={`min-w-0 truncate text-xs ${st.status === 'error' ? 'text-red-300' : 'text-zinc-500'}`}
                      title={st.msg}
                    >
                      {st.status === 'done' ? t('disc.installed') : st.status === 'applied' ? t('disc.applied') : st.status === 'error' ? st.msg : ''}
                    </span>
                    <button
                      onClick={() => install(h)}
                      disabled={loading || !gameVersion}
                      className="shrink-0 rounded-lg bg-[#3B82F6] px-4 py-1.5 text-sm font-semibold text-black transition-shadow hover:shadow-[0_0_16px_var(--accent-glow)] disabled:opacity-60"
                    >
                      {loading ? t('disc.installing') : category === 'modpack' ? t('disc.installPack') : t('disc.install')}
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
      {picking && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-[#0d0d0d]/60 backdrop-blur-sm" onClick={() => setPicking(null)}>
          <div className="glass w-full max-w-sm space-y-3 rounded-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <p className="font-bold">{t('disc.pickProfile')}</p>
            {fabricOnly && <p className="text-xs text-zinc-400">{t('disc.fabricOnly')}</p>}
            {pickable.length === 0 && (
              <p className="text-sm text-zinc-400">{fabricOnly ? t('disc.noFabric') : t('disc.noProfiles')}</p>
            )}
            {pickable.map((p) => (
              <button
                key={p.id}
                onClick={() => installTo(picking, p)}
                className="flex w-full items-center justify-between gap-3 rounded-xl bg-white/5 px-4 py-3 text-left hover:bg-white/10"
              >
                <span className="truncate font-semibold">{p.name}</span>
                <span className="shrink-0 text-xs text-zinc-400">
                  {p.loader === 'fabric' ? 'Fabric' : 'Vanilla'} · {p.mc_version}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
