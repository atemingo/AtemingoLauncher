import { getSettings } from './settings';

/*
  Hafif UI ses efektleri (Web Audio API).
  Harici ses dosyası gerektirmez, sıfır disk/ağ yükü. Tek bir AudioContext ilk
  tıklamada tembel açılır; ayar kapalıyken veya oyun çalışırken hiç ses çalmaz.
*/

let ctx = null;
let lastAt = 0;

function audio() {
  if (typeof window === 'undefined') return null;
  if (getSettings().uiSounds === false) return null;
  if (document.documentElement.dataset.game === '1') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function tone(c, freq, endFreq, duration, volume, type = 'sine', delay = 0) {
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.006, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

// Hafif, yumuşak buton tıklaması.
export function playClick() {
  const c = audio();
  if (!c) return;
  tone(c, 620, 440, 0.042, 0.045, 'triangle');
}

// Dock / sekme geçişi: iki yumuşak nota.
export function playNav() {
  const c = audio();
  if (!c) return;
  tone(c, 520, 680, 0.055, 0.045, 'sine');
}

// Aç/kapa anahtarı: açılınca yükselen, kapanınca alçalan pop.
export function playToggle(on) {
  const c = audio();
  if (!c) return;
  if (on) tone(c, 460, 760, 0.065, 0.05, 'sine');
  else tone(c, 640, 380, 0.065, 0.045, 'sine');
}

// OYNA butonu: sıcak ve kısa bir başlatma akoru.
export function playPlay() {
  const c = audio();
  if (!c) return;
  tone(c, 523.25, 523.25, 0.14, 0.055, 'triangle', 0);
  tone(c, 659.25, 659.25, 0.16, 0.05, 'sine', 0.045);
  tone(c, 783.99, 783.99, 0.2, 0.045, 'sine', 0.09);
}

// Bildirim / ödül sesi.
export function playNotify() {
  const c = audio();
  if (!c) return;
  tone(c, 660, 880, 0.09, 0.05, 'sine', 0);
  tone(c, 880, 1046.5, 0.13, 0.045, 'sine', 0.07);
}

// Tek global dinleyici: tüm buton ve menü tıklamalarına uygun sesi çalar.
let initialized = false;
export function initUiSounds() {
  if (initialized || typeof document === 'undefined') return;
  initialized = true;
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0) return;
      const now = performance.now();
      if (now - lastAt < 35) return;
      const el = event.target instanceof Element
        ? event.target.closest('button, [role="button"], [role="option"], [role="switch"]')
        : null;
      if (!el || el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true') return;
      lastAt = now;
      if (el.classList.contains('winter-play') || el.classList.contains('winter-dock-play')) {
        playPlay();
      } else if (el.getAttribute('role') === 'switch') {
        playToggle(el.getAttribute('aria-checked') !== 'true');
      } else if (el.closest('nav[aria-label="Launcher navigation"]')) {
        playNav();
      } else {
        playClick();
      }
    },
    { passive: true },
  );
}
