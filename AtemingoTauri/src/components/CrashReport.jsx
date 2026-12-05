import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Coffee,
  Copy,
  FileCode,
  Loader2,
  MemoryStick,
  PackageX,
  Puzzle,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  TriangleAlert,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import { applyFix, planFix, undoFix } from '../lib/crashFix';
import { t } from '../lib/i18n';
import { getSettings } from '../lib/settings';

const CATEGORIES = [
  { id: 'duplicate', severity: 'high', Icon: Copy, match: /aynı mod|duplicate/i },
  { id: 'memory', severity: 'high', Icon: MemoryStick, match: /bellek|outofmemory/i },
  { id: 'java', severity: 'high', Icon: Coffee, match: /java sürümü|unsupportedclassversion|java sürüm|jvm\.cfg|java-runtime|could not open|unsatisfiedlinkerror/i },
  { id: 'incompatible', severity: 'high', Icon: TriangleAlert, match: /uyumsuz|incompatible/i },
  { id: 'mixin', severity: 'medium', Icon: Puzzle, match: /mixin/i },
  { id: 'fabricApi', severity: 'medium', Icon: PackageX, match: /fabric api|bağımlılık|dependency/i },
  { id: 'missingMod', severity: 'medium', Icon: PackageX, match: /eksik mod|required mod|missing mod/i },
  { id: 'class', severity: 'medium', Icon: ShieldAlert, match: /eksik sınıf|noclassdef|classnotfound/i },
];

const TONES = {
  high: {
    card: 'border-red-300/25 bg-red-500/[.07]',
    icon: 'border-red-300/25 bg-red-400/15 text-red-200',
    chip: 'bg-red-400/15 text-red-100',
    bar: 'bg-red-400',
  },
  medium: {
    card: 'border-amber-300/25 bg-amber-400/[.06]',
    icon: 'border-amber-300/25 bg-amber-400/15 text-amber-100',
    chip: 'bg-amber-400/15 text-amber-100',
    bar: 'bg-amber-300',
  },
  low: {
    card: 'border-white/10 bg-white/[.04]',
    icon: 'border-white/15 bg-white/10 text-zinc-200',
    chip: 'bg-white/10 text-zinc-300',
    bar: 'bg-zinc-400',
  },
};

const MANUAL = {
  java: { page: 'settings', key: 'fix.manual.java', Icon: Coffee },
  vanilla: { page: 'performance', key: 'fix.manual.vanilla', Icon: Zap },
  mods: { page: 'mods', key: 'fix.manual.mods', Icon: SlidersHorizontal },
};

// Ham günlük satırları bulgu olarak gösterilirse tek satırlık dev kütükler
// arayüzü kaplıyordu; her metin kısa tutulur.
const clip = (value, max = 240) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
};

function parseFindings(message) {
  const lines = String(message || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const bullets = lines.filter((line) => line.startsWith('•')).map((line) => line.slice(1).trim());
  // Tavsiye yoksa ham Fabric günlüğü gelir; yüzlerce satır yerine yalnızca
  // bilinen hata kalıplarını bulgu olarak göster.
  const source = bullets.length ? bullets : lines.filter((line) => CATEGORIES.some((item) => item.match.test(line)));
  const seen = new Set();
  return source
    .map((line) => {
      const category = CATEGORIES.find((item) => item.match.test(line));
      const split = line.indexOf(':');
      const headline = split > 0 ? clip(line.slice(0, split), 60) : '';
      const fallbackTitle = headline || t('crash.findings');
      const fallbackDesc = clip(split > 0 ? line.slice(split + 1) : line);
      const key = category?.id ?? line;
      if (seen.has(key)) return null;
      seen.add(key);
      return {
        key,
        severity: category?.severity ?? 'low',
        Icon: category?.Icon ?? AlertTriangle,
        title: category ? t(`crash.fix.${category.id}.title`) : fallbackTitle,
        desc: category ? t(`crash.fix.${category.id}.desc`) : fallbackDesc,
      };
    })
    .filter(Boolean);
}

export default function CrashReport({
  message = '',
  log = '',
  onClose,
  profile,
  onNavigate,
  onChanged,
  preview = false,
  previewMods,
  previewConflicts,
  suspects = [],
  required = [],
}) {
  const findings = useMemo(() => parseFindings(message), [message]);
  const [copied, setCopied] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [fix, setFix] = useState(null);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  const scrollRef = useRef(null);
  const critical = findings.filter((finding) => finding.severity === 'high').length;
  const dir = profile?.dir;

  useEffect(() => () => {
    mounted.current = false;
  }, []);

  useEffect(() => {
    setFix(null);
    setShowLog(false);
  }, [message, log]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText([message, log].filter(Boolean).join('\n\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const runFix = async ({ installOnly = false } = {}) => {
    if (busy || !dir) return;
    setBusy(true);
    const steps = [];
    const push = (text, state = 'done') => {
      steps.push({ id: `${steps.length}-${text}`, text, state });
      if (mounted.current) setFix({ status: 'running', steps: [...steps], result: null, manual: [] });
    };
    setFix({ status: 'running', steps: [], result: null, manual: [] });
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    try {
      push(t('fix.step.scan'), 'run');
      const [modsList, conflictList] = preview
        ? [previewMods ?? [], previewConflicts ?? []]
        : await Promise.all([
            api.mods(dir),
            api.checkModConflicts(dir).catch(() => []),
          ]);
      if (mounted.current) steps[0] = { ...steps[0], state: 'done' };

      const base = planFix({
        findings,
        mods: modsList,
        conflicts: conflictList,
        profile,
        ramMb: getSettings().ramMb,
        deviceMemory: typeof navigator !== 'undefined' ? navigator.deviceMemory || 0 : 0,
        suspects,
        required,
      });
      // Otomatik kurulum yalnızca eksik modları ekler; mod kapatma/değiştirme
      // kullanıcı düğmeye basmadan yapılmaz.
      const plan = installOnly ? { ...base, actions: [], ram: null } : base;
      const result = await applyFix(plan, {
        dir,
        profile,
        preview,
        existing: (modsList || []).map((mod) => mod.file),
        onStep: (key, params) => push(t(key, params)),
      });

      let sysFixed = [];
      if (!installOnly && !preview) {
        try {
          const rep = await api.autoRepair(dir, profile?.mc_version || null);
          if (Array.isArray(rep?.fixed)) {
            sysFixed = rep.fixed;
            for (const item of sysFixed) push(item, 'done');
          }
        } catch {}
      }

      if (!plan.actions.length && !plan.installApi && !plan.ram && !plan.install.length && !sysFixed.length) push(t('fix.nothing'));
      if (mounted.current) {
        setFix({ status: 'done', steps: [...steps], result, manual: plan.manual });
      }
      onChanged?.();
    } catch (error) {
      if (mounted.current) {
        setFix({ status: 'error', steps: [...steps, { id: 'err', text: String(error), state: 'error' }], result: null, manual: [] });
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  // Çökme ekranı eksik mod bildirirse kurulumu kullanıcıya bırakmadan dene.
  const autoRan = useRef('');
  useEffect(() => {
    if (preview || !dir || profile?.loader !== 'fabric') return;
    const missing = required.length > 0 || findings.some((item) => item.key === 'missingMod' || item.key === 'fabricApi');
    if (!missing) return;
    const key = `${required.map((item) => item.id).join(',')}|${message.slice(0, 400)}`;
    if (autoRan.current === key) return;
    autoRan.current = key;
    runFix({ installOnly: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [required, findings, message, dir, preview]);

  const undo = async () => {
    if (!fix?.result || busy) return;
    setBusy(true);
    try {
      await undoFix(fix.result, { dir, preview });
      setFix({ status: 'undone', steps: [{ id: 'undo', text: t('fix.undone'), state: 'done' }], result: null, manual: [] });
      onChanged?.();
    } catch (error) {
      setFix({ status: 'error', steps: [{ id: 'err', text: String(error), state: 'error' }], result: null, manual: [] });
    } finally {
      setBusy(false);
    }
  };

  const goManual = (key) => {
    const target = MANUAL[key];
    onClose?.();
    if (target) onNavigate?.(target.page);
  };

  const summary = useMemo(() => {
    const result = fix?.result;
    if (!result) return [];
    const parts = [];
    if (result.replaced)
      parts.push(t(result.replaced === 1 ? 'fix.result.replacedOne' : 'fix.result.replaced', { n: result.replaced }));
    const disabledOnly = (result.disabled || []).length - result.replaced;
    if (disabledOnly > 0)
      parts.push(t(disabledOnly === 1 ? 'fix.result.disabledOne' : 'fix.result.disabled', { n: disabledOnly }));
    if (result.apiInstalled) parts.push(t('fix.result.api'));
    if (result.installed?.length) parts.push(t('fix.result.installed', { n: result.installed.length }));
    if (result.ram) parts.push(t('fix.result.ram', { n: result.ram / 1024 }));
    return parts;
  }, [fix]);

  const tone =
    fix?.status === 'error'
      ? 'border-rose-300/25 bg-rose-400/[.07]'
      : fix?.status === 'undone'
        ? 'border-white/12 bg-white/[.04]'
        : 'border-emerald-300/25 bg-emerald-400/[.06]';

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#161c23]/85 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: [0.22, 0.8, 0.24, 1] }}
        onClick={(event) => event.stopPropagation()}
        className="glass-card relative flex max-h-[calc(100vh-2rem)] w-full max-w-2xl flex-col overflow-hidden"
      >
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-red-300/60 to-transparent" />

        <header className="relative flex shrink-0 items-start gap-4 border-b border-white/10 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(248,113,113,.16),transparent_60%)] px-5 py-5 sm:px-6">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-red-300/25 bg-red-400/12 text-red-200 shadow-[0_16px_34px_-18px_rgba(248,113,113,.8)]">
            <AlertTriangle size={22} strokeWidth={2.2} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[9px] font-black uppercase tracking-[.28em] text-red-200/80">{t('crash.eyebrow')}</p>
            <h2 className="mt-1 text-xl font-black tracking-tight text-white">{t('crash.title')}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{t('crash.sub')}</p>
            {findings.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5 text-[9px] font-bold uppercase tracking-[.12em]">
                <span className="rounded-full bg-red-400/15 px-2 py-0.5 text-red-100">
                  {t('crash.findingsCount', { n: findings.length })}
                </span>
                {critical > 0 && (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-zinc-200">
                    {critical} × {t('crash.severity.high')}
                  </span>
                )}
                {profile?.name && (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-zinc-300">
                    {t('fix.target')}: {profile.name}
                  </span>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('crash.close')}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-zinc-300 transition-colors hover:border-white/20 hover:bg-white/10 hover:text-white"
          >
            <X size={15} />
          </button>
        </header>

        <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4 sm:px-6">
          {fix && (
            <section className={`rounded-2xl border p-4 ${tone}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-emerald-100/80">
                  {fix.status === 'running' ? <Loader2 size={12} className="animate-spin" /> : <Wrench size={12} />}
                  {t(
                    fix.status === 'running'
                      ? 'fix.running'
                      : fix.status === 'error'
                        ? 'fix.failed'
                        : fix.status === 'undone'
                          ? 'fix.title'
                          : 'fix.done',
                  )}
                </p>
                {fix.status === 'done' && fix.result && (
                  <button
                    type="button"
                    onClick={undo}
                    disabled={busy}
                    className="flex h-7 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 text-[9px] font-bold text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-40"
                  >
                    <RotateCcw size={11} />
                    {t('fix.undo')}
                  </button>
                )}
              </div>

              {fix.steps.length > 0 && (
                <ul className="mt-2.5 space-y-1.5">
                  {fix.steps.map((step) => (
                    <li key={step.id} className="flex items-start gap-2 text-[11px] leading-relaxed text-zinc-300">
                      {step.state === 'run' ? (
                        <Loader2 size={12} className="mt-0.5 shrink-0 animate-spin text-emerald-200" />
                      ) : step.state === 'error' ? (
                        <X size={12} className="mt-0.5 shrink-0 text-rose-300" />
                      ) : (
                        <Check size={12} className="mt-0.5 shrink-0 text-emerald-300" />
                      )}
                      <span className="min-w-0 flex-1 break-words">{step.text}</span>
                    </li>
                  ))}
                </ul>
              )}

              {summary.length > 0 && (
                <p className="mt-2 flex flex-wrap gap-1.5">
                  {summary.map((item) => (
                    <span key={item} className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[9px] font-bold text-emerald-100">
                      {item}
                    </span>
                  ))}
                </p>
              )}

              {fix.manual?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {fix.manual.map((key) => {
                    const item = MANUAL[key];
                    const Icon = item.Icon;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => goManual(key)}
                        className="flex h-7 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[.06] px-2.5 text-[9px] font-bold text-zinc-200 transition-colors hover:bg-white/10"
                      >
                        <Icon size={11} />
                        {t(item.key)}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {findings.length ? (
            findings.map((finding) => {
              const toneOf = TONES[finding.severity];
              const Icon = finding.Icon;
              return (
                <article key={finding.key} className={`relative overflow-hidden rounded-2xl border p-4 ${toneOf.card}`}>
                  <span aria-hidden className={`absolute inset-y-3 left-0 w-0.5 rounded-full ${toneOf.bar}`} />
                  <div className="flex items-start gap-3">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${toneOf.icon}`}>
                      <Icon size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-white">{finding.title}</h3>
                        <span className={`rounded-full px-2 py-0.5 text-[8px] font-black uppercase tracking-[.14em] ${toneOf.chip}`}>
                          {t(`crash.severity.${finding.severity}`)}
                        </span>
                      </div>
                      <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-relaxed text-zinc-400">
                        <ChevronRight size={12} className="mt-0.5 shrink-0 text-zinc-500" />
                        {finding.desc}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="rounded-2xl border border-white/10 bg-white/[.04] p-4 text-sm text-zinc-300">{t('crash.noAdvice')}</div>
          )}


          <section className="rounded-2xl border border-cyan-200/15 bg-cyan-300/[.045] p-4">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-cyan-100/80">
              <Wrench size={12} />
              {t('crash.checkTitle')}
            </p>
            <ol className="mt-2.5 space-y-1.5 text-[11px] leading-relaxed text-zinc-300">
              {['crash.check1', 'crash.check2', 'crash.check3'].map((key, index) => (
                <li key={key} className="flex items-start gap-2">
                  <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-cyan-300/15 text-[8px] font-black text-cyan-100">
                    {index + 1}
                  </span>
                  {t(key)}
                </li>
              ))}
            </ol>
          </section>

          {log && (
            <section className="rounded-2xl border border-white/10 bg-white/[.03]">
              <button
                type="button"
                onClick={() => setShowLog((value) => !value)}
                aria-expanded={showLog}
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
              >
                <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-400">
                  <FileCode size={12} />
                  {t('crash.rawLog')}
                </span>
                <ChevronRight
                  size={13}
                  className={`shrink-0 text-zinc-500 transition-transform ${showLog ? 'rotate-90' : ''}`}
                />
              </button>
              {showLog && (
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words border-t border-white/10 px-4 py-3 text-[10px] leading-relaxed text-zinc-400">
                  {log}
                </pre>
              )}
            </section>
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-white/10 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={runFix}
            disabled={busy || !dir}
            title={dir ? t('fix.autoHint') : t('fix.noProfile')}
            className="flex h-9 items-center gap-2 rounded-xl border border-emerald-300/30 bg-emerald-400/[.14] px-3 text-[10px] font-black uppercase tracking-[.12em] text-emerald-100 transition-colors hover:bg-emerald-400/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Zap size={13} />}
            {busy ? t('fix.autoBusy') : t('fix.auto')}
          </button>
          <button
            type="button"
            onClick={copy}
            disabled={!message && !log}
            className="flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-[10px] font-bold text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/10 disabled:opacity-40"
          >
            {copied ? <Check size={13} className="text-emerald-300" /> : <Copy size={13} />}
            {copied ? t('crash.copied') : t('crash.copy')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 items-center gap-2 rounded-xl bg-[color:var(--accent-a)] px-4 text-[10px] font-black uppercase tracking-[.16em] text-[color:var(--accent-ink)] transition hover:brightness-105"
          >
            {t('crash.close')}
          </button>
        </footer>
      </motion.div>
    </div>
  );
}
