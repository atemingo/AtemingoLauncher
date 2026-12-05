// Launcher arka planları ücretsizdir; kullanıcının kendi fotoğrafı cihazda saklanır.
import { useEffect, useState } from 'react';
import { api } from './api';
import { isTauri } from './tauri';

const STORAGE_PREFIX = 'atemingo.wallpapers.';
const DEFAULT_SRC = '/backgrounds/atemingo-world-4k.jpg';

export const WALLPAPERS = [
  { id: 'aurora', nameKey: 'bg.itemAurora', src: '/backgrounds/wallpaper-aurora.jpg' },
  { id: 'sunset', nameKey: 'bg.itemSunset', src: '/backgrounds/wallpaper-sunset.jpg' },
  { id: 'nether', nameKey: 'bg.itemNether', src: '/backgrounds/wallpaper-nether.jpg' },
];

export const wallpaperById = (id) => WALLPAPERS.find((item) => item.id === id) ?? null;

function load(identity) {
  try {
    const saved = JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}${identity}`) || '{}');
    const owned = WALLPAPERS.map((item) => item.id);
    const active = saved.active === 'custom' || owned.includes(saved.active) ? saved.active : 'default';
    return { owned, active };
  } catch {
    return { owned: WALLPAPERS.map((item) => item.id), active: 'default' };
  }
}

function persist(identity, state) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${identity}`, JSON.stringify(state));
  } catch {
    /* depolama kapalıysa seçim yalnızca bu oturumda geçerli olur */
  }
  window.dispatchEvent(new Event('wallpaper-change'));
}

export function readWallpapers(identity) {
  return load(identity);
}

export function equipWallpaper(identity, id) {
  const state = load(identity);
  const next = { ...state, active: id === 'custom' || wallpaperById(id) ? id : 'default' };
  persist(identity, next);
  return next;
}

function sniffMime(bytes) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  if (bytes[0] === 0x52 && bytes[1] === 0x49) return 'image/webp';
  return 'image/jpeg';
}

// Blob adresi oturum boyunca önbellekte kalır; yeni fotoğraf seçilince tazelenir.
let customCache = null;

export async function loadCustomWallpaper(force = false) {
  if (customCache && !force) return customCache;
  if (!isTauri()) return null;
  try {
    const bytes = await api.getWallpaper();
    if (!bytes?.length) return null;
    customCache = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: sniffMime(bytes) }));
    return customCache;
  } catch {
    return null;
  }
}

export async function saveCustomWallpaper(bytes) {
  await api.saveWallpaper(bytes);
  customCache = null;
  return loadCustomWallpaper(true);
}

export function useWallpaper(identity) {
  const [version, setVersion] = useState(0);
  const [customUrl, setCustomUrl] = useState(customCache);
  useEffect(() => {
    const onChange = () => setVersion((v) => v + 1);
    window.addEventListener('wallpaper-change', onChange);
    return () => window.removeEventListener('wallpaper-change', onChange);
  }, []);
  useEffect(() => {
    let alive = true;
    loadCustomWallpaper().then((url) => {
      if (alive) setCustomUrl(url);
    });
    return () => {
      alive = false;
    };
  }, [version, identity]);
  const state = load(identity);
  const url = state.active === 'custom' ? customUrl : state.active === 'default' ? null : wallpaperById(state.active)?.src ?? null;
  return { ...state, customUrl, url, fallback: DEFAULT_SRC };
}
