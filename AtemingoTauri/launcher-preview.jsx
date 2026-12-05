import { useState } from 'react';
import ReactDOM from 'react-dom/client';
import { t } from './src/lib/i18n';
import Dock from './src/components/Dock';
import Dashboard from './src/pages/Dashboard';
import Profiles from './src/pages/Profiles';
import Mods from './src/pages/Mods';
import Cape from './src/pages/Cape';
import Settings from './src/pages/Settings';
import Discover from './src/pages/Discover';
import MyCard from './src/pages/MyCard';
import Performance from './src/pages/Performance';
import Servers from './src/pages/Servers';
import Friends from './src/pages/Friends';
import LoginGate from './src/components/LoginGate';
import Splash from './src/components/Splash';
import CrashReport from './src/components/CrashReport';
import LaunchSetup from './src/components/LaunchSetup';
import { AnnouncementBar, RemoteGate } from './src/components/RemoteGate';
import { applyTheme } from './src/lib/settings';
import './src/index.css';

applyTheme();

const profiles = [
  { id: 'fabric', name: 'Atemingo Fabric', loader: 'fabric', mc_version: '1.21.1', last_played: Math.floor(Date.now() / 1000) - 1800, dir: 'C:\\Users\\Player\\AppData\\Roaming\\.minecraft' },
  { id: 'vanilla', name: 'Vanilla', loader: 'vanilla', mc_version: '1.21.4', last_played: Math.floor(Date.now() / 1000) - 86400, dir: 'C:\\Users\\Player\\AppData\\Roaming\\.minecraft' },
  { id: 'survival', name: 'Survival+', loader: 'fabric', mc_version: '1.20.4', last_played: 0, dir: 'C:\\Users\\Player\\AppData\\Roaming\\.minecraft' },
];

const previewDetails = {
  profiles: [
    { id: 'fabric', name: 'Atemingo Fabric', seconds: 1620000, sessions: 148, versions: [{ id: '1.21.1', seconds: 1290000, sessions: 118 }, { id: '1.20.4', seconds: 330000, sessions: 30 }] },
    { id: 'vanilla', name: 'Vanilla', seconds: 1120000, sessions: 96, versions: [{ id: '1.21.4', seconds: 1120000, sessions: 96 }] },
    { id: 'survival', name: 'Survival+', seconds: 740000, sessions: 61, versions: [{ id: '1.20.4', seconds: 740000, sessions: 61 }] },
  ],
  servers: [
    { address: 'play.atemingo.net', sessions: 124 },
    { address: 'mc.hypixel.net', sessions: 87 },
    { address: 'survival.atemingo.net', sessions: 43 },
    { address: 'play.pixelmon.com', sessions: 21 },
  ],
};

const previewCrash = [
  '• Mod sürüm uyumsuzluğu: bazı modlar bu Minecraft sürümüyle çalışmıyor. Modların sürümünü kontrol edip Minecraft\'a uygun olanları kurun.',
  '• Mixin hatası: iki mod aynı kodu değiştirmeye çalışıyor. Son eklenen modu kaldırıp tekrar deneyin.',
  "• Bellek yetersiz: Ayarlar'dan RAM miktarını artırın.",
].join('\n');

const previewCrashLog = [
  '[14:32:25] [main/INFO]: Loading Minecraft 1.21.11 with Fabric Loader 0.20.1',
  '[14:32:25] [main/WARN]: Mod resolution failed',
  '[14:32:25] [main/INFO]: Immediate reason: [HARD_DEP_NO_CANDIDATE custom-block-highlight 2.95.1+1.21.11 {depends yet_another_config_lib_v3 @ [>=3.8.2]}, ROOT_FORCELOAD_SINGLE custom-block-highlight 2.95.1+1.21.11]',
  '[14:32:25] [main/INFO]: Reason: [HARD_DEP custom-block-highlight 2.95.1+1.21.11 {depends yet_another_config_lib_v3 @ [>=3.8.2]}, HARD_DEP customglint 1.21.11 {depends yet_another_config_lib_v3 @ [*]}]',
  '[14:32:25] [main/INFO]: Fix: add [addyet_another_config_lib_v3 3.8.2], remove [], replace []',
  '[14:32:25] [main/ERROR]: Incompatible mods found!',
  'net.fabricmc.loader.impl.FormattedException: Some of your mods are incompatible with the game or each other!',
  '\tat net.fabricmc.loader.impl.FormattedException.ofLocalized(FormattedException.java:51)',
  '\tat net.fabricmc.loader.impl.FabricLoaderImpl.load(FabricLoaderImpl.java:207)',
  '\tat net.fabricmc.loader.impl.launch.knot.Knot.init(Knot.java:142)',
  '\tat net.fabricmc.loader.impl.launch.knot.Knot.launch(Knot.java:66)',
  '\tat net.fabricmc.loader.impl.launch.knot.KnotClient.main(KnotClient.java:23)',
].join('\n');

const previewMods = [
  { name: 'Sodium', file: 'sodium-fabric-0.5.11+mc1.20.1.jar', size: 2457600, enabled: true, icon: 'https://cdn.modrinth.com/data/AANobbMI/icon.png' },
  { name: 'Lithium', file: 'lithium-fabric.jar', size: 798720, enabled: true, icon: 'https://cdn.modrinth.com/data/gvQqBUqZ/icon.png' },
  { name: 'Iris Shaders', file: 'iris-fabric.jar', size: 1835008, enabled: true, icon: 'https://cdn.modrinth.com/data/YL57xq9U/icon.png' },
  { name: 'Mod Menu', file: 'modmenu.jar', size: 1105920, enabled: true, icon: 'https://cdn.modrinth.com/data/mOgUt4GM/5a20ed1450a0e1e79a1fe04e61bb4e5878bf1d20.png' },
  { name: 'Xaero Minimap', file: 'xaeros-minimap.jar', size: 1622016, enabled: false, icon: 'https://cdn.modrinth.com/data/1bokaNcj/354080f65407e49f486fcf9c4580e82c45ae63b8_96.webp' },
  { name: 'FerriteCore', file: 'ferritecore.jar', size: 327680, enabled: true },
];

const previewOptions = [
  'version:3955',
  'renderDistance:16',
  'simulationDistance:12',
  'graphicsMode:1',
  'ao:true',
  'renderClouds:"true"',
  'particles:0',
  'entityShadows:true',
  'entityDistanceScaling:1.0',
  'biomeBlendRadius:3',
  'mipmapLevels:4',
  'maxFps:120',
  'enableVsync:true',
  'guiScale:0',
  'fov:0.0',
  'key_key.forward:87',
  'key_key.use:69',
  'lang:tr_tr',
].join('\n') + '\n';

const previewConflicts = [
  { file: 'iris-fabric.jar', mod_id: 'iris', checked: true, issues: ['conflict:optifine'] },
  { file: 'sodium-fabric.jar', mod_id: 'sodium', checked: true, issues: [] },
  { file: 'xaeros-minimap.jar', mod_id: 'xaero', checked: true, issues: [] },
];

const previewUpdates = {
  updates: [
    { file: 'sodium-fabric-0.5.11+mc1.20.1.jar', name: 'Sodium', current: '0.5.11', latest: '0.6.9', enabled: true },
    { file: 'xaeros-minimap.jar', name: 'Xaero Minimap', current: '24.2.0', latest: '24.5.1', enabled: false },
  ],
  checked: 3,
  skipped: 2,
  failed: 0,
  total: 7,
};

const previewStatus = {
  'trcentral.net': {
    online: true,
    players: { online: 42, max: 200 },
    version: '1.21.1',
    motd: { clean: ['TR Central', 'Survival · Skyblock · Events'] },
    icon: '/icon.png',
  },
  'smp.atemingo.net': {
    online: false,
    players: { online: 0, max: 50 },
    version: '1.21.4',
    motd: { clean: ['Atemingo SMP', 'Sezon 2'] },
  },
};

const previewServers = [
  { name: 'TR CENTRAL', ip: 'trcentral.net' },
  { name: 'ATEMINGO SMP', ip: 'smp.atemingo.net' },
  { name: 'SKYBLOCK TR', ip: 'skyblock.trcentral.net' },
];

const previewWorlds = [
  { name: 'Survival Dünyası', modified: 1761699600 },
  { name: 'Creative Denemeleri', modified: 1761526800 },
  { name: 'SMP Sezon 2', modified: 1760918400 },
];

const previewBackups = [
  { file: 'Survival Dünyası-1761699700.zip', world: 'Survival Dünyası', size: 48 * 1024 * 1024, created: 1761699700 },
  { file: 'SMP Sezon 2-1760918500.zip', world: 'SMP Sezon 2', size: 6 * 1024 * 1024, created: 1760918500 },
];

function Preview() {
  const gate = new URLSearchParams(window.location.search).get('gate');
  const splash = new URLSearchParams(window.location.search).get('splash');
  const setup = new URLSearchParams(window.location.search).get('setup');
  const remote = new URLSearchParams(window.location.search).get('remote');
  const [page, setPage] = useState(() => new URLSearchParams(window.location.search).get('page') || 'home');
  const [profileId, setProfileId] = useState(
    () => new URLSearchParams(window.location.search).get('profile') || 'fabric',
  );
  const account = { name: 'Notch', kind: 'microsoft' };
  if (gate) return <LoginGate onLogin={() => {}} />;
  if (splash) return <Splash onDone={() => {}} />;
  if (remote) {
    return (
      <div className="relative z-10 flex h-screen flex-col">
        <header className="flex h-10 shrink-0 items-center gap-2.5 border-b border-white/[.07] bg-[#04060d]/92 pl-3">
          <span className="grid h-6 w-6 place-items-center rounded-[8px] bg-[linear-gradient(135deg,var(--accent-a),var(--accent-b))]">
            <img src="/icon.png" alt="" className="h-[18px] w-[18px] rounded-[5px]" />
          </span>
          <span className="text-[10px] font-black tracking-[.26em] text-white/85">ATEMINGO</span>
        </header>
        {remote === 'announce' && (
          <AnnouncementBar
            text={'Cumartesi 21:00’de SMP Sezon 2 açılıyor!\nYeni dünya, yeni modlar ve etkinlikler seni bekliyor.'}
            onClose={() => {}}
          />
        )}
        <div className="grid flex-1 place-items-center p-6 text-sm text-zinc-600">
          {remote === 'announce' ? (
            <Dashboard
              rootDir="C:\\Users\\Player\\AppData\\Roaming\\.minecraft"
              profiles={profiles}
              stats={{ size_bytes: 5368709120, mod_enabled: 24, mod_total: 31, worlds: 5 }}
              selected={profiles[0]}
              onPlay={() => {}}
              loading={false}
              running={false}
              launchError=""
              onNavigate={() => {}}
              account={account}
              onSelect={() => {}}
              onAccountClick={() => {}}
              playtime={{ seconds: 1018 * 3600, sessions: 324 }}
            />
          ) : null}
        </div>
        {(remote === 'maintenance' || remote === 'update') && (
          <RemoteGate
            maintenance={remote === 'maintenance'}
            minVersion="2.1.0"
            text="Sunucu donanımı yenileniyor; yaklaşık 30 dakika içinde döneceğiz."
            version="2.0.0"
            onRetry={() => {}}
          />
        )}
      </div>
    );
  }
  if (setup) {
    const starting = setup === 'starting';
    return (
      <LaunchSetup
        setup={{
          profile: 'Atemingo Fabric',
          version: '1.21.1',
          stage: starting ? 'starting' : 'download',
          label: t('launch.downloading'),
          done: starting ? 412 : 188,
          total: 412,
          bytes: starting ? 1258291200 : 486539264,
          totalBytes: 1258291200,
          needed: true,
        }}
        hidden={false}
        onHide={() => {}}
        onShow={() => {}}
        onCancel={() => {}}
      />
    );
  }
  const now = Date.now();
  const previewFriends = {
    me: 'Notch',
    friends: [
      { name: 'Alex', online: true, lastSeen: now },
      { name: 'Steve', online: true, lastSeen: now - 120000 },
      { name: 'Herobrine', online: false, lastSeen: now - 3 * 3600000 },
    ],
    incoming: ['EnderDragon'],
    outgoing: ['Technoblade'],
    last: {
      Alex: { text: 'Akşam survival dünyasına geliyor musun?', at: now - 4 * 60000, from: 'Alex' },
      Steve: { text: 'Yeni sunucuyu birlikte deneyelim!', at: now - 47 * 60000, from: 'Notch' },
    },
    unread: { Alex: 2, Steve: 0, Herobrine: 0 },
    threads: {
      Alex: [
        { id: 'a1', from: 'Alex', to: 'Notch', text: 'Selam! Yeni sezon açıldı mı?', at: now - 22 * 60000 },
        { id: 'a2', from: 'Notch', to: 'Alex', text: 'Dün akşam açıldı, spawn tarafına ev kurdum.', at: now - 20 * 60000 },
        { id: 'a3', from: 'Alex', to: 'Notch', text: 'Akşam survival dünyasına geliyor musun?', at: now - 4 * 60000 },
      ],
      Steve: [
        { id: 's1', from: 'Notch', to: 'Steve', text: 'Yeni sunucuyu birlikte deneyelim!', at: now - 47 * 60000 },
      ],
      Herobrine: [],
    },
  };
  const selected = profiles.find((profile) => profile.id === profileId);
  const pageTitles = {
    home: t('nav.home'),
    versions: t('nav.profiles'),
    mods: t('nav.content'),
    discover: t('nav.modrinth'),
    servers: t('nav.servers'),
    friends: t('nav.friends'),
    cape: t('nav.cape'),
    card: t('nav.card'),
    performance: t('perf.title'),
    crash: t('crash.title'),
    settings: t('nav.settings'),
  };

  return (
    <div className="relative z-10 flex h-screen flex-col">
      <header className="relative flex h-11 shrink-0 items-center gap-2.5 border-b border-white/[.07] bg-[#04060d]/92 pl-4 backdrop-blur-2xl">
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
        <span className="grid h-6 w-6 place-items-center rounded-[8px] bg-[linear-gradient(135deg,var(--accent-a),var(--accent-b))] shadow-[0_0_16px_-2px_var(--accent-glow)]">
          <img src="/icon.png" alt="" className="h-[18px] w-[18px] rounded-[5px]" />
        </span>
        <span className="text-[10px] font-black tracking-[.26em] text-white/85">ATEMINGO</span>
        <span className="rounded-full border border-white/10 bg-white/[.04] px-1.5 py-0.5 text-[7px] font-bold tracking-[.2em] text-zinc-500">LAUNCHER</span>
        <span className="ml-auto pr-4 text-[10px] uppercase tracking-[.18em] text-zinc-500">
          {document.documentElement.lang === 'en' ? 'UI PREVIEW' : 'ARAYÜZ ÖNİZLEMESİ'} · {pageTitles[page]}
        </span>
      </header>
      <main className={`min-h-0 min-w-0 flex-1 ${page === 'home' ? 'overflow-y-auto p-0' : 'overflow-y-auto p-4 pb-28 xl:p-5 xl:pb-28'}`}>
        {page === 'home' && (
          <Dashboard
            rootDir="C:\\Users\\Player\\AppData\\Roaming\\.minecraft"
            profiles={profiles}
            stats={{ size_bytes: 5368709120, mod_enabled: 24, mod_total: 31, worlds: 5 }}
            selected={selected}
            onPlay={() => {}}
            loading={false}
            running={false}
            launchError=""
            onNavigate={setPage}
            account={account}
            onSelect={setProfileId}
            onAccountClick={() => {}}
            playtime={{ seconds: 1018 * 3600, sessions: 324 }}
          />
        )}
        {page === 'versions' && (
          <Profiles rootDir={profiles[0].dir} profiles={profiles} selected={selected} onSelect={setProfileId} onPlay={() => {}} loading={false} onChanged={() => {}} onNavigate={setPage} preview previewMods={previewMods} previewWorlds={previewWorlds} previewBackups={previewBackups} />
        )}
        {page === 'mods' && <Mods rootDir={profiles[0].dir} previewMods={previewMods} previewUpdates={previewUpdates} selected={selected} />}
        {page === 'cape' && (
          <Cape account={account} onNavigate={setPage} preview navArg={new URLSearchParams(window.location.search).get('tab')} />
        )}
        {page === 'settings' && <Settings />}
        {page === 'card' && <MyCard account={account} profiles={profiles} selected={selected} playtime={{ seconds: 1018 * 3600, sessions: 324 }} playtimeDetails={previewDetails} stats={{ size_bytes: 5368709120, mod_enabled: 24, mod_total: 31, worlds: 5 }} running={false} onNavigate={setPage} />}
        {page === 'performance' && (
          <Performance
            selected={selected}
            baseDir={profiles[0].dir}
            profiles={profiles}
            onNavigate={setPage}
            onChanged={() => {}}
            onSelect={setProfileId}
            preview
            previewMods={previewMods}
            previewOptions={previewOptions}
            previewConflicts={previewConflicts}
          />
        )}
        {page === 'crash' && (
          <CrashReport
            message={previewCrash}
            log={previewCrashLog}
            onClose={() => setPage('home')}
            profile={selected}
            onNavigate={setPage}
            preview
            previewMods={previewMods}
            previewConflicts={previewConflicts}
          />
        )}
        {page === 'discover' && <Discover rootDir={selected.dir} baseDir={profiles[0].dir} profiles={profiles} mcVersion={selected.mc_version} onRefresh={() => {}} navArg={new URLSearchParams(window.location.search).get('target')} />}
        {page === 'servers' && <Servers selected={selected} onPlay={() => {}} loading={false} previewStatus={previewStatus} remote={{ servers: previewServers }} />}
        {page === 'friends' && <Friends account={account} onAccountClick={() => {}} onNavigate={setPage} preview={previewFriends} />}
      </main>

      <Dock
        page={page}
        onNavigate={setPage}
        onSearch={() => {}}
        account={account}
        onAccountClick={() => {}}
        profiles={profiles}
        selected={selected}
        onSelect={setProfileId}
        onPlay={() => {}}
        running={false}
        loading={false}
        appVersion="2.0.0"
        hasUpdate={false}
        updating={false}
      />
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<Preview />);
