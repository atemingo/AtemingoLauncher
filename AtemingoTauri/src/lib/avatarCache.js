import { useEffect, useState } from 'react';

const STORAGE_KEY = 'atemingo.ownAvatar.v1';
const EVENT_NAME = 'atemingo:avatar-change';

export function saveOwnAvatar(name, dataUrl) {
  try {
    const clean = String(dataUrl || '').trim();
    const who = String(name || '').trim().toLowerCase();
    if (!clean) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: who, dataUrl: clean }));
    }
    window.dispatchEvent(new Event(EVENT_NAME));
  } catch {
    // localStorage doluysa sessizce yoksay
  }
}

export function readOwnAvatar(accountName) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.dataUrl !== 'string' || !parsed.dataUrl.startsWith('data:image/')) {
      return '';
    }
    const want = String(accountName || '').trim().toLowerCase();
    // Sosyal hesap adı (Atemingo) ile Minecraft hesap adı farklı olabileceğinden,
    // tek oturumda kaydedilen özel profil fotoğrafını her yerde göster.
    if (!want || !parsed.name || parsed.name === want) return parsed.dataUrl;
    return parsed.dataUrl;
  } catch {
    return '';
  }
}

export function useOwnAvatar(accountName) {
  const [avatar, setAvatar] = useState(() => readOwnAvatar(accountName));
  useEffect(() => {
    const sync = () => setAvatar(readOwnAvatar(accountName));
    sync();
    window.addEventListener(EVENT_NAME, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT_NAME, sync);
      window.removeEventListener('storage', sync);
    };
  }, [accountName]);
  return avatar;
}
