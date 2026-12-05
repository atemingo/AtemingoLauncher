import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  Boxes,
  Check,
  Coffee,
  Copy,
  Cpu,
  Eye,
  Gauge,
  Layers,
  Loader2,
  MemoryStick,
  Minimize2,
  Monitor,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  Wifi,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { latestFile } from '../lib/modrinth';
import { getSettings, saveSettings } from '../lib/settings';
import {
  PERF_GROUPS,
  PERF_MODS,
  PERF_PRESETS,
  isPerfModInstalled,
  perfFlags,
} from '../lib/performance';
import {
  DEFAULT_SNAPSHOT,
  OPTION_FIELDS,
  OPTION_PRESETS,
  cloudKeyOf,
  countChanges,
  describeLoad,
  optionLoad,
  parseOptions,
  readSnapshot,
  writeValues,
} from '../lib/gameOptions';

const MOD_ICONS = {
  'fabric-api': Boxes,
  sodium: Gauge,
  lithium: Cpu,
  'ferrite-core': MemoryStick,
  immediatelyfast: Zap,
  entityculling: Eye,
  moreculling: Eye,
  'cull-leaves': Layers,
  'sodium-extra': SlidersHorizontal,
  'entity-view-distance': Eye,
  'c2me-fabric': Layers,
  krypton: Wifi,
  badoptimizations: Activity,
  threadtweak: Cpu,
  'dynamic-fps': Monitor,
  clumps: Sparkles,
  exordium: Gauge,
  'particle-core': Sparkles,
  debugify: ShieldCheck,
  modernfix: Wand2,
  scalablelux: Zap,
  noisium: Layers,
  nvidium: Monitor,
};

const IMPACT_TONE = {
  high: 'border-emerald-300/25 bg-emerald-400/10 text-emerald-100',
  medium: 'border-cyan-200/25 bg-cyan-400/10 text-cyan-100',
  low: 'border-white/15 bg-white/[.06] text-zinc-300',
  beta: 'border-amber-300/25 bg-amber-400/10 text-amber-100',
  dep: 'border-white/10 bg-white/[.04] text-zinc-400',
};

const LOAD_TONE = {
  low: 'text-emerald-300',
  mid: 'text-amber-300',
  high: 'text-rose-300',
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Oyun penceresi küçüldükçe ekran kartı daha az piksel çizer: en doğrudan FPS kaldıracı.
const RES_PRESETS = [
  { w: 1280, h: 720, key: 'fast' },
  { w: 1600, h: 900, key: 'balanced' },
  { w: 1920, h: 1080, key: 'sharp' },
];

function optionText(field, value) {
  if (field.key === 'renderDistance' || field.key === 'simulationDistance') return `${value} ${t('opt.unit.chunk')}`;
  if (field.key === 'maxFps') return value === 0 ? t('opt.value.unlimited') : `${value} ${t('opt.unit.fps')}`;
  if (field.key === 'entityDistanceScaling') return `%${Math.round(value * 100)}`;
  if (field.kind === 'toggle') return value ? t('opt.value.on') : t('opt.value.off');
  return String(value);
}

function choiceText(field, value) {
  if (field.key === 'graphicsMode') return t(`opt.value.graphics.${value}`);
  if (field.key === 'particles') return t(`opt.value.particles.${value}`);
  return optionText(field, value);
}

function OptionField({ field, value, onChange }) {
  const label = t(`opt.field.${field.key}`);
  const base = 'rounded-xl border border-white/10 bg-white/[.025] p-3';

  if (field.kind === 'range') {
    return (
      <div className={base}>
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[10px] font-bold text-zinc-300">{label}</p>
          <p className="shrink-0 text-[10px] font-black text-white">{optionText(field, value)}</p>
        </div>
        <input
          type="range"
          min={field.min}
          max={field.max}
          step={1}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-label={label}
          className="mt-2 w-full accent-[var(--accent-b)]"
        />
      </div>
    );
  }

  if (field.kind === 'choice') {
    return (
      <div className={base}>
        <p className="truncate text-[10px] font-bold text-zinc-300">{label}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {field.values.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onChange(option)}
              aria-pressed={value === option}
              className={`rounded-full border px-2 py-1 text-[9px] font-bold transition-colors ${
                value === option
                  ? 'border-cyan-200/30 bg-cyan-300/10 text-cyan-100'
                  : 'border-white/10 bg-white/[.03] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {choiceText(field, option)}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      aria-pressed={value}
      className={`${base} flex items-center justify-between gap-2 text-left transition-colors hover:border-white/20`}
    >
      <span className="truncate text-[10px] font-bold text-zinc-300">{label}</span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${value ? 'bg-[var(--accent-b)]' : 'bg-white/15'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${value ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

function StepChip({ step }) {
  const Icon =
    step.status === 'done' ? Check : step.status === 'run' ? Loader2 : step.status === 'error' ? AlertTriangle : step.status === 'skip' ? Minimize2 : Gauge;
  const tone =
    step.status === 'done'
      ? 'border-emerald-300/25 bg-emerald-400/10 text-emerald-100'
      : step.status === 'run'
        ? 'border-cyan-200/30 bg-cyan-300/10 text-cyan-100'
        : step.status === 'error'
          ? 'border-rose-300/25 bg-rose-400/10 text-rose-100'
          : step.status === 'skip'
            ? 'border-white/10 bg-white/[.03] text-zinc-500'
            : 'border-white/10 bg-white/[.03] text-zinc-400';

  return (
    <span className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-bold ${tone}`}>
      <Icon size={11} className={step.status === 'run' ? 'animate-spin' : ''} />
      {t(`perf.step.${step.id}`)}
    </span>
  );
}

export default function Performance({
  selected, baseDir, onNavigate, onChanged, onSelect,
  preview, previewMods, previewOptions, previewConflicts,
  perfMode = false, onTogglePerf,
}) {
  const [settings, setSettings] = useState(getSettings);
  const [mods, setMods] = useState(previewMods ?? null);
  const [states, setStates] = useState({});
  const [flash, setFlash] = useState('');
  const [copied, setCopied] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [target, setTarget] = useState(null);
  const [fabricBusy, setFabricBusy] = useState(false);
  const [steps, setSteps] = useState(null);
  const [masterBusy, setMasterBusy] = useState(false);

  const [options, setOptions] = useState(null);
  const [draft, setDraft] = useState(DEFAULT_SNAPSHOT);
  const [optBusy, setOptBusy] = useState('');
  const [conflicts, setConflicts] = useState(null);

  const flashTimer = useRef(0);
  const masterRef = useRef(false);
  const showFlash = (message) => {
    setFlash(message);
    clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(''), 4200);
  };
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  const profile = target ?? selected;
  const selectedId = selected?.id;
  const dir = profile?.dir;
  const version = profile?.mc_version;
  const isFabric = profile?.loader === 'fabric';

  const preset = settings.perfPreset ?? 'balanced';
  const flags = perfFlags(preset, settings.ramMb);
  const impact = PERF_PRESETS.find((item) => item.id === preset)?.impact ?? 0;

  // Profil değişince yükleme durumları sıfırlanır; hedef profil seçili kaldıysa korunur.
  useEffect(() => {
    setStates({});
    setLoadError('');
    if (masterRef.current) return;
    setSteps(null);
    setTarget((current) => (current && current.id === selectedId ? current : null));
  }, [selectedId]);

  useEffect(() => {
    if (previewMods && !target) {
      setMods(previewMods);
      return;
    }
    if (!dir) {
      setMods([]);
      return;
    }
    if (preview) return;
    let alive = true;
    api.mods(dir)
      .then((list) => alive && setMods(list))
      .catch((error) => alive && setLoadError(String(error)));
    return () => {
      alive = false;
    };
  }, [dir, preview, previewMods, target]);

  useEffect(() => {
    if (!dir) {
      setOptions(null);
      return;
    }
    if (preview) {
      setOptions({ text: previewOptions ?? '', hasFile: Boolean(previewOptions), backup: false });
      return;
    }
    let alive = true;
    api.readInstanceText(dir, 'options.txt')
      .then(async (text) => {
        const backup = await api.readInstanceText(dir, 'options.txt.atemingo-backup').catch(() => null);
        if (!alive) return;
        setOptions({ text: text ?? '', hasFile: text !== null, backup: backup !== null });
      })
      .catch(() => alive && setLoadError(t('opt.loadError')));
    return () => {
      alive = false;
    };
  }, [dir, preview, previewOptions]);

  const fileSnapshot = useMemo(() => (options ? readSnapshot(parseOptions(options.text)) : null), [options]);

  useEffect(() => {
    if (fileSnapshot) setDraft(fileSnapshot);
  }, [fileSnapshot]);

  useEffect(() => {
    if (!dir) {
      setConflicts(null);
      return;
    }
    if (preview) {
      setConflicts(previewConflicts ?? []);
      return;
    }
    let alive = true;
    api.checkModConflicts(dir)
      .then((list) => alive && setConflicts(list))
      .catch(() => alive && setConflicts(null));
    return () => {
      alive = false;
    };
  }, [dir, preview, previewConflicts]);

  const update = (key, value) => {
    const next = saveSettings({ ...settings, [key]: value });
    setSettings(next);
    return next;
  };

  const setResolution = (width, height) => {
    const next = saveSettings({ ...settings, width, height, fullscreen: false });
    setSettings(next);
  };

  const setStep = (id, status) =>
    setSteps((list) => (list || []).map((step) => (step.id === id ? { ...step, status } : step)));

  async function writeSnapshot(dirArg, values) {
    if (!dirArg) return false;
    let base = '';
    if (preview) {
      base = dirArg === dir ? options?.text ?? '' : '';
    } else if (dirArg === dir && options) {
      base = options.text;
    } else {
      base = (await api.readInstanceText(dirArg, 'options.txt')) ?? '';
    }
    const parsed = parseOptions(base);
    const text = writeValues(parsed, values, cloudKeyOf(parsed));
    if (preview) {
      if (dirArg === dir) setOptions({ text, hasFile: true, backup: false });
      return false;
    }
    const backed = await api.writeInstanceText(dirArg, 'options.txt', text, true);
    if (dirArg === dir) {
      setOptions({ text, hasFile: true, backup: Boolean(backed) || Boolean(options?.backup) });
    }
    return backed;
  }

  async function installMod(entry, dirArg = dir) {
    if (!dirArg || !version) return 'error';
    setStates((current) => ({ ...current, [entry.slug]: 'loading' }));
    try {
      if (preview) {
        await wait(450);
        setMods((list) => [...(list || []), { name: entry.name, file: `${entry.slug}.jar`, size: 0, enabled: true }]);
      } else {
        const file = await latestFile(entry.slug, { gameVersion: version, loader: 'fabric', projectType: 'mod' });
        if (!file) {
          setStates((current) => ({ ...current, [entry.slug]: 'unsupported' }));
          return 'unsupported';
        }
        await api.download(dirArg, file);
        setMods(await api.mods(dirArg));
      }
      setStates((current) => ({ ...current, [entry.slug]: 'done' }));
      return 'done';
    } catch (error) {
      setStates((current) => ({ ...current, [entry.slug]: 'error' }));
      showFlash(String(error));
      return 'error';
    }
  }

  // Tek tıkla kurulumda donanıma bağlı/deneysel modlar atlanır; elle kurulabilir.
  async function installAll(dirArg = dir, knownMods = dirArg === selected?.dir ? mods : [], { risky = false } = {}) {
    if (!dirArg) return { done: 0, failed: 0 };
    const pool = risky ? PERF_MODS : PERF_MODS.filter((entry) => !entry.risky);
    const already = new Set(pool.filter((entry) => isPerfModInstalled(entry, knownMods)).map((entry) => entry.slug));
    let done = 0;
    let failed = 0;
    for (const entry of pool) {
      if (already.has(entry.slug)) continue;
      const result = await installMod(entry, dirArg);
      if (result === 'done') done += 1;
      if (result === 'error') failed += 1;
    }
    return { done, failed };
  }

  async function ensureFabric(prof) {
    if (!prof) return null;
    if (prof.loader === 'fabric') return prof;
    if (preview) {
      await wait(900);
      const view = { ...prof, id: `${prof.id}-fps`, name: `${prof.name} · FPS`, loader: 'fabric' };
      setTarget(view);
      return view;
    }
    const view = await api.createProfile(baseDir, `${prof.name} · FPS`, prof.mc_version, 'fabric');
    setTarget(view);
    onChanged?.();
    onSelect?.(view.id);
    return view;
  }

  async function runMaster(optionsPreset = 'balanced') {
    if (masterBusy) return;
    if (!selected) {
      showFlash(t('perf.noProfile'));
      return;
    }
    setMasterBusy(true);
    masterRef.current = true;
    setCopied(false);
    setSteps([
      { id: 'jvm', status: 'wait' },
      { id: 'ram', status: 'wait' },
      { id: 'fabric', status: 'wait' },
      { id: 'mods', status: 'wait' },
      { id: 'options', status: 'wait' },
    ]);
    try {
      const next = saveSettings({ ...settings, perfPreset: 'boost', ramMb: Math.max(settings.ramMb, 6144) });
      setSettings(next);
      setStep('jvm', 'done');
      setStep('ram', 'done');

      let prof = profile;
      if (prof?.loader === 'fabric') {
        setStep('fabric', 'skip');
      } else {
        setStep('fabric', 'run');
        prof = await ensureFabric(prof);
        if (!prof) throw new Error(t('perf.noProfile'));
        setStep('fabric', 'done');
      }

      setStep('mods', 'run');
      const known = prof.id === selected.id ? mods : [];
      const result = await installAll(prof.dir, known);
      setStep('mods', result.failed && !result.done ? 'error' : result.done ? 'done' : 'skip');

      setStep('options', 'run');
      await writeSnapshot(prof.dir, OPTION_PRESETS[optionsPreset]);
      setStep('options', 'done');
      showFlash(t(optionsPreset === 'competitive' ? 'perf.masterMaxDone' : 'perf.masterDone'));
    } catch (error) {
      showFlash(String(error));
      setSteps((list) => (list || []).map((step) => (step.status === 'run' ? { ...step, status: 'error' } : step)));
    } finally {
      masterRef.current = false;
      setMasterBusy(false);
    }
  }

  const copyFlags = async () => {
    try {
      await navigator.clipboard.writeText(flags.join(' '));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const makeFabric = async () => {
    if (!selected || fabricBusy) return;
    setFabricBusy(true);
    try {
      const view = await ensureFabric(selected);
      showFlash(t('perf.makeFabricDone', { name: view?.name ?? '' }));
    } catch (error) {
      showFlash(String(error));
    } finally {
      setFabricBusy(false);
    }
  };

  const applyDraft = async () => {
    if (!dir) {
      showFlash(t('perf.noProfile'));
      return;
    }
    setOptBusy('apply');
    try {
      const values = Object.fromEntries(OPTION_FIELDS.map((field) => [field.key, draft[field.key]]));
      const backed = await writeSnapshot(dir, values);
      showFlash(t(backed ? 'opt.appliedBackup' : 'opt.applied'));
    } catch (error) {
      showFlash(String(error));
    } finally {
      setOptBusy('');
    }
  };

  const restoreOptions = async () => {
    if (!dir || preview) {
      showFlash(t('opt.noBackup'));
      return;
    }
    setOptBusy('restore');
    try {
      const backup = await api.readInstanceText(dir, 'options.txt.atemingo-backup');
      if (backup === null) {
        showFlash(t('opt.noBackup'));
        return;
      }
      await api.writeInstanceText(dir, 'options.txt', backup, false);
      setOptions({ text: backup, hasFile: true, backup: true });
      showFlash(t('opt.restored'));
    } catch (error) {
      showFlash(String(error));
    } finally {
      setOptBusy('');
    }
  };

  const missing = PERF_MODS.filter(
    (entry) =>
      !entry.risky &&
      !isPerfModInstalled(entry, mods) &&
      !['done', 'unsupported'].includes(states[entry.slug]),
  );
  const busy = Object.values(states).some((state) => state === 'loading');
  const ramGb = (settings.ramMb / 1024).toFixed(settings.ramMb % 1024 ? 1 : 0);
  const ringPercent = Math.round((impact / 3) * 100);

  const changes = fileSnapshot ? countChanges(fileSnapshot, draft) : 0;
  const currentLoad = fileSnapshot ? optionLoad(fileSnapshot) : 0;
  const draftLoad = optionLoad(draft);
  const loadDelta = currentLoad - draftLoad;
  const loadDrop = currentLoad > 0 ? Math.round((loadDelta / currentLoad) * 100) : 0;
  const loadTone = LOAD_TONE[describeLoad(draftLoad)];

  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 0 : 0;
  const deviceMemory = typeof navigator !== 'undefined' ? navigator.deviceMemory || 0 : 0;
  const recommendedRam = deviceMemory >= 8 ? 6144 : 4096;
  const issueCount = (conflicts || []).reduce((sum, item) => sum + (item.issues?.length || 0), 0);
  const groups = PERF_GROUPS.map((id) => ({ id, mods: PERF_MODS.filter((entry) => entry.group === id) }));
  const activeOptionPreset = Object.keys(OPTION_PRESETS).find((id) =>
    OPTION_FIELDS.every((field) => draft[field.key] === OPTION_PRESETS[id][field.key]),
  );

  return (
    <section className="space-y-4 pb-2">
      <header className="hero-panel relative flex flex-wrap items-center justify-between gap-6 overflow-hidden border border-white/10 px-6 py-5">
        <span aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--accent-b)_22%,transparent),transparent_66%)]" />
        <div className="relative z-[1] min-w-0 max-w-xl">
          <p className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[.28em] text-cyan-200/75">
            <Gauge size={12} />
            {t('perf.eyebrow')}
          </p>
          <h2 className="mt-1.5 text-[clamp(24px,3vw,32px)] font-black tracking-tight text-white">{t('perf.title')}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{t('perf.desc')}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => runMaster('balanced')}
              disabled={masterBusy}
              className="flex h-11 items-center gap-2 rounded-xl bg-[color:var(--accent-a)] px-4 text-[10px] font-black uppercase tracking-[.18em] text-[color:var(--accent-ink)] shadow-[0_16px_34px_-18px_rgba(12,17,22,.7)] transition hover:brightness-105 disabled:cursor-wait disabled:opacity-70"
            >
              {masterBusy ? <Loader2 size={15} className="animate-spin" /> : <Zap size={15} />}
              {masterBusy ? t('perf.masterRunning') : t('perf.master')}
            </button>
            <button
              type="button"
              onClick={() => runMaster('competitive')}
              disabled={masterBusy}
              title={t('perf.masterMaxHint')}
              className="flex h-11 items-center gap-2 rounded-xl border border-[#d8b878]/40 bg-[#d8b878]/10 px-3.5 text-[10px] font-black uppercase tracking-[.16em] text-[#f2e4c6] transition-colors hover:border-[#d8b878]/60 hover:bg-[#d8b878]/15 disabled:cursor-wait disabled:opacity-60"
            >
              <Gauge size={14} />
              {t('perf.masterMax')}
            </button>
            <button
              type="button"
              onClick={() => update('perfPreset', 'boost')}
              className="flex h-11 items-center gap-2 rounded-xl border border-white/12 bg-white/[.04] px-3 text-[10px] font-bold text-zinc-200 transition-colors hover:border-white/25 hover:bg-white/[.08]"
            >
              <Coffee size={13} />
              {t('perf.preset.boost.name')}
            </button>
            <button
              type="button"
              onClick={onTogglePerf}
              aria-pressed={perfMode}
              title={t('perf.modeDesc')}
              className={`flex h-11 items-center gap-2 rounded-xl border px-3 text-[10px] font-bold transition-colors ${
                perfMode
                  ? 'border-white/25 bg-white/[.08] text-[color:var(--accent-b)]'
                  : 'border-white/12 bg-white/[.04] text-zinc-200 hover:border-white/25 hover:bg-white/[.08]'
              }`}
            >
              <Zap size={13} fill={perfMode ? 'currentColor' : 'none'} />
              {t('perf.mode')}
            </button>
            {flash && (
              <span role="status" className="rounded-full border border-emerald-300/25 bg-emerald-400/10 px-3 py-1.5 text-[10px] font-semibold text-emerald-100">
                {flash}
              </span>
            )}
          </div>
        </div>

        <div className="relative z-[1] flex shrink-0 items-center gap-4">
          <div
            className="relative grid h-28 w-28 place-items-center rounded-full"
            style={{ background: `conic-gradient(var(--accent-b) ${ringPercent}%, rgba(255,255,255,.08) 0)` }}
          >
            <div className="grid h-[104px] w-[104px] place-items-center rounded-full bg-[#232a33]/95 text-center">
              <div>
                <p className="text-[26px] font-black leading-none text-white">{flags.length}</p>
                <p className="mt-1 text-[8px] font-bold uppercase tracking-[.18em] text-zinc-500">{t('perf.flagCount')}</p>
              </div>
            </div>
          </div>
          <div className="hidden sm:block">
            <p className="text-[9px] font-bold uppercase tracking-[.18em] text-zinc-500">{t('perf.activePreset')}</p>
            <p className="mt-1 text-lg font-black text-white">{t(`perf.preset.${preset}.name`)}</p>
            <div className="mt-2 flex gap-1">
              {[1, 2, 3].map((step) => (
                <span
                  key={step}
                  className={`h-1.5 w-6 rounded-full ${step <= impact ? 'bg-[var(--accent-b)]' : 'bg-white/10'}`}
                />
              ))}
            </div>
          </div>
        </div>
      </header>

      {steps && (
        <div className="glass-card flex flex-wrap items-center gap-2 p-3">
          <p className="mr-1 text-[9px] font-black uppercase tracking-[.16em] text-zinc-500">{t('perf.steps')}</p>
          {steps.map((step) => (
            <StepChip key={step.id} step={step} />
          ))}
        </div>
      )}

      <section className="glass-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-cyan-200/80">{t('opt.eyebrow')}</p>
            <h3 className="mt-1 flex flex-wrap items-center gap-2 text-lg font-bold">
              <SlidersHorizontal size={16} className="text-cyan-200" />
              {t('opt.title')}
              {options?.hasFile && (
                <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold text-zinc-400">
                  {t('opt.file', { n: options.text.split(/\r?\n/).filter(Boolean).length })}
                </span>
              )}
              {options?.backup && (
                <span className="rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2 py-0.5 text-[9px] font-bold text-emerald-100">
                  {t('opt.backupChip')}
                </span>
              )}
            </h3>
            <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-zinc-500">{t('opt.desc')}</p>
          </div>
          <div className="min-w-[130px] rounded-xl border border-white/10 bg-white/[.04] px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[8px] font-bold uppercase tracking-[.14em] text-zinc-500">{t('opt.load')}</p>
              <p className={`text-[10px] font-black ${loadTone}`}>{t(`opt.load.${describeLoad(draftLoad)}`)}</p>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
              <span className={`block h-full rounded-full ${draftLoad > 62 ? 'bg-rose-300/80' : draftLoad > 35 ? 'bg-amber-300/80' : 'bg-emerald-300/80'}`} style={{ width: `${Math.max(6, draftLoad)}%` }} />
            </div>
            {fileSnapshot && loadDrop !== 0 && (
              <p className={`mt-1 text-[8px] font-bold ${loadDrop > 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                {t(loadDrop > 0 ? 'opt.loadDown' : 'opt.loadUp', { n: Math.abs(loadDrop) })}
              </p>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {Object.keys(OPTION_PRESETS).map((id) => {
            const active = activeOptionPreset === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setDraft({ ...DEFAULT_SNAPSHOT, ...OPTION_PRESETS[id] })}
                aria-pressed={active}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                  active ? 'border-cyan-200/35 bg-cyan-300/[.08]' : 'border-white/10 bg-white/[.025] hover:border-white/20'
                }`}
              >
                <span className="flex items-center gap-1.5 text-[10px] font-black text-white">
                  {active && <Check size={11} className="text-cyan-100" />}
                  {t(`opt.preset.${id}`)}
                </span>
                <span className="mt-0.5 block max-w-[170px] text-[9px] leading-snug text-zinc-500">{t(`opt.preset.${id}.desc`)}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {OPTION_FIELDS.map((field) => (
            <OptionField
              key={field.key}
              field={field}
              value={draft[field.key]}
              onChange={(value) => setDraft((current) => ({ ...current, [field.key]: value }))}
            />
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={applyDraft}
            disabled={!dir || Boolean(optBusy)}
            className="flex h-9 items-center gap-2 rounded-xl border border-cyan-300/25 bg-cyan-400/10 px-3 text-[10px] font-bold text-cyan-100 transition-colors hover:bg-cyan-400/15 disabled:opacity-40"
          >
            {optBusy === 'apply' ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            {optBusy === 'apply' ? t('opt.applying') : t('opt.apply')}
          </button>
          <button
            type="button"
            onClick={restoreOptions}
            disabled={!dir || Boolean(optBusy) || !options?.backup}
            className="flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-[10px] font-bold text-zinc-300 transition-colors hover:border-white/20 hover:bg-white/10 disabled:opacity-40"
          >
            {optBusy === 'restore' ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
            {optBusy === 'restore' ? t('opt.restoring') : t('opt.restore')}
          </button>
          <span className={`rounded-full border px-2.5 py-1 text-[9px] font-bold ${changes ? 'border-amber-300/25 bg-amber-400/10 text-amber-100' : 'border-white/10 bg-white/[.03] text-zinc-500'}`}>
            {changes ? t('opt.changed', { n: changes }) : t('opt.saved')}
          </span>
          <span className="ml-auto flex items-center gap-1.5 text-[9px] text-zinc-600">
            <AlertTriangle size={11} className="text-amber-300/70" />
            {t('opt.gameOpen')}
          </span>
        </div>

        {!options?.hasFile && dir && (
          <p className="mt-3 rounded-xl border border-amber-300/20 bg-amber-400/[.07] px-3 py-2 text-[10px] leading-relaxed text-amber-100/90">
            {t('opt.noFile')}
          </p>
        )}
        {!dir && (
          <p className="mt-3 rounded-xl border border-amber-300/20 bg-amber-400/[.07] px-3 py-2 text-[10px] text-amber-100">{t('perf.noProfile')}</p>
        )}
        {loadError && <p className="mt-2 text-[10px] text-rose-300">{loadError}</p>}
      </section>

      <section className="glass-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-cyan-200/80">{t('perf.modsEyebrow')}</p>
            <h3 className="mt-1 flex flex-wrap items-center gap-2 text-lg font-bold">
              {t('perf.modsTitle')}
              {profile?.name && (
                <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold text-zinc-400">
                  {t('perf.target')}: {profile.name}
                </span>
              )}
            </h3>
            <p className="mt-1 text-[11px] text-zinc-500">{t('perf.modsDesc')}</p>
          </div>
          <button
            type="button"
            onClick={() => installAll()}
            disabled={!isFabric || !mods || busy || missing.length === 0}
            className="flex h-9 shrink-0 items-center gap-2 rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-3 text-[10px] font-bold text-emerald-100 transition-colors hover:bg-emerald-400/15 disabled:opacity-40"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            {missing.length === 0 && mods ? t('perf.installAllDone') : t('perf.installAllCount', { n: missing.length })}
          </button>
        </div>

        {!selected && (
          <p className="mt-3 rounded-xl border border-amber-300/20 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">{t('perf.noProfile')}</p>
        )}

        {selected && !isFabric && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/20 bg-amber-400/[.08] px-3 py-2.5">
            <p className="min-w-0 flex-1 text-[10px] leading-relaxed text-amber-100/90">{t('perf.makeFabricDesc')}</p>
            <button
              type="button"
              onClick={makeFabric}
              disabled={fabricBusy}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-amber-200/30 bg-amber-300/15 px-2.5 text-[9px] font-bold text-amber-50 transition-colors hover:bg-amber-300/25 disabled:opacity-50"
            >
              {fabricBusy ? <Loader2 size={11} className="animate-spin" /> : <Layers size={11} />}
              {fabricBusy ? t('perf.makeFabricBusy') : t('perf.makeFabric')}
            </button>
          </div>
        )}

        {loadError && <p className="mt-3 text-[11px] text-rose-300">{loadError}</p>}

        {groups.map((group) => (
          <div key={group.id} className="mt-4">
            <div className="mb-2 flex flex-wrap items-baseline gap-2">
              <p className="text-[10px] font-black uppercase tracking-[.14em] text-zinc-300">{t(`perf.group.${group.id}`)}</p>
              {group.id === 'extreme' && (
                <span className="rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[.1em] text-amber-100">
                  {t('perf.risky')}
                </span>
              )}
              <p className="text-[9px] text-zinc-600">{t(`perf.group.${group.id}Desc`)}</p>
              {group.id === 'extreme' && (
                <button
                  type="button"
                  onClick={() => installAll(dir, mods, { risky: true })}
                  disabled={!isFabric || !mods || busy}
                  className="ml-auto flex h-7 items-center gap-1.5 rounded-lg border border-amber-200/25 bg-amber-300/10 px-2.5 text-[9px] font-bold text-amber-100 transition-colors hover:bg-amber-300/20 disabled:opacity-40"
                >
                  {busy ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
                  {t('perf.installGroup')}
                </button>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {group.mods.map((entry) => {
                const Icon = MOD_ICONS[entry.slug] ?? Gauge;
                const state = states[entry.slug];
                const installedMod = (mods || []).find((mod) => isPerfModInstalled(entry, [mod]));
                const installed = Boolean(installedMod) || state === 'done';
                const disabledMod = installed && !installedMod?.enabled && state !== 'done';
                return (
                  <div
                    key={entry.slug}
                    className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${
                      installed ? 'border-emerald-300/20 bg-emerald-400/[.05]' : 'border-white/10 bg-white/[.025]'
                    }`}
                  >
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${IMPACT_TONE[entry.impact]}`}>
                      <Icon size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-white">
                        {entry.name}
                        <span className={`rounded-full px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[.1em] ${IMPACT_TONE[entry.impact]}`}>
                          {t(`perf.impact.${entry.impact}`)}
                        </span>
                        {entry.risky && (
                          <span className="rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-[.1em] text-amber-100">
                            {t('perf.risky')}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-zinc-500">{t(`perf.mod.${entry.slug}`)}</p>
                    </div>
                    {installed ? (
                      <span className={`flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[9px] font-bold ${disabledMod ? 'bg-amber-400/10 text-amber-100' : 'bg-emerald-400/10 text-emerald-100'}`}>
                        <Check size={11} />
                        {disabledMod ? t('perf.disabled') : t('perf.installed')}
                      </span>
                    ) : state === 'unsupported' ? (
                      <span title={t('perf.unsupportedHint', { v: version ?? '' })} className="flex shrink-0 items-center gap-1 rounded-lg bg-white/[.06] px-2 py-1.5 text-[9px] font-bold text-zinc-400">
                        <AlertTriangle size={11} />
                        {t('perf.unsupported')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => installMod(entry)}
                        disabled={!isFabric || state === 'loading'}
                        className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[9px] font-bold text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/10 disabled:opacity-40"
                      >
                        {state === 'loading' ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
                        {state === 'loading' ? t('perf.installing') : t('perf.install')}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {PERF_PRESETS.map((item) => {
          const active = preset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => update('perfPreset', item.id)}
              aria-pressed={active}
              className={`group relative overflow-hidden rounded-2xl border p-4 text-left transition-all ${
                active
                  ? 'border-cyan-200/35 bg-cyan-300/[.07] shadow-[0_18px_40px_-28px_rgba(131,228,242,.8)]'
                  : 'border-white/10 bg-white/[.025] hover:-translate-y-0.5 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex gap-1">
                  {[1, 2, 3].map((step) => (
                    <span key={step} className={`h-1.5 w-5 rounded-full ${step <= item.impact ? 'bg-[var(--accent-b)]' : 'bg-white/10'}`} />
                  ))}
                </span>
                {active && <Check size={14} className="text-cyan-100" />}
              </div>
              <p className="mt-3 text-sm font-bold text-white">{t(`perf.preset.${item.id}.name`)}</p>
              <p className="mt-1 text-[11px] leading-snug text-zinc-500">{t(`perf.preset.${item.id}.desc`)}</p>
              <p className="mt-3 text-[9px] font-bold uppercase tracking-[.14em] text-zinc-600">
                {perfFlags(item.id, settings.ramMb).length} {t('perf.flagUnit')}
              </p>
            </button>
          );
        })}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="glass-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-cyan-200/80">{t('perf.ramEyebrow')}</p>
              <h3 className="mt-1 text-lg font-bold">{t('set.ram')}</h3>
            </div>
            <p className="text-2xl font-black text-white">
              {ramGb}
              <span className="ml-1 text-[10px] font-bold uppercase tracking-[.12em] text-zinc-500">GB</span>
            </p>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">{t('perf.ramDesc')}</p>
          <input
            type="range"
            min={2048}
            max={16384}
            step={512}
            value={settings.ramMb}
            onChange={(event) => update('ramMb', Number(event.target.value))}
            aria-label={t('set.ram')}
            className="mt-4 w-full accent-[var(--accent-b)]"
          />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[4096, 6144, 8192].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => update('ramMb', value)}
                className={`rounded-full border px-2.5 py-1 text-[9px] font-bold transition-colors ${
                  settings.ramMb === value
                    ? 'border-cyan-200/30 bg-cyan-300/10 text-cyan-100'
                    : 'border-white/10 bg-white/[.03] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {value / 1024} GB
              </button>
            ))}
            <button
              type="button"
              onClick={() => update('ramMb', recommendedRam)}
              className={`rounded-full border px-2.5 py-1 text-[9px] font-bold transition-colors ${
                settings.ramMb === recommendedRam
                  ? 'border-emerald-300/30 bg-emerald-400/10 text-emerald-100'
                  : 'border-dashed border-white/15 bg-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {t('perf.ramSystem', { n: recommendedRam / 1024 })}
            </button>
          </div>
        </div>

        <div className="glass-card flex flex-col p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-cyan-200/80">{t('perf.flagsEyebrow')}</p>
              <h3 className="mt-1 text-lg font-bold">{t('perf.flagsTitle')}</h3>
            </div>
            <button
              type="button"
              onClick={copyFlags}
              disabled={!flags.length}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 text-[9px] font-bold text-zinc-300 transition-colors hover:border-white/20 hover:bg-white/10 disabled:opacity-40"
            >
              {copied ? <Check size={12} className="text-emerald-300" /> : <Copy size={12} />}
              {copied ? t('perf.copied') : t('perf.copy')}
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">{t('perf.flagsDesc')}</p>
          {flags.length ? (
            <div className="mt-3 max-h-36 flex-1 overflow-y-auto rounded-xl border border-white/10 bg-white/[.04] p-2.5">
              <div className="flex flex-wrap gap-1">
                {flags.map((flag) => (
                  <span key={flag} className="rounded-md bg-white/[.06] px-1.5 py-0.5 font-mono text-[9px] text-zinc-300">
                    {flag}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-3 flex-1 rounded-xl border border-white/10 bg-white/[.04] p-3 text-[11px] text-zinc-500">{t('perf.noFlags')}</p>
          )}
        </div>
      </section>

      <section className="glass-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-cyan-200/80">{t('perf.resEyebrow')}</p>
            <h3 className="mt-1 flex items-center gap-2 text-lg font-bold">
              <Monitor size={16} className="text-cyan-200" />
              {t('perf.resTitle')}
            </h3>
            <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-zinc-500">{t('perf.resDesc')}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[.04] px-3 py-2 text-right">
            <p className="text-[8px] font-bold uppercase tracking-[.14em] text-zinc-500">{t('perf.resCurrent')}</p>
            <p className="mt-0.5 text-sm font-black text-white">
              {settings.fullscreen ? t('perf.resFullscreen') : `${settings.width} × ${settings.height}`}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {RES_PRESETS.map((preset) => {
            const active = !settings.fullscreen && settings.width === preset.w && settings.height === preset.h;
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => setResolution(preset.w, preset.h)}
                aria-pressed={active}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                  active ? 'border-cyan-200/35 bg-cyan-300/[.08]' : 'border-white/10 bg-white/[.025] hover:border-white/20'
                }`}
              >
                <span className="flex items-center gap-1.5 text-[10px] font-black text-white">
                  {active && <Check size={11} className="text-cyan-100" />}
                  {preset.w} × {preset.h}
                </span>
                <span className="mt-0.5 block text-[9px] text-zinc-500">{t(`perf.res.${preset.key}`)}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => update('fullscreen', !settings.fullscreen)}
            aria-pressed={settings.fullscreen}
            className={`rounded-xl border px-3 py-2 text-left transition-colors ${
              settings.fullscreen
                ? 'border-cyan-200/35 bg-cyan-300/[.08]'
                : 'border-dashed border-white/15 bg-transparent hover:border-white/25'
            }`}
          >
            <span className="flex items-center gap-1.5 text-[10px] font-black text-white">
              {settings.fullscreen && <Check size={11} className="text-cyan-100" />}
              {t('perf.resFullscreen')}
            </span>
            <span className="mt-0.5 block text-[9px] text-zinc-500">{t('perf.res.fullscreen')}</span>
          </button>
        </div>
      </section>

      <section className="glass-card p-4 sm:p-5">
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-cyan-200/80">{t('sys.eyebrow')}</p>
        <h3 className="mt-1 text-lg font-bold">{t('sys.title')}</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-white/[.025] p-3">
            <p className="text-[9px] font-bold uppercase tracking-[.14em] text-zinc-500">{t('sys.cores')}</p>
            <p className="mt-1 text-lg font-black text-white">{cores || '—'}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[.025] p-3">
            <p className="text-[9px] font-bold uppercase tracking-[.14em] text-zinc-500">{t('sys.memory')}</p>
            <p className="mt-1 text-lg font-black text-white">{deviceMemory ? `${deviceMemory} GB` : '—'}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[.025] p-3">
            <p className="text-[9px] font-bold uppercase tracking-[.14em] text-zinc-500">{t('sys.mods')}</p>
            <p className="mt-1 text-lg font-black text-white">{mods ? mods.filter((mod) => mod.enabled).length : '—'}</p>
          </div>
          <div className={`rounded-xl border p-3 ${issueCount ? 'border-rose-300/25 bg-rose-400/[.07]' : 'border-emerald-300/20 bg-emerald-400/[.05]'}`}>
            <p className="text-[9px] font-bold uppercase tracking-[.14em] text-zinc-500">{t('sys.conflicts')}</p>
            <p className={`mt-1 text-lg font-black ${issueCount ? 'text-rose-200' : 'text-emerald-200'}`}>
              {conflicts
                ? issueCount
                  ? t(issueCount === 1 ? 'sys.issueOne' : 'sys.issues', { n: issueCount })
                  : t('sys.clean')
                : '—'}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.025] px-3 py-2.5">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-200">
              <Minimize2 size={12} className="text-cyan-200" />
              {t('sys.minimize')}
            </p>
            <p className="mt-0.5 text-[9px] text-zinc-500">{t('sys.minimizeDesc')}</p>
          </div>
          <button
            type="button"
            onClick={() => update('closeOnLaunch', !settings.closeOnLaunch)}
            aria-pressed={Boolean(settings.closeOnLaunch)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${settings.closeOnLaunch ? 'bg-[var(--accent-b)]' : 'bg-white/15'}`}
            aria-label={t('sys.minimize')}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${settings.closeOnLaunch ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </div>

        {issueCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300/20 bg-rose-400/[.06] px-3 py-2">
            <p className="text-[10px] text-rose-100/90">{t('sys.conflictHint')}</p>
            <button
              type="button"
              onClick={() => onNavigate?.('mods')}
              className="flex h-7 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 text-[9px] font-bold text-zinc-200 hover:bg-white/10"
            >
              <ShieldCheck size={11} />
              {t('perf.checkConflicts')}
            </button>
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-cyan-200/80">{t('perf.tipsEyebrow')}</p>
            <h3 className="mt-1 text-lg font-bold">{t('perf.tipsTitle')}</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate?.('mods')}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 text-[9px] font-bold text-zinc-300 transition-colors hover:border-white/20 hover:bg-white/10"
          >
            <ShieldCheck size={12} />
            {t('perf.checkConflicts')}
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { key: 'render', Icon: Eye },
            { key: 'vsync', Icon: Monitor },
            { key: 'shader', Icon: Sparkles },
            { key: 'java', Icon: Coffee },
            { key: 'particles', Icon: Zap },
            { key: 'conflict', Icon: ShieldCheck },
          ].map(({ key, Icon }) => (
            <motion.div
              key={key}
              whileHover={{ y: -2 }}
              className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[.025] p-3"
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[.05] text-cyan-200">
                <Icon size={13} />
              </span>
              <p className="text-[11px] leading-snug text-zinc-400">{t(`perf.tip.${key}`)}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <p className="px-1 text-[10px] leading-relaxed text-zinc-600">{t('perf.note')}</p>
    </section>
  );
}
