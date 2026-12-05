import { Minus, Square, X, Zap } from 'lucide-react';
import { t } from '../lib/i18n';
import { appWindow } from '../lib/tauri';
import { NewYearCountdownChip } from './NewYearCelebration';

// Özel üst çubuk: Windows'un beyaz çerçevesi yerine koyu, logolu bir şerit.
export default function TitleBar({ perfMode = false, onTogglePerf, winterTheme = false, onCelebrate }) {
  const win = appWindow();
  const btn = 'grid h-10 w-11 place-items-center text-zinc-400 transition-colors hover:bg-white/[.07] hover:text-white';

  return (
    <div className="winter-titlebar relative z-20 flex h-10 shrink-0 items-center border-b border-white/[.07] bg-[#1d1d1d]/95 pl-3 backdrop-blur-2xl">
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      {/* Yılbaşı ışıkları: yalnızca yeni yıl teması açıkken CSS ile görünür. */}
      <span aria-hidden className="winter-lights">
        <i />
        <i />
        <i />
        <i />
      </span>
      <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch">
        <span className="relative grid h-6 w-6 place-items-center rounded-[8px] bg-[linear-gradient(135deg,var(--accent-a),var(--accent-b))] shadow-[0_0_16px_-2px_var(--accent-glow)]">
          <img src="/icon.png" alt="" className="h-[18px] w-[18px] rounded-[5px]" draggable={false} />
        </span>
        <span data-tauri-drag-region className="truncate text-[10px] font-black tracking-[.26em] text-white/85">
          ATEMINGO
        </span>
        <span data-tauri-drag-region className="rounded-full border border-white/10 bg-white/[.04] px-1.5 py-0.5 text-[7px] font-bold tracking-[.2em] text-zinc-500">
          LAUNCHER
        </span>
      </div>
      {winterTheme && onCelebrate && <NewYearCountdownChip onCelebrate={onCelebrate} />}
      <button
        type="button"
        onClick={onTogglePerf}
        aria-pressed={perfMode}
        title={`${t('perf.mode')} · Ctrl+Shift+P`}
        className={`grid h-10 w-11 place-items-center transition-colors ${perfMode ? 'text-[color:var(--accent-b)] hover:bg-white/[.07]' : 'text-zinc-400 hover:bg-white/[.07] hover:text-white'}`}
      >
        <Zap size={14} fill={perfMode ? 'currentColor' : 'none'} />
      </button>
      {win && (
        <>
          <button onClick={() => win.minimize()} className={btn} title={t('win.minimize')}>
            <Minus size={14} />
          </button>
          <button onClick={() => win.toggleMaximize()} className={btn} title={t('win.maximize')}>
            <Square size={11} />
          </button>
          <button onClick={() => win.close()} className="grid h-10 w-11 place-items-center text-zinc-400 transition-colors hover:bg-red-500/90 hover:text-white" title={t('win.close')}>
            <X size={15} />
          </button>
        </>
      )}
    </div>
  );
}
