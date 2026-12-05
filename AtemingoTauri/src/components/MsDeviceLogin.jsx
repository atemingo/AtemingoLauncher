import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2, X } from 'lucide-react';
import { api } from '../lib/api';
import { t } from '../lib/i18n';

// Microsoft girişi: gömülü pencere beyaz ekranda kaldığı için tarayıcıda cihaz
// kodu akışı kullanılır. Kod gösterilir, tarayıcı otomatik açılır, giriş
// tamamlanınca burada kendiliğinden devam edilir.
export function useMicrosoftDeviceLogin() {
  const [device, setDevice] = useState(null);
  const [busy, setBusy] = useState(false);
  const stopped = useRef(false);
  const timer = useRef(null);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const stop = () => {
    stopped.current = true;
    clearTimer();
    setDevice(null);
    setBusy(false);
  };

  useEffect(() => () => {
    stopped.current = true;
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const start = async (onDone, onError) => {
    stop();
    stopped.current = false;
    setBusy(true);
    try {
      const info = await api.msDeviceStart();
      if (stopped.current) return;
      setDevice(info);
      const poll = async () => {
        if (stopped.current) return;
        try {
          const result = await api.msDevicePoll(info.id);
          if (stopped.current) return;
          if (result.status === 'ok') {
            stopped.current = true;
            setDevice(null);
            setBusy(false);
            onDone(result.account);
            return;
          }
          const wait = Math.max(2, Number(result.interval) || Number(info.interval) || 5);
          timer.current = setTimeout(poll, wait * 1000);
        } catch (e) {
          stopped.current = true;
          setDevice(null);
          setBusy(false);
          onError(String(e));
        }
      };
      timer.current = setTimeout(poll, Math.max(2, Number(info.interval) || 5) * 1000);
    } catch (e) {
      stopped.current = true;
      setBusy(false);
      onError(String(e));
    }
  };

  return { device, busy, start, stop };
}

export function DeviceCodePanel({ device, onCancel }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(device.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* pano kapalıysa kod seçilerek kopyalanabilir */
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-white/12 bg-white/[0.04] p-3 text-left">
      <p className="text-[9px] font-bold uppercase tracking-[.18em] text-zinc-400">{t('gate.msCodeTitle')}</p>
      <p className="mt-1 text-[10.5px] leading-relaxed text-zinc-400">{t('gate.msCodeHint')}</p>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={copy}
          title={t('gate.msCodeCopy')}
          className="flex flex-1 select-text items-center justify-center gap-2 rounded-lg border border-[color:var(--accent-a)]/50 bg-white/[0.06] py-2 text-base font-black tracking-[.28em] text-white transition hover:bg-white/[0.1]"
        >
          {device.code}
          {copied ? <Check size={13} className="text-emerald-300" /> : <Copy size={13} className="text-zinc-400" />}
        </button>
        <button
          type="button"
          onClick={onCancel}
          title={t('gate.msCodeCancel')}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white"
        >
          <X size={14} />
        </button>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[9px] text-zinc-500">
        <Loader2 size={11} className="animate-spin" /> {t('gate.msCodeWaiting')}
      </p>
    </div>
  );
}