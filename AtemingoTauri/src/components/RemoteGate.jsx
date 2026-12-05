import { motion } from 'framer-motion';
import { Download, Megaphone, Wrench, X } from 'lucide-react';
import { t } from '../lib/i18n';
import { DOWNLOAD_URL } from '../lib/links';

// Yönetim panelinden yayınlanan duyuru şeridi; kapatıldığında aynı duyuru
// tekrar gösterilmez (çağıran taraf duyuru kimliğini saklar).
export function AnnouncementBar({ text, onClose }) {
  return (
    <div className="winter-announcement flex shrink-0 items-start gap-2.5 border-b border-white/[.07] bg-white/[.04] px-4 py-2">
      <Megaphone size={13} className="mt-0.5 shrink-0 text-[var(--accent-a)]" />
      <div className="min-w-0 flex-1">
        <p className="text-[8px] font-black tracking-[.24em] text-zinc-500">{t('rm.announcement')}</p>
        <p className="mt-0.5 whitespace-pre-line text-xs leading-snug text-zinc-200">{text}</p>
      </div>
      <button
        onClick={onClose}
        className="grid h-6 w-6 shrink-0 place-items-center rounded-lg text-zinc-500 transition-colors hover:bg-white/10 hover:text-white"
        title={t('rm.close')}
      >
        <X size={12} />
      </button>
    </div>
  );
}

// Bakım modu ve minimum sürüm kapısı. Başlık çubuğu açık kalır ki pencere
// kapatılabilsin; içerik ve dock kilitlenir.
export function RemoteGate({ maintenance, minVersion, text, version, onRetry }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-x-0 bottom-0 top-10 z-[55] grid place-items-center bg-[#26211c]/95 p-6 backdrop-blur-xl"
    >
      <div className="glass w-full max-w-md rounded-2xl p-6 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[linear-gradient(135deg,var(--accent-a),var(--accent-b))] text-black">
          {maintenance ? <Wrench size={20} /> : <Download size={20} />}
        </span>
        <p className="mt-4 text-lg font-black text-white">
          {maintenance ? t('rm.maintenanceTitle') : t('rm.updateTitle')}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          {maintenance ? text || t('rm.maintenanceText') : t('rm.updateText', { v: minVersion })}
        </p>
        {maintenance ? (
          <button
            onClick={onRetry}
            className="mt-5 w-full rounded-xl bg-white/10 py-2.5 text-sm font-bold text-white transition-colors hover:bg-white/20"
          >
            {t('rm.maintenanceRetry')}
          </button>
        ) : (
          <a
            href={DOWNLOAD_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-a)] py-2.5 text-sm font-bold text-black transition-shadow hover:shadow-[0_0_22px_-4px_var(--accent-glow)]"
          >
            <Download size={15} />
            {t('rm.download')}
          </a>
        )}
        <p className="mt-3 text-[10px] text-zinc-600">v{version || '—'}</p>
      </div>
    </motion.div>
  );
}
