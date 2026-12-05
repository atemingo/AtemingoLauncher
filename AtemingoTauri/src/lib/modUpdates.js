// Mod güncelleme kontrolü: dosya adından Modrinth slug'ı çıkarıp en yeni sürümle karşılaştırır.
import { api } from './api';
import { latestFile } from './modrinth';
import { ownVersionOf, slugOf } from './crashRules';

const LOADERS = new Set(['fabric', 'forge', 'neoforge', 'quilt']);

export function updateCandidates(mods, profile) {
  return (mods || [])
    .map((mod) => ({
      file: mod.file,
      name: mod.name,
      enabled: mod.enabled,
      icon: mod.icon ?? null,
      slug: slugOf(mod.file),
      current: ownVersionOf(mod.file),
    }))
    .filter((mod) => mod.slug && mod.slug.length >= 3 && mod.current);
}

export async function checkModUpdates(mods, profile, { onProgress } = {}) {
  const candidates = updateCandidates(mods, profile);
  const loader = LOADERS.has(profile?.loader) ? profile.loader : null;
  const queue = [...candidates];
  const updates = [];
  let checked = 0;
  let skipped = 0;
  let failed = 0;
  const total = queue.length;

  const worker = async () => {
    while (queue.length) {
      const mod = queue.shift();
      try {
        const file = await latestFile(mod.slug, {
          gameVersion: profile?.mc_version,
          loader,
          projectType: 'mod',
        });
        const latest = file ? ownVersionOf(file.filename) : null;
        if (file && latest && latest !== mod.current) {
          updates.push({
            ...mod,
            latest,
            url: file.url,
            filename: file.filename,
            sha1: file.sha1,
            kind: 'mod',
          });
        } else if (file && latest) {
          checked += 1;
        } else {
          skipped += 1;
        }
      } catch {
        failed += 1;
      }
      onProgress?.({ done: updates.length + checked + skipped + failed, total });
    }
  };

  await Promise.all(Array.from({ length: Math.min(4, total) }, worker));
  updates.sort((a, b) => a.name.localeCompare(b.name));
  return { updates, checked, skipped, failed, total };
}

// Yeni jar'ı indirir; isim değiştiyse eski jar'ı devre dışı bırakır (silmez).
export async function applyModUpdate(dir, update) {
  await api.download(dir, {
    url: update.url,
    filename: update.filename,
    sha1: update.sha1,
    kind: 'mod',
  });
  if (!update.enabled) await api.toggleMod(dir, update.filename, false).catch(() => {});
  if (update.filename !== update.file) await api.toggleMod(dir, update.file, false).catch(() => {});
}
