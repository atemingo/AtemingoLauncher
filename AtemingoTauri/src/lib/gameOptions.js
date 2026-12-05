// Minecraft options.txt: "anahtar:değer" satırları. Dosyanın sırası, satır sonu ve
// tırnak stili korunur; yalnızca bilinen anahtarlar değiştirilir, gerisi aynen kalır.

// Bulut anahtarı sürüme göre değişir (1.21.2+ cloudStatus, öncesi renderClouds).
const CLOUD_KEYS = ['cloudStatus', 'renderClouds'];
const CLOUD_STATUS_SINCE = 4080;

export const DEFAULT_SNAPSHOT = {
  renderDistance: 12,
  simulationDistance: 12,
  graphicsMode: 1,
  ao: true,
  clouds: true,
  particles: 0,
  entityShadows: true,
  entityDistanceScaling: 1,
  biomeBlendRadius: 2,
  mipmapLevels: 4,
  maxFps: 120,
  enableVsync: true,
};

// Grafik presetleri: hepsi oyun kapalıyken yazılmalı, aksi hâlde oyun çıkışta üzerine yazar.
export const OPTION_PRESETS = {
  competitive: {
    renderDistance: 8,
    simulationDistance: 6,
    graphicsMode: 0,
    ao: false,
    clouds: false,
    particles: 2,
    entityShadows: false,
    entityDistanceScaling: 0.5,
    biomeBlendRadius: 0,
    mipmapLevels: 3,
    maxFps: 260,
    enableVsync: false,
  },
  balanced: {
    renderDistance: 12,
    simulationDistance: 10,
    graphicsMode: 1,
    ao: true,
    clouds: true,
    particles: 1,
    entityShadows: false,
    entityDistanceScaling: 0.75,
    biomeBlendRadius: 3,
    mipmapLevels: 4,
    maxFps: 260,
    enableVsync: false,
  },
  quality: {
    renderDistance: 16,
    simulationDistance: 12,
    graphicsMode: 1,
    ao: true,
    clouds: true,
    particles: 0,
    entityShadows: true,
    entityDistanceScaling: 1,
    biomeBlendRadius: 5,
    mipmapLevels: 4,
    maxFps: 260,
    enableVsync: false,
  },
};

// Sayfadaki kontroller bu listeden üretilir.
export const OPTION_FIELDS = [
  { key: 'renderDistance', kind: 'range', min: 2, max: 32 },
  { key: 'simulationDistance', kind: 'range', min: 3, max: 32 },
  { key: 'maxFps', kind: 'choice', values: [60, 120, 144, 240, 260, 0] },
  { key: 'graphicsMode', kind: 'choice', values: [0, 1] },
  { key: 'particles', kind: 'choice', values: [0, 1, 2] },
  { key: 'entityDistanceScaling', kind: 'choice', values: [0.5, 0.75, 1, 1.25, 1.5] },
  { key: 'biomeBlendRadius', kind: 'range', min: 0, max: 7 },
  { key: 'mipmapLevels', kind: 'range', min: 0, max: 4 },
  { key: 'ao', kind: 'toggle' },
  { key: 'clouds', kind: 'toggle' },
  { key: 'entityShadows', kind: 'toggle' },
  { key: 'enableVsync', kind: 'toggle' },
];

export function parseOptions(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text ? text.split(/\r?\n/) : [];
  const index = new Map();
  lines.forEach((line, i) => {
    const at = line.indexOf(':');
    if (at > 0) index.set(line.slice(0, at), i);
  });
  return { eol, lines, index };
}

const rawValue = (parsed, key) => {
  const i = parsed.index.get(key);
  return i === undefined ? undefined : parsed.lines[i].slice(key.length + 1);
};

const unquote = (raw) => (raw || '').replace(/^"|"$/g, '');

export function cloudKeyOf(parsed) {
  const found = CLOUD_KEYS.find((key) => parsed.index.has(key));
  if (found) return found;
  return Number(unquote(rawValue(parsed, 'version'))) >= CLOUD_STATUS_SINCE ? 'cloudStatus' : 'renderClouds';
}

export function readSnapshot(parsed) {
  const num = (key, fallback) => {
    const value = Number(unquote(rawValue(parsed, key)));
    return Number.isFinite(value) && rawValue(parsed, key) !== undefined ? value : fallback;
  };
  const bool = (key, fallback) => {
    const raw = rawValue(parsed, key);
    return raw === undefined ? fallback : unquote(raw) === 'true';
  };
  const cloudKey = cloudKeyOf(parsed);
  return {
    renderDistance: num('renderDistance', DEFAULT_SNAPSHOT.renderDistance),
    simulationDistance: num('simulationDistance', DEFAULT_SNAPSHOT.simulationDistance),
    graphicsMode: num('graphicsMode', DEFAULT_SNAPSHOT.graphicsMode),
    ao: bool('ao', DEFAULT_SNAPSHOT.ao),
    clouds: bool(cloudKey, DEFAULT_SNAPSHOT.clouds),
    particles: num('particles', DEFAULT_SNAPSHOT.particles),
    entityShadows: bool('entityShadows', DEFAULT_SNAPSHOT.entityShadows),
    entityDistanceScaling: num('entityDistanceScaling', DEFAULT_SNAPSHOT.entityDistanceScaling),
    biomeBlendRadius: num('biomeBlendRadius', DEFAULT_SNAPSHOT.biomeBlendRadius),
    mipmapLevels: num('mipmapLevels', DEFAULT_SNAPSHOT.mipmapLevels),
    maxFps: num('maxFps', DEFAULT_SNAPSHOT.maxFps),
    enableVsync: bool('enableVsync', DEFAULT_SNAPSHOT.enableVsync),
  };
}

export function setOption(parsed, key, value, cloudKey) {
  const target = key === 'clouds' ? cloudKey || cloudKeyOf(parsed) : key;
  const i = parsed.index.get(target);
  const raw = i === undefined ? undefined : parsed.lines[i].slice(target.length + 1);
  const text = typeof value === 'string' && raw?.startsWith('"') ? `"${value}"` : String(value);
  const line = `${target}:${text}`;
  if (i === undefined) {
    // Son boş satır (dosya sonu) korunur; yeni anahtar ondan önce eklenir.
    const at = parsed.lines.length && parsed.lines[parsed.lines.length - 1] === '' ? parsed.lines.length - 1 : parsed.lines.length;
    parsed.lines.splice(at, 0, line);
    parsed.index.set(target, at);
    for (const [name, idx] of parsed.index) if (idx >= at && name !== target) parsed.index.set(name, idx + 1);
  } else {
    parsed.lines[i] = line;
  }
}

export function writeValues(parsed, values, cloudKey) {
  for (const [key, value] of Object.entries(values)) setOption(parsed, key, value, cloudKey);
  return parsed.lines.join(parsed.eol);
}

export function applyPreset(text, presetId) {
  const parsed = parseOptions(text);
  return writeValues(parsed, OPTION_PRESETS[presetId] ?? OPTION_PRESETS.balanced, cloudKeyOf(parsed));
}

// Yalnızca göreli bir "yük" puanı: mutlak FPS değeri değil, ayarların ağırlığı.
export function optionLoad(snapshot) {
  const s = { ...DEFAULT_SNAPSHOT, ...snapshot };
  let load = 0;
  load += (Math.min(Math.max(s.renderDistance, 2), 32) / 32) * 42;
  load += (Math.min(Math.max(s.simulationDistance, 3), 32) / 32) * 12;
  load += s.graphicsMode >= 1 ? 12 : 0;
  load += [8, 4, 0][Math.min(Math.max(Math.round(s.particles), 0), 2)];
  load += s.clouds ? 6 : 0;
  load += s.entityShadows ? 5 : 0;
  load += s.ao ? 4 : 0;
  load += Math.min(Math.max((s.entityDistanceScaling - 0.5) / 1, 0), 1) * 8;
  load += (Math.min(Math.max(s.biomeBlendRadius, 0), 7) / 7) * 5;
  load += (Math.min(Math.max(s.mipmapLevels, 0), 4) / 4) * 4;
  return Math.round(Math.min(load, 100));
}

export function countChanges(a, b) {
  return OPTION_FIELDS.reduce((sum, field) => (a[field.key] === b[field.key] ? sum : sum + 1), 0);
}

export function describeLoad(load) {
  if (load <= 35) return 'low';
  if (load <= 62) return 'mid';
  return 'high';
}
