import { useRef, useState } from 'react';
import { Camera, Loader2, X } from 'lucide-react';
import { t } from '../lib/i18n';
import { removeProfileIcon, setProfileIconFromFile, useProfileIcon } from '../lib/profileIcons';

/*
  Profil fotoğrafı. Fotoğraf yoksa `fallback` (ikon / baş harf) gösterilir.
  `editable` açıkken tıklayınca dosya seçilir; fareyle üzerine gelince kamera
  simgesi ve (fotoğraf varsa) kaldırma düğmesi çıkar. Tıklamalar karta yayılmaz.
*/
export default function ProfileAvatar({ id, className = '', fallback = null, editable = false, onError }) {
  const icon = useProfileIcon(id);
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const image = icon ? (
    <img src={icon} alt="" draggable={false} className="h-full w-full object-cover" />
  ) : (
    fallback
  );

  if (!editable) {
    return <span className={`relative grid shrink-0 place-items-center overflow-hidden ${className}`}>{image}</span>;
  }

  const pick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      await setProfileIconFromFile(id, file);
    } catch {
      onError?.(t('prof.iconError'));
    } finally {
      setBusy(false);
    }
  };

  const stop = (event) => event.stopPropagation();

  return (
    <span className={`group/avatar relative shrink-0 ${className}`} onClick={stop}>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        title={icon ? t('prof.iconChange') : t('prof.iconAdd')}
        aria-label={icon ? t('prof.iconChange') : t('prof.iconAdd')}
        className="relative grid h-full w-full place-items-center overflow-hidden rounded-[inherit]"
      >
        {image}
        <span className="absolute inset-0 grid place-items-center bg-black/55 text-white opacity-0 transition-opacity group-hover/avatar:opacity-100 group-focus-within/avatar:opacity-100">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
        </span>
      </button>
      {icon && !busy && (
        <button
          type="button"
          onClick={() => removeProfileIcon(id)}
          title={t('prof.iconRemove')}
          aria-label={t('prof.iconRemove')}
          className="absolute -right-1.5 -top-1.5 z-[1] grid h-5 w-5 place-items-center rounded-full border border-white/20 bg-[#1b1b1b] text-zinc-300 opacity-0 shadow-md transition-opacity hover:bg-red-500 hover:text-white group-hover/avatar:opacity-100"
        >
          <X size={11} strokeWidth={2.6} />
        </button>
      )}
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={pick} />
    </span>
  );
}
