// Launcher'a özel (Mojang başarımlarından bağımsız) küresel başarımlar.
// Kilit açılma zamanları localStorage'da hesap bazında tutulur; ödüller rozet,
// hareketli profil çerçevesi ve pelerin olarak kazanılır.
import {
  CalendarCheck,
  Clock3,
  Compass,
  Flame,
  Gamepad2,
  Globe,
  Infinity as InfinityIcon,
  Layers,
  Map,
  Puzzle,
  Repeat,
} from 'lucide-react';
import { lang } from './i18n';

const STORAGE_PREFIX = 'atemingo.achievements.';

export const METRIC_UNITS = {
  hours: 'ach.unitHours',
  sessions: 'ach.unitSessions',
  servers: 'ach.unitServers',
  profiles: 'ach.unitProfiles',
  worlds: 'ach.unitWorlds',
  mods: 'ach.unitMods',
  streak: 'ach.unitDays',
};

export const ACHIEVEMENTS = [
  {
    id: 'first-session',
    metric: 'sessions',
    target: 1,
    Icon: Gamepad2,
    reward: 'badge',
    title: { tr: 'İlk Adım', en: 'First Steps' },
    desc: { tr: 'İlk oyun oturumunu tamamla.', en: 'Finish your first game session.' },
  },
  {
    id: 'ten-hours',
    metric: 'hours',
    target: 10,
    Icon: Flame,
    reward: 'badge',
    title: { tr: 'Isınma Turu', en: 'Warm Up' },
    desc: { tr: 'Toplam 10 saat oyna.', en: 'Play for 10 hours in total.' },
  },
  {
    id: 'fifty-sessions',
    metric: 'sessions',
    target: 50,
    Icon: Repeat,
    reward: 'badge',
    title: { tr: 'Düzenli Oyuncu', en: 'Regular Player' },
    desc: { tr: '50 oyun oturumu tamamla.', en: 'Complete 50 game sessions.' },
  },
  {
    id: 'three-servers',
    metric: 'servers',
    target: 3,
    Icon: Compass,
    reward: 'badge',
    title: { tr: 'Kâşif', en: 'Explorer' },
    desc: { tr: '3 farklı sunucuya bağlan.', en: 'Join 3 different servers.' },
  },
  {
    id: 'ten-servers',
    metric: 'servers',
    target: 10,
    Icon: Globe,
    reward: 'badge',
    title: { tr: 'Seyyah', en: 'Wayfarer' },
    desc: { tr: '10 farklı sunucuya bağlan.', en: 'Join 10 different servers.' },
  },
  {
    id: 'three-profiles',
    metric: 'profiles',
    target: 3,
    Icon: Layers,
    reward: 'badge',
    title: { tr: 'Koleksiyoner', en: 'Collector' },
    desc: { tr: '3 profil oluştur.', en: 'Create 3 profiles.' },
  },
  {
    id: 'five-worlds',
    metric: 'worlds',
    target: 5,
    Icon: Map,
    reward: 'badge',
    title: { tr: 'Dünya Gezgini', en: 'World Walker' },
    desc: { tr: '5 dünyayla oyna.', en: 'Play in 5 worlds.' },
  },
  {
    id: 'ten-mods',
    metric: 'mods',
    target: 10,
    Icon: Puzzle,
    reward: 'badge',
    title: { tr: 'Mod Ustası', en: 'Mod Master' },
    desc: { tr: '10 modu aynı anda etkinleştir.', en: 'Run 10 mods at once.' },
  },
  {
    id: 'seven-day-streak',
    metric: 'streak',
    target: 7,
    Icon: CalendarCheck,
    reward: 'frame',
    title: { tr: 'Seri Galibi', en: 'Streak Champ' },
    desc: { tr: '7 gün üst üste giriş yap.', en: 'Sign in 7 days in a row.' },
  },
  {
    id: 'hundred-hours',
    metric: 'hours',
    target: 100,
    Icon: Clock3,
    reward: 'frame',
    title: { tr: 'Zaman Ustası', en: 'Time Master' },
    desc: { tr: 'Toplam 100 saat oyna.', en: 'Play for 100 hours in total.' },
  },
  {
    id: 'thousand-hours',
    metric: 'hours',
    target: 1000,
    Icon: InfinityIcon,
    reward: 'cape',
    title: { tr: 'Sonsuz', en: 'Endless' },
    desc: { tr: 'Toplam 1000 saat oyna.', en: 'Play for 1000 hours in total.' },
  },
];

export function achievementValues({ playtime, playtimeDetails, profiles, stats, streak = 0 }) {
  return {
    hours: (playtime?.seconds ?? 0) / 3600,
    sessions: playtime?.sessions ?? 0,
    servers: playtimeDetails?.servers?.length ?? 0,
    profiles: profiles?.length ?? 0,
    worlds: stats?.worlds ?? 0,
    mods: stats?.mod_enabled ?? 0,
    streak,
  };
}

export function achievementRows(values) {
  return ACHIEVEMENTS.map((item) => {
    const value = values[item.metric] ?? 0;
    return {
      ...item,
      title: item.title[lang()] ?? item.title.tr,
      desc: item.desc[lang()] ?? item.desc.tr,
      value,
      done: value >= item.target,
      ratio: Math.min(1, value / item.target),
    };
  });
}

export function readUnlocked(identity) {
  if (!identity) return {};
  try {
    const saved = JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}${identity}`) || '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

// Yeni açılan başarımları bugünün tarihiyle kaydeder; sadece değişiklikte yazar.
export function syncUnlocked(identity, rows) {
  if (!identity) return readUnlocked(identity);
  const saved = readUnlocked(identity);
  let changed = false;
  for (const row of rows) {
    if (row.done && !saved[row.id]) {
      saved[row.id] = Date.now();
      changed = true;
    }
  }
  if (changed) {
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${identity}`, JSON.stringify(saved));
    } catch {
      /* depolama kapalıysa sessizce geç */
    }
  }
  return saved;
}

export function rewardSummary(rows) {
  const earned = rows.filter((row) => row.done);
  return {
    earned: earned.length,
    total: rows.length,
    badge: earned.some((row) => row.reward === 'badge'),
    frame: earned.some((row) => row.reward === 'frame'),
    cape: earned.some((row) => row.reward === 'cape'),
  };
}
