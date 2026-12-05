import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { t } from '../lib/i18n';

// Ctrl+K komut paleti: sayfalar ve eylemler arasında hızlı geçiş.
export default function Palette({ open, onClose, actions }) {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);

  const list = useMemo(
    () => actions.filter((a) => a.label.toLowerCase().includes(q.trim().toLowerCase())),
    [actions, q]
  );

  useEffect(() => {
    if (open) {
      setQ('');
      setIdx(0);
    }
  }, [open]);

  function run(a) {
    a.run();
    onClose();
  }

  function onKey(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIdx((i) => Math.min(i + 1, list.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && list[idx]) {
      run(list[idx]);
    } else if (e.key === 'Escape') {
      onClose();
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-start justify-center bg-[#0f0f0f]/55 pt-28 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ y: -16, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -10, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            className="glass w-full max-w-xl overflow-hidden rounded-2xl"
          >
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setIdx(0);
              }}
              onKeyDown={onKey}
              placeholder={t('palette.placeholder')}
              className="w-full border-b border-white/10 bg-transparent px-5 py-4 text-white outline-none placeholder:text-zinc-500"
            />
            <div className="max-h-80 overflow-y-auto p-2">
              {list.map((a, i) => (
                <button
                  key={a.label}
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => run(a)}
                  className={`flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-left text-sm transition-colors ${
                    i === idx ? 'bg-[#3B82F6]/20 text-white' : 'text-zinc-300'
                  }`}
                >
                  <span>{a.label}</span>
                  <span className="text-xs text-zinc-500">{a.hint}</span>
                </button>
              ))}
              {list.length === 0 && <p className="px-4 py-3 text-sm text-zinc-500">{t('palette.empty')}</p>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
