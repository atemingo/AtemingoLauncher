// Modrinth Labrinth API v2: https://docs.modrinth.com/api
const API = 'https://api.modrinth.com/v2';

// Sol menüdeki kategoriler = Modrinth proje türleri.
export const CATEGORIES = [
  { id: 'mod', label: 'Modlar' },
  { id: 'resourcepack', label: 'Kaynak Paketleri' },
  { id: 'shader', label: 'Shaderlar' },
  { id: 'modpack', label: 'Modpacklar' },
];

export const LOADERS = ['fabric'];

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Modrinth hatası: ${res.status}`);
  return res.json();
}

// Yalnızca kararlı (release) oyun sürümleri.
export async function gameVersions() {
  const list = await getJson(`${API}/tag/game_version`);
  return list.filter((v) => v.version_type === 'release').map((v) => v.version);
}

// Facets: dış dizi AND, iç dizi OR anlamına gelir.
// Loader filtresi yalnızca modlara uygulanır (shader/paket loader'a bağlı değil).
export async function search({ query, projectType, gameVersion, loader, limit = 24 }) {
  const facets = [[`project_type:${projectType}`]];
  if (gameVersion) facets.push([`versions:${gameVersion}`]);
  if (loader && (projectType === 'mod' || projectType === 'modpack')) facets.push([`categories:${loader}`]);

  const params = new URLSearchParams({
    query,
    limit: String(limit),
    facets: JSON.stringify(facets),
  });
  const data = await getJson(`${API}/search?${params}`);
  return data.hits;
}

// Projenin seçili sürüm/loader için en yeni dosyasını döndürür (primary dosya öncelikli).
export async function latestFile(projectId, { gameVersion, loader, projectType }) {
  const params = new URLSearchParams();
  if (gameVersion) params.set('game_versions', JSON.stringify([gameVersion]));
  if (loader && (projectType === 'mod' || projectType === 'modpack')) params.set('loaders', JSON.stringify([loader]));

  const versions = await getJson(`${API}/project/${projectId}/version?${params}`);
  const version = versions[0];
  if (!version) return null;

  const file = version.files.find((f) => f.primary) ?? version.files[0];
  return { url: file.url, filename: file.filename, sha1: file.hashes.sha1, kind: projectType };
}

// Paylaşım koduyla gelen dosyayı sha1 ile bulur: adı değiştirilmiş jar'lar ve
// kaynak paketleri de slug bilgisi olmadan indirilebilir.
export async function fileByHash(sha1, kind) {
  const res = await fetch(`${API}/version_file/${sha1}?algorithm=sha1`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Modrinth hatası: ${res.status}`);
  const version = await res.json();
  const lower = sha1.toLowerCase();
  const file =
    (version.files || []).find((f) => (f.hashes?.sha1 || '').toLowerCase() === lower) ??
    (version.files || [])[0];
  if (!file) return null;
  return { url: file.url, filename: file.filename, sha1: file.hashes.sha1, kind };
}
