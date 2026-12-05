import { getSettings, saveSettings } from './settings';

const STORAGE_PREFIX = 'atemingo.daily.';

export const STREAK_DAYS = [1, 2, 3, 4, 5, 6, 7];

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dayBefore = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1));
};

function sanitizeState(raw) {
  return {
    streak: Number.isFinite(raw?.streak) && raw.streak >= 0 ? raw.streak : 0,
    last: typeof raw?.last === 'string' ? raw.last : null,
  };
}

function pickBest(a, b) {
  if (!a.last && b.last) return b;
  if (a.last && !b.last) return a;
  if (a.last && b.last && a.last !== b.last) return a.last > b.last ? a : b;
  return b.streak > a.streak ? b : a;
}

function load(identity) {
  if (!identity) return { streak: 0, last: null };
  let local = { streak: 0, last: null };
  try {
    local = sanitizeState(JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}${identity}`) || '{}'));
  } catch {}

  let backed = { streak: 0, last: null };
  try {
    const map = getSettings().dailyStreaks;
    if (map && typeof map === 'object' && map[identity]) {
      backed = sanitizeState(map[identity]);
    }
  } catch {}

  const best = pickBest(local, backed);
  // Yerel veri daha yeniyse (eski sürümden geçiş) DPAPI yedeğine otomatik kopyala
  if (best.last && (best.last !== backed.last || best.streak !== backed.streak)) {
    try {
      const prev = getSettings().dailyStreaks || {};
      saveSettings({ dailyStreaks: { ...prev, [identity]: best } });
    } catch {}
  }
  // DPAPI yedeği daha yeniyse (güncelleme sonrası localStorage silindiyse) geri yükle
  if (best.last && (best.last !== local.last || best.streak !== local.streak)) {
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${identity}`, JSON.stringify(best));
    } catch {}
  }
  return best;
}

function persist(identity, state) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${identity}`, JSON.stringify(state));
  } catch {
    /* depolama kapalıysa DPAPI yedeği devrede kalır */
  }
  try {
    const prev = getSettings().dailyStreaks || {};
    saveSettings({ dailyStreaks: { ...prev, [identity]: state } });
  } catch {}
}

export function readDaily(identity) {
  const state = load(identity);
  const today = dayKey();
  const claimedToday = state.last === today;
  const streak = claimedToday || state.last === dayBefore(today) ? state.streak : 0;
  const completedInCycle = streak === 0 ? 0 : ((streak - 1) % STREAK_DAYS.length) + 1;
  const nextIndex = claimedToday ? -1 : streak % STREAK_DAYS.length;
  return {
    streak,
    claimedToday,
    completedInCycle,
    nextIndex,
  };
}

export function claimDaily(identity) {
  if (!identity) return { claimed: false, state: readDaily(identity) };
  const state = load(identity);
  const today = dayKey();
  if (state.last === today) return { claimed: false, state: readDaily(identity) };

  const streak = state.last === dayBefore(today) ? state.streak + 1 : 1;
  persist(identity, { streak, last: today });
  window.dispatchEvent(new Event('atemingo:daily-cape'));
  return { claimed: true, streak, state: readDaily(identity) };
}
