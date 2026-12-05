import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  ArrowLeft, Plus, X, Layers3, Clock3, Trash2, PackagePlus, HardDrive, FolderOpen, Play, Check, ImagePlus,
  Archive, RotateCcw, Package, Loader2, Share2, KeyRound, Copy, Search, ChevronDown, Users, Send,
} from 'lucide-react';
import { api } from '../lib/api';
import ModThumb from '../components/ModThumb';
import GlassModal from '../components/GlassModal';
import { getSettings } from '../lib/settings';
import { fileByHash, latestFile } from '../lib/modrinth';
import { slugOf } from '../lib/crashRules';
import { t, lang } from '../lib/i18n';
import ProfileAvatar from '../components/ProfileAvatar';
import {
  BANNER_HINT, removeProfileBanner, removeProfileImages, setProfileBannerFromFile, useProfileBanner, useProfileIcon,
} from '../lib/profileIcons';

const SHARE_CODE_RE = /^AT-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

// Kart kapağı: profile arka plan seçildiyse o net görünür (yazılar okunsun diye
// soldan koyulaşan bir geçişle); yoksa fotoğrafın solgun hali, o da yoksa hiçbir şey.
function ProfileCover({ id }) {
  const banner = useProfileBanner(id);
  const icon = useProfileIcon(id);
  if (banner) {
    return (
      <span aria-hidden className="pointer-events-none absolute inset-0">
        <img src={banner} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
        <span className="absolute inset-0 bg-[linear-gradient(90deg,rgba(12,16,20,.82)_0%,rgba(12,16,20,.45)_55%,rgba(12,16,20,.25)_100%)]" />
        <span className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(0deg,rgba(12,16,20,.6),transparent)]" />
      </span>
    );
  }
  if (!icon) return null;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      <img src={icon} alt="" draggable={false} className="absolute inset-0 h-full w-full scale-110 object-cover opacity-[.22] blur-[2px]" />
      <span className="absolute inset-0 bg-[linear-gradient(90deg,rgba(20,26,32,.88)_0%,rgba(20,26,32,.55)_55%,rgba(20,26,32,.75)_100%)]" />
    </span>
  );
}

// Kapağın sağ altında, karta gelince beliren "arka plan" düğmeleri.
function BannerControls({ id, onError }) {
  const banner = useProfileBanner(id);
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const pick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      await setProfileBannerFromFile(id, file);
    } catch {
      onError?.(t('prof.iconError'));
    } finally {
      setBusy(false);
    }
  };

  const btn = 'flex h-7 items-center justify-center rounded-lg border border-white/15 bg-black/45 px-2 text-white backdrop-blur-sm transition-colors hover:bg-black/65';
  return (
    <span
      className={`absolute bottom-3 right-3 z-[2] flex items-center gap-1.5 transition-opacity ${busy ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        title={`${banner ? t('prof.bannerChange') : t('prof.bannerAdd')} · ${t('prof.bannerHint', { size: BANNER_HINT })}`}
        className={`${btn} gap-1.5 text-[10px] font-bold`}
      >
        {busy ? <Loader2 size={12} className="animate-spin" /> : <ImagePlus size={12} />}
        {banner ? t('prof.bannerChange') : t('prof.bannerAdd')}
      </button>
      {banner && !busy && (
        <button type="button" onClick={() => removeProfileBanner(id)} title={t('prof.bannerRemove')} className={`${btn} w-7 px-0 hover:!bg-red-500`}>
          <X size={12} strokeWidth={2.6} />
        </button>
      )}
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={pick} />
    </span>
  );
}

// Profil kartı kapakları: yükleyiciye göre tema tonunda ışıma + grafit taban.
const coverStyle = (loader) =>
  loader === 'vanilla'
    ? 'radial-gradient(120% 160% at 90% 0%, color-mix(in srgb, var(--accent-b) 26%, transparent), transparent 62%), linear-gradient(145deg, rgba(56, 67, 80, 0.94), rgba(36, 44, 53, 0.94))'
    : 'radial-gradient(120% 160% at 90% 0%, color-mix(in srgb, var(--accent-a) 32%, transparent), transparent 62%), linear-gradient(145deg, rgba(52, 63, 76, 0.94), rgba(33, 41, 50, 0.94))';

// Sürüklenen dosyaları sırayla profile kurar; bozuk dosya diğerlerini engellemez.
// .jar moda, .zip ise içeriğine göre kaynak paketi veya shader klasörüne gider.
async function installContentFiles(dir, paths) {
  const counts = { mod: 0, resourcepack: 0, shader: 0, skipped: 0 };
  let firstError = null;
  for (const path of paths) {
    try {
      const result = await api.importContent(dir, path);
      if (result.kind === 'mod') counts.mod += 1;
      else if (result.kind === 'shader') counts.shader += 1;
      else counts.resourcepack += 1;
    } catch (e) {
      counts.skipped += 1;
      firstError = firstError || String(e);
    }
  }
  return { ...counts, done: counts.mod + counts.resourcepack + counts.shader, firstError };
}

function droppedSummary(t, counts) {
  return [
    counts.mod ? t('prof.dropMods', { n: counts.mod }) : '',
    counts.resourcepack ? t('prof.dropPacks', { n: counts.resourcepack }) : '',
    counts.shader ? t('prof.dropShaders', { n: counts.shader }) : '',
  ].filter(Boolean).join(' · ');
}

const isJar = (p) => p.toLowerCase().endsWith('.jar');
const isZip = (p) => p.toLowerCase().endsWith('.zip');

function timeAgo(ts) {
  if (!ts) return t('prof.notPlayed');
  const m = Math.floor((Date.now() / 1000 - ts) / 60);
  if (m < 1) return t('prof.justNow');
  if (m < 60) return t('prof.minAgo', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('prof.hourAgo', { n: h });
  return t('prof.dayAgo', { n: Math.floor(h / 24) });
}

export default function Profiles({ rootDir, profiles, selected, onSelect, onPlay, loading, onChanged, onNavigate, preview = false, previewMods, previewWorlds, previewBackups }) {
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [addingId, setAddingId] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [shareCode, setShareCode] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const [shareProgress, setShareProgress] = useState('');
  const [shareErr, setShareErr] = useState('');
  const [shareResult, setShareResult] = useState(null);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  // Kart üzerinden seçilen .jar, doğrudan o profilin mods klasörüne kopyalanır.
  async function addMod(p) {
    setErr('');
    setNotice('');
    if (p.loader !== 'fabric') {
      setErr(t('prof.modFabricOnly'));
      return;
    }
    if (!p.dir) {
      setErr(t('prof.noFolder'));
      return;
    }
    try {
      const path = await api.pickFile([{ name: 'Minecraft mod (.jar)', extensions: ['jar'] }]);
      if (!path) return;
      setAddingId(p.id);
      const mod = await api.importMod(p.dir, path);
      setNotice(t('prof.modAdded', { name: mod.name }));
      onChanged?.();
    } catch (e) {
      setErr(String(e));
    } finally {
      setAddingId('');
    }
  }

  // Sürüklenen dosyalar seçili profile kurulur: modlar mods/, kaynak paketi ve
  // shaderlar kendi klasörlerine; kaynak paketi oyunda etkin olarak başlar.
  async function dropJarsInto(p, paths) {
    setErr('');
    setNotice('');
    if (!p || !p.dir) {
      setErr(t('prof.noFolder'));
      return;
    }
    const hasJars = paths.some(isJar);
    if (hasJars && p.loader !== 'fabric') {
      setErr(t('prof.modFabricOnly'));
      return;
    }
    setAddingId(p.id);
    try {
      const counts = await installContentFiles(p.dir, paths);
      if (!counts.done && counts.firstError) {
        setErr(counts.firstError);
        return;
      }
      setNotice(
        counts.skipped
          ? t('prof.contentDroppedSkip', { summary: droppedSummary(t, counts), name: p.name, skipped: counts.skipped })
          : t('prof.contentDropped', { summary: droppedSummary(t, counts), name: p.name }),
      );
      onChanged?.();
    } finally {
      setAddingId('');
    }
  }

  // Modpack'i (.mrpack) kurup yeni profil olarak ekler.
  async function importFrom(path) {
    setErr('');
    setImporting(true);
    try {
      const p = await api.importMrpack(rootDir, path);
      onChanged?.();
      onSelect(p.id);
    } catch (e) {
      setErr(String(e));
    } finally {
      setImporting(false);
    }
  }

  async function pickAndImport() {
    setErr('');
    try {
      const path = await api.pickFile([{ name: 'Modrinth modpack', extensions: ['mrpack'] }]);
      if (path) await importFrom(path);
    } catch (e) {
      setErr(String(e));
    }
  }

  // Paylaşım kodu: profili sürüm + modrinth slug listesi olarak sunucudan çeker.
  async function importShareCode() {
    setShareErr('');
    setShareResult(null);
    const code = shareCode.trim().toUpperCase();
    if (!SHARE_CODE_RE.test(code)) {
      setShareErr(t('share.badCode'));
      return;
    }
    const serverUrl = String(getSettings().friendServer || '').trim();
    if (!serverUrl) {
      setShareErr(t('share.serverRequired'));
      return;
    }
    setShareBusy(true);
    try {
      const shared = await api.shareGet(serverUrl, code);
      const prof = shared?.profile;
      if (shared?.kind !== 'profile' || !prof) throw new Error(t('share.notProfile'));
      const view = await api.createProfile(rootDir, prof.name, prof.mc, prof.loader);
      // Yeni kültürde kod her dosyayı sha1 ile taşır; eski kodlarda yalnızca
      // modrinth slug listesi vardır.
      const files = Array.isArray(prof.files) ? prof.files : [];
      const entries = files.length
        ? files
        : (Array.isArray(prof.mods) ? prof.mods : []).map((slug) => ({ slug, kind: 'mod', enabled: true }));
      const canInstallMods = prof.loader === 'fabric';
      const failed = [];
      let done = 0;
      let index = 0;
      for (const entry of entries) {
        index += 1;
        setShareProgress(t('share.importing', { done: index, total: entries.length }));
        const kind = entry.kind || 'mod';
        if (kind === 'mod' && !canInstallMods) {
          failed.push(entry.file || entry.slug);
          continue;
        }
        try {
          const file = entry.sha1
            ? await fileByHash(entry.sha1, kind)
            : await latestFile(entry.slug, { gameVersion: prof.mc, loader: prof.loader, projectType: 'mod' });
          if (!file) {
            failed.push(entry.file || entry.slug);
          } else {
            await api.download(view.dir, file);
            if (entry.enabled === false) {
              await api.toggleMod(view.dir, file.filename, false).catch(() => {});
            }
            done += 1;
          }
        } catch {
          failed.push(entry.file || entry.slug);
        }
      }
      let settings = 0;
      if (prof.config && typeof prof.config === 'object') {
        try {
          settings = await api.applyShareConfigs(view.dir, prof.config);
        } catch {
          settings = 0;
        }
      }
      setShareProgress('');
      setShareCode('');
      setShareResult({ name: view.name, done, failed, settings });
      onChanged?.();
    } catch (e) {
      setShareProgress('');
      setShareErr(String(e));
    } finally {
      setShareBusy(false);
    }
  }

  // Bırakma anında güncel seçili profili görebilmek için son durum ref'te tutulur.
  const dropCtx = useRef({});
  dropCtx.current = { openId, profiles, selected };

  // Sürükle-bırak: .mrpack yeni profil kurar, .jar seçili profile eklenir.
  // Profil detayı açıkken bırakma ProfileDetail tarafından ele alınır.
  useEffect(() => {
    let unlisten;
    if (!window.__TAURI_INTERNALS__) return undefined;
    getCurrentWindow()
      .onDragDropEvent((e) => {
        const { type } = e.payload;
        if (type === 'enter' || type === 'over') setDragging(true);
        else if (type === 'leave') setDragging(false);
        else if (type === 'drop') {
          setDragging(false);
          if (dropCtx.current.openId) return;
          const paths = e.payload.paths ?? [];
          const mr = paths.find((x) => x.toLowerCase().endsWith('.mrpack'));
          if (mr) {
            importFrom(mr);
            return;
          }
          const content = paths.filter((x) => isJar(x) || isZip(x));
          if (!content.length) {
            setErr(t('prof.onlyMrpack'));
            return;
          }
          const target = dropCtx.current.profiles?.find((x) => x.id === dropCtx.current.selected?.id);
          dropJarsInto(target, content);
        }
      })
      .then((f) => (unlisten = f));
    return () => unlisten?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootDir]);

  if (!profiles) {
    return <p className="text-zinc-400">{t('prof.loading')}</p>;
  }

  const opened = profiles.find((x) => x.id === openId);
  if (opened) {
    return (
      <ProfileDetail
        p={opened}
        onBack={() => setOpenId(null)}
        onPlay={onPlay}
        loading={loading}
        onNavigate={onNavigate}
        preview={preview}
        previewMods={previewMods}
        previewWorlds={previewWorlds}
        previewBackups={previewBackups}
      />
    );
  }

  const ramMb = getSettings().ramMb;
  const ramGb = (ramMb / 1024).toFixed(ramMb % 1024 ? 1 : 0);

  async function remove(p) {
    if (!window.confirm(t('prof.confirmDelete', { name: p.name }))) return;
    try {
      await api.deleteProfile(p.id);
      removeProfileImages(p.id);
      onChanged?.();
    } catch (e) {
      setErr(String(e));
    }
  }

  return (
    <div className="space-y-4 pb-4">
      <div className="relative flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-2xl border border-white/10 hero-panel px-5 py-5">
        <div className="pointer-events-none absolute -right-8 -top-20 h-48 w-48 rounded-full border border-white/10" />
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-200/80">{t('prof.eyebrow')}</p>
          <h2 className="mt-1 text-2xl font-black">{t('nav.profiles')}</h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">{t('prof.desc')}</p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-zinc-300">{t('prof.count', { n: profiles.length })}</span>
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-zinc-300">Vanilla · Fabric</span>
          </div>
        </div>
        <div className="relative z-[1] flex shrink-0 gap-2">
        <button
          onClick={pickAndImport}
          title={t('prof.fabricOnly')}
          disabled={importing}
          className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-50"
        >
          <PackagePlus size={16} />
          {importing ? t('prof.importing') : t('prof.importPack')}
        </button>
        <button
          onClick={() => {
            setShareErr('');
            setShareResult(null);
            setShareCode('');
            setShareOpen(true);
          }}
          title={t('share.importHint')}
          className="flex items-center gap-2 rounded-xl border border-cyan-200/25 bg-cyan-400/10 px-4 py-2.5 text-sm font-semibold text-cyan-100 transition-colors hover:bg-cyan-400/20"
        >
          <KeyRound size={16} />
          {t('share.import')}
        </button>
        <button
          onClick={() => {
            setErr('');
            setCreating(true);
          }}
          className="flex shrink-0 items-center gap-2 rounded-xl bg-[color:var(--accent-a)] px-4 py-2.5 text-sm font-bold text-[color:var(--accent-ink)] ring-1 ring-inset ring-white/25 shadow-[0_10px_26px_-14px_var(--accent-glow)] transition hover:brightness-110"
        >
          <Plus size={16} /> {t('prof.new')}
        </button>
        </div>
      </div>

      {err && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{err}</p>}
      {notice && (
        <p className="flex items-center gap-2 rounded-xl border border-cyan-200/20 bg-cyan-400/10 p-3 text-sm text-cyan-100">
          <Check size={15} /> {notice}
        </p>
      )}

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-30 grid place-items-center bg-[#0d0d0d]/60 backdrop-blur-sm">
          <div className="glass rounded-2xl border-2 border-dashed border-accent-500 px-10 py-8 text-lg font-bold text-accent-300">
            {t('prof.dropHint')}
          </div>
        </div>
      )}

      {profiles.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center text-zinc-400">
          {t('prof.empty')}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {profiles.map((p) => {
            const isSelected = selected?.id === p.id;
            return (
              <motion.div
                key={p.id}
                whileHover={{ y: -3 }}
                onClick={() => {
                  onSelect(p.id);
                  setOpenId(p.id);
                }}
                className={`glass-card group cursor-pointer overflow-hidden transition-all duration-300 ${
                  isSelected ? 'ring-2 ring-cyan-200/45' : ''
                }`}
              >
                <div className="relative overflow-hidden p-4" style={{ background: coverStyle(p.loader) }}>
                  <div aria-hidden className="pointer-events-none absolute inset-0 opacity-50 [background-image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] [background-size:26px_26px]" />
                  <div className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full border border-white/10" />
                  <div className="pointer-events-none absolute -right-1 -top-10 h-24 w-24 rounded-full border border-white/[.08]" />
                  <ProfileCover id={p.id} />
                  <BannerControls id={p.id} onError={setErr} />
                  <div className="relative flex items-center gap-3">
                    <ProfileAvatar
                      id={p.id}
                      editable
                      onError={setErr}
                      className="h-12 w-12 rounded-2xl shadow-[0_10px_26px_-10px_var(--accent-glow)] ring-1 ring-white/25 transition-transform group-hover:scale-105"
                      fallback={
                        <span className="grid h-full w-full place-items-center bg-[linear-gradient(135deg,color-mix(in_srgb,var(--accent-a)_55%,transparent),color-mix(in_srgb,var(--accent-b)_35%,transparent))] text-white">
                          <Layers3 size={22} strokeWidth={1.8} />
                        </span>
                      }
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <p className="truncate text-[15px] font-black tracking-tight text-white">{p.name}</p>
                        {p.fps_plus && <span title={t('prof.brandTagTitle')} className="shrink-0 rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[8px] font-black text-emerald-200">{t('prof.brandTag')}</span>}
                      </div>
                      <p className="mt-0.5 text-[9px] font-bold uppercase tracking-[.16em] text-zinc-400">Minecraft {p.mc_version}</p>
                    </div>
                    {isSelected && (
                      <span className="shrink-0 rounded-full border border-cyan-200/25 bg-cyan-400/10 px-2.5 py-1 text-[8px] font-black uppercase tracking-[.14em] text-cyan-100">
                        {t('prof.active')}
                      </span>
                    )}
                  </div>
                  <div className="relative mt-3 flex items-center gap-1.5">
                    <span className="rounded-md border border-cyan-200/20 bg-cyan-400/10 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-[.14em] text-cyan-100">
                      {p.loader === 'fabric' ? 'FABRIC' : 'VANILLA'}
                    </span>
                    <span className="rounded-md border border-white/10 bg-white/[.06] px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[.14em] text-zinc-300">
                      {ramGb} GB
                    </span>
                  </div>
                </div>
                <div className="space-y-2.5 p-3.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-white/[.06] bg-white/[.03] px-3 py-2">
                      <p className="text-[8px] font-bold uppercase tracking-[.16em] text-zinc-500">{t('set.ram')}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-[13px] font-bold text-white">
                        <HardDrive size={13} className="text-cyan-200" />
                        {ramGb} GB
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/[.06] bg-white/[.03] px-3 py-2">
                      <p className="text-[8px] font-bold uppercase tracking-[.16em] text-zinc-500">{t('prof.loader')}</p>
                      <p className="mt-1 text-[13px] font-bold text-white">{p.loader === 'fabric' ? 'Fabric' : 'Vanilla'}</p>
                    </div>
                    <div className="col-span-2 flex items-center justify-between gap-3 rounded-xl border border-white/[.06] bg-white/[.03] px-3 py-2">
                      <p className="flex items-center gap-2 text-[8px] font-bold uppercase tracking-[.16em] text-zinc-500">
                        <Clock3 size={12} />
                        {t('dash.lastPlayed')}
                      </p>
                      <p className="truncate text-[12px] font-semibold text-zinc-100">{timeAgo(p.last_played)}</p>
                    </div>
                  </div>
                  {p.dir && (
                    <div className="flex min-w-0 items-center gap-2 px-1 text-zinc-500" title={p.dir}>
                      <FolderOpen size={13} className="shrink-0 text-cyan-200/70" />
                      <span className="truncate text-[10px]">{p.dir}</span>
                    </div>
                  )}
                  <div className="flex gap-2 border-t border-white/[.07] pt-3">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlay(p.id);
                      }}
                      disabled={loading}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[color:var(--accent-a)] py-2.5 text-[11px] font-black uppercase tracking-[.14em] text-[color:var(--accent-ink)] ring-1 ring-inset ring-white/25 shadow-[0_10px_24px_-12px_var(--accent-glow)] transition hover:brightness-110 disabled:opacity-50"
                    >
                      <Play size={13} fill="currentColor" />
                      {t('prof.play')}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(p.id);
                      }}
                      className={`flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-[11px] font-semibold transition-colors ${isSelected ? 'border-cyan-200/20 bg-cyan-400/10 text-cyan-100' : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'}`}
                    >
                      {isSelected && <Check size={13} />}
                      {isSelected ? t('prof.selected') : t('prof.select')}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        addMod(p);
                      }}
                      disabled={addingId === p.id || p.loader !== 'fabric'}
                      aria-label={t('prof.addMod')}
                      title={p.loader !== 'fabric' ? t('prof.modFabricOnly') : t('prof.addModHint')}
                      className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-zinc-400 transition-colors hover:border-cyan-200/30 hover:bg-cyan-400/10 hover:text-cyan-100 disabled:opacity-50"
                    >
                      {addingId === p.id ? <Loader2 size={15} className="animate-spin" /> : <PackagePlus size={15} />}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        remove(p);
                      }}
                      aria-label={t('prof.delete')}
                      className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-zinc-400 transition-colors hover:border-red-300/20 hover:bg-red-500/20 hover:text-red-200"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
          <motion.button
            type="button"
            whileHover={{ y: -3 }}
            onClick={() => {
              setErr('');
              setCreating(true);
            }}
            className="group flex min-h-[280px] flex-col items-center justify-center gap-4 rounded-[22px] border border-dashed border-white/15 bg-white/[.02] text-zinc-300 transition-colors hover:border-cyan-200/40 hover:bg-cyan-200/[.04] hover:text-white"
          >
            <span className="grid h-16 w-16 place-items-center rounded-full border border-white/15 bg-white/[.05] text-zinc-200 transition-all group-hover:scale-105 group-hover:border-cyan-200/50 group-hover:bg-cyan-200/10 group-hover:text-cyan-100">
              <Plus size={26} strokeWidth={1.7} />
            </span>
            <span className="text-[15px] font-bold">{t('prof.new')}</span>
          </motion.button>
        </div>
      )}

      <AnimatePresence>
        {creating && (
          <NewProfile
            rootDir={rootDir}
            onClose={() => setCreating(false)}
            onCreated={(p) => {
              setCreating(false);
              onChanged?.();
              onSelect(p.id);
            }}
          />
        )}
      </AnimatePresence>

      <GlassModal open={shareOpen} onClose={() => { if (!shareBusy) setShareOpen(false); }}>
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-black">
                <KeyRound size={17} className="text-cyan-200" /> {t('share.importTitle')}
              </h3>
              <p className="mt-1 text-xs text-zinc-400">{t('share.importHint')}</p>
            </div>
            <button
              onClick={() => setShareOpen(false)}
              disabled={shareBusy}
              className="rounded-lg bg-white/5 p-1.5 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={shareCode}
              onChange={(e) => setShareCode(e.target.value.toUpperCase())}
              placeholder={t('share.input')}
              maxLength={12}
              spellCheck={false}
              className="w-40 rounded-xl border border-white/10 bg-white/[.05] px-3 py-2.5 text-sm font-bold tracking-[.16em] text-white placeholder:font-normal placeholder:tracking-normal placeholder:text-zinc-500 focus:border-cyan-200/40 focus:outline-none"
            />
            <button
              onClick={importShareCode}
              disabled={shareBusy || !shareCode.trim()}
              className="flex items-center gap-2 rounded-xl bg-[color:var(--accent-a)] px-4 py-2.5 text-sm font-bold text-[color:var(--accent-ink)] ring-1 ring-inset ring-white/25 transition hover:brightness-110 disabled:opacity-40"
            >
              {shareBusy ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}
              {shareBusy ? t('share.adding') : t('share.add')}
            </button>
          </div>

          {shareProgress && <p className="text-xs text-cyan-100">{shareProgress}</p>}
          {shareErr && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{shareErr}</p>}
          {shareResult && (
            <div className="space-y-1 rounded-xl border border-cyan-200/20 bg-cyan-400/10 p-3 text-sm text-cyan-50">
              <p className="flex items-center gap-2 font-semibold">
                <Check size={15} /> {t('share.importDone', { name: shareResult.name, done: shareResult.done })}
              </p>
              {shareResult.settings > 0 && (
                <p className="text-xs text-cyan-100/80">
                  {t('share.importSettings', { n: shareResult.settings })}
                </p>
              )}
              {shareResult.failed.length > 0 && (
                <p className="text-xs text-cyan-100/80">
                  {t('share.importMissing', { list: shareResult.failed.join(', ') })}
                </p>
              )}
            </div>
          )}
        </div>
      </GlassModal>
    </div>
  );
}

function filterVersions(list, raw) {
  const q = raw.trim().toLowerCase();
  if (!q) return list;
  const hits = list.filter((v) => v.toLowerCase().includes(q));
  // "1.8" yazınca 1.8.9 başta görünsün; 1.21.8 gibi yalnızca içeren eşleşmeler sona düşsün.
  return [...hits.filter((v) => v.toLowerCase().startsWith(q)), ...hits.filter((v) => !v.toLowerCase().startsWith(q))];
}

// "1.21.11" → "1.21", "26.1.2" → "26": sürümler ana sürüme göre gruplanır.
const versionGroup = (v) => {
  const parts = String(v).split('.');
  return parts[0] === '1' ? parts.slice(0, 2).join('.') : parts[0];
};

// Yeni profil sürüm seçici: tarayıcının uzun düz listesi yerine aramalı, gruplu,
// BRAND uyumluluğunu gösteren cam bir açılır panel. Klavye: ↑ ↓ Enter Esc.
function VersionPicker({ versions, value, onChange, brandVersions, disabled }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [brandOnly, setBrandOnly] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const searchRef = useRef(null);
  const listRef = useRef(null);

  const brandSet = new Set(brandVersions || []);
  const pool = brandOnly ? versions.filter((v) => brandSet.has(v)) : versions;
  const list = filterVersions(pool, query);
  const latest = versions[0];

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const choose = (v) => {
    if (!v) return;
    onChange(v);
    close();
  };

  const openPanel = () => {
    if (disabled) return;
    setOpen(true);
    setActive(Math.max(0, list.indexOf(value)));
  };

  useEffect(() => {
    if (!open) return undefined;
    searchRef.current?.focus();
    const onDown = (e) => {
      if (!rootRef.current?.contains(e.target)) close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // Arama veya filtre değişince ilk sonuç vurgulanır.
  useEffect(() => {
    if (open) setActive(query || brandOnly ? 0 : Math.max(0, list.indexOf(value)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, brandOnly, open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!list.length) return;
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(list[active]);
    }
  };

  let lastGroup = null;

  return (
    <div ref={rootRef} className="relative" onKeyDown={open ? onKey : undefined}>
      <button
        type="button"
        onClick={() => (open ? close() : openPanel())}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`version-trigger flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left disabled:opacity-50 ${open ? 'is-open' : ''}`}
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/[.07] text-zinc-300">
          <Package size={14} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-bold text-white">{value || '—'}</span>
          <span className="block text-[10px] text-zinc-500">Minecraft Java</span>
        </span>
        {value === latest && <span className="version-tag">{t('prof.latest')}</span>}
        {brandSet.has(value) && <span className="version-tag is-brand">{t('prof.brandTag')}</span>}
        <ChevronDown size={15} className={`shrink-0 text-zinc-400 transition-transform duration-200 ${open ? 'rotate-180 text-white' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="version-panel absolute inset-x-0 top-[calc(100%+6px)] z-20 overflow-hidden rounded-2xl"
          >
            <div className="flex items-center gap-2 border-b border-white/[.07] p-2">
              <div className="relative flex-1">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('prof.versionSearch')}
                  className="w-full rounded-lg border border-white/[.08] bg-black/25 py-2 pl-8 pr-2 text-[12px] text-white outline-none placeholder:text-zinc-500 focus:border-[color:color-mix(in_srgb,var(--accent-a)_55%,transparent)]"
                />
              </div>
              {brandSet.size > 0 && (
                <button
                  type="button"
                  onClick={() => setBrandOnly((b) => !b)}
                  aria-pressed={brandOnly}
                  className={`shrink-0 rounded-lg border px-2.5 py-2 text-[10px] font-black uppercase tracking-[.1em] transition-colors ${
                    brandOnly ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-200' : 'border-white/[.08] bg-white/[.04] text-zinc-400 hover:text-white'
                  }`}
                >
                  {t('prof.brandTag')}
                </button>
              )}
            </div>
            <div ref={listRef} role="listbox" className="version-list max-h-[min(300px,42vh)] overflow-y-auto p-1.5">
              {list.length === 0 && <p className="px-3 py-6 text-center text-[12px] text-zinc-500">{t('prof.noVersion')}</p>}
              {list.map((v, index) => {
                const group = versionGroup(v);
                const header = !query && group !== lastGroup;
                lastGroup = group;
                const selectedItem = v === value;
                return (
                  <div key={v}>
                    {header && <p className="version-group">{group}</p>}
                    <button
                      type="button"
                      role="option"
                      data-index={index}
                      aria-selected={selectedItem}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => choose(v)}
                      className={`version-item flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left ${index === active ? 'is-active' : ''} ${selectedItem ? 'is-selected' : ''}`}
                    >
                      <span className="flex-1 text-[12.5px] font-semibold text-zinc-100">{v}</span>
                      {v === latest && <span className="version-tag">{t('prof.latest')}</span>}
                      {brandSet.has(v) && <span className="version-tag is-brand">{t('prof.brandTag')}</span>}
                      <span className="grid h-4 w-4 shrink-0 place-items-center">{selectedItem && <Check size={13} className="text-[color:var(--accent-a)]" strokeWidth={3} />}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NewProfile({ rootDir, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [mc, setMc] = useState(getSettings().mcVersion);
  const [loader, setLoader] = useState('vanilla');
  const [versions, setVersions] = useState([]);
  const [fpsPlusVersions, setFpsPlusVersions] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.mcVersions(), api.brandModVersions()])
      .then(([list, supported]) => {
        if (!active) return;
        setVersions(list);
        setFpsPlusVersions(supported);
        if (list.length && !list.includes(mc)) setMc(list[0]);
      })
      .catch((e) => active && setErr(String(e)));
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(e) {
    e.preventDefault();
    const fpsPlus = loader === 'fpsplus';
    if (fpsPlus && (!fpsPlusVersions || !fpsPlusVersions.includes(mc))) {
      setErr(t('prof.brandModUnsupported'));
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const p = await api.createProfile(rootDir, name, mc, fpsPlus ? 'fabric' : loader, fpsPlus);
      onCreated(p);
    } catch (e2) {
      setErr(String(e2));
    } finally {
      setBusy(false);
    }
  }

  const field = 'w-full rounded-xl bg-[color:var(--surface)] px-3 py-2.5 text-sm text-white outline-none ring-1 ring-white/10 focus:ring-accent-500';

  function chooseVersion(value) {
    setMc(value);
    if (loader === 'fpsplus' && !fpsPlusVersions?.includes(value)) setLoader('fabric');
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-40 grid place-items-center bg-[#0d0d0d]/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.form
        initial={{ scale: 0.95, y: 10 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="glass w-full max-w-md space-y-4 rounded-2xl p-6"
        style={{ colorScheme: 'dark' }}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">{t('prof.new')}</h3>
          <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white"><X size={18} /></button>
        </div>

        <label className="block space-y-1.5 text-sm">
          <span className="text-zinc-300">{t('prof.name')}</span>
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t('prof.namePh')} required />
        </label>

        <div className="block space-y-1.5 text-sm">
          <span className="text-zinc-300">{t('prof.version')}</span>
          <VersionPicker
            versions={versions}
            value={mc}
            onChange={chooseVersion}
            brandVersions={fpsPlusVersions}
            disabled={!versions.length}
          />
          {fpsPlusVersions?.includes(mc) ? (
            <p className="text-[11px] font-semibold text-emerald-300">{t('prof.brandModAvailable')}</p>
          ) : fpsPlusVersions ? (
            <p className="text-[11px] text-zinc-500">{t('prof.brandModUnsupported')}</p>
          ) : null}
        </div>

        <div className="space-y-1.5 text-sm">
          <span className="text-zinc-300">{t('prof.loader')}</span>
          <div className="grid grid-cols-3 gap-2">
            {[
              ['vanilla', 'Vanilla'],
              ['fabric', 'Fabric'],
              ['fpsplus', t('prof.brandTag')],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLoader(id)}
                disabled={id === 'fpsplus' && !fpsPlusVersions?.includes(mc)}
                title={id === 'fpsplus' && !fpsPlusVersions?.includes(mc) ? t('prof.brandModUnsupported') : undefined}
                className={`rounded-xl py-2.5 text-sm font-semibold ${loader === id ? 'bg-accent-500/30 text-white ring-1 ring-accent-400' : 'bg-white/5 text-zinc-300 hover:bg-white/10'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {err && <p className="rounded-lg bg-red-500/10 p-2.5 text-xs text-red-200">{err}</p>}
        {busy && <p className="text-xs text-zinc-400">{t('prof.downloading')}</p>}

        <button
          type="submit"
          disabled={busy || !name.trim() || !mc}
          className="w-full rounded-xl bg-[#3B82F6] py-3 font-black tracking-wide text-black disabled:opacity-50"
        >
          {busy ? t('prof.creating') : t('prof.create')}
        </button>
      </motion.form>
    </motion.div>
  );
}

// Profil detayı: içerik (modlar) ve dünyalar; Modrinth'ten ekleme buradan açılır.
function ProfileDetail({ p, onBack, onPlay, loading, onNavigate, preview = false, previewMods, previewWorlds, previewBackups }) {
  const [tab, setTab] = useState('content');
  const [mods, setMods] = useState(null);
  const [worlds, setWorlds] = useState(null);
  const [backups, setBackups] = useState(null);
  const [busy, setBusy] = useState('');
  const [exporting, setExporting] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [flash, setFlash] = useState('');
  const [err, setErr] = useState('');
  const [shareCode, setShareCode] = useState('');
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [friendsList, setFriendsList] = useState([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [friendsErr, setFriendsErr] = useState('');
  const [selectedFriends, setSelectedFriends] = useState([]);
  const [friendSearch, setFriendSearch] = useState('');
  const [dmSending, setDmSending] = useState(false);
  const [dmResult, setDmResult] = useState('');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dropBusy, setDropBusy] = useState(false);
  const stampRef = useRef(null);

  async function loadMods() {
    if (preview) {
      setMods(previewMods ?? []);
      return;
    }
    try {
      setMods(await api.mods(p.dir));
    } catch (e) {
      setErr(String(e));
    }
  }

  async function loadWorlds() {
    if (preview) {
      setWorlds(previewWorlds ?? []);
      return;
    }
    try {
      setWorlds(await api.worlds(p.dir));
    } catch (e) {
      setErr(String(e));
    }
  }

  async function loadBackups() {
    if (preview) {
      setBackups(previewBackups ?? []);
      return;
    }
    try {
      setBackups(await api.worldBackups(p.dir));
    } catch (e) {
      setErr(String(e));
    }
  }

  useEffect(() => {
    loadMods();
    loadWorlds();
    loadBackups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id]);

  // mods klasörü dışarıdan (Explorer/AppData) değişebilir: hafif parmak izi
  // yoklamasıyla (ad+boyut+tarih) değişiklik anında listeye yansıtılır.
  useEffect(() => {
    if (preview) return undefined;
    let alive = true;
    const refresh = async () => {
      try {
        const stamp = await api.modsStamp(p.dir);
        if (!alive || stamp === stampRef.current) return;
        stampRef.current = stamp;
        await loadMods();
      } catch {
        /* geçici kilit/izin hataları listeyi bozmasın */
      }
    };
    const id = setInterval(refresh, 2500);
    window.addEventListener('focus', refresh);
    return () => {
      alive = false;
      clearInterval(id);
      window.removeEventListener('focus', refresh);
    };
  }, [p.dir, preview]);

  // Jar sürükle-bırak: bırakılan her .jar bu profilin mods klasörüne kurulur.
  useEffect(() => {
    let unlisten;
    if (!window.__TAURI_INTERNALS__) return undefined;
    getCurrentWindow()
      .onDragDropEvent((e) => {
        const { type } = e.payload;
        if (type === 'enter' || type === 'over') setDragging(true);
        else if (type === 'leave') setDragging(false);
        else if (type === 'drop') {
          setDragging(false);
          const content = (e.payload.paths ?? []).filter((x) => isJar(x) || isZip(x));
          if (!content.length) {
            setErr(t('prof.onlyMrpack'));
            return;
          }
          dropJars(content);
        }
      })
      .then((f) => (unlisten = f));
    return () => unlisten?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.dir, p.loader]);

  async function dropJars(paths) {
    setErr('');
    setFlash('');
    if (paths.some(isJar) && p.loader !== 'fabric') {
      setErr(t('prof.modFabricOnly'));
      return;
    }
    setDropBusy(true);
    try {
      const counts = await installContentFiles(p.dir, paths);
      if (!counts.done && counts.firstError) {
        setErr(counts.firstError);
        return;
      }
      setFlash(
        counts.skipped
          ? t('prof.contentDroppedSkip', { summary: droppedSummary(t, counts), name: p.name, skipped: counts.skipped })
          : t('prof.contentDropped', { summary: droppedSummary(t, counts), name: p.name }),
      );
      await loadMods();
    } finally {
      setDropBusy(false);
    }
  }

  async function toggle(m) {
    setErr('');
    try {
      await api.toggleMod(p.dir, m.file, !m.enabled);
      await loadMods();
    } catch (e) {
      setErr(String(e));
    }
  }

  async function addJar() {
    setErr('');
    setFlash('');
    if (p.loader !== 'fabric') {
      setErr(t('prof.modFabricOnly'));
      return;
    }
    setAdding(true);
    try {
      if (preview) {
        const stamp = Date.now();
        setMods((prev) => [
          { file: `yeni-mod-${stamp}.jar`, name: `yeni-mod-${stamp}`, enabled: true, size: 640 * 1024, icon: null },
          ...(prev ?? []),
        ]);
        setFlash(t('prof.modAdded', { name: `yeni-mod-${stamp}` }));
      } else {
        const path = await api.pickFile([{ name: 'Minecraft mod (.jar)', extensions: ['jar'] }]);
        if (!path) return;
        const mod = await api.importMod(p.dir, path);
        setFlash(t('prof.modAdded', { name: mod.name }));
        await loadMods();
      }
    } catch (e) {
      setErr(String(e));
    } finally {
      setAdding(false);
    }
  }

  async function removeMod(m) {
    setErr('');
    setFlash('');
    setConfirm('');
    setBusy(`mod:${m.file}`);
    try {
      if (!preview) await api.deleteMod(p.dir, m.file);
      setMods((prev) => (prev ?? []).filter((x) => x.file !== m.file));
      setFlash(t('prof.modDeleted', { name: m.name }));
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy('');
    }
  }

  async function backupWorld(w) {
    setErr('');
    setFlash('');
    setBusy(`world:${w.name}`);
    try {
      if (preview) {
        const now = Math.floor(Date.now() / 1000);
        setBackups((prev) => [{ file: `${w.name}-${now}.zip`, world: w.name, size: 24 * 1024 * 1024, created: now }, ...(prev ?? [])]);
      } else {
        const b = await api.backupWorld(p.dir, w.name);
        setBackups((prev) => [b, ...(prev ?? [])]);
      }
      setFlash(t('prof.backupDone', { world: w.name }));
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy('');
    }
  }

  async function restoreBackup(b) {
    setErr('');
    setFlash('');
    setConfirm('');
    setBusy(`restore:${b.file}`);
    try {
      if (preview) {
        setFlash(t('prof.restored', { world: b.world }));
      } else {
        const world = await api.restoreWorldBackup(p.dir, b.file);
        setFlash(t('prof.restored', { world }));
        await Promise.all([loadWorlds(), loadBackups()]);
      }
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy('');
    }
  }

  async function deleteBackup(b) {
    setErr('');
    setFlash('');
    setConfirm('');
    setBusy(`delete:${b.file}`);
    try {
      if (!preview) await api.deleteWorldBackup(p.dir, b.file);
      setBackups((prev) => (prev ?? []).filter((x) => x.file !== b.file));
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy('');
    }
  }

  const fmtSize = (bytes) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  const fmtStamp = (ts) =>
    new Date(ts * 1000).toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

  async function exportPack() {
    setErr('');
    setFlash('');
    try {
      if (preview) {
        setFlash(t('prof.exportDone', { file: `${p.name}.mrpack`, n: 12 }));
        return;
      }
      const path = await api.saveFile({
        defaultPath: `${p.name}.mrpack`,
        filters: [{ name: 'Modrinth modpack', extensions: ['mrpack'] }],
      });
      if (!path) return;
      setExporting(true);
      const res = await api.exportMrpack(p.id, path);
      const file = res.path.split(/[\\/]/).pop();
      setFlash(t('prof.exportDone', { file, n: res.files }));
    } catch (e) {
      setErr(String(e));
    } finally {
      setExporting(false);
    }
  }

  // Profil paylaşımı: sürüm + etkin modların modrinth slug listesi kısa koda dönüşür.
  async function ensureShareCode(forceNew = false) {
    if (shareCode && !forceNew) return shareCode;
    const serverUrl = String(getSettings().friendServer || '').trim();
    if (!serverUrl) throw new Error(t('share.serverRequired'));
    const list = mods ?? (await api.mods(p.dir));
    const slugs = [...new Set(list.filter((m) => m.enabled).map((m) => slugOf(m.file)).filter(Boolean))];
    // Tüm dosyalar (mod, kaynak paketi, shader) ve Sodium/VulkanMod ayarları
    // koda gömülür; alıcı içerikleri Modrinth'ten hash ile indirir.
    const [files, config] = await Promise.all([
      api.contentHashes(p.dir).catch(() => []),
      api.readShareConfigs(p.dir).catch(() => ({})),
    ]);
    const result = await api.shareCreate(serverUrl, 'profile', null, {
      name: p.name,
      mc: p.mc_version,
      loader: p.loader,
      mods: slugs,
      files,
      config,
    });
    setShareCode(result.code);
    return result.code;
  }

  async function loadShareFriends() {
    if (preview) return;
    const serverUrl = String(getSettings().friendServer || '').trim();
    if (!serverUrl) {
      setFriendsErr(t('share.serverRequired'));
      return;
    }
    setFriendsLoading(true);
    setFriendsErr('');
    try {
      const st = await api.friendsState(serverUrl);
      setFriendsList(Array.isArray(st?.friends) ? st.friends : []);
    } catch (e) {
      setFriendsErr(String(e));
    } finally {
      setFriendsLoading(false);
    }
  }

  useEffect(() => {
    if (tab === 'share' || shareModalOpen) {
      loadShareFriends();
    }
  }, [tab, shareModalOpen]);

  async function shareProfile() {
    setErr('');
    setFlash('');
    setDmResult('');
    setSharing(true);
    try {
      await ensureShareCode(false);
      setShareModalOpen(true);
    } catch (e) {
      setErr(String(e));
    } finally {
      setSharing(false);
    }
  }

  function toggleSelectFriend(name) {
    setSelectedFriends((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    );
  }

  async function sendProfileDm() {
    if (!selectedFriends.length || dmSending) return;
    setErr('');
    setDmResult('');
    const serverUrl = String(getSettings().friendServer || '').trim();
    if (!serverUrl) {
      setErr(t('share.serverRequired'));
      return;
    }
    setDmSending(true);
    try {
      const code = await ensureShareCode(false);
      const list = mods ?? (await api.mods(p.dir).catch(() => []));
      const modCount = list.filter((m) => m.enabled).length;
      const safeName = String(p.name || 'Profil').replace(/[|\[\]\r\n]+/g, ' ').trim().slice(0, 40) || 'Profil';
      const payload = `[[ATEMINGO_PROFILE|${code}|${safeName}|${p.mc_version}|${p.loader}|${modCount}]]`;
      let sent = 0;
      const failed = [];
      for (const friendName of selectedFriends) {
        try {
          await api.chatSend(serverUrl, friendName, payload);
          sent += 1;
        } catch {
          failed.push(friendName);
        }
      }
      if (sent > 0) {
        setDmResult(
          lang() === 'en'
            ? `Profile sent via DM to ${sent} friend${sent > 1 ? 's' : ''}${failed.length ? ` (${failed.length} failed)` : ''}!`
            : `Profil ${sent} arkadaşa DM ile gönderildi${failed.length ? ` (${failed.length} başarısız)` : ''}!`,
        );
        setSelectedFriends([]);
      } else {
        setErr(lang() === 'en' ? 'Could not send DM to selected friends.' : 'Seçilen arkadaşlara DM gönderilemedi.');
      }
    } catch (e) {
      setErr(String(e));
    } finally {
      setDmSending(false);
    }
  }

  const copyProfileCode = async () => {
    try {
      await navigator.clipboard.writeText(shareCode);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1600);
    } catch {
      setErr(t('share.copyManual'));
    }
  };

  const needle = query.trim().toLowerCase();
  const filteredMods = (mods ?? []).filter(
    (m) => !needle || m.name.toLowerCase().includes(needle) || m.file.toLowerCase().includes(needle),
  );

  const tabBtn = (id, label) => (
    <button
      onClick={() => setTab(id)}
      className={`rounded-full px-4 py-1.5 text-sm transition-colors ${
        tab === id ? 'bg-accent-500 font-semibold text-black' : 'bg-white/5 text-zinc-300 hover:bg-white/10'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-5">
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-30 grid place-items-center bg-[#0d0d0d]/60 backdrop-blur-sm">
          <div className="glass flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-accent-500 px-10 py-8 text-center">
            <PackagePlus size={26} className="text-accent-300" />
            <p className="text-lg font-bold text-accent-300">{t('prof.dropJarHint', { name: p.name })}</p>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button onClick={onBack} className="flex items-center gap-2 rounded-xl bg-white/5 px-4 py-2 text-sm hover:bg-white/10">
          <ArrowLeft size={16} /> {t('prof.back')}
        </button>
        <ProfileAvatar
          id={p.id}
          editable={!preview}
          onError={setErr}
          className="h-14 w-14 rounded-2xl shadow-[0_10px_26px_-10px_var(--accent-glow)] ring-1 ring-white/25"
          fallback={
            <span className="grid h-full w-full place-items-center bg-[linear-gradient(135deg,color-mix(in_srgb,var(--accent-a)_55%,transparent),color-mix(in_srgb,var(--accent-b)_35%,transparent))] text-white">
              <Layers3 size={24} strokeWidth={1.8} />
            </span>
          }
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-2xl font-black">{p.name}</h2>
            {p.fps_plus && <span title={t('prof.brandTagTitle')} className="shrink-0 rounded-full bg-emerald-400/15 px-2 py-1 text-[9px] font-black text-emerald-200">{t('prof.brandTag')}</span>}
          </div>
          <p className="text-sm text-zinc-400">
            {p.loader === 'fabric' ? 'Fabric' : 'Vanilla'} · {p.mc_version} · {timeAgo(p.last_played)}
          </p>
        </div>
        <button
          onClick={exportPack}
          disabled={exporting}
          title={t('prof.exportHint')}
          className="flex items-center gap-2 rounded-xl bg-white/5 px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-50"
        >
          <Package size={16} />
          {exporting ? t('prof.exporting') : t('prof.export')}
        </button>
        <button
          onClick={shareProfile}
          disabled={sharing}
          title={t('share.profileHint')}
          className="flex items-center gap-2 rounded-xl border border-cyan-200/25 bg-cyan-400/10 px-4 py-2.5 text-sm font-semibold text-cyan-100 transition-colors hover:bg-cyan-400/20 disabled:opacity-50"
        >
          <Share2 size={16} />
          {sharing ? t('share.sharing') : t('share.profile')}
        </button>
        <button
          onClick={() => onPlay(p.id)}
          disabled={loading}
          className="rounded-xl bg-[#3B82F6] px-6 py-2.5 font-black tracking-wide text-black hover:shadow-[0_0_20px_var(--accent-glow)] disabled:opacity-50"
        >
          {t('play.play')}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabBtn('content', t('nav.content'))}
        {tabBtn('worlds', t('dash.worlds'))}
        {tabBtn('share', lang() === 'en' ? 'Share with Friends' : 'Arkadaşlarla Paylaş')}
      </div>

      {err && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{err}</p>}
      {dropBusy && (
        <p className="flex items-center gap-2 rounded-xl border border-cyan-200/20 bg-cyan-400/10 p-3 text-sm text-cyan-100">
          <Loader2 size={15} className="animate-spin" /> {t('prof.installingMods')}
        </p>
      )}
      {flash && <p className="rounded-xl bg-accent-500/10 p-3 text-sm text-accent-200">{flash}</p>}

      {tab === 'content' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-auto text-sm text-zinc-400">
              {mods ? t('mods.count', { total: mods.length, on: mods.filter((m) => m.enabled).length }) : '…'}
            </p>
            {p.loader === 'fabric' && (
              <span className="hidden items-center gap-1.5 rounded-lg border border-dashed border-white/15 px-2.5 py-1.5 text-[11px] text-zinc-500 sm:flex">
                <PackagePlus size={12} /> {t('prof.dropTip')}
              </span>
            )}
            <button
              onClick={addJar}
              disabled={adding || p.loader !== 'fabric'}
              title={p.loader !== 'fabric' ? t('prof.modFabricOnly') : t('prof.addModHint')}
              className="flex items-center gap-2 rounded-xl bg-white/5 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-50"
            >
              {adding ? <Loader2 size={15} className="animate-spin" /> : <PackagePlus size={15} />}
              {t('prof.addMod')}
            </button>
            <button onClick={() => onNavigate('discover', p.id)} className="rounded-xl bg-[#3B82F6] px-4 py-2 text-sm font-semibold text-black">
              {t('prof.browse')}
            </button>
          </div>
          <label className="glass flex items-center gap-2.5 rounded-xl border border-white/[0.06] px-3.5 py-2.5 transition-colors focus-within:border-white/25">
            <Search size={15} className="shrink-0 text-zinc-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('mods.search')}
              className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t('prof.clearSearch')}
                className="grid h-5 w-5 shrink-0 place-items-center rounded text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X size={13} />
              </button>
            )}
          </label>
          {p.loader !== 'fabric' && <p className="text-xs text-amber-200/80">{t('prof.modFabricOnly')}</p>}
          {mods && mods.length === 0 && <p className="text-zinc-500">{t('prof.noMods')}</p>}
          {mods && mods.length > 0 && filteredMods.length === 0 && <p className="text-zinc-500">{t('prof.noMatch')}</p>}
          {filteredMods.map((m) => (
            <div key={m.file} className={`glass flex items-center gap-3.5 rounded-2xl border border-white/[0.06] p-3 transition-colors hover:border-white/20 ${m.enabled ? '' : 'opacity-60'}`}>
              <ModThumb mod={m} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{m.name}</p>
                <p className="truncate text-xs text-zinc-500">
                  {m.file} · {(m.size / 1024).toFixed(0)} KB
                </p>
              </div>
              {confirm === `mod:${m.file}` ? (
                <div className="flex shrink-0 items-center gap-2">
                  <span className="hidden text-xs text-zinc-400 sm:inline">{t('prof.modDeleteConfirm')}</span>
                  <button
                    onClick={() => removeMod(m)}
                    disabled={busy === `mod:${m.file}`}
                    className="rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/30 disabled:opacity-50"
                  >
                    {busy === `mod:${m.file}` ? <Loader2 size={13} className="animate-spin" /> : t('prof.confirm')}
                  </button>
                  <button onClick={() => setConfirm('')} className="rounded-lg bg-white/5 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10">
                    {t('prof.cancel')}
                  </button>
                </div>
              ) : (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    onClick={() => toggle(m)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      m.enabled ? 'bg-accent-500/20 text-accent-300' : 'bg-zinc-700/60 text-zinc-300'
                    }`}
                  >
                    {m.enabled ? t('mods.disable') : t('mods.enable')}
                  </button>
                  <button
                    onClick={() => setConfirm(`mod:${m.file}`)}
                    title={t('prof.deleteMod')}
                    aria-label={t('prof.deleteMod')}
                    className="grid h-[30px] w-[30px] place-items-center rounded-lg bg-white/5 text-zinc-400 hover:bg-red-500/15 hover:text-red-300"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'worlds' && (
        <div className="space-y-4">
          <div className="space-y-2">
            {worlds && worlds.length === 0 && <p className="text-zinc-500">{t('prof.noWorlds')}</p>}
            {(worlds ?? []).map((w) => {
              const count = (backups ?? []).filter((b) => b.world === w.name).length;
              return (
                <div key={w.name} className="glass flex flex-wrap items-center justify-between gap-3 rounded-xl p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/5 text-accent-300">
                      <HardDrive size={16} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{w.name}</p>
                      <p className="text-xs text-zinc-500">
                        {new Date(w.modified * 1000).toLocaleDateString()} ·{' '}
                        {count === 1 ? t('prof.backupCountOne') : t('prof.backupCount', { n: count })}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => backupWorld(w)}
                    disabled={busy === `world:${w.name}`}
                    className="flex shrink-0 items-center gap-2 rounded-lg bg-accent-500/15 px-3 py-1.5 text-xs font-semibold text-accent-200 hover:bg-accent-500/25 disabled:opacity-50"
                  >
                    <Archive size={14} />
                    {busy === `world:${w.name}` ? t('prof.backingUp') : t('prof.backup')}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-semibold">{t('prof.backups')}</p>
              <p className="text-xs text-zinc-500">{t('prof.backupsHint')}</p>
            </div>
            {backups && backups.length === 0 && <p className="text-sm text-zinc-500">{t('prof.backupsEmpty')}</p>}
            <div className="space-y-2">
              {(backups ?? []).map((b) => (
                <div key={b.file} className="flex flex-wrap items-center gap-3 rounded-xl bg-white/[0.03] p-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{b.world}</p>
                    <p className="truncate text-xs text-zinc-500">
                      {fmtStamp(b.created)} · {fmtSize(b.size)}
                    </p>
                  </div>
                  {confirm === `restore:${b.file}` ? (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className="text-xs text-zinc-400">
                        {t('prof.restoreConfirm')} {t('prof.restoreNote')}
                      </span>
                      <button
                        onClick={() => restoreBackup(b)}
                        disabled={busy === `restore:${b.file}`}
                        className="rounded-lg bg-accent-500 px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-50"
                      >
                        {busy === `restore:${b.file}` ? t('prof.restoring') : t('prof.confirm')}
                      </button>
                      <button onClick={() => setConfirm('')} className="rounded-lg bg-white/5 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10">
                        {t('prof.cancel')}
                      </button>
                    </div>
                  ) : confirm === `delete:${b.file}` ? (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className="text-xs text-zinc-400">{t('prof.deleteConfirm')}</span>
                      <button
                        onClick={() => deleteBackup(b)}
                        disabled={busy === `delete:${b.file}`}
                        className="rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/30 disabled:opacity-50"
                      >
                        {t('prof.confirm')}
                      </button>
                      <button onClick={() => setConfirm('')} className="rounded-lg bg-white/5 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10">
                        {t('prof.cancel')}
                      </button>
                    </div>
                  ) : (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        onClick={() => setConfirm(`restore:${b.file}`)}
                        className="flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                      >
                        <RotateCcw size={13} /> {t('prof.restore')}
                      </button>
                      <button
                        onClick={() => setConfirm(`delete:${b.file}`)}
                        className="grid h-[30px] w-[30px] place-items-center rounded-lg bg-white/5 text-zinc-400 hover:bg-red-500/15 hover:text-red-300"
                        title={t('prof.deleteBackup')}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'share' && (
        <div className="space-y-4">
          <div className="glass rounded-2xl border border-cyan-200/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-2 text-sm font-black text-cyan-100">
                  <Share2 size={15} className="text-cyan-300" />
                  {lang() === 'en' ? 'Share Code' : 'Paylaşım Kodu'}
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {lang() === 'en'
                    ? 'Code stays active even after closing this screen.'
                    : 'Kod bu ekranı kapatsan bile aktif kalır; arkadaşların istediği zaman bağlanabilir.'}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setErr('');
                  setSharing(true);
                  try { await ensureShareCode(true); } catch (e) { setErr(String(e)); } finally { setSharing(false); }
                }}
                disabled={sharing}
                className="flex items-center gap-1.5 rounded-xl border border-cyan-200/25 bg-cyan-400/10 px-3 py-1.5 text-xs font-bold text-cyan-100 hover:bg-cyan-400/20 disabled:opacity-50"
              >
                {sharing ? <Loader2 size={13} className="animate-spin" /> : <Share2 size={13} />}
                {shareCode
                  ? (lang() === 'en' ? 'New Code' : 'Yeni Kod Üret')
                  : (lang() === 'en' ? 'Generate Code' : 'Kod Oluştur')}
              </button>
            </div>
            {shareCode && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-cyan-200/25 bg-cyan-400/10 px-3 py-2.5">
                <code className="text-lg font-black tracking-[.2em] text-cyan-50">{shareCode}</code>
                <button
                  type="button"
                  onClick={copyProfileCode}
                  className="ml-auto flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-white/20"
                >
                  <Copy size={13} /> {shareCopied ? t('share.copied') : t('share.copy')}
                </button>
              </div>
            )}
          </div>

          <div className="glass rounded-2xl border border-white/[0.08] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-2 text-sm font-black text-white">
                  <Users size={15} className="text-emerald-300" />
                  {lang() === 'en' ? 'Send Profile via DM (Single or Bulk)' : 'Arkadaşlara DM ile Gönder (Tekli / Toplu)'}
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {lang() === 'en'
                    ? 'Select one or multiple friends — they can install this modpack in one click from DM.'
                    : 'Bir veya birden fazla arkadaşını seç; DM üzerinden tek tıkla bu modpack/profili kurabilirler.'}
                </p>
              </div>
              {friendsList.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const filtered = friendsList.filter((f) =>
                      !friendSearch.trim() || f.name.toLowerCase().includes(friendSearch.trim().toLowerCase()),
                    );
                    const allSelected = filtered.length > 0 && filtered.every((f) => selectedFriends.includes(f.name));
                    setSelectedFriends(allSelected ? [] : filtered.map((f) => f.name));
                  }}
                  className="rounded-lg bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/10"
                >
                  {selectedFriends.length === friendsList.length && friendsList.length > 0
                    ? (lang() === 'en' ? 'Clear All' : 'Seçimi Temizle')
                    : (lang() === 'en' ? 'Select All' : 'Tümünü Seç')}
                </button>
              )}
            </div>

            {friendsList.length > 4 && (
              <label className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2">
                <Search size={14} className="text-zinc-500" />
                <input
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder={lang() === 'en' ? 'Search friends...' : 'Arkadaş ara...'}
                  className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                />
              </label>
            )}

            {friendsLoading ? (
              <p className="flex items-center gap-2 py-4 text-xs text-zinc-400">
                <Loader2 size={14} className="animate-spin" /> {lang() === 'en' ? 'Loading friends...' : 'Arkadaşlar yükleniyor...'}
              </p>
            ) : friendsErr ? (
              <p className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-200">{friendsErr}</p>
            ) : friendsList.length === 0 ? (
              <p className="py-4 text-xs text-zinc-500">
                {lang() === 'en' ? 'No friends found yet. Add friends from the Friends page.' : 'Henüz arkadaşın yok. Arkadaşlar sekmesinden arkadaş ekleyebilirsin.'}
              </p>
            ) : (
              <div className="grid max-h-[260px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {friendsList
                  .filter((f) => !friendSearch.trim() || f.name.toLowerCase().includes(friendSearch.trim().toLowerCase()))
                  .map((f) => {
                    const checked = selectedFriends.includes(f.name);
                    return (
                      <button
                        key={f.name}
                        type="button"
                        onClick={() => toggleSelectFriend(f.name)}
                        className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition ${
                          checked
                            ? 'border-emerald-400/50 bg-emerald-400/15 text-white'
                            : 'border-white/[0.07] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="relative h-8 w-8 shrink-0">
                          <img
                            src={f.avatar || `https://mc-heads.net/avatar/${encodeURIComponent(f.name)}/48`}
                            alt=""
                            className="h-full w-full rounded-lg border border-white/10 object-cover"
                            style={f.avatar ? undefined : { imageRendering: 'pixelated' }}
                          />
                          <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0e1118] ${f.online ? 'bg-emerald-400' : 'bg-zinc-600'}`} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-bold">{f.name}</span>
                          <span className="block text-[10px] text-zinc-400">
                            {f.online ? (lang() === 'en' ? 'Online' : 'Çevrimiçi') : (lang() === 'en' ? 'Offline' : 'Çevrimdışı')}
                          </span>
                        </span>
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${
                          checked ? 'border-emerald-300 bg-emerald-400 text-black' : 'border-white/20 bg-white/5'
                        }`}>
                          {checked && <Check size={12} strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}

            {dmResult && (
              <p className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-2.5 text-xs font-semibold text-emerald-200">
                {dmResult}
              </p>
            )}

            <button
              type="button"
              onClick={sendProfileDm}
              disabled={!selectedFriends.length || dmSending}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 py-2.5 text-xs font-black text-slate-950 transition hover:brightness-110 disabled:opacity-40"
            >
              {dmSending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              {dmSending
                ? (lang() === 'en' ? 'Sending...' : 'Gönderiliyor...')
                : (lang() === 'en'
                  ? `Send DM to Selected (${selectedFriends.length})`
                  : `Seçilenlere DM Gönder (${selectedFriends.length})`)}
            </button>
          </div>
        </div>
      )}

      <GlassModal open={shareModalOpen && Boolean(shareCode)} onClose={() => setShareModalOpen(false)}>
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-black">
                <Share2 size={17} className="text-cyan-200" /> {t('share.profileTitle')}
              </h3>
              <p className="mt-1 text-xs text-zinc-400">{t('share.profileHint')}</p>
            </div>
            <button
              onClick={() => setShareModalOpen(false)}
              className="rounded-lg bg-white/5 p-1.5 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cyan-200/25 bg-cyan-400/10 px-3 py-2.5">
            <code className="text-lg font-black tracking-[.2em] text-cyan-50">{shareCode}</code>
            <button
              onClick={copyProfileCode}
              className="ml-auto flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-white/20"
            >
              <Copy size={13} /> {shareCopied ? t('share.copied') : t('share.copy')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => { setShareModalOpen(false); setTab('share'); }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-400/15 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-400/25"
          >
            <Users size={14} />
            {lang() === 'en' ? 'Send Directly to Friends via DM' : 'Arkadaşlara DM ile Gönder (Tekli / Toplu)'}
          </button>

          {(mods ?? []).filter((m) => m.enabled).length === 0 && (
            <p className="text-xs text-zinc-500">{t('share.profileNoMods')}</p>
          )}
          <p className="text-[11px] text-zinc-500">{t('share.hint')}</p>
        </div>
      </GlassModal>
    </div>
  );
}
