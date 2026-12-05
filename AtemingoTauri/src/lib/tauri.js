import { getCurrentWindow } from '@tauri-apps/api/window';
import { getVersion } from '@tauri-apps/api/app';
import { listen } from '@tauri-apps/api/event';

// Tauri API'leri yalnızca uygulama penceresinde vardır. Tarayıcıda (önizleme)
// internals bulunmaz; bu yardımcılar o durumda çökmeden güvenli varsayılan döner.
export const isTauri = () => typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);

export const appWindow = () => (isTauri() ? getCurrentWindow() : null);

export const appVersion = () => (isTauri() ? getVersion().catch(() => '') : Promise.resolve(''));

export const onTauriEvent = (name, handler) => {
  if (!isTauri()) return Promise.resolve(() => {});
  return listen(name, handler).catch(() => () => {});
};
