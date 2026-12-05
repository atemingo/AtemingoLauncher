import { perfFlags } from './performance';
import { api } from './api';
import { isTauri } from './tauri';

// Launcher renk paletleri: grafiti canlandıran, doygun vurgu renkleri.
export const THEMES = {
  aurora: { a: '#3ED598', rgb: '62 213 152', b: '#86F0C4', glow: 'rgba(62, 213, 152, 0.34)' },
  ocean: { a: '#4D9CFF', rgb: '77 156 255', b: '#94C6FF', glow: 'rgba(77, 156, 255, 0.34)' },
  ember: { a: '#FF9345', rgb: '255 147 69', b: '#FFC48C', glow: 'rgba(255, 147, 69, 0.32)' },
  crimson: { a: '#FF5C6C', rgb: '255 92 108', b: '#FFA0A9', glow: 'rgba(255, 92, 108, 0.3)' },
  gold: { a: '#F2C94C', rgb: '242 201 76', b: '#FFE29A', glow: 'rgba(242, 201, 76, 0.3)' },
};

// Resmî arkadaş sunucusu: kozmetik/sohbetin yanı sıra duyuru, bakım ve
// minimum sürüm ayarları da buradan okunur. Adres paket içinde düz metin
// durmaz; kullanıcıya da gösterilmez.
const SERVER_B64 = 'aHR0cHM6Ly9hdGVtaW5nby1mcmllbmRzLnZlcmNlbC5hcHA=';
export const OFFICIAL_SERVER = atob(SERVER_B64);

// Ayarlar: bu bilgisayarda localStorage'da saklanır. Okuma/yazma hataları sessizce varsayılana düşer.
export const DEFAULTS = {
  ramMb: 4096,
  mcVersion: '1.21.11',
  discordRpc: true,
  greetingSound: true,
  uiSounds: true,
  closeOnLaunch: false,
  fullscreen: false,
  width: 1280,
  height: 720,
  jvmArgs: '',
  perfPreset: 'boost',
  perfMode: false, // Launcher arayüzü hafif mod: bulanıklık ve dekoratif animasyonlar kapalı
  // Resmî arkadaş sunucusu: kozmetik/sohbetin yanı sıra duyuru, bakım ve
  // minimum sürüm ayarları da buradan okunur.
  friendServer: OFFICIAL_SERVER,
  lang: 'tr',
  theme: 'gold',
  customAccent: '', // Boşsa hazır tema, #rrggbb ise kullanıcının canlı özel rengi
  newYearTheme: true,
  menuPack: true, // Oyun içi ATEMINGO ana menü kaynak paketi (panorama, logo, butonlar)
  brandMod: null, // null: henüz sorulmadı, true: kabul, false: reddedildi
  autoUpdate: true,
  silentUpdate: false, // Açıkken güncelleme sormadan arka planda indirip kurar
  // Pencere önde değilken mesajı Windows bildirimi olarak göster.
  desktopNotifications: true,
  // Kapatınca kapan yerine tepeye gizlen; bildirimler gelmeye devam eder.
  backgroundNotifications: false,
};

const KEY = 'atemingo.settings';
const CLIENT_KEY = 'atemingo.clientId';
let fallbackClientId = '';

// Kurulum kimliği: kalp atışında kullanılır, isim taşımaz. Depolama kapalıysa
// oturumluk rastgele bir kimlik üretilir; sayaçta tek kişi gibi görünmesin.
export function clientId() {
  try {
    let id = localStorage.getItem(CLIENT_KEY);
    if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
      id = typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `c${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
      localStorage.setItem(CLIENT_KEY, id);
    }
    return id;
  } catch {
    if (!fallbackClientId) fallbackClientId = `c${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
    return fallbackClientId;
  }
}

export function getSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || '{}');
    const merged = { ...DEFAULTS, ...stored, friendServer: OFFICIAL_SERVER };
    if (!THEMES[merged.theme]) merged.theme = DEFAULTS.theme;
    return merged;
  } catch {
    return { ...DEFAULTS, friendServer: OFFICIAL_SERVER };
  }
}

export function saveSettings(next) {
  try {
    const raw = JSON.stringify(next);
    localStorage.setItem(KEY, raw);
    if (isTauri()) api.dpapiVaultSave('settings', raw).catch(() => {});
  } catch {
    /* depolama kapalıysa ayar yalnızca bu oturumda geçerli olur */
  }
  applyTheme();
  window.dispatchEvent(new Event('settings-change'));
  return next;
}

export async function hydrateSettingsFromDpapi() {
  if (!isTauri()) return;
  try {
    const encrypted = await api.dpapiVaultLoad('settings');
    if (!encrypted) {
      const current = localStorage.getItem(KEY);
      if (current) api.dpapiVaultSave('settings', current).catch(() => {});
      return;
    }
    const local = localStorage.getItem(KEY);
    if (!local) {
      localStorage.setItem(KEY, encrypted);
      applyTheme();
      window.dispatchEvent(new Event('settings-change'));
      window.dispatchEvent(new Event('atemingo:daily-cape'));
    }
  } catch {
    // ignore
  }
}

// Tema renginin Tailwind tonları (100..950) tek bir hex'ten üretilir.
function shadeRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  const base = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const toward = (target, weight) => base.map((c) => Math.round(c + (target - c) * weight)).join(' ');
  return {
    100: toward(255, 0.52),
    200: toward(255, 0.4),
    300: toward(255, 0.24),
    400: base.join(' '),
    500: toward(0, 0.12),
    600: toward(0, 0.28),
    700: toward(0, 0.44),
    800: toward(0, 0.58),
    900: toward(0, 0.72),
    950: toward(0, 0.84),
  };
}

function themeFromHex(hex) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return null;
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const light = [r, g, b].map((c) => Math.min(255, Math.round(c + (255 - c) * 0.36)));
  const bHex = `#${light.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
  return {
    a: hex,
    rgb: `${r} ${g} ${b}`,
    b: bHex,
    glow: `rgba(${r}, ${g}, ${b}, 0.34)`,
  };
}

// Seçili paleti CSS değişkenlerine yazar; tüm vurgular buradan beslenir.
export function applyTheme() {
  const settings = getSettings();
  // CSS text-transform büyütmesi dile göre çalışır (Türkçede i → İ), bu yüzden lang güncellenir.
  document.documentElement.lang = settings.lang === 'en' ? 'en' : 'tr';
  // Performans modu tek bir veri özniteliğiyle uygulanır; CSS'teki lite kuralları buradan beslenir.
  document.documentElement.dataset.perf = settings.perfMode ? 'lite' : 'full';
  const theme = themeFromHex(settings.customAccent) ?? THEMES[settings.theme] ?? THEMES.aurora;
  const root = document.documentElement.style;
  root.setProperty('--accent-a', theme.a);
  root.setProperty('--accent-a-rgb', theme.rgb);
  root.setProperty('--accent-b', theme.b);
  root.setProperty('--accent-glow', theme.glow);
  for (const [step, rgb] of Object.entries(shadeRgb(theme.b))) root.setProperty(`--accent-b-${step}-rgb`, rgb);
  for (const [step, rgb] of Object.entries(shadeRgb(theme.a))) root.setProperty(`--accent-a-${step}-rgb`, rgb);
}

// Oyun başlatma için Rust'a giden seçenekler.
export function launchOptions(s = getSettings()) {
  // Performans bayrakları önce gelir; kullanıcının özel argümanları aynı bayrağı ezebilir.
  const flags = perfFlags(s.perfPreset, s.ramMb).join(' ');
  return {
    ramMb: s.ramMb,
    jvmArgs: [flags, s.jvmArgs].filter(Boolean).join(' '),
    fullscreen: s.fullscreen,
    width: s.width,
    height: s.height,
    discordRpc: s.discordRpc,
    brandMod: s.brandMod === true,
    cosmeticServer: s.friendServer,
    menuPack: s.menuPack !== false,
  };
}
