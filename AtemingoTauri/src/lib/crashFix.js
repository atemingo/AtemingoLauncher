// Otomatik düzeltmenin uygulama kısmı: jar'ları değiştirir/kapatır, RAM'i yükseltir.
import { api } from './api';
import { latestFile, search } from './modrinth';
import { getSettings, saveSettings } from './settings';

export { mcMatches, mcVersionOf, ownVersionOf, planFix, slugOf } from './crashRules';

const toggle = async (dir, file, enabled) => {
  await api.toggleMod(dir, enabled ? `${file}.disabled` : file, enabled);
};

const fileName = (path) => String(path || '').split(/[\\/]/).pop();
const compact = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// "yetanotherconfiglibv3" -> "yetanotherconfiglib": Fabric kimlikleri sürüm
// ekini adın sonuna bitiştiriyor, Modrinth başlığında bu ek yok.
const squash = (value) => compact(value).replace(/v\d+$/, '');

// Eksik modun Modrinth karşılığını bulur: önce kimlik (slug), olmazsa ada göre arama.
async function findModFile(item, version) {
  try {
    const file = await latestFile(item.id, { gameVersion: version, loader: 'fabric', projectType: 'mod' });
    if (file) return file;
  } catch {
    /* kimlik bulunamadı, ada göre dene */
  }
  // Günlükteki kimlik Modrinth slug'ı olmayabilir (yet_another_config_lib_v3 ->
  // YACL); alt çizgileri boşluğa çevir, sondaki v2/v3 ekini at.
  const query = String(item.name || item.id)
    .replace(/[_-]+/g, ' ')
    .replace(/\bv\d+\s*$/i, '')
    .trim();
  const wanted = squash(item.name || item.id);
  if (!query || !wanted) return null;
  try {
    const hits = await search({ query, projectType: 'mod', gameVersion: version, loader: 'fabric', limit: 5 });
    const hit = (hits || []).find((entry) => {
      const keys = [squash(entry.slug), squash(entry.title)].filter(Boolean);
      return keys.some((key) => key === wanted || (wanted.length >= 5 && key.startsWith(wanted)));
    });
    if (!hit) return null;
    return await latestFile(hit.slug || hit.project_id, { gameVersion: version, loader: 'fabric', projectType: 'mod' });
  } catch {
    return null;
  }
}

export async function applyFix(plan, { dir, profile, preview, existing = [], onStep = () => {} }) {
  const version = profile?.mc_version;
  const disabled = [];
  const created = [];
  let replaced = 0;

  const disable = async (file) => {
    disabled.push(file);
    if (preview) return;
    await toggle(dir, file, false);
  };

  // Çökme ekranında adı geçen eksik modlar: uyumlu sürümü indirilip kurulur.
  const installed = [];
  for (const item of plan.install || []) {
    onStep('fix.step.install', { name: item.name || item.id });
    if (preview) {
      installed.push(item.id);
      continue;
    }
    const file = await findModFile(item, version);
    if (!file) continue;
    try {
      await api.download(dir, file);
      if (!existing.includes(file.filename)) created.push(file.filename);
      installed.push(item.id);
    } catch {
      /* indirilemezse mevcut modlar korunur; kullanıcı elle kurabilir */
    }
  }

  for (const action of plan.actions) {
    if (action.kind === 'replace' && action.slug) {
      let updated = preview;
      if (!preview) {
        let file = null;
        try {
          file = await latestFile(action.slug, { gameVersion: version, loader: 'fabric', projectType: 'mod' });
          if (file) {
            await api.download(dir, file);
            if (!existing.includes(file.filename)) created.push(file.filename);
            updated = true;
          }
        } catch {
          /* indirilemezse eski jar kapatılır, oyun açılabilsin */
        }
      }
      if (updated) {
        replaced += 1;
        onStep('fix.step.replace', { name: action.slug, v: version });
      } else {
        onStep('fix.step.disable', { name: action.file });
      }
      await disable(action.file);
      continue;
    }
    onStep('fix.step.disable', { name: action.file });
    await disable(action.file);
  }

  let apiInstalled = false;
  if (plan.installApi) {
    if (preview) {
      apiInstalled = true;
      onStep('fix.step.api');
    } else {
      const file = await latestFile('fabric-api', {
        gameVersion: version,
        loader: 'fabric',
        projectType: 'mod',
      }).catch(() => null);
      const ok = file
        ? await api
            .download(dir, file)
            .then(() => {
              if (!existing.includes(file.filename)) created.push(file.filename);
              return true;
            })
            .catch(() => false)
        : false;
      if (ok) {
        apiInstalled = true;
        onStep('fix.step.api');
      }
    }
  }

  let ramBefore = null;
  if (plan.ram) {
    ramBefore = getSettings().ramMb;
    onStep('fix.step.ram', { n: plan.ram / 1024 });
    if (!preview) saveSettings({ ...getSettings(), ramMb: plan.ram });
  }

  return { disabled, created, replaced, installed, apiInstalled, ram: plan.ram, ramBefore, manual: plan.manual };
}

export async function undoFix(result, { dir, preview }) {
  if (preview) return;
  for (const file of result.created || []) {
    await api.toggleMod(dir, fileName(file), false).catch(() => {});
  }
  for (const file of result.disabled || []) {
    await api.toggleMod(dir, `${file}.disabled`, true).catch(() => {});
  }
  if (result.ram && result.ramBefore) saveSettings({ ...getSettings(), ramMb: result.ramBefore });
}
