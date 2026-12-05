// Çökme bulgularını dosya işlemlerine çeviren saf kurallar (girdi/çıktı test edilebilir).
const MOD_FINDINGS = ['incompatible', 'duplicate', 'mixin', 'fabricApi', 'missingMod', 'class'];
const LOADER_NAME = /^(fabric|forge|neoforge|quilt)$/i;

// Dosya adındaki Minecraft sürümü: önce "mc1.21.1" gibi etiketli parça,
// yoksa son "1.x" görünümlü sayı. Bulunamazsa null (dosyaya dokunulmaz).
export function mcVersionOf(file) {
  const base = String(file || '').replace(/\.jar(\.disabled)?$/i, '');
  const tagged = [...base.matchAll(/mc[ ._-]?(\d+\.\d+(?:\.\d+)?)/gi)].map((match) => match[1]);
  if (tagged.length) return tagged[tagged.length - 1];
  const loose = [...base.matchAll(/(?:^|[^0-9.])1\.(\d{1,2})(?:\.(\d{1,2}))?(?![0-9])/g)]
    .map((match) => `1.${match[1]}${match[2] ? `.${match[2]}` : ''}`)
    .filter((value) => Number(value.split('.')[1]) >= 7 && Number(value.split('.')[1]) <= 30);
  return loose.length ? loose[loose.length - 1] : null;
}

// Modun kendi sürümü (MC sürümü hariç ilk sayısal parça).
export function ownVersionOf(file) {
  const base = String(file || '').replace(/\.jar(\.disabled)?$/i, '');
  const mc = mcVersionOf(file);
  const numbers = [...base.matchAll(/(?<![0-9a-z])(\d+(?:\.\d+)+)/gi)]
    .map((match) => match[1])
    .filter((value) => value !== mc);
  return numbers[0] ?? null;
}

// Modrinth slug tahmini: "sodium-extra-fabric-0.6.0+mc1.21.1" -> "sodium-extra".
export function slugOf(file) {
  const base = String(file || '').replace(/\.jar(\.disabled)?$/i, '');
  const parts = base.split(/[-+_\s]+/).filter(Boolean);
  const kept = parts.filter((part, index) => {
    if (/^\d/.test(part) || /^mc\d/i.test(part)) return false;
    if (index > 0 && LOADER_NAME.test(part)) return false;
    return true;
  });
  const slug = kept.join('-').replace(/[^a-z0-9-]/gi, '').toLowerCase();
  return slug || null;
}

// "1.21" ile "1.21.11" uyumlu; "1.21.1" ile "1.21.11" değil.
export function mcMatches(jarVersion, profileVersion) {
  if (!jarVersion || !profileVersion) return true;
  const left = jarVersion.split('.').map(Number);
  const right = profileVersion.split('.').map(Number);
  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}

const compareVersions = (a, b) => {
  const left = String(a || '0').split('.').map(Number);
  const right = String(b || '0').split('.').map(Number);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const diff = (left[index] || 0) - (right[index] || 0);
    if (diff) return diff;
  }
  return 0;
};

const compact = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const tokensOf = (file) =>
  String(file || '')
    .replace(/\.jar(\.disabled)?$/i, '')
    .toLowerCase()
    .split(/[-+_.\s]+/)
    .filter(Boolean);

// Çökme metninde adı geçen mod mu? Otomatik düzeltme yalnızca bunlara dokunur.
export function isSuspectMod(file, suspects = []) {
  if (!suspects.length) return false;
  const base = String(file || '').replace(/\.jar(\.disabled)?$/i, '');
  const fileCompact = compact(base);
  const tokens = new Set(tokensOf(file));
  const slug = slugOf(file);
  return suspects.some((suspect) => {
    const value = String(suspect || '').toLowerCase();
    if (!value) return false;
    const key = compact(value);
    if (key.length >= 3 && tokens.has(value)) return true;
    if (slug && key === compact(slug)) return true;
    return key.length >= 6 && fileCompact.startsWith(key);
  });
}

export function planFix({ findings = [], mods = [], conflicts = [], profile, ramMb = 4096, deviceMemory = 0, suspects = [], required = [] }) {
  const keys = new Set(findings.map((finding) => finding.key));
  const modRelated = MOD_FINDINGS.some((key) => keys.has(key));
  const enabled = (mods || []).filter((mod) => mod.enabled);
  const targeted = enabled.filter((mod) => isSuspectMod(mod.file, suspects));
  const targetFiles = new Set(targeted.map((mod) => mod.file));
  const actions = [];
  const seen = new Set();
  const add = (action) => {
    const id = `${action.kind}:${action.file}`;
    if (seen.has(id)) return;
    seen.add(id);
    actions.push(action);
  };

  const version = profile?.mc_version;
  const fabric = profile?.loader === 'fabric';

  // Vanilla profilde modlar hiç yüklenmez; orada çözüm Fabric profili (manual).
  if (modRelated && fabric) {
    // Yalnızca çökme metninde adı geçen modlar elden geçirilir; isim yoksa
    // dosya adından sürüm tahmini yapıp alakasız modları kapatmak yok.
    const versionFinding = keys.has('incompatible');
    const crashFinding = versionFinding || keys.has('mixin') || keys.has('class');
    for (const mod of targeted) {
      if (/forge|neoforge/i.test(mod.file) && !/fabric/i.test(mod.file)) {
        add({ kind: 'disable', file: mod.file, reason: 'loader' });
        continue;
      }
      const jarVersion = mcVersionOf(mod.file);
      if (versionFinding && jarVersion && version && !mcMatches(jarVersion, version)) {
        add({ kind: 'replace', file: mod.file, slug: slugOf(mod.file), reason: 'version' });
        continue;
      }
      if (crashFinding) add({ kind: 'disable', file: mod.file, reason: 'crash' });
    }

    // "Aynı mod iki kez kurulu" bulgusu varsa eski kopya kapatılır.
    if (keys.has('duplicate')) {
      const bySlug = new Map();
      for (const mod of enabled) {
        const slug = slugOf(mod.file);
        if (!slug) continue;
        bySlug.set(slug, [...(bySlug.get(slug) || []), mod]);
      }
      for (const group of bySlug.values()) {
        if (group.length < 2) continue;
        const sorted = [...group].sort((a, b) => compareVersions(ownVersionOf(a.file), ownVersionOf(b.file)));
        for (const mod of sorted.slice(0, -1)) add({ kind: 'disable', file: mod.file, reason: 'duplicate' });
      }
    }

    // Yalnızca karşı taraf hâlâ kuruluyken gerçek bir çakışma vardır; iki taraftan
    // sadece çökmede adı geçeni kapat, öbür moda dokunma.
    const installedIds = new Set(
      (conflicts || []).filter((item) => item.mod_id).map((item) => String(item.mod_id).toLowerCase()),
    );
    for (const item of conflicts || []) {
      if (!targetFiles.has(item.file)) continue;
      const realConflict = (item.issues || []).some(
        (issue) => issue.startsWith('conflict:') && installedIds.has(issue.slice(9).toLowerCase()),
      );
      if (realConflict) add({ kind: 'disable', file: item.file, reason: 'conflict' });
    }
  }

  const apiReady = enabled.some(
    (mod) => slugOf(mod.file) === 'fabric-api' && mcMatches(mcVersionOf(mod.file), version),
  );
  const apiHandled = actions.some((action) => slugOf(action.file) === 'fabric-api');
  const installApi =
    fabric &&
    !apiReady &&
    !apiHandled &&
    (keys.has('fabricApi') || keys.has('missingMod') || keys.has('class')) &&
    enabled.length > 0;

  const recommended = deviceMemory >= 8 ? 6144 : 4096;
  const ram = keys.has('memory') && ramMb < recommended ? recommended : null;

  // Fabric'ın çökme ekranından çıkarılan eksik modlar. Zaten kurulu olanlar
  // ve sunucu tarafındaki bileşenler atlanır; profil Fabric değilse mod yüklenmez.
  const blocked = new Set(['minecraft', 'java', 'fabric', 'fabric-loader', 'fabric-api', 'forge', 'neoforge', 'quilt', 'quilt-loader']);
  const installedSlugs = new Set(enabled.map((mod) => slugOf(mod.file)).filter(Boolean));
  const install = [];
  if (fabric) {
    for (const item of required || []) {
      const id = String(item?.id || '').toLowerCase();
      if (!id || blocked.has(id) || installedSlugs.has(id)) continue;
      if (install.some((entry) => entry.id === id)) continue;
      install.push({ id, name: String(item?.name || id), version: item?.version || null });
    }
  }

  const manual = [];
  if (keys.has('java')) manual.push('java');
  if (modRelated && !fabric && enabled.length) manual.push('vanilla');
  if (fabric && modRelated && !actions.length && !install.length && enabled.length > 0) manual.push('mods');

  return { actions, install, installApi, ram, manual, fabric };
}
