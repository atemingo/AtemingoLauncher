// Şu an açık olan sohbet penceresi; arkadaş sayfası yazar, bildirim
// balonu okur. Aynı sohbet ekranda açıkken ikinci kez bildirim çıkmasın.
let activeChat = null;

const SEEN_IDS_KEY = 'atemingo.chat.seenIds';
const PEER_READ_KEY = 'atemingo.chat.peerReadAt';
const MAX_SEEN_IDS = 300;

export const setActiveChat = (name) => {
  activeChat = name ? String(name).toLowerCase() : null;
};

export const getActiveChat = () => activeChat;

function readSeenList() {
  try {
    const arr = JSON.parse(localStorage.getItem(SEEN_IDS_KEY) || '[]');
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function readPeerMap() {
  try {
    const obj = JSON.parse(localStorage.getItem(PEER_READ_KEY) || '{}');
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

export function loadSeenMessageIds() {
  return new Set(readSeenList());
}

export function markMessagesSeen(ids) {
  if (!Array.isArray(ids) || !ids.length) return;
  try {
    const set = new Set(readSeenList());
    for (const id of ids) {
      if (id) set.add(String(id));
    }
    const trimmed = [...set].slice(-MAX_SEEN_IDS);
    localStorage.setItem(SEEN_IDS_KEY, JSON.stringify(trimmed));
  } catch {}
}

export function markPeerReadUpTo(peer, at) {
  const key = String(peer || '').toLowerCase();
  const ts = Number(at) || 0;
  if (!key || ts <= 0) return;
  try {
    const map = readPeerMap();
    if ((Number(map[key]) || 0) < ts) {
      map[key] = ts;
      localStorage.setItem(PEER_READ_KEY, JSON.stringify(map));
    }
  } catch {}
}

export function isPeerMessageRead(peer, at) {
  const key = String(peer || '').toLowerCase();
  const ts = Number(at) || 0;
  if (!key || ts <= 0) return false;
  const map = readPeerMap();
  return (Number(map[key]) || 0) >= ts;
}
