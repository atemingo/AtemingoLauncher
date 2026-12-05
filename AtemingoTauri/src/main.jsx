import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { initUiSounds } from './lib/uiSound';
import './index.css';

initUiSounds();

// Masaüstü uygulamasında tarayıcı menüsü ve geliştirici kısayolları kapalıdır.
// Metin alanlarında sağ tık (kopyala/yapıştır) serbest kalır.
document.addEventListener('contextmenu', (event) => {
  const el = event.target;
  const editable = el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA'].includes(el.tagName));
  if (!editable) event.preventDefault();
});

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  const mod = event.ctrlKey || event.metaKey;
  const devtools = event.key === 'F12' || (mod && event.shiftKey && ['i', 'j', 'c'].includes(key));
  const browser = mod && ['r', 'u', 'p', 's'].includes(key);
  if (devtools || browser) event.preventDefault();
});

// Pencere görünmezken (simge durumu / oyun önde) CSS animasyonları durdurulur;
// index.css'teki html[data-hidden='1'] kuralı bunu okur.
const syncHidden = () => {
  document.documentElement.dataset.hidden = document.hidden ? '1' : '0';
};
document.addEventListener('visibilitychange', syncHidden);
syncHidden();

// Donanım sınıfı: zayıf sistemlerde (≤4 çekirdek veya ≤4 GB bellek) arka plan
// animasyonları sabitlenir, kar daha az tane ve 30 FPS ile çizilir.
try {
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 8;
  document.documentElement.dataset.tier = cores <= 4 || memory <= 4 ? 'low' : 'high';
} catch {
  document.documentElement.dataset.tier = 'high';
}

// React ağacı kurulamazsa pencere sessizce boş kalmasın: nedeni koyu bir kartta göster.
// Stiller paketi yüklenemese bile okunabilsin diye satır içi yazılır.
function showFatal(message) {
  const root = document.getElementById('root');
  if (!root || root.dataset.fatal === '1') return;
  root.dataset.fatal = '1';
  root.textContent = '';

  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:grid;place-items:center;min-height:100vh;padding:24px;font-family:"Segoe UI",system-ui,sans-serif;';

  const card = document.createElement('div');
  card.style.cssText = 'width:100%;max-width:560px;border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:24px;background:linear-gradient(180deg,#272727,#1e1e1e);color:#f1ede8;';

  const eyebrow = document.createElement('div');
  eyebrow.textContent = 'ATEMINGO LAUNCHER';
  eyebrow.style.cssText = 'font-size:10px;font-weight:800;letter-spacing:.28em;color:#3ed598;';

  const title = document.createElement('div');
  title.textContent = 'Launcher başlatılamadı';
  title.style.cssText = 'margin-top:10px;font-size:18px;font-weight:800;';

  const desc = document.createElement('div');
  desc.textContent = 'Arayüz yüklenirken bir hata oluştu. Yeniden deneyin; sorun sürerse aşağıdaki metni bildirin.';
  desc.style.cssText = 'margin-top:8px;font-size:13px;line-height:1.6;color:#a49c93;';

  const detail = document.createElement('pre');
  detail.textContent = String(message || 'Bilinmeyen hata');
  detail.style.cssText = 'margin-top:16px;max-height:180px;overflow:auto;white-space:pre-wrap;border:1px solid rgba(255,255,255,.1);border-radius:10px;background:rgba(0,0,0,.25);padding:12px;font-size:11px;line-height:1.6;color:#857d74;';

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Yeniden dene';
  button.style.cssText = 'margin-top:18px;width:100%;border:0;border-radius:10px;padding:10px;font-size:13px;font-weight:700;color:#08150f;background:#3ed598;cursor:pointer;';
  button.addEventListener('click', () => location.reload());

  card.append(eyebrow, title, desc, detail, button);
  wrap.append(card);
  root.append(wrap);
}

addEventListener('error', (event) => {
  if (document.getElementById('root')?.childElementCount) return;
  showFatal(event.message);
});
addEventListener('unhandledrejection', (event) => {
  if (document.getElementById('root')?.childElementCount) return;
  showFatal(event.reason?.message || String(event.reason || ''));
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
