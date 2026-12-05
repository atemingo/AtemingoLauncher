import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { DeviceCodePanel, useMicrosoftDeviceLogin } from './MsDeviceLogin';

// Hesap penceresi: Microsoft (cihaz kodu) veya misafir adı ile giriş.
export default function AccountModal({ open, onClose, account, onChanged }) {
  const [guestName, setGuestName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [list, setList] = useState([]);
  const ms = useMicrosoftDeviceLogin();

  // Kayıtlı hesaplar (birden fazla hesap eklenebilir).
  useEffect(() => {
    if (open) api.listAccounts().then(setList).catch(() => {});
  }, [open, account]);

  async function pick(uuid) {
    try {
      onChanged(await api.selectAccount(uuid));
    } catch (e) {
      setErr(String(e));
    }
  }

  async function drop(uuid) {
    try {
      await api.removeAccount(uuid);
      onChanged(await api.account());
    } catch (e) {
      setErr(String(e));
    }
  }

  useEffect(() => {
    if (!open) return;
    setErr('');
    setGuestName(account?.kind === 'guest' ? account.name : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Pencere kapanınca bekleyen cihaz kodu isteği de dursun.
  useEffect(() => {
    if (!open) ms.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function microsoft() {
    setErr('');
    await ms.start(
      (acc) => { onChanged(acc); onClose(); },
      (message) => setErr(message),
    );
  }

  async function guest() {
    setBusy(true);
    setErr('');
    try {
      onChanged(await api.setGuest(guestName));
      onClose();
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    try {
      await api.logout();
      onChanged(null);
      onClose();
    } catch (e) {
      setErr(String(e));
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="account"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !busy && onClose()}
          className="fixed inset-0 z-50 grid place-items-center bg-[#0f0f0f]/65 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.96, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 300, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="glass w-[380px] max-w-[92vw] rounded-2xl p-6 shadow-[0_0_50px_var(--accent-glow)]"
          >
            <h2 className="text-lg font-bold">{t('acc.title')}</h2>
            <p className="mt-1 text-xs text-zinc-400">
              {account ? t('acc.current', { name: account.name, kind: account.kind === 'microsoft' ? t('acc.microsoft') : t('acc.guest') }) : t('acc.none')}
            </p>

            {list.length > 0 && (
              <div className="mt-5">
                <p className="mb-2 text-sm font-semibold">{t('acc.list')}</p>
                <div className="space-y-2">
                  {list.map((a) => (
                    <div key={a.uuid} className={`flex items-center gap-2 rounded-xl px-3 py-2 ${a.active ? 'bg-accent-500/15 ring-1 ring-accent-500/40' : 'bg-white/5'}`}>
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {a.name} <span className="text-xs text-zinc-400">({a.kind === 'microsoft' ? t('acc.microsoft') : t('acc.guest')})</span>
                      </span>
                      {a.active ? (
                        <span className="text-xs text-accent-300">{t('acc.active')}</span>
                      ) : (
                        <button onClick={() => pick(a.uuid)} className="text-xs text-zinc-200 hover:text-white">{t('acc.select')}</button>
                      )}
                      <button onClick={() => drop(a.uuid)} className="text-xs text-red-300 hover:text-red-200">{t('acc.remove')}</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Microsoft */}
            <div className="mt-5">
              <p className="mb-2 text-sm font-semibold">Microsoft</p>
              <button
                onClick={microsoft}
                disabled={busy || ms.busy}
                className="w-full rounded-xl bg-[#3B82F6] py-2.5 font-semibold text-[color:var(--accent-ink)] hover:shadow-[0_0_20px_var(--accent-glow)] disabled:opacity-50"
              >
                {ms.busy ? t('acc.msWaiting') : t('acc.msButton')}
              </button>
              {ms.device ? <DeviceCodePanel device={ms.device} onCancel={ms.stop} /> : null}
            </div>

            <div className="my-5 flex items-center gap-3 text-xs text-zinc-500">
              <span className="h-px flex-1 bg-white/10" />
              {t('acc.or')}
              <span className="h-px flex-1 bg-white/10" />
            </div>

            {/* Misafir */}
            <div>
              <p className="mb-2 text-sm font-semibold">{t('acc.guest')}</p>
              <div className="flex gap-2">
                <input
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  maxLength={16}
                  placeholder={t('acc.guestPlaceholder')}
                  className="min-w-0 flex-1 rounded-xl bg-white/5 px-3 py-2.5 text-sm text-white outline-none ring-1 ring-white/10 focus:ring-accent-500"
                />
                <button
                  onClick={guest}
                  disabled={busy || guestName.trim().length < 3}
                  className="rounded-xl bg-gradient-to-r from-accent-500 to-accent-500 px-4 text-sm font-semibold text-white disabled:opacity-40"
                >
                  {t('acc.enter')}
                </button>
              </div>
            </div>

            {err && <p className="mt-4 rounded-lg bg-red-500/15 px-3 py-2 text-xs text-red-200">{err}</p>}

            <div className="mt-6 flex items-center justify-between">
              {account ? (
                <button onClick={logout} disabled={busy} className="text-sm text-red-300 hover:text-red-200 disabled:opacity-40">
                  {t('acc.logout')}
                </button>
              ) : (
                <span />
              )}
              <button onClick={onClose} disabled={busy} className="text-sm text-zinc-400 hover:text-white disabled:opacity-40">
                {t('acc.close')}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
