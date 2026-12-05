import { motion } from 'framer-motion';
import { EyeOff, X } from 'lucide-react';
import { t } from '../lib/i18n';

const mb = (bytes) => (bytes / (1024 * 1024)).toFixed(1);

// İlk açılışta (sürüm dosyaları eksikken) gösterilen markalı hazırlık ekranı.
// Dosyalar hazır olduğunda görünmez; yalnızca gerçek bir indirme varsa açılır.
export default function LaunchSetup({ setup, hidden, onHide, onShow, onCancel }) {
  if (!setup) return null;
  const preparing = setup.stage === 'preparing';
  const starting = setup.stage === 'starting';
  const percent = starting ? 100 : setup.total ? Math.min(100, Math.round((setup.done / setup.total) * 100)) : 0;
  const label = preparing ? t('launch.preparing') : starting ? t('launch.starting') : setup.label === 'Java' ? t('launch.java') : t('launch.downloading');

  if (preparing) {
    return (
      <motion.div
        role="status"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        className="fixed bottom-5 right-5 z-[70] flex max-w-[min(90vw,360px)] items-center gap-3 rounded-xl border border-white/10 bg-[#232323]/95 px-4 py-3 text-zinc-200 shadow-xl backdrop-blur"
      >
        <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-cyan-300/30 border-t-cyan-200" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold">{label}</span>
          <span className="block truncate text-[10px] text-zinc-400">{setup.profile} · Minecraft {setup.version}</span>
        </span>
        <button
          onClick={onCancel}
          aria-label={t('launch.cancel')}
          title={t('launch.cancel')}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
        >
          <X size={14} />
        </button>
      </motion.div>
    );
  }

  if (hidden) {
    return (
      <button
        onClick={onShow}
        className="fixed right-5 top-12 z-[70] flex items-center gap-2 rounded-xl border border-white/10 bg-[#232323]/95 px-3 py-2 text-[11px] text-zinc-200 shadow-xl backdrop-blur"
      >
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-cyan-300/30 border-t-cyan-200" />
        <span className="font-semibold">{label}</span>
        <span className="text-zinc-400">{percent}%</span>
      </button>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-[#1e1e1e]"
    >
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 18%, color-mix(in srgb, var(--accent-a) 24%, transparent), transparent 58%), radial-gradient(ellipse at 84% 94%, color-mix(in srgb, var(--accent-b) 14%, transparent), transparent 54%), linear-gradient(180deg,#262626 0%,#1c1c1c 62%,#141414 100%)',
        }}
      />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -left-32 top-0 h-[460px] w-[460px] rounded-full blur-[120px]"
        style={{ background: 'color-mix(in srgb, var(--accent-a) 15%, transparent)' }}
        animate={{ opacity: [0.35, 0.6, 0.35], scale: [1, 1.12, 1] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -right-24 bottom-0 h-[420px] w-[420px] rounded-full blur-[130px]"
        style={{ background: 'color-mix(in srgb, var(--accent-b) 10%, transparent)' }}
        animate={{ opacity: [0.25, 0.5, 0.25], scale: [1.06, 1, 1.06] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,transparent_32%,rgba(16,16,15,.58)_100%)]" />

      <div className="relative flex flex-1 flex-col items-center justify-center px-6">
        <div className="relative grid h-32 w-32 place-items-center">
          <motion.span
            animate={{ rotate: 360 }}
            transition={{ duration: 32, repeat: Infinity, ease: 'linear' }}
            className="absolute h-[122px] w-[122px] rounded-full border border-dashed border-white/15"
          />
          <span className="absolute h-24 w-24 rounded-full blur-2xl" style={{ background: 'color-mix(in srgb, var(--accent-a) 22%, transparent)' }} />
          <motion.img
            src="/logo.png"
            alt="AtemingoLauncher"
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
            className="relative h-[92px] w-[92px] rounded-[26px] shadow-[0_18px_44px_-18px_rgba(10,14,18,.85)]"
            draggable={false}
          />
        </div>

        <p className="mt-6 bg-clip-text text-[38px] font-black leading-none tracking-[0.16em] text-transparent" style={{ backgroundImage: 'linear-gradient(to bottom, #ffffff, color-mix(in srgb, var(--accent-a) 55%, white) 58%, var(--accent-b))' }}>
          ATEMINGO
        </p>
        <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.52em] text-white/45">LAUNCHER</p>

        <p className="mt-6 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.26em] text-zinc-400">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[color:var(--accent-a)]" />
          {starting ? `${setup.profile} · Minecraft ${setup.version}` : `${t('launch.preparing')} · ${setup.profile}`}
        </p>

        <div className="mt-7 w-full max-w-[440px]">
          <div className="flex items-end justify-between">
            <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-400">{label}</span>
            <span className="text-lg font-black tabular-nums text-white">{percent}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <motion.div
              animate={{ width: `${percent}%` }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="h-full rounded-full bg-gradient-to-r from-[color:var(--accent-a)] to-[color:var(--accent-b)]"
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-500">
            <span className="tabular-nums">
              {setup.totalBytes
                ? `${mb(setup.bytes || 0)} / ${mb(setup.totalBytes)} MB`
                : `${mb(setup.bytes || 0)} MB`}
            </span>
            <span className="tabular-nums">{t('launch.files', { done: setup.done || 0, total: setup.total || 0 })}</span>
          </div>
        </div>

        <div className="mt-8 flex items-center gap-2">
          <button
            onClick={onHide}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-4 py-2.5 text-[11px] font-semibold text-zinc-300 transition-colors hover:bg-white/[.09] hover:text-white"
          >
            <EyeOff size={14} /> {t('launch.hide')}
          </button>
          <button
            onClick={onCancel}
            className="flex items-center gap-2 rounded-xl border border-red-300/20 bg-red-500/15 px-4 py-2.5 text-[11px] font-semibold text-red-100 transition-colors hover:bg-red-500/25"
          >
            <X size={14} /> {t('launch.cancel')}
          </button>
        </div>

        <p className="mt-7 max-w-md text-center text-[10px] leading-relaxed text-white/30">
          {t('launch.firstRun')}
        </p>
      </div>

      <div className="relative flex items-center justify-center gap-2 pb-6 text-[9px] uppercase tracking-[0.3em] text-white/25">
        <span className="h-1 w-1 rounded-full bg-white/30" />
        AtemingoLauncher
        <span className="h-1 w-1 rounded-full bg-white/30" />
      </div>
    </motion.div>
  );
}
