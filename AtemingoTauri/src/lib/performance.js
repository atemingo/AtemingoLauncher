// Performans profilleri: başlatmaya eklenecek JVM bayrakları ve önerilen modlar.
// Bayraklar Java 17+ (Minecraft 1.18+) için güvenli G1GC ayarlarıdır.

export const PERF_PRESETS = [
  { id: 'off', impact: 0 },
  { id: 'balanced', impact: 1 },
  { id: 'boost', impact: 2 },
  { id: 'max', impact: 3 },
];

const BALANCED = [
  '-XX:+UseG1GC',
  '-XX:+ParallelRefProcEnabled',
  '-XX:MaxGCPauseMillis=200',
  '-XX:+UnlockExperimentalVMOptions',
  '-XX:+DisableExplicitGC',
  '-XX:G1NewSizePercent=20',
  '-XX:G1MaxNewSizePercent=40',
  '-XX:G1HeapRegionSize=8M',
  '-XX:G1ReservePercent=15',
  '-XX:G1MixedGCCountTarget=4',
  '-XX:InitiatingHeapOccupancyPercent=15',
  '-XX:G1MixedGCLiveThresholdPercent=90',
  '-XX:SurvivorRatio=32',
  '-XX:MaxTenuringThreshold=1',
];

// Aikar bayrakları: yaygın olarak kullanılan, duraklamaları kısaltan G1 profili.
const AIKAR = [
  '-XX:+UseG1GC',
  '-XX:+ParallelRefProcEnabled',
  '-XX:MaxGCPauseMillis=200',
  '-XX:+UnlockExperimentalVMOptions',
  '-XX:+DisableExplicitGC',
  '-XX:G1NewSizePercent=30',
  '-XX:G1MaxNewSizePercent=40',
  '-XX:G1HeapRegionSize=8M',
  '-XX:G1ReservePercent=20',
  '-XX:G1HeapWastePercent=5',
  '-XX:G1MixedGCCountTarget=4',
  '-XX:InitiatingHeapOccupancyPercent=15',
  '-XX:G1MixedGCLiveThresholdPercent=90',
  '-XX:G1RSetUpdatingPauseTimePercent=5',
  '-XX:SurvivorRatio=32',
  '-XX:MaxTenuringThreshold=1',
  '-XX:+PerfDisableSharedMem',
  '-XX:+UseStringDeduplication',
  '-XX:+AlwaysActAsServerClassMachine',
  '-Dusing.aikars.flags=https://mcflags.emc.gs',
  '-Daikars.new.flags=true',
];

export function perfFlags(preset, ramMb = 4096) {
  if (preset === 'balanced') return BALANCED;
  if (preset === 'boost') return AIKAR;
  if (preset === 'max') {
    const heap = Math.min(Math.max(Math.trunc(ramMb) || 4096, 1024), 65536);
    return [`-Xms${heap}M`, ...AIKAR, '-XX:+AlwaysPreTouch'];
  }
  return [];
}

// Modrinth slug'ları; kurulumda /project/<slug>/version ile en yeni dosya alınır.
// group: arayüzdeki başlık, dep: önce kurulması gereken bağımlılık,
// exclude: benzer isimli başka modla karışmaması için dışlanan parçalar,
// risky: tek tıkla kurulumda atlanır (donanıma bağlı ya da alfa sürüm).
export const PERF_MODS = [
  { slug: 'fabric-api', name: 'Fabric API', match: 'fabricapi', impact: 'dep', group: 'core', dep: true },
  {
    slug: 'sodium',
    name: 'Sodium',
    match: 'sodium',
    exclude: ['sodiumextra', 'sodiumdynamiclights', 'sodiumoptionsapi', 'sodiumshadowy'],
    impact: 'high',
    group: 'core',
  },
  { slug: 'lithium', name: 'Lithium', match: 'lithium', impact: 'high', group: 'core' },
  { slug: 'ferrite-core', name: 'FerriteCore', match: 'ferrite', impact: 'medium', group: 'core' },
  { slug: 'immediatelyfast', name: 'ImmediatelyFast', match: 'immediatelyfast', impact: 'medium', group: 'core' },
  { slug: 'entityculling', name: 'Entity Culling', match: 'entityculling', impact: 'medium', group: 'core' },
  { slug: 'moreculling', name: 'More Culling', match: 'moreculling', impact: 'high', group: 'core' },
  { slug: 'cull-leaves', name: 'Cull Leaves', match: 'cullleaves', impact: 'high', group: 'core' },
  { slug: 'ebe', name: 'Enhanced Block Entities', match: 'ebe', impact: 'medium', group: 'core' },
  { slug: 'sodium-extra', name: 'Sodium Extra', match: 'sodiumextra', impact: 'low', group: 'extra' },
  { slug: 'entity-view-distance', name: 'Entity View Distance', match: 'entityviewdistance', impact: 'low', group: 'extra' },
  { slug: 'c2me-fabric', name: 'C2ME', match: 'c2me', impact: 'medium', group: 'extra' },
  { slug: 'krypton', name: 'Krypton', match: 'krypton', impact: 'medium', group: 'extra' },
  { slug: 'badoptimizations', name: 'BadOptimizations', match: 'badoptimizations', impact: 'medium', group: 'extra' },
  { slug: 'threadtweak', name: 'ThreadTweak', match: 'threadtweak', impact: 'low', group: 'extra' },
  { slug: 'dynamic-fps', name: 'Dynamic FPS', match: 'dynamicfps', impact: 'low', group: 'extra' },
  { slug: 'clumps', name: 'Clumps', match: 'clumps', impact: 'low', group: 'extra' },
  { slug: 'exordium', name: 'Exordium', match: 'exordium', impact: 'medium', group: 'extra' },
  { slug: 'particle-core', name: 'Particle Core', match: 'particlecore', impact: 'low', group: 'extra' },
  { slug: 'debugify', name: 'Debugify', match: 'debugify', impact: 'low', group: 'extra' },
  { slug: 'modernfix', name: 'ModernFix', match: 'modernfix', impact: 'low', group: 'extra' },
  { slug: 'scalablelux', name: 'ScalableLux', match: 'scalablelux', impact: 'beta', group: 'extreme', risky: true },
  { slug: 'noisium', name: 'Noisium', match: 'noisium', impact: 'medium', group: 'extreme', risky: true },
  { slug: 'nvidium', name: 'Nvidium', match: 'nvidium', impact: 'beta', group: 'extreme', risky: true },
];

export const PERF_GROUPS = ['core', 'extra', 'extreme'];

export const normalizeModName = (value) => String(value || '').toLowerCase().replace(/[\s._-]/g, '');

const matches = (entry, text) =>
  text.includes(entry.match) && !(entry.exclude || []).some((part) => text.includes(part));

export const isPerfModInstalled = (entry, mods) =>
  (mods || []).some((mod) => matches(entry, normalizeModName(mod.name)) || matches(entry, normalizeModName(mod.file)));
