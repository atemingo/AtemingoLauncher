// Sunucu durumu: aynı adresi kısa süre önbelleğe alır, Rust komutu üzerinden sorgular.
import { api } from './api';

const TTL = 60_000;
const cache = new Map();

export function normalizeStatus(raw) {
  if (!raw) return null;
  return {
    online: Boolean(raw.online),
    players: Number(raw.players?.online ?? 0),
    max: Number(raw.players?.max ?? 0),
    version: String(raw.version ?? ''),
    motd: String(raw.motd?.clean?.join(' ') ?? '').trim(),
    icon: String(raw.icon ?? ''),
  };
}

export async function serverStatus(host) {
  const key = String(host || '').trim().toLowerCase();
  if (!key) return null;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const value = normalizeStatus(await api.serverStatus(key));
  cache.set(key, { at: Date.now(), value });
  return value;
}
