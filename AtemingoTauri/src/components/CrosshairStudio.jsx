import { useEffect, useRef, useState } from 'react';
import { Check, Crosshair, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import {
  CROSSHAIR_COLORS,
  CROSSHAIR_PRESETS,
  CROSSHAIR_SIZE,
  CROSSHAIR_STYLES,
  DEFAULT_CROSSHAIR,
  composeLegacyIcons,
  crosshairPackImages,
  crosshairSupport,
  drawCrosshair,
  loadCrosshair,
  saveCrosshair,
} from '../lib/crosshair';

const WORLD_BG = '/backgrounds/atemingo-world-4k.jpg';

const PREVIEW_PROFILES = [
  { id: 'fabric', name: 'Atemingo Fabric', mc_version: '1.21.1' },
  { id: 'vanilla', name: 'Vanilla', mc_version: '1.20.4' },
  { id: 'pvp', name: 'PvP 1.8.9', mc_version: '1.8.9' },
  { id: 'survival', name: 'Survival+', mc_version: '1.20.1' },
];

function CrosshairCanvas({ settings, scale = 1, className = '' }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    drawCrosshair(canvasRef.current, settings, scale);
  }, [settings, scale]);
  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`block [image-rendering:pixelated] ${className}`}
      style={{ width: CROSSHAIR_SIZE * scale, height: CROSSHAIR_SIZE * scale }}
    />
  );
}

function Slider({ label, value, min, max, onChange }) {
  const fill = `${((value - min) / Math.max(1, max - min)) * 100}%`;
  return (
    <label className="block">
      <span className="flex items-center justify-between gap-2 text-[9.5px] font-bold uppercase tracking-[0.16em] text-zinc-400">
        {label}
        <span className="rounded-md bg-white/[.07] px-1.5 py-0.5 text-[9.5px] font-black tabular-nums text-zinc-200">{value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{ '--cx-fill': fill }}
        className="cx-range mt-1.5 w-full cursor-pointer"
      />
    </label>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
        checked ? 'border-white/20 bg-white/[.07]' : 'border-white/10 bg-white/[.02] hover:bg-white/[.04]'
      }`}
    >
      <span className="truncate text-[10.5px] font-bold text-zinc-200">{label}</span>
      <span className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${checked ? 'bg-[var(--accent-b)]' : 'bg-white/20'}`}>
        <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-[#eef2f6] transition-all ${checked ? 'left-[15px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

function SectionHead({ step, icon: Icon, title, hint, tone = 'text-[color:var(--accent-a)]' }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <p className={`text-[9px] font-bold uppercase tracking-[0.2em] ${tone}`}>{step} / {t('cx.studio')}</p>
        <h3 className="text-sm font-extrabold">{title}</h3>
        {hint && <p className="mt-1 text-[10px] text-zinc-400">{hint}</p>}
      </div>
      <Icon size={16} className={`mt-1 shrink-0 ${tone}`} />
    </div>
  );
}

export default function CrosshairStudio({ preview = false }) {
  const [settings, setSettings] = useState(loadCrosshair);
  const [selectedPreset, setSelectedPreset] = useState('classic');
  const [applied, setApplied] = useState(preview);
  const [profiles, setProfiles] = useState(preview ? PREVIEW_PROFILES : []);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    saveCrosshair(settings);
  }, [settings]);

  useEffect(() => {
    if (preview) return undefined;
    let alive = true;
    api.crosshairState().then((value) => { if (alive) setApplied(Boolean(value)); }).catch(() => {});
    api.profiles().then((list) => { if (alive) setProfiles(Array.isArray(list) ? list : []); }).catch(() => {});
    return () => { alive = false; };
  }, [preview]);

  const update = (patch) => {
    setSettings((current) => ({ ...current, ...patch }));
    setSelectedPreset('');
  };

  const supported = profiles.filter((profile) => crosshairSupport(profile.mc_version));
  const legacy = supported.filter((profile) => crosshairSupport(profile.mc_version) === 'legacy');
  const unsupported = profiles.filter((profile) => !crosshairSupport(profile.mc_version));

  const applyPreset = (preset) => {
    const { id, ...values } = preset;
    setSettings((current) => ({ ...current, ...values }));
    setSelectedPreset(id);
    setStatus(null);
  };

  const apply = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (preview) {
        setApplied(true);
        setStatus({ tone: 'ok', text: t('cx.applied') });
        return;
      }
      const { texture, icon } = await crosshairPackImages(settings);
      // 1.8.x nişangahı icons.png atlasının içinde; tasarım vanilla atlasın kopyasına işlenir.
      let legacyIcons = null;
      if (legacy.length > 0) {
        try {
          const base = await api.crosshairLegacyBase();
          if (base) legacyIcons = await composeLegacyIcons(base, settings);
        } catch {
          legacyIcons = null;
        }
      }
      await api.saveCrosshair(
        Array.from(texture),
        Array.from(icon),
        legacyIcons ? Array.from(legacyIcons) : null,
      );
      setApplied(true);
      setStatus(
        legacy.length > 0 && !legacyIcons
          ? { tone: 'warn', text: t('cx.legacySkipped') }
          : { tone: 'ok', text: t('cx.applied') },
      );
    } catch (error) {
      setStatus({ tone: 'error', text: String(error?.message || error) });
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (!preview) await api.clearCrosshair();
      setApplied(false);
      setSettings({ ...DEFAULT_CROSSHAIR });
      setSelectedPreset('classic');
      setStatus({ tone: 'ok', text: t('cx.resetDone') });
    } catch (error) {
      setStatus({ tone: 'error', text: String(error?.message || error) });
    } finally {
      setBusy(false);
    }
  };

  const ringStyle = settings.style === 'ring';
  const dotStyle = settings.style === 'dot';

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
      <div className="space-y-4">
        <section className="glass overflow-hidden rounded-2xl">
          <div className="relative h-[clamp(260px,38vh,380px)] w-full overflow-hidden">
            <img src={WORLD_BG} alt="" className="absolute inset-0 h-full w-full scale-105 object-cover opacity-55" style={{ filter: 'grayscale(.85) brightness(.94) contrast(1.02)' }} />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(26,21,17,.18),rgba(19,15,12,.86))]" />
            <span className="absolute left-3 top-3 rounded-full border border-white/10 bg-[#161616]/75 px-2 py-0.5 text-[8.5px] font-black uppercase tracking-[0.2em] text-zinc-300 backdrop-blur">
              {t('cx.live')}
            </span>
            <span className="absolute right-3 top-3 rounded-full border border-white/10 bg-[#161616]/75 px-2 py-0.5 text-[8.5px] font-bold tabular-nums text-zinc-300 backdrop-blur">
              15 × 15
            </span>
            <div className="absolute inset-0 grid place-items-center">
              <div className="relative grid place-items-center">
                <span className="pointer-events-none absolute h-[164px] w-[164px] rounded-full border border-white/[.07]" />
                <span className="pointer-events-none absolute h-[236px] w-[236px] rounded-full border border-dashed border-white/[.05]" />
                <CrosshairCanvas settings={settings} scale={8} className="relative drop-shadow-[0_0_12px_rgba(0,0,0,.65)]" />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[.06] px-4 py-3">
            <p className="text-[10px] text-zinc-500">{t('cx.scaleNote')}</p>
            <div className="flex items-center gap-2.5">
              <span className="grid h-[30px] w-[30px] place-items-center rounded-md border border-white/10 bg-[color:var(--surface-3)]">
                <CrosshairCanvas settings={settings} scale={1} />
              </span>
              <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-zinc-500">{t('cx.realSize')}</span>
            </div>
          </div>
        </section>

        <section className="glass rounded-2xl p-4">
          <SectionHead step="01" icon={Sparkles} title={t('cx.presets')} hint={t('cx.presetsHint')} />
          <div className="grid grid-cols-4 gap-2">
            {CROSSHAIR_PRESETS.map((preset) => {
              const active = selectedPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`group relative flex flex-col items-center gap-1.5 rounded-xl border p-2 transition-all ${
                    active
                      ? 'border-[var(--accent-b)] bg-white/[.06] shadow-[0_0_26px_-14px_var(--accent-glow)]'
                      : 'border-white/5 bg-white/[.02] hover:-translate-y-0.5 hover:border-white/15 hover:bg-white/[.05]'
                  }`}
                >
                  <span className="grid h-[50px] w-full place-items-center rounded-lg border border-white/[.06] bg-[radial-gradient(circle_at_50%_40%,var(--accent-glow),rgba(9,9,9,.92))]">
                    <CrosshairCanvas settings={preset} scale={3} />
                  </span>
                  <span className="w-full truncate text-center text-[9px] font-bold text-zinc-300">{t(`cx.preset.${preset.id}`)}</span>
                  {active && (
                    <span className="absolute right-1 top-1 grid h-3.5 w-3.5 place-items-center rounded-full bg-[var(--accent-b)] text-[#101223]">
                      <Check size={8} strokeWidth={4} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <div className="space-y-4">
        <section className="glass rounded-2xl p-4">
          <SectionHead step="02" icon={Crosshair} title={t('cx.design')} hint={t('cx.designHint')} tone="text-[color:var(--accent-b)]" />

          <p className="mb-1.5 text-[8.5px] font-bold uppercase tracking-[0.2em] text-zinc-500">{t('cx.shape')}</p>
          <div className="grid grid-cols-5 gap-1.5">
            {CROSSHAIR_STYLES.map((style) => {
              const active = settings.style === style;
              return (
                <button
                  key={style}
                  type="button"
                  onClick={() => update({ style })}
                  className={`flex flex-col items-center gap-1 rounded-lg border py-1.5 transition-colors ${
                    active ? 'border-white/25 bg-white/[.10] text-white' : 'border-white/[.07] bg-white/[.02] text-zinc-400 hover:bg-white/[.05]'
                  }`}
                >
                  <CrosshairCanvas settings={{ ...settings, style }} scale={3} />
                  <span className="text-[8px] font-bold uppercase tracking-[0.1em]">{t(`cx.style.${style}`)}</span>
                </button>
              );
            })}
          </div>

          <p className="mb-1.5 mt-3.5 text-[8.5px] font-bold uppercase tracking-[0.2em] text-zinc-500">{t('cx.color')}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {CROSSHAIR_COLORS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={swatch}
                onClick={() => update({ color: swatch })}
                className={`h-6 w-6 rounded-full border transition-transform hover:scale-110 ${
                  settings.color.toLowerCase() === swatch ? 'border-white/80 ring-2 ring-white/25' : 'border-white/15'
                }`}
                style={{ background: swatch }}
              />
            ))}
            <label className="relative grid h-6 w-6 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-white/30 text-[11px] leading-none text-zinc-400">
              +
              <input
                type="color"
                value={settings.color}
                onChange={(event) => update({ color: event.target.value })}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
          </div>

          <div className="mt-3.5 space-y-2.5">
            <Slider label={t('cx.thickness')} value={settings.thickness} min={1} max={5} onChange={(thickness) => update({ thickness })} />
            {!dotStyle && !ringStyle && (
              <Slider label={t('cx.gap')} value={settings.gap} min={0} max={3} onChange={(gap) => update({ gap })} />
            )}
            {!dotStyle && (
              <Slider
                label={ringStyle ? t('cx.radius') : t('cx.length')}
                value={settings.length}
                min={1}
                max={6}
                onChange={(length) => update({ length })}
              />
            )}
            <Slider label={t('cx.opacity')} value={settings.opacity} min={20} max={100} onChange={(opacity) => update({ opacity })} />
          </div>

          <div className="mt-3.5 grid gap-1.5 sm:grid-cols-2">
            <Toggle label={t('cx.outline')} checked={settings.outline} onChange={(outline) => update({ outline })} />
            {!dotStyle && (
              <Toggle label={t('cx.centerDot')} checked={settings.dot} onChange={(dot) => update({ dot })} />
            )}
          </div>

          {settings.outline && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[.02] px-3 py-2">
              <span className="text-[10.5px] font-bold text-zinc-300">{t('cx.outlineColor')}</span>
              <label className="relative grid h-6 w-12 cursor-pointer place-items-center overflow-hidden rounded-md border border-white/15" style={{ background: settings.outlineColor }}>
                <input
                  type="color"
                  value={settings.outlineColor}
                  onChange={(event) => update({ outlineColor: event.target.value })}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            </div>
          )}
        </section>

        <section className="glass rounded-2xl p-4">
          <SectionHead step="03" icon={Sparkles} title={t('cx.applyTitle')} hint={t('cx.applyHint')} />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={apply}
              disabled={busy}
              className="btn btn-primary h-10 flex-1 px-4 text-[11px] uppercase tracking-[0.12em]"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Crosshair size={14} />}
              {busy ? t('cx.applying') : t('cx.apply')}
            </button>
            <button
              type="button"
              onClick={reset}
              disabled={busy}
              className="flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-3.5 text-[10.5px] font-bold text-zinc-300 transition-colors hover:bg-white/[.08] disabled:opacity-60"
            >
              <RotateCcw size={13} /> {t('cx.reset')}
            </button>
            <span
              className={`flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[9px] font-black uppercase tracking-[0.14em] ${
                applied ? 'border-emerald-300/30 bg-emerald-400/10 text-emerald-100' : 'border-white/10 bg-white/[.03] text-zinc-400'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${applied ? 'bg-emerald-300' : 'bg-zinc-500'}`} />
              {applied ? t('cx.active') : t('cx.inactive')}
            </span>
          </div>

          {status && (
            <p className={`mt-2.5 rounded-lg border px-3 py-2 text-[10px] ${
              status.tone === 'ok'
                ? 'border-emerald-300/20 bg-emerald-400/[.07] text-emerald-100'
                : status.tone === 'warn'
                  ? 'border-amber-300/25 bg-amber-400/10 text-amber-100'
                  : 'border-rose-300/25 bg-rose-400/10 text-rose-100'
            }`}
            >
              {status.text}
            </p>
          )}

          <ul className="mt-3 space-y-1 text-[10px] leading-relaxed text-zinc-500">
            <li>• {t('cx.note')}</li>
            {supported.length > 0 && <li>• {t('cx.targets', { n: supported.length })}</li>}
            {legacy.length > 0 && <li>• {t('cx.legacyTargets', { n: legacy.length })}</li>}
            {unsupported.length > 0 && (
              <li className="text-amber-200/85">• {t('cx.unsupported', { v: unsupported.map((profile) => profile.mc_version).join(', ') })}</li>
            )}
            <li>• {t('cx.gameOpen')}</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
