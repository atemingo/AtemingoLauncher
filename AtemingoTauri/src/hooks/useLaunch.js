import { useState } from 'react';
import { api } from '../lib/api';
import { getSettings, launchOptions } from '../lib/settings';

// Başlatma isteğinin durumu (yalnızca Rust komutu dönene kadar). Oyunun açık olup olmadığı
// ayrıca 'game-state' olayıyla App'te izlenir.
export function useLaunch(rootDir, onLaunched) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function launch(profileId, server = '') {
    if (!rootDir || !profileId || loading) return false;
    setError('');
    setLoading(true);
    try {
      await api.launch(rootDir, profileId, { ...launchOptions(getSettings()), server });
      onLaunched?.();
      return true;
    } catch (e) {
      // Kullanıcı hazırlık ekranından iptal ettiyse hata gösterilmez.
      const message = String(e);
      if (!message.toLowerCase().includes('iptal')) setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  }

  return { loading, error, launch };
}
