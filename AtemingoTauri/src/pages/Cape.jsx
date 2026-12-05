import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check, Copy, Crosshair, Eraser, ExternalLink, Image as ImageIcon, ImagePlus, KeyRound, Loader2,
  PaintBucket, Pencil, Redo2, RotateCcw, Save, Search, Share2, Shirt, Sparkles, Undo2, Upload, UserRound, X,
} from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { api } from '../lib/api';
import { getSettings } from '../lib/settings';
import { styleCapeTexture, flattenCape } from '../lib/cape';
import { CROSSHAIR_PRESETS } from '../lib/crosshair';
import { playtimeIdentity } from '../lib/playtime';
import { WALLPAPERS, equipWallpaper, saveCustomWallpaper, useWallpaper } from '../lib/wallpaper';
import { composeSkin, readWardrobe } from '../lib/wardrobe';
import { isTauri } from '../lib/tauri';
import { CAPE_GALLERY_URL } from '../lib/links';
import CrosshairStudio from '../components/CrosshairStudio';
import { t } from '../lib/i18n';

const W = 10;
const H = 16;
const ATLAS_W = 64;
const ATLAS_H = 32;
const SKIN_WIDTH = 64;
const PALETTE = ['#1f2933', '#3e4c5c', '#9fbeda', '#d6e4f0', '#ffffff', '#d8c58a', '#c98f86', '#b4574f', '#7f8c99', '#e6dcc8'];

const CHECKER = {
  backgroundImage: 'repeating-conic-gradient(#443a32 0% 25%, #332b25 0% 50%)',
  backgroundSize: '14px 14px',
};

// Küçük kart önizlemeleri 10×16 bakiyeyi CSS ile büyütünce bulanıklaşıyordu;
// tuvali bu katla çizip 1:1 gösteriyoruz (bloklar keskin, gölgeler yumuşak kalır).
const PREVIEW_SCALE = 6;

const CAPE_CLIP = 'polygon(5% 0%, 95% 0%, 100% 100%, 0% 100%)';

const PRESETS = [
  {
    id: 'moon',
    bg: ['#2b241e', '#463c33', '#211b16'],
    colors: { s: '#eef4fa', g: '#9fbeda', m: '#f0e2c4', a: '#c9a86a', d: '#8a7444' },
    rows: [
      '.......s..',
      's.........',
      '......s...',
      '...ggg....',
      '..gmaag...',
      '.gmmaadg..',
      '.gmmaadg..',
      '.gmmaadg..',
      '..gmaag...',
      '...ggg....',
      '......s...',
      '..s.......',
      '.......s..',
      '..........',
      '..s.......',
      '..........',
    ],
  },
  {
    id: 'atemingo',
    bg: ['#1e2b31', '#2a4a54', '#1a2429'],
    colors: { c: '#c8f3f8', a: '#7fcbd8', t: '#3c7480', s: '#eafcfe' },
    rows: [
      '..........',
      '.....s....',
      '..........',
      '..........',
      '....cc....',
      '...cccc...',
      '...cccc...',
      '..cc..cc..',
      '..cc..cc..',
      '..cccccc..',
      '..cc..cc..',
      '..ca..ac..',
      '..tttttt..',
      '..........',
      '..s.......',
      '..........',
    ],
  },
  {
    id: 'star',
    bg: ['#2c2c2c', '#443b32', '#241f1a'],
    colors: { s: '#fff8e6', p: '#e3c990', d: '#9a8151' },
    rows: [
      '..........',
      '..d.......',
      '.......d..',
      '....p.....',
      '...psp....',
      '..psssp...',
      '.psssssp..',
      '..psssp...',
      '...psp....',
      '....p.....',
      '.......s..',
      '..s.......',
      '..........',
      '..d.......',
      '..........',
      '.......s..',
    ],
  },
  {
    id: 'royal',
    bg: ['#2b2520', '#423830', '#221c17'],
    colors: { g: '#f0d48d', a: '#c2a04a', r: '#b9574f', p: '#a9c3d9' },
    rows: [
      '..........',
      '..g.gg.g..',
      '..gggggg..',
      '..gagaga..',
      '..gggggg..',
      '..rrrrrr..',
      '..rrpprr..',
      '..rrpprr..',
      '..rrpprr..',
      '..rrrrrr..',
      '...rrrr...',
      '....rr....',
      '..........',
      '..........',
      '..g....g..',
      '..........',
    ],
  },
  {
    id: 'aurora',
    bg: ['#20302c', '#2f4a44', '#1c2926'],
    colors: { a: '#87cfae', g: '#4fae8d', p: '#e0c58c', s: '#e4fbf0' },
    rows: [
      '..p.......',
      '.aap..s...',
      '.agap.....',
      '..agga....',
      '..aggga...',
      '...agga...',
      '..aaggga..',
      '.aagggga..',
      '.aaggga...',
      '..aagga...',
      '...agga...',
      '..aaggga..',
      '..aagga...',
      '...aga....',
      '..s.aa....',
      '..........',
    ],
  },
  {
    id: 'ember',
    bg: ['#2a2622', '#3a2c22', '#221f1c'],
    colors: { o: '#e89a5f', r: '#e8c27a', d: '#8a5230', y: '#fff0c8' },
    rows: [
      '..........',
      '.......d..',
      '..d....o..',
      '.......d..',
      '...d......',
      '....d.....',
      '....dd....',
      '...dood...',
      '..dooood..',
      '..dooood..',
      '.dooooood.',
      'dooorroood',
      'doooyyoood',
      'ddooyyoodd',
      'dddoyyoddd',
      '..dddddd..',
    ],
  },
  {
    id: 'crystal',
    bg: ['#182c38', '#244657', '#15232d'],
    colors: { s: '#d9fbff', c: '#81d7e8', a: '#48a8c0', d: '#28677c', p: '#9e87e6' },
    rows: [
      '....s.....',
      '...scs....',
      '..scccs...',
      '.scccccs..',
      'sccaaaccs.',
      '.scccccs..',
      '..scccs...',
      '...scs....',
      '....s.....',
      '..p.......',
      '......p...',
      '..........',
      '...p......',
      '..........',
      '..........',
    ],
  },
];

const PRESET_MAP = Object.fromEntries(PRESETS.map((preset) => [preset.id, preset]));

const TONES = {
  accent: 'chip-accent',
  emerald: 'border-emerald-300/25 bg-emerald-400/10 text-emerald-200',
  zinc: '',
};

function Chip({ icon: Icon, text, tone = 'zinc' }) {
  return (
    <span className={`chip ${TONES[tone]}`}>
      <Icon size={11} />
      {text}
    </span>
  );
}

function ToolButton({ active, onClick, icon: Icon, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold transition-colors ${
        active
          ? 'bg-[color:var(--accent-a)] text-[color:var(--accent-ink)]'
          : 'bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100'
      }`}
    >
      <Icon size={13} />
      {label}
    </button>
  );
}

function GhostIcon({ onClick, disabled, icon: Icon, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="rounded-lg border border-[color:var(--border)] bg-white/5 p-1.5 text-zinc-400 transition-colors hover:bg-white/10 hover:text-zinc-100 disabled:opacity-30"
    >
      <Icon size={14} />
    </button>
  );
}

function bytesUrl(bytes, type = 'image/png') {
  return URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
}

function sameBytes(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

function base64Bytes(encoded) {
  const raw = atob(encoded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function base64Url(encoded) {
  return bytesUrl(base64Bytes(encoded));
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(t('cape.invalidImage')));
    image.src = src;
  });
}

// 64×64 skinlerde kol modeli (54,20) pikselinin saydamlığında saklanır:
// saydam → ince kol (Slim), opak → klasik (Steve). 64×32 eski biçimde seçim yoktur.
async function inspectSkinModel(bytes) {
  const url = bytesUrl(bytes);
  try {
    const image = await loadImage(url);
    if (image.naturalWidth !== 64 || image.naturalHeight !== 64) return 'classic';
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return context.getImageData(54, 20, 1, 1).data[3] === 0 ? 'slim' : 'classic';
  } catch {
    return 'classic';
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Seçilen modeli PNG'ye yazar; oyun da aynı modeli kullanır.
async function rewriteSkinModel(bytes, slim) {
  const url = bytesUrl(bytes);
  try {
    const image = await loadImage(url);
    if (image.naturalWidth !== 64 || image.naturalHeight !== 64) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    context.drawImage(image, 0, 0);
    const pixel = context.getImageData(54, 20, 1, 1);
    pixel.data[3] = slim ? 0 : 255;
    context.putImageData(pixel, 54, 20);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

let threePromise;
const loadThree = () => {
  threePromise ||= import('three');
  return threePromise;
};

function canvasIsBlank(canvas) {
  const context = canvas?.getContext('2d');
  if (!context) return true;
  const data = context.getImageData(0, 0, W, H).data;
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] !== 0) return false;
  }
  return true;
}

// 64×32 veya 2:1 oranlı (128×64, 256×128, 512×256) standart Minecraft pelerin atlası mı?
const isCapeAtlas = (image) =>
  Boolean(image && image.naturalWidth >= ATLAS_W && image.naturalWidth === image.naturalHeight * 2);

function drawCapeImage(canvas, image, scale = 1) {
  const context = canvas?.getContext('2d');
  if (!context) return;
  const width = W * scale;
  const height = H * scale;
  context.clearRect(0, 0, width, height);
  if (isCapeAtlas(image)) {
    const unit = image.naturalWidth / ATLAS_W;
    context.imageSmoothingEnabled = unit > 1;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, unit, unit, W * unit, H * unit, 0, 0, width, height);
    return;
  }
  if (image.naturalWidth === W && image.naturalHeight === H) {
    context.imageSmoothingEnabled = false;
    context.drawImage(image, 0, 0, W, H, 0, 0, width, height);
    return;
  }
  // Küçük tuvale indirgerken kenarları yumuşat: büyük görseller blok blok görünmesin.
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  const factor = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const scaledWidth = Math.max(1, Math.round(image.naturalWidth * factor * 2) / 2);
  const scaledHeight = Math.max(1, Math.round(image.naturalHeight * factor * 2) / 2);
  context.drawImage(image, (width - scaledWidth) / 2, (height - scaledHeight) / 2, scaledWidth, scaledHeight);
}

function capeAtlasBytes(canvas, hdImage = null) {
  const atlas = isCapeAtlas(hdImage) ? atlasFromImage(hdImage) : createCapeAtlas(canvas);
  return new Promise((resolve, reject) => {
    atlas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error(t('cape.exportFailed')));
        return;
      }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/png');
  });
}

// Yüklenen tam 64×32 / HD 2:1 pelerin atlasını kenarlarını ve arka yüzünü bozmadan 64×32'ye yazar.
function atlasFromImage(image) {
  const atlas = document.createElement('canvas');
  atlas.width = ATLAS_W;
  atlas.height = ATLAS_H;
  const context = atlas.getContext('2d');
  if (!context) throw new Error(t('cape.exportFailed'));
  context.imageSmoothingEnabled = image.naturalWidth !== ATLAS_W;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, ATLAS_W, ATLAS_H);
  return atlas;
}

function createCapeAtlas(canvas) {
  const atlas = document.createElement('canvas');
  atlas.width = ATLAS_W;
  atlas.height = ATLAS_H;
  const context = atlas.getContext('2d');
  if (!context) throw new Error(t('cape.exportFailed'));
  context.imageSmoothingEnabled = false;
  // Ön yüz (1..10, 1..16) ve arka yüz (12..21, 1..16)
  context.drawImage(canvas, 1, 1);
  context.drawImage(canvas, 12, 1);
  // Yan, üst ve alt kenar şeritlerini pelerin kenar renkleriyle doldur (siyah çerçeve olmasın)
  context.drawImage(canvas, 0, 0, 1, H, 0, 1, 1, H);
  context.drawImage(canvas, W - 1, 0, 1, H, 11, 1, 1, H);
  context.drawImage(canvas, 0, 0, W, 1, 1, 0, W, 1);
  context.drawImage(canvas, 0, H - 1, W, 1, 11, 0, W, 1);
  return atlas;
}

// 3B önizleme dokusu: standart pelerin atlası yüklendiyse birebir onu gösterir.
function previewCapeTexture(sourceCanvas, hdImage) {
  if (isCapeAtlas(hdImage)) return atlasFromImage(hdImage);
  return createCapeAtlas(sourceCanvas);
}

function drawCapePreset(canvas, presetId) {
  const preset = PRESET_MAP[presetId] || PRESETS[0];
  const context = canvas?.getContext('2d');
  if (!context) return;
  const scale = Math.max(1, Math.round(canvas.width / W));
  const pixelWidth = W * scale;
  const pixelHeight = H * scale;
  context.clearRect(0, 0, pixelWidth, pixelHeight);
  context.imageSmoothingEnabled = false;

  const backdrop = context.createLinearGradient(0, 0, pixelWidth * 0.6, pixelHeight);
  backdrop.addColorStop(0, preset.bg[0]);
  backdrop.addColorStop(0.55, preset.bg[1]);
  backdrop.addColorStop(1, preset.bg[2]);
  context.fillStyle = backdrop;
  context.fillRect(0, 0, pixelWidth, pixelHeight);

  for (let y = 0; y < H; y += 1) {
    const row = String(preset.rows[y] || '').padEnd(W, '.');
    for (let x = 0; x < W; x += 1) {
      const color = preset.colors[row[x]];
      if (!color) continue;
      context.fillStyle = color;
      context.fillRect(x * scale, y * scale, scale, scale);
    }
  }

  const sheen = context.createLinearGradient(0, 0, pixelWidth, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,.13)');
  sheen.addColorStop(0.28, 'rgba(255,255,255,.03)');
  sheen.addColorStop(0.62, 'rgba(0,0,0,.02)');
  sheen.addColorStop(1, 'rgba(0,0,0,.17)');
  context.fillStyle = sheen;
  context.fillRect(0, 0, pixelWidth, pixelHeight);

  const lightHeight = 4 * scale;
  const topLight = context.createLinearGradient(0, 0, 0, lightHeight);
  topLight.addColorStop(0, 'rgba(255,255,255,.18)');
  topLight.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = topLight;
  context.fillRect(0, 0, pixelWidth, lightHeight);

  const hem = context.createLinearGradient(0, pixelHeight - lightHeight, 0, pixelHeight);
  hem.addColorStop(0, 'rgba(0,0,0,0)');
  hem.addColorStop(1, 'rgba(0,0,0,.42)');
  context.fillStyle = hem;
  context.fillRect(0, pixelHeight - lightHeight, pixelWidth, lightHeight);

  context.fillStyle = 'rgba(0,0,0,.14)';
  context.fillRect(0, 0, scale, pixelHeight);
  context.fillRect(pixelWidth - scale, 0, scale, pixelHeight);
}

function hexToRgb(hex) {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16) || 0);
}

function rasterLine(x0, y0, x1, y1, plot) {
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0);
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    plot(x, y);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function CapeModelPreview({
  username,
  skinPreview,
  skinModel = 'classic',
  profileSkin,
  capeCanvasRef,
  capeRevision,
  capeHdImage,
  width = 300,
  height = 330,
  zoom = 0.82,
}) {
  const canvasRef = useRef(null);
  const [viewer, setViewer] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    let activeViewer;
    let temporarySkinUrl = '';

    const createViewer = async () => {
      try {
        const { IdleAnimation, SkinViewer } = await import('skinview3d');
        if (disposed || !canvasRef.current) return;
        activeViewer = new SkinViewer({
          canvas: canvasRef.current,
          width,
          height,
          fov: 38,
          zoom,
          background: null,
          enableControls: true,
        });
        activeViewer.controls.enableZoom = false;
        activeViewer.controls.enablePan = false;
        activeViewer.controls.minPolarAngle = 1.1;
        activeViewer.controls.maxPolarAngle = 2.05;
        activeViewer.controls.rotateSpeed = 0.8;
        activeViewer.autoRotate = true;
        activeViewer.autoRotateSpeed = 0.55;
        // Ekran 1x ise bile 2x çiz: model ve pelerin kenarları bulanıklaşmasın.
        activeViewer.pixelRatio = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
        activeViewer.animation = new IdleAnimation();

        const profileBytes = profileSkin?.length ? new Uint8Array(profileSkin) : null;
        const skinSource = skinPreview || (profileBytes
          ? (temporarySkinUrl = bytesUrl(profileBytes))
          : `https://minotar.net/skin/${encodeURIComponent(username)}`);
        await activeViewer.loadSkin(
          { src: skinSource, crossOrigin: 'anonymous' },
          { model: skinModel === 'slim' ? 'slim' : 'default' }
        );
        if (!disposed) {
          setFailed(false);
          setViewer(activeViewer);
        }
      } catch {
        if (!disposed) setFailed(true);
      } finally {
        if (temporarySkinUrl) URL.revokeObjectURL(temporarySkinUrl);
      }
    };

    createViewer();
    return () => {
      disposed = true;
      activeViewer?.dispose();
      setViewer(null);
    };
  }, [profileSkin, skinPreview, skinModel, username, width, height, zoom]);

  useEffect(() => {
    if (!viewer) return undefined;
    const capeCanvas = capeCanvasRef?.current;
    if (!capeCanvas) return undefined;
    let disposed = false;
    const loadPreview = async () => {
      try {
        await viewer.loadCape(previewCapeTexture(capeCanvas, capeHdImage));
        if (disposed || !viewer.capeTexture) return;
        const three = await loadThree();
        if (disposed || !viewer.capeTexture) return;
        styleCapeTexture(viewer.capeTexture, three);
        flattenCape(viewer, three);
      } catch {
        if (!disposed) setFailed(true);
      }
    };
    loadPreview();
    return () => { disposed = true; };
  }, [capeCanvasRef, capeHdImage, capeRevision, viewer]);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-label={t('viewer.aria', { name: username })}
        style={{ height, width }}
        className="max-w-full touch-none"
      />
      {failed && (
        <div className="pointer-events-none absolute inset-x-3 bottom-12 rounded-lg border border-[color:var(--border)] bg-[color:#232323]/95 px-3 py-2 text-center text-[10px] text-[color:var(--muted)]">
          {t('viewer.failed')}
        </div>
      )}
    </>
  );
}

function CapePresetPreview({ preset }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    drawCapePreset(canvasRef.current, preset);
  }, [preset]);
  return (
    <span className="relative mt-1 block h-[96px] w-[60px]">
      <span className="absolute -top-1 left-1/2 h-1 w-5 -translate-x-1/2 rounded-full bg-white/25" />
      <canvas
        ref={canvasRef}
        width={W * PREVIEW_SCALE}
        height={H * PREVIEW_SCALE}
        className="block h-full w-full [image-rendering:pixelated] drop-shadow-[0_6px_10px_rgba(0,0,0,.35)]"
        style={{ clipPath: CAPE_CLIP }}
      />
      <span
        className="pointer-events-none absolute inset-0"
        style={{
          clipPath: CAPE_CLIP,
          backgroundImage:
            'linear-gradient(90deg, rgba(0,0,0,.34) 0%, rgba(255,255,255,.07) 16%, transparent 44%, rgba(0,0,0,.12) 74%, rgba(0,0,0,.38) 100%)',
        }}
      />
    </span>
  );
}

function CapeImageThumb({ src }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    if (!src) return undefined;
    let disposed = false;
    loadImage(src)
      .then((image) => {
        if (!disposed) drawCapeImage(canvasRef.current, image, PREVIEW_SCALE);
      })
      .catch(() => {});
    return () => {
      disposed = true;
    };
  }, [src]);
  return (
    <canvas
      ref={canvasRef}
      width={W * PREVIEW_SCALE}
      height={H * PREVIEW_SCALE}
      className="block h-[96px] w-[60px] [image-rendering:pixelated]"
      style={{ clipPath: CAPE_CLIP }}
    />
  );
}

function SavedCapeThumb({ bytes }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    if (!bytes?.length) return undefined;
    let disposed = false;
    const url = bytesUrl(bytes);
    loadImage(url)
      .then((image) => {
        if (!disposed) drawCapeImage(canvasRef.current, image, PREVIEW_SCALE);
      })
      .catch(() => {})
      .finally(() => URL.revokeObjectURL(url));
    return () => {
      disposed = true;
    };
  }, [bytes]);
  return (
    <canvas
      ref={canvasRef}
      width={W * PREVIEW_SCALE}
      height={H * PREVIEW_SCALE}
      className="block h-[96px] w-[60px] [image-rendering:pixelated]"
      style={{ clipPath: CAPE_CLIP }}
    />
  );
}

export default function Cape({ account, onNavigate, preview = false, navArg = null }) {
  const canvasRef = useRef(null);
  const profileLookupIdRef = useRef(0);
  const repairRef = useRef(false);
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const lastPaintRef = useRef(null);
  const drawingRef = useRef(false);
  const [, bumpHistory] = useState(0);
  const [capeRevision, setCapeRevision] = useState(0);
  const [capeHdImage, setCapeHdImage] = useState(null);
  const [capeName, setCapeName] = useState('');
  const [savedCapes, setSavedCapes] = useState([]);
  const [catalogCapes, setCatalogCapes] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogCategory, setCatalogCategory] = useState('');
  const [catalogApplying, setCatalogApplying] = useState('');
  const [color, setColor] = useState(PALETTE[2]);
  const [tool, setTool] = useState('pen');
  const [selectedPreset, setSelectedPreset] = useState('');
  const [skinBytes, setSkinBytes] = useState(null);
  const [skinPreview, setSkinPreview] = useState('');
  const [skinModel, setSkinModel] = useState('classic');
  const [tab, setTab] = useState(['skin', 'cape', 'crosshair', 'background'].includes(navArg) ? navArg : 'skin');
  const [draggingSkin, setDraggingSkin] = useState(false);
  const skinInputRef = useRef(null);
  // Yeni yüklenen skin tabanının henüz diske yazılıp yazılmadığını izler.
  const skinBaseDirtyRef = useRef(false);
  const [share, setShare] = useState(() => Boolean(String(getSettings().friendServer || '').trim()));
  const [msg, setMsg] = useState('');
  const [users, setUsers] = useState([]);
  const [userCosmetics, setUserCosmetics] = useState(null);
  const [sharedImages, setSharedImages] = useState({ cape: '', skin: '' });
  const [shareCode, setShareCode] = useState('');
  const [shareInput, setShareInput] = useState('');
  const [shareCopied, setShareCopied] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [selectedUser, setSelectedUser] = useState('');
  const [busy, setBusy] = useState(false);
  const [playerName, setPlayerName] = useState(account?.name || '');
  const [avatarProfile, setAvatarProfile] = useState(null);
  const [profileCosmetics, setProfileCosmetics] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const serverUrl = String(getSettings().friendServer || '').trim();

  // Arka planlar ücretsizdir; özel fotoğraf cihazda saklanır.
  const wpIdentity = playtimeIdentity(account) || 'local';
  const wallpaper = useWallpaper(wpIdentity);
  const [wpBusy, setWpBusy] = useState(false);

  const applyWallpaper = (id) => {
    equipWallpaper(wpIdentity, id);
    const item = WALLPAPERS.find((entry) => entry.id === id);
    setMsg(id === 'custom' ? t('bg.saved') : item ? t('bg.applied', { name: t(item.nameKey) }) : t('bg.restored'));
  };

  const pickWallpaperPhoto = async () => {
    if (preview || !isTauri()) {
      setMsg(t('bg.previewOnly'));
      return;
    }
    try {
      setWpBusy(true);
      const path = await api.pickFile([{ name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]);
      if (!path) return;
      const bytes = await api.readWallpaperFile(path);
      if (!bytes?.length) throw new Error(t('bg.noFile'));
      await saveCustomWallpaper(Array.from(bytes));
      equipWallpaper(wpIdentity, 'custom');
      setMsg(t('bg.saved'));
    } catch (e) {
      setMsg(t('bg.failed', { err: String(e?.message ?? e) }));
    } finally {
      setWpBusy(false);
    }
  };

  const canUndo = undoRef.current.length > 0;
  const canRedo = redoRef.current.length > 0;

  const lookupPlayer = async (input = playerName) => {
    const name = input.trim();
    if (!name) return;
    const lookupId = profileLookupIdRef.current + 1;
    profileLookupIdRef.current = lookupId;
    setProfileLoading(true);
    setMsg('');
    try {
      const profile = await api.minecraftProfile(name);
      if (profileLookupIdRef.current !== lookupId) return;
      setAvatarProfile({ id: profile.id, name: profile.name });
      setProfileCosmetics({ skin: profile.skin, cape: profile.cape });
      setPlayerName(profile.name);
      if (serverUrl) setSelectedUser(profile.name);
    } catch (e) {
      if (profileLookupIdRef.current === lookupId) {
        setAvatarProfile(null);
        setProfileCosmetics(null);
        setMsg(String(e));
      }
    } finally {
      if (profileLookupIdRef.current === lookupId) setProfileLoading(false);
    }
  };

  const syncCapePreview = () => {
    if (!canvasRef.current) return;
    setCapeRevision((revision) => revision + 1);
  };

  const captureCape = () => {
    const context = canvasRef.current?.getContext('2d');
    return context ? context.getImageData(0, 0, W, H) : null;
  };

  const pushHistory = () => {
    const shot = captureCape();
    if (!shot) return;
    undoRef.current.push(shot);
    if (undoRef.current.length > 60) undoRef.current.shift();
    redoRef.current = [];
    bumpHistory((tick) => tick + 1);
  };

  const undo = () => {
    const context = canvasRef.current?.getContext('2d');
    const shot = undoRef.current.pop();
    if (!context || !shot) return;
    const current = captureCape();
    if (current) redoRef.current.push(current);
    context.putImageData(shot, 0, 0);
    setCapeHdImage(null);
    syncCapePreview();
    setSelectedPreset('');
    bumpHistory((tick) => tick + 1);
  };

  const redo = () => {
    const context = canvasRef.current?.getContext('2d');
    const shot = redoRef.current.pop();
    if (!context || !shot) return;
    const current = captureCape();
    if (current) undoRef.current.push(current);
    context.putImageData(shot, 0, 0);
    setCapeHdImage(null);
    syncCapePreview();
    setSelectedPreset('');
    bumpHistory((tick) => tick + 1);
  };

  const applyOfficialSkin = async () => {
    if (!profileCosmetics?.skin?.length) return;
    const bytes = new Uint8Array(profileCosmetics.skin);
    const url = bytesUrl(bytes);
    try {
      const image = await loadImage(url);
      if (image.naturalWidth !== SKIN_WIDTH || ![32, 64].includes(image.naturalHeight)) {
        throw new Error(t('cape.skinSize'));
      }
      setSkinBytes(bytes);
      skinBaseDirtyRef.current = true;
      setSkinPreview(url);
      setSkinModel(await inspectSkinModel(bytes));
      setMsg('');
    } catch (e) {
      URL.revokeObjectURL(url);
      setMsg(String(e));
    }
  };

  // Kullanıcı adından skin çekip stüdyoya yükler.
  const fetchSkinByName = async () => {
    const name = playerName.trim();
    if (!name) return;
    setMsg('');
    setBusy(true);
    try {
      const profile = await api.minecraftProfile(name);
      if (!profile.skin?.length) throw new Error(t('cape.noOfficialSkin'));
      const bytes = new Uint8Array(profile.skin);
      const url = bytesUrl(bytes);
      try {
        const image = await loadImage(url);
        if (image.naturalWidth !== SKIN_WIDTH || ![32, 64].includes(image.naturalHeight)) {
          throw new Error(t('cape.skinSize'));
        }
        setAvatarProfile({ id: profile.id, name: profile.name });
        setProfileCosmetics({ skin: profile.skin, cape: profile.cape });
        setPlayerName(profile.name);
        setSkinBytes(bytes);
        skinBaseDirtyRef.current = true;
        setSkinPreview(url);
        setSkinModel(await inspectSkinModel(bytes));
        setMsg(t('cape.skinFetched', { name: profile.name }));
      } catch (e) {
        URL.revokeObjectURL(url);
        throw e;
      }
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };

  // Steve / Slim değişimi hem önizlemeyi hem kaydedilecek PNG'yi günceller.
  // Boya katmanları taban dosyaya yazılmasın diye işlem taban skin üzerinde yapılır.
  const changeSkinModel = async (next) => {
    if (next === skinModel) return;
    setSkinModel(next);
    if (!skinBytes) return;
    try {
      const stored = skinBaseDirtyRef.current ? null : await api.getSkinBase();
      const source = stored?.length ? stored : skinBytes;
      const updated = await rewriteSkinModel(source, next === 'slim');
      if (updated) {
        if (isTauri()) await api.saveSkinBase(Array.from(updated)).catch(() => {});
        skinBaseDirtyRef.current = false;
        setSkinBytes(updated);
        setSkinPreview(bytesUrl(updated));
      }
    } catch (e) {
      setMsg(String(e));
    }
  };

  const applyOfficialCape = async () => {
    if (!profileCosmetics?.cape?.length) return;
    const url = bytesUrl(profileCosmetics.cape);
    try {
      const image = await loadImage(url);
      pushHistory();
      drawCapeImage(canvasRef.current, image);
      setCapeHdImage(null);
      syncCapePreview();
      setSelectedPreset('');
      setMsg('');
    } catch (e) {
      setMsg(String(e));
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  useEffect(() => {
    if (preview) {
      applyPreset('moon');
      return undefined;
    }
    let active = true;
    const loadLocal = async () => {
      try {
        const stored = await api.getSkinBase();
        const current = await api.getSkin();
        if (!active) return;
        const skin = stored?.length ? stored : current;
        if (!skin?.length) return;
        // Eski sürüm aktif skine kozmetikleri boyuyordu; o kopya hâlâ diskteyse
        // taban skini geri yaz, aksi halde oyunda şapka iki kez görünür.
        if (stored?.length && current?.length) {
          const painted = await composeSkin(stored, readWardrobe(wpIdentity));
          if (painted && sameBytes(painted, current)) {
            await api.saveSkin(Array.from(stored)).catch(() => {});
          }
        }
        setSkinBytes(skin);
        if (!active) return;
        setSkinPreview(bytesUrl(skin));
        inspectSkinModel(skin).then((model) => {
          if (active) setSkinModel(model);
        });
      } catch (e) {
        if (active) setMsg(String(e));
      }
    };
    loadLocal();
    return () => { active = false; };
  }, []);

  const refreshSavedCapes = async () => {
    if (preview || !isTauri()) return;
    try {
      const list = await api.listSavedCapes();
      setSavedCapes(Array.isArray(list) ? list : []);
    } catch {
      // ignore
    }
  };

  const loadCapeCatalog = async () => {
    if (preview || !isTauri()) return;
    setCatalogLoading(true);
    setCatalogError('');
    try {
      const list = await api.fetchCapeCatalog();
      setCatalogCapes(Array.isArray(list) ? list : []);
    } catch (e) {
      setCatalogError(String(e || t('cape.catalogError')));
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'cape') {
      refreshSavedCapes();
      if (catalogCapes.length === 0 && !catalogLoading) loadCapeCatalog();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, preview]);

  const catalogCategories = useMemo(() => {
    const seen = new Set();
    for (const item of catalogCapes) {
      if (item.category) seen.add(item.category);
    }
    return Array.from(seen);
  }, [catalogCapes]);

  const filteredCatalogCapes = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    return catalogCapes.filter((item) => {
      if (catalogCategory && item.category !== catalogCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q)
        || (item.creator && item.creator.toLowerCase().includes(q))
        || (item.category && item.category.toLowerCase().includes(q))
      );
    });
  }, [catalogCapes, catalogCategory, catalogQuery]);

  // Pelerin tuvali yalnızca Pelerin sekmesi açıkken DOM'dadır; sekmeye ilk
  // girişte kayıtlı pelerini (yoksa varsayılan tasarımı) burada çiziyoruz.
  useEffect(() => {
    if (tab !== 'cape') return undefined;
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return undefined;
    const painted = context.getImageData(0, 0, W, H).data.some((value, index) => index % 4 === 3 && value !== 0);
    if (painted) return undefined;
    let active = true;
    const fill = async () => {
      try {
        const cape = preview ? null : await api.getCape();
        if (!active) return;
        if (!cape?.length) {
          setCapeHdImage(null);
          syncCapePreview();
          return;
        }
        const url = bytesUrl(cape);
        try {
          const image = await loadImage(url);
          if (!active) return;
          drawCapeImage(canvas, image);
          setCapeHdImage(null);
          syncCapePreview();
        } finally {
          URL.revokeObjectURL(url);
        }
      } catch (e) {
        if (active) setMsg(String(e));
      }
    };
    fill();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    if (preview) {
      setAvatarProfile({ id: '069a79f444e94726a5befca90e38aaf5', name: account?.name || 'Steve' });
      return;
    }
    if (account?.name) lookupPlayer(account.name);
  }, [account?.name, preview]);

  useEffect(() => {
    if (preview) return;
    if (!serverUrl) {
      setUsers([]);
      setUserCosmetics(null);
      setSelectedUser('');
      return;
    }
    api.cosmeticUsers(serverUrl)
      .then((result) => setUsers(result.users || []))
      .catch((e) => setMsg(String(e)));
  }, [serverUrl]);

  useEffect(() => {
    if (!selectedUser || !serverUrl) {
      setUserCosmetics(null);
      return;
    }
    api.getCosmetics(serverUrl, selectedUser)
      .then(setUserCosmetics)
      .catch((e) => setMsg(String(e)));
  }, [selectedUser, serverUrl]);

  useEffect(() => {
    const images = {
      cape: userCosmetics?.cape ? base64Url(userCosmetics.cape) : '',
      skin: userCosmetics?.skin ? base64Url(userCosmetics.skin) : '',
    };
    setSharedImages(images);
    return () => {
      if (images.cape) URL.revokeObjectURL(images.cape);
      if (images.skin) URL.revokeObjectURL(images.skin);
    };
  }, [userCosmetics]);

  useEffect(() => () => {
    if (skinPreview) URL.revokeObjectURL(skinPreview);
  }, [skinPreview]);

  // Pencereye bırakılan PNG skin dosyası doğrudan uygulanır.
  useEffect(() => {
    if (preview || tab !== 'skin' || !window.__TAURI_INTERNALS__) return undefined;
    let unlisten;
    getCurrentWindow()
      .onDragDropEvent((event) => {
        const { type } = event.payload;
        if (type === 'enter' || type === 'over') setDraggingSkin(true);
        else if (type === 'leave') setDraggingSkin(false);
        else if (type === 'drop') {
          setDraggingSkin(false);
          const path = (event.payload.paths ?? []).find((item) => item.toLowerCase().endsWith('.png'));
          if (!path) {
            setMsg(t('cape.pngOnly'));
            return;
          }
          api.readPngFile(path)
            .then((bytes) => applyImageFile(new File([new Uint8Array(bytes)], 'skin.png', { type: 'image/png' }), 'skin'))
            .catch((e) => setMsg(String(e)));
        }
      })
      .then((fn) => (unlisten = fn));
    return () => unlisten?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, preview]);

  const paintAt = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * W);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * H);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    if (tool === 'fill') {
      const image = context.getImageData(0, 0, W, H);
      const data = image.data;
      const start = (y * W + x) * 4;
      const target = [data[start], data[start + 1], data[start + 2], data[start + 3]];
      const [r, g, b] = hexToRgb(color);
      if (target[0] !== r || target[1] !== g || target[2] !== b || target[3] !== 255) {
        const seen = new Uint8Array(W * H);
        const queue = [[x, y]];
        while (queue.length) {
          const [cx, cy] = queue.pop();
          if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
          const cell = cy * W + cx;
          if (seen[cell]) continue;
          seen[cell] = 1;
          const offset = cell * 4;
          if (data[offset] !== target[0] || data[offset + 1] !== target[1]
            || data[offset + 2] !== target[2] || data[offset + 3] !== target[3]) continue;
          data[offset] = r;
          data[offset + 1] = g;
          data[offset + 2] = b;
          data[offset + 3] = 255;
          queue.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
        }
        context.putImageData(image, 0, 0);
      }
      return;
    }

    const stamp = (px, py) => {
      if (tool === 'erase') context.clearRect(px, py, 1, 1);
      else {
        context.fillStyle = color;
        context.fillRect(px, py, 1, 1);
      }
    };
    const previous = lastPaintRef.current;
    if (previous && (previous.x !== x || previous.y !== y)) rasterLine(previous.x, previous.y, x, y, stamp);
    else stamp(x, y);
    lastPaintRef.current = { x, y };
  };

  const startStroke = (event) => {
    pushHistory();
    event.currentTarget.setPointerCapture(event.pointerId);
    lastPaintRef.current = null;
    setCapeHdImage(null);
    if (tool === 'fill') {
      paintAt(event);
    } else {
      drawingRef.current = true;
      paintAt(event);
    }
    syncCapePreview();
    setSelectedPreset('');
  };

  const moveStroke = (event) => {
    if (!drawingRef.current) return;
    paintAt(event);
    syncCapePreview();
  };

  const endStroke = () => {
    drawingRef.current = false;
    lastPaintRef.current = null;
  };

  const applyImageFile = async (file, targetKind) => {
    setMsg('');
    setBusy(true);
    try {
      if (!file || file.type !== 'image/png') throw new Error(t('cape.pngOnly'));
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length > 512 * 1024) throw new Error(t('cape.tooLarge'));
      const url = bytesUrl(bytes);
      try {
        const image = await loadImage(url);
        if (targetKind === 'cape') {
          if (image.naturalWidth > 4096 || image.naturalHeight > 4096) throw new Error(t('cape.imageDimensions'));
          pushHistory();
          drawCapeImage(canvasRef.current, image);
          setCapeHdImage(image);
          const cleanName = String(file.name || '').replace(/\.png$/i, '').trim();
          setCapeName(cleanName);
          syncCapePreview();
          setSelectedPreset('');
        } else {
          if (image.naturalWidth !== SKIN_WIDTH || ![32, 64].includes(image.naturalHeight)) throw new Error(t('cape.skinSize'));
          setSkinBytes(bytes);
          skinBaseDirtyRef.current = true;
          setSkinPreview(url);
          setSkinModel(await inspectSkinModel(bytes));
        }
      } catch (e) {
        URL.revokeObjectURL(url);
        throw e;
      }
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };

  const importImage = async (event, targetKind) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) await applyImageFile(file, targetKind);
  };

  const clear = (targetKind) => {
    if (targetKind === 'cape') {
      pushHistory();
      canvasRef.current?.getContext('2d').clearRect(0, 0, W, H);
      setCapeHdImage(null);
      syncCapePreview();
      setSelectedPreset('');
    } else {
      setSkinBytes(null);
      setSkinPreview('');
    }
    setMsg('');
  };

  const syncCapeToServer = async (bytes) => {
    if (!serverUrl || preview || !isTauri()) return false;
    try {
      await api.publishCosmetic(serverUrl, 'cape', bytes ? Array.from(bytes) : null);
      const result = await api.cosmeticUsers(serverUrl).catch(() => null);
      if (result?.users) setUsers(result.users);
      return true;
    } catch {
      return false;
    }
  };

  const removeCape = async () => {
    setMsg('');
    setBusy(true);
    try {
      await api.clearCape();
      clear('cape');
      await refreshSavedCapes();
      await syncCapeToServer(null);
      setMsg(t('cape.removed'));
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };

  const equipSavedCape = async (cape) => {
    setMsg('');
    setBusy(true);
    try {
      const bytes = await api.equipSavedCape(cape.id);
      const url = bytesUrl(bytes);
      try {
        const image = await loadImage(url);
        pushHistory();
        drawCapeImage(canvasRef.current, image);
        setCapeHdImage(image);
        setCapeName(cape.name || '');
        syncCapePreview();
        setSelectedPreset('');
      } catch (err) {
        URL.revokeObjectURL(url);
        throw err;
      }
      await refreshSavedCapes();
      const synced = await syncCapeToServer(bytes);
      setMsg(synced ? t('cape.myCapesSwitchedShared') : t('cape.myCapesSwitched'));
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };

  const deleteSavedCape = async (event, id) => {
    event.stopPropagation();
    setMsg('');
    try {
      await api.deleteSavedCape(id);
      await refreshSavedCapes();
    } catch (e) {
      setMsg(String(e));
    }
  };

  const applyCatalogCape = async (pack) => {
    setMsg('');
    setCatalogApplying(pack.uuid);
    setBusy(true);
    try {
      const rawBytes = await api.fetchCapeTexture(pack.texture);
      const url = bytesUrl(rawBytes);
      let image;
      try {
        image = await loadImage(url);
      } catch (err) {
        URL.revokeObjectURL(url);
        throw err;
      }
      pushHistory();
      drawCapeImage(canvasRef.current, image);
      setCapeHdImage(image);
      setCapeName(pack.name || '');
      syncCapePreview();
      setSelectedPreset('');
      const atlasBytes = await capeAtlasBytes(canvasRef.current, image);
      await api.saveCape(Array.from(atlasBytes), pack.name || null);
      await refreshSavedCapes();
      const synced = await syncCapeToServer(atlasBytes);
      setMsg(synced ? t('cape.catalogAppliedShared', { name: pack.name }) : t('cape.catalogApplied', { name: pack.name }));
    } catch (e) {
      setMsg(String(e));
    } finally {
      setCatalogApplying('');
      setBusy(false);
    }
  };

  const save = async (targetKind) => {
    setMsg('');
    setBusy(true);
    let localSaved = false;
    try {
      let bytes;
      if (targetKind === 'cape') {
        if (!isCapeAtlas(capeHdImage) && canvasIsBlank(canvasRef.current)) {
          setMsg(t('cape.blankSave'));
          return;
        }
        bytes = await capeAtlasBytes(canvasRef.current, capeHdImage);
        await api.saveCape(Array.from(bytes), capeName || null);
        await refreshSavedCapes();
      } else {
        if (!skinBytes) throw new Error(t('cape.noSkin'));
        let base = skinBytes instanceof Uint8Array ? skinBytes : new Uint8Array(skinBytes);
        if (skinBaseDirtyRef.current) {
          await api.saveSkinBase(Array.from(base));
          skinBaseDirtyRef.current = false;
        } else {
          // Aktif skin kozmetiklerle boyanmış olabilir; taban dosyayı kullan.
          const stored = await api.getSkinBase();
          if (stored?.length) base = stored;
          else await api.saveSkinBase(Array.from(base));
        }
        // Kaydedilen skin daima taban: kozmetikler oyunda 3D model olarak
        // çizilir, skine boyanmış kopya şapka/çantayı ikileştirir.
        bytes = base;
        await api.saveSkin(Array.from(bytes));
        setSkinBytes(base);
        setSkinPreview(bytesUrl(base));
      }
      localSaved = true;
      if (share) {
        if (!serverUrl) throw new Error(t('cape.serverRequired'));
        await api.publishCosmetic(serverUrl, targetKind, Array.from(bytes));
        setMsg(t('cape.shared'));
        const result = await api.cosmeticUsers(serverUrl);
        setUsers(result.users || []);
      } else {
        const label = targetKind === 'cape' ? t('cape.savedCape') : t('cape.skinSavedApplied');
        setMsg(`${label} ${t('cape.savedLocal')}`);
      }
    } catch (e) {
      setMsg(localSaved ? `${t('cape.savedLocal')} ${t('cape.shareFailed')}: ${String(e)}` : String(e));
    } finally {
      setBusy(false);
    }
  };

  // Paylaşım kodu: aktif sekmedeki tasarımı sunucuya yükler, kısa kod döndürür.
  const createShareCode = async () => {
    setMsg('');
    setShareCode('');
    setShareBusy(true);
    try {
      if (!serverUrl) throw new Error(t('share.serverRequired'));
      if (account?.kind !== 'microsoft') throw new Error(t('share.microsoftRequired'));
      const targetKind = tab === 'cape' ? 'cape' : 'skin';
      let bytes;
      if (targetKind === 'cape') {
        bytes = await capeAtlasBytes(canvasRef.current);
      } else {
        if (!skinBytes) throw new Error(t('cape.noSkin'));
        bytes = skinBytes instanceof Uint8Array ? skinBytes : new Uint8Array(skinBytes);
      }
      const result = await api.shareCreate(serverUrl, targetKind, Array.from(bytes), null);
      setShareCode(result.code);
      setMsg(t('share.created'));
    } catch (e) {
      setMsg(String(e));
    } finally {
      setShareBusy(false);
    }
  };

  const copyShareCode = async () => {
    try {
      await navigator.clipboard.writeText(shareCode);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1600);
    } catch {
      setMsg(t('share.copyManual'));
    }
  };

  const loadShareCode = async () => {
    setMsg('');
    setShareBusy(true);
    try {
      if (!serverUrl) throw new Error(t('share.serverRequired'));
      const code = shareInput.trim().toUpperCase();
      if (!/^AT-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code)) throw new Error(t('share.badCode'));
      const shared = await api.shareGet(serverUrl, code);
      if (shared?.kind !== 'skin' && shared?.kind !== 'cape') throw new Error(t('share.wrongKind'));
      if (!shared.image) throw new Error(t('share.empty'));
      const bytes = base64Bytes(shared.image);
      const url = bytesUrl(bytes);
      if (shared.kind === 'cape') {
        try {
          const image = await loadImage(url);
          pushHistory();
          drawCapeImage(canvasRef.current, image);
          setCapeHdImage(image);
          syncCapePreview();
          setSelectedPreset('');
        } finally {
          URL.revokeObjectURL(url);
        }
      } else {
        try {
          const image = await loadImage(url);
          if (image.naturalWidth !== SKIN_WIDTH || ![32, 64].includes(image.naturalHeight)) {
            throw new Error(t('cape.skinSize'));
          }
          setSkinBytes(bytes);
          setSkinPreview(url);
          setSkinModel(await inspectSkinModel(bytes));
        } catch (e) {
          URL.revokeObjectURL(url);
          throw e;
        }
      }
      setTab(shared.kind);
      setShareInput('');
      setMsg(t('share.loaded', {
        owner: shared.owner || '?',
        kind: shared.kind === 'cape' ? t('cape.tab') : t('cape.skinTab'),
      }));
    } catch (e) {
      setMsg(String(e));
    } finally {
      setShareBusy(false);
    }
  };

  const profileName = avatarProfile?.name || account?.name || t('cape.localPlayer');
  const crosshairTab = tab === 'crosshair';
  const bgTab = tab === 'background';

  return (
    <div className="space-y-3 pb-4">
      <header className="panel overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--accent-a)]">
              {crosshairTab ? <Crosshair size={13} /> : bgTab ? <ImageIcon size={13} /> : <Shirt size={13} />}
              {crosshairTab ? t('cx.headerTag') : bgTab ? t('bg.headerTag') : t('cape.headerTag')}
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight">{crosshairTab ? t('cx.headerTitle') : bgTab ? t('bg.headerTitle') : t('cape.headerTitle')}</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[color:var(--muted)]">{crosshairTab ? t('cx.headerDesc') : bgTab ? t('bg.headerDesc') : t('cape.desc')}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {crosshairTab ? (
              <>
                <Chip icon={Crosshair} text={t('cx.chipPresets', { n: CROSSHAIR_PRESETS.length })} tone="accent" />
                <Chip icon={Sparkles} text={t('cx.chipModFree')} tone="zinc" />
                <Chip icon={Check} text={t('cx.chipVersion')} tone="emerald" />
              </>
            ) : bgTab ? (
              <>
                <Chip icon={ImageIcon} text={t('bg.chipOwned', { n: wallpaper.owned.length })} tone="accent" />
                <Chip icon={Upload} text={t('bg.chipFree')} tone="zinc" />
                <Chip icon={Check} text={t('bg.allFree')} tone="emerald" />
              </>
            ) : (
              <>
                <Chip icon={Shirt} text={t('cape.chipPresets', { n: PRESETS.length })} tone="accent" />
                <Chip icon={ImagePlus} text={skinPreview ? t('cape.chipSkinReady') : t('cape.chipSkinEmpty')} tone={skinPreview ? 'emerald' : 'zinc'} />
                <Chip icon={Share2} text={share ? t('cape.chipShareOn') : t('cape.chipShareOff')} tone={share ? 'accent' : 'zinc'} />
              </>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="tabs">
          {[
            ['skin', t('cape.skinTab'), UserRound],
            ['cape', t('cape.tab'), Shirt],
            ['crosshair', t('cx.tab'), Crosshair],
            ['background', t('bg.tab'), ImageIcon],
          ].map(([id, label, Icon]) => (
            <button key={id} type="button" onClick={() => setTab(id)} data-active={tab === id} className="tab">
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        <p className="hidden pb-2 text-[10px] text-[color:var(--muted-2)] sm:block">
          {tab === 'skin' ? t('skin.tabHint') : tab === 'crosshair' ? t('cx.tabHint') : tab === 'background' ? t('bg.tabHint') : t('cape.tabHint')}
        </p>
      </div>

      {bgTab ? (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
          <section className="panel overflow-hidden">
            <div className="panel-hd">
              <div className="min-w-0">
                <p className="eyebrow">{t('bg.current')}</p>
                <h3 className="mt-0.5 text-sm font-bold">
                  {wallpaper.active === 'custom'
                    ? t('bg.customTitle')
                    : wallpaper.active === 'default'
                      ? t('bg.defaultName')
                      : t(WALLPAPERS.find((item) => item.id === wallpaper.active)?.nameKey ?? 'bg.defaultName')}
                </h3>
              </div>
              <span className="chip chip-accent shrink-0 gap-1.5 border-solid px-2.5 py-1 text-[10px] font-bold">
                <Check size={12} /> {t('bg.allFree')}
              </span>
            </div>
            <div className="relative aspect-[16/9] overflow-hidden border-b border-[color:var(--border)] bg-[linear-gradient(165deg,#2c2a28,#171615)]">
              <img src={wallpaper.url || wallpaper.fallback} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
              <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(14,14,13,.08)_0%,rgba(14,14,13,.12)_55%,rgba(14,14,13,.52)_100%)]" />
            </div>
            <div className="flex flex-wrap items-center gap-2 p-4">
              <button onClick={pickWallpaperPhoto} disabled={wpBusy} className="btn btn-primary px-4 py-2 text-[11px]">
                {wpBusy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                {wpBusy ? t('bg.uploading') : wallpaper.customUrl ? t('bg.change') : t('bg.upload')}
              </button>
              {wallpaper.active !== 'default' && (
                <button onClick={() => applyWallpaper('default')} className="btn btn-ghost px-4 py-2 text-[11px]">
                  <RotateCcw size={13} /> {t('bg.restore')}
                </button>
              )}
            </div>
            <p className="px-4 pb-4 text-[11px] leading-relaxed text-[color:var(--muted-2)]">{t('bg.customDesc')}</p>
          </section>

          <section className="panel space-y-3 p-4">
            <div>
              <p className="eyebrow">{t('bg.items')}</p>
              <p className="mt-1 text-[10px] text-[color:var(--muted-2)]">{t('bg.itemsDesc')}</p>
            </div>
            <div className="space-y-2.5">
              {WALLPAPERS.map((item) => {
                const active = wallpaper.active === item.id;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center gap-3 rounded-xl border p-2 ${active ? 'border-[color:var(--accent-a)] bg-[color:var(--accent-a)]/[.08]' : 'border-[color:var(--border)] bg-white/[.02]'}`}
                  >
                    <img src={item.src} alt="" className="h-14 w-24 shrink-0 rounded-lg object-cover" draggable={false} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">{t(item.nameKey)}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] text-[color:var(--muted-2)]">
                        <Check size={11} className="text-emerald-400" /> {t('bg.free')}
                      </p>
                    </div>
                    {active ? (
                      <span className="chip chip-accent shrink-0 px-2 py-1 text-[10px]">{t('bg.inUse')}</span>
                    ) : (
                      <button onClick={() => applyWallpaper(item.id)} className="btn btn-ghost shrink-0 px-3 py-1.5 text-[10px]">
                        {t('bg.use')}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="rounded-xl border border-[color:var(--border)] bg-white/[.02] p-3">
              <p className="text-xs font-bold">{t('bg.customTitle')}</p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-[color:var(--muted-2)]">{t('bg.customDesc')}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button onClick={pickWallpaperPhoto} disabled={wpBusy} className="btn btn-ghost px-3 py-1.5 text-[10px]">
                  {wpBusy ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />} {t('bg.upload')}
                </button>
                {wallpaper.active === 'custom' ? (
                  <button onClick={() => applyWallpaper('default')} className="btn btn-ghost px-3 py-1.5 text-[10px]">
                    <RotateCcw size={12} /> {t('bg.restore')}
                  </button>
                ) : wallpaper.customUrl ? (
                  <button onClick={() => applyWallpaper('custom')} className="btn btn-primary px-3 py-1.5 text-[10px]">
                    <ImageIcon size={12} /> {t('bg.use')}
                  </button>
                ) : null}
              </div>
            </div>
          </section>
        </div>
      ) : tab === 'skin' ? (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(300px,0.92fr)_minmax(0,1.08fr)]">
          <section className="panel overflow-hidden">
            <div className="panel-hd">
              <div className="min-w-0">
                <p className="eyebrow truncate">{t('skin.current')} · {profileName}</p>
                <h3 className="mt-0.5 text-sm font-bold">{t('skin.currentTitle')}</h3>
              </div>
              <div className="seg shrink-0">
                {[
                  ['classic', t('skin.classic')],
                  ['slim', t('skin.slim')],
                ].map(([id, label]) => (
                  <button key={id} type="button" onClick={() => changeSkinModel(id)} data-active={skinModel === id} className="seg-item">
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative grid min-h-[392px] place-items-center overflow-hidden border-b border-[color:var(--border)] bg-[linear-gradient(165deg,#383838,#242424)]">
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage: 'linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px)',
                  backgroundSize: '32px 32px',
                  maskImage: 'radial-gradient(ellipse at 50% 44%, #000 22%, transparent 72%)',
                  WebkitMaskImage: 'radial-gradient(ellipse at 50% 44%, #000 22%, transparent 72%)',
                }}
              />
              <div className="pointer-events-none absolute bottom-8 h-32 w-72 rounded-[50%] bg-[color:var(--accent-glow)] blur-2xl" />
              <div className="pointer-events-none absolute bottom-8 h-40 w-80 rounded-[50%] border border-white/[0.07]" />
              <div className="pointer-events-none absolute bottom-8 h-24 w-48 rounded-[50%] border border-white/[0.05]" />
              <div className="pointer-events-none absolute bottom-[50px] h-px w-60 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
              <div className="relative z-[1] pb-2">
                <CapeModelPreview
                  username={avatarProfile?.id || avatarProfile?.name || account?.name || 'Steve'}
                  skinPreview={skinPreview}
                  skinModel={skinModel}
                  profileSkin={profileCosmetics?.skin}
                  capeCanvasRef={canvasRef}
                  capeRevision={capeRevision}
                  capeHdImage={capeHdImage}
                  width={330}
                  height={370}
                  zoom={0.8}
                />
              </div>
              <span className="pointer-events-none absolute bottom-3 rounded-full border border-[color:var(--border)] bg-[color:#232323]/90 px-3 py-1 text-[9px] text-[color:var(--muted)]">
                {t('skin.dragHint')}
              </span>
            </div>

            <div className="flex items-center gap-2 px-4 py-2.5 text-[10px] text-[color:var(--muted)]">
              <UserRound size={12} className="shrink-0 text-[color:var(--accent-a)]" />
              <span className="min-w-0 flex-1 truncate">
                {t('skin.modelHint', { model: skinModel === 'slim' ? t('skin.slim') : t('skin.classic') })}
              </span>
              {avatarProfile && (
                <button
                  onClick={() => api.openUrl(`https://namemc.com/profile/${encodeURIComponent(avatarProfile.id)}`).catch((e) => setMsg(String(e)))}
                  className="shrink-0 rounded-lg px-2 py-1 text-[color:var(--muted)] transition-colors hover:bg-white/5 hover:text-white"
                >
                  {t('cape.namemc')}
                </button>
              )}
            </div>
          </section>

          <div className="space-y-3">
            <section className="panel p-4">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <div>
                  <p className="eyebrow">01 / PNG</p>
                  <h3 className="mt-0.5 text-sm font-bold">{t('skin.dropTitle')}</h3>
                </div>
                <span className="text-[9px] font-semibold tracking-wider text-[color:var(--muted-2)]">PNG · 64×64</span>
              </div>
              <div
                role="button"
                tabIndex={0}
                onClick={() => skinInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') skinInputRef.current?.click();
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDraggingSkin(true);
                }}
                onDragLeave={() => setDraggingSkin(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDraggingSkin(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) applyImageFile(file, 'skin');
                }}
                className={`grid cursor-pointer place-items-center gap-1.5 rounded-xl border border-dashed px-6 py-8 text-center outline-none transition-colors ${
                  draggingSkin
                    ? 'border-[color:var(--accent-a)] bg-white/[.07]'
                    : 'border-[color:var(--border-strong)] bg-[#1e1e1e] hover:border-[color:var(--accent-a)] hover:bg-[#232323]'
                }`}
              >
                <span className="grid h-11 w-11 place-items-center rounded-xl border border-[color:var(--border)] bg-white/[.05] text-[color:var(--accent-b)]">
                  <ImagePlus size={20} />
                </span>
                <p className="mt-1 text-xs font-semibold">{t('skin.dropHint')}</p>
                <p className="text-[10px] text-[color:var(--muted-2)]">{t('skin.dropClick')}</p>
              </div>
              <input ref={skinInputRef} type="file" accept="image/png" onChange={(e) => importImage(e, 'skin')} className="hidden" />

              <div className="mt-3 flex items-center gap-3 border-t border-[color:var(--border)] pt-3">
                <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-[color:var(--border)]" style={CHECKER}>
                  {skinPreview
                    ? <img src={skinPreview} alt={t('cape.skinPreview')} className="h-12 w-12 object-contain [image-rendering:pixelated]" />
                    : <UserRound size={20} className="text-[color:var(--muted-2)]" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-zinc-200">{skinBytes ? t('skin.loaded') : t('skin.empty')}</p>
                  <p className="text-[9.5px] text-[color:var(--muted-2)]">64×64 / 64×32 · 512 KB</p>
                </div>
                {skinBytes && (
                  <button
                    onClick={() => clear('skin')}
                    aria-label={t('cape.removeSkin')}
                    title={t('cape.removeSkin')}
                    className="rounded-lg border border-[color:var(--border)] p-2 text-[color:var(--muted)] transition-colors hover:text-white"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </section>

            <section className="panel p-4">
              <p className="eyebrow">02 / {t('skin.fromName')}</p>
              <div className="mt-2 flex gap-2">
                <input
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') fetchSkinByName();
                  }}
                  placeholder={t('cape.playerName')}
                  className="field min-w-0 flex-1"
                />
                <button
                  onClick={fetchSkinByName}
                  disabled={busy || !playerName.trim()}
                  className="btn btn-ghost shrink-0"
                >
                  {busy ? t('skin.fetching') : t('skin.fetch')}
                </button>
              </div>
              <p className="mt-2 text-[10px] text-[color:var(--muted-2)]">{t('skin.fromNameHint')}</p>
            </section>

            <div className="space-y-2">
              <button
                onClick={() => save('skin')}
                disabled={busy || !skinBytes}
                className="btn btn-primary w-full py-3 text-xs uppercase tracking-[.08em]"
              >
                <Save size={15} /> {busy ? t('cape.saving') : t('skin.apply')}
              </button>
              <button
                onClick={() => clear('skin')}
                disabled={busy || !skinBytes}
                className="btn btn-ghost w-full py-2.5 text-[11px]"
              >
                <RotateCcw size={14} /> {t('skin.reset')}
              </button>
            </div>

            <p className="panel-flat px-4 py-3 text-[11px] leading-relaxed text-[color:var(--muted)]">
              {t('skin.info')}
            </p>
          </div>
        </div>
      ) : tab === 'crosshair' ? (
        <CrosshairStudio preview={preview} />
      ) : (
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(300px,0.88fr)_minmax(0,1.6fr)]">
        <section className="panel overflow-hidden lg:sticky lg:top-2">
          <div className="panel-hd">
            <div>
              <p className="eyebrow">{t('cape.character')}</p>
              <h3 className="mt-0.5 text-sm font-bold">{t('cape.preview')}</h3>
            </div>
            <span className={`rounded-full border px-2.5 py-1 text-[9px] font-semibold ${avatarProfile ? 'border-emerald-300/25 bg-emerald-400/10 text-emerald-200' : 'border-[color:var(--border)] text-[color:var(--muted-2)]'}`}>
              ● {profileLoading ? t('cape.profileLoading') : avatarProfile ? t('cape.ready') : t('cape.awaitingName')}
            </span>
          </div>

          <div className="relative flex min-h-[336px] items-center justify-center overflow-hidden border-b border-[color:var(--border)] bg-[linear-gradient(165deg,#383838,#242424)]">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage: 'linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px)',
                backgroundSize: '30px 30px',
                maskImage: 'radial-gradient(ellipse at 50% 46%, #000 24%, transparent 74%)',
                WebkitMaskImage: 'radial-gradient(ellipse at 50% 46%, #000 24%, transparent 74%)',
              }}
            />
            <div className="pointer-events-none absolute bottom-7 h-28 w-64 rounded-[50%] bg-[color:var(--accent-glow)] blur-2xl" />
            <div className="pointer-events-none absolute bottom-7 h-36 w-72 rounded-[50%] border border-white/[0.07]" />
            <div className="pointer-events-none absolute bottom-7 h-20 w-44 rounded-[50%] border border-white/[0.05]" />
            <div className="pointer-events-none absolute bottom-[44px] h-px w-56 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
            <div className="relative z-[1] pb-2">
              <CapeModelPreview
                username={avatarProfile?.id || avatarProfile?.name || account?.name || 'Steve'}
                skinPreview={skinPreview}
                profileSkin={profileCosmetics?.skin}
                capeCanvasRef={canvasRef}
                capeRevision={capeRevision}
                capeHdImage={capeHdImage}
                width={300}
                height={320}
                zoom={0.84}
              />
            </div>
            <div className="pointer-events-none absolute right-2.5 top-2.5 rounded-full border border-[color:var(--border)] bg-[color:#232323]/90 px-2.5 py-1 text-[9px] text-[color:var(--muted)]">
              {t('cape.dragHint')}
            </div>
          </div>

          <div className="flex items-center gap-3 px-4 py-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[color:var(--border-strong)] bg-[color:var(--surface-3)] text-sm font-bold">
              {(avatarProfile?.name || account?.name || 'A').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">{profileName}</p>
              <p className="truncate text-[10px] text-[color:var(--muted-2)]">{t('cape.previewHint')}</p>
            </div>
            {skinPreview && <span className="chip chip-accent ml-auto shrink-0">{t('cape.customSkin')}</span>}
            {avatarProfile && (
              <button
                onClick={async () => {
                  try {
                    await api.openUrl(`https://namemc.com/profile/${encodeURIComponent(avatarProfile.id)}`);
                  } catch (e) {
                    setMsg(String(e));
                  }
                }}
                aria-label={t('cape.namemc')}
                title={t('cape.namemc')}
                className="rounded-lg p-2 text-[color:var(--muted)] transition-colors hover:bg-white/5 hover:text-white"
              >
                <ExternalLink size={14} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--border)] px-4 py-3">
            <span className="eyebrow shrink-0">{t('cape.sharedLookup')}</span>
            <input
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') lookupPlayer(); }}
              placeholder={t('cape.playerName')}
              className="field min-w-[120px] flex-1"
            />
            <button
              onClick={() => lookupPlayer()}
              disabled={profileLoading || !playerName.trim()}
              className="btn btn-ghost shrink-0 px-3 py-2 text-[10px]"
            >
              {profileLoading ? t('cape.profileLoading') : t('cape.lookup')}
            </button>
          </div>

          {profileCosmetics && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--border)] px-4 py-3">
              <span className="mr-auto text-[10px] text-[color:var(--muted-2)]">{t('cape.officialProfile')}</span>
              <button
                onClick={applyOfficialSkin}
                className="btn btn-ghost px-2.5 py-1.5 text-[10px]"
              >
                {t('cape.useOfficialSkin')}
              </button>
              <button
                onClick={applyOfficialCape}
                disabled={!profileCosmetics.cape?.length}
                className="btn btn-ghost px-2.5 py-1.5 text-[10px]"
              >
                {profileCosmetics.cape?.length ? t('cape.useOfficialCape') : t('cape.noOfficialCape')}
              </button>
            </div>
          )}
        </section>

        <div className="space-y-3">
          <section className="panel p-4">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">01 / {t('cape.catalogEyebrow')}</p>
                <h3 className="mt-0.5 text-sm font-bold">{t('cape.catalogTitle')}</h3>
                <p className="mt-1 text-[10px] text-[color:var(--muted-2)]">{t('cape.catalogHint')}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {catalogCapes.length > 0 && (
                  <span className="chip">{filteredCatalogCapes.length} / {catalogCapes.length}</span>
                )}
                <button
                  type="button"
                  onClick={() => api.openUrl(CAPE_GALLERY_URL).catch(() => {})}
                  title={CAPE_GALLERY_URL}
                  aria-label={t('cape.downloadCapes')}
                  className="rounded-lg border border-[color:var(--border)] bg-white/5 p-1.5 text-[color:var(--muted)] transition-colors hover:bg-white/10 hover:text-white"
                >
                  <ExternalLink size={13} />
                </button>
              </div>
            </div>

            <div className="mb-2.5 flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted-2)]" />
                <input
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  placeholder={t('cape.catalogSearch')}
                  className="field w-full pl-8 pr-8 text-xs"
                />
                {catalogQuery && (
                  <button
                    type="button"
                    onClick={() => setCatalogQuery('')}
                    aria-label="Temizle"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--muted-2)] hover:text-white"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {catalogCategories.length > 0 && (
              <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setCatalogCategory('')}
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                    catalogCategory === ''
                      ? 'border-[color:var(--accent-a)] bg-[color:var(--accent-a)] text-[color:var(--accent-ink)]'
                      : 'border-[color:var(--border)] bg-white/[.03] text-[color:var(--muted)] hover:bg-white/[.07] hover:text-white'
                  }`}
                >
                  {t('cape.catalogAll')}
                </button>
                {catalogCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatalogCategory(cat === catalogCategory ? '' : cat)}
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                      catalogCategory === cat
                        ? 'border-[color:var(--accent-a)] bg-[color:var(--accent-a)] text-[color:var(--accent-ink)]'
                        : 'border-[color:var(--border)] bg-white/[.03] text-[color:var(--muted)] hover:bg-white/[.07] hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {catalogLoading ? (
              <div className="panel-flat flex items-center justify-center gap-2 px-4 py-8 text-xs text-[color:var(--muted)]">
                <Loader2 size={15} className="animate-spin text-[color:var(--accent-b)]" />
                {t('cape.catalogLoading')}
              </div>
            ) : catalogError ? (
              <div className="panel-flat flex flex-col items-center gap-2 px-4 py-6 text-center">
                <p className="text-[11px] text-[color:var(--muted)]">{catalogError}</p>
                <button type="button" onClick={loadCapeCatalog} className="btn btn-ghost px-3 py-1.5 text-[10px]">
                  <RotateCcw size={12} /> {t('cape.catalogRetry')}
                </button>
              </div>
            ) : filteredCatalogCapes.length === 0 ? (
              <p className="panel-flat px-3 py-6 text-center text-[11px] text-[color:var(--muted-2)]">
                {t('cape.catalogEmpty')}
              </p>
            ) : (
              <div className="grid max-h-[380px] grid-cols-3 gap-2 overflow-y-auto pr-1 md:grid-cols-4 lg:grid-cols-3">
                {filteredCatalogCapes.map((pack) => {
                  const isApplying = catalogApplying === pack.uuid;
                  return (
                    <button
                      key={pack.uuid}
                      type="button"
                      onClick={() => !busy && applyCatalogCape(pack)}
                      disabled={busy}
                      title={pack.creator ? `${pack.name} — ${pack.creator}` : pack.name}
                      className={`group relative flex flex-col items-center gap-1.5 overflow-hidden rounded-xl border p-2 text-center transition-colors ${
                        isApplying
                          ? 'border-[color:var(--accent-a)] bg-white/[.08]'
                          : 'border-[color:var(--border)] bg-white/[.02] hover:border-[color:var(--border-strong)] hover:bg-white/[.055]'
                      }`}
                    >
                      <div className="relative flex h-[86px] w-[58px] items-center justify-center">
                        <img
                          src={pack.icon}
                          alt={pack.name}
                          loading="lazy"
                          className="h-full w-full object-contain [image-rendering:pixelated]"
                        />
                        {isApplying && (
                          <span className="absolute inset-0 grid place-items-center rounded bg-black/55">
                            <Loader2 size={16} className="animate-spin text-[color:var(--accent-a)]" />
                          </span>
                        )}
                      </div>
                      <span className="w-full min-w-0">
                        <span className="block truncate text-[10px] font-semibold text-zinc-100">{pack.name}</span>
                        {pack.creator && (
                          <span className="block truncate text-[8.5px] text-[color:var(--muted-2)]">{pack.creator}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel p-4">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">02 / {t('cape.myCapesEyebrow')}</p>
                <h3 className="mt-0.5 text-sm font-bold">{t('cape.myCapes')}</h3>
                <p className="mt-1 text-[10px] text-[color:var(--muted-2)]">{t('cape.myCapesHint')}</p>
              </div>
              <span className="chip shrink-0">{savedCapes.length}</span>
            </div>
            {savedCapes.length === 0 ? (
              <p className="panel-flat px-3 py-4 text-center text-[11px] text-[color:var(--muted-2)]">
                {t('cape.myCapesEmpty')}
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2 md:grid-cols-5 lg:grid-cols-3">
                {savedCapes.map((cape) => (
                  <div
                    key={cape.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => !busy && equipSavedCape(cape)}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && !busy) {
                        e.preventDefault();
                        equipSavedCape(cape);
                      }
                    }}
                    className={`group relative flex cursor-pointer flex-col items-center gap-2 overflow-hidden rounded-xl border p-2.5 pb-2 text-center transition-colors ${
                      cape.active
                        ? 'border-[color:var(--accent-a)] bg-white/[.07]'
                        : 'border-[color:var(--border)] bg-white/[.02] hover:border-[color:var(--border-strong)] hover:bg-white/[.05]'
                    }`}
                  >
                    <SavedCapeThumb bytes={cape.bytes} />
                    <span className="w-full min-w-0">
                      <span className="block truncate text-[10px] font-semibold">{cape.name}</span>
                      {cape.active && (
                        <span className="block truncate text-[8.5px] font-semibold text-[color:var(--accent-b)]">
                          {t('cape.myCapesEquipped')}
                        </span>
                      )}
                    </span>
                    {cape.active && (
                      <span className="absolute left-1.5 top-1.5 grid h-4 w-4 place-items-center rounded-full bg-[color:var(--accent-a)] text-[color:var(--accent-ink)]">
                        <Check size={10} strokeWidth={3.5} />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => deleteSavedCape(e, cape.id)}
                      title={t('cape.myCapesDelete')}
                      aria-label={t('cape.myCapesDelete')}
                      className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-zinc-300 opacity-0 transition-opacity hover:bg-red-500/80 hover:text-white group-hover:opacity-100"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel p-4">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">03 / {t('cape.editor')}</p>
                <h3 className="mt-0.5 text-sm font-bold">{t('cape.customize')}</h3>
                <p className="mt-1 text-[10px] text-[color:var(--muted-2)]">{t('cape.verticalHint')}</p>
              </div>
              <Pencil size={15} className="mt-0.5 shrink-0 text-[color:var(--muted-2)]" />
            </div>

            <div className="panel-flat p-3">
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="flex shrink-0 flex-col items-center gap-2">
                  <div className="relative rounded-lg border border-[color:var(--border)] p-1.5" style={CHECKER}>
                    <canvas
                      ref={canvasRef}
                      width={W}
                      height={H}
                      onPointerDown={startStroke}
                      onPointerMove={moveStroke}
                      onPointerUp={endStroke}
                      onPointerCancel={endStroke}
                      onPointerLeave={endStroke}
                      style={{ width: 100, height: 160, imageRendering: 'pixelated', touchAction: 'none' }}
                      className="block cursor-crosshair rounded-[3px]"
                    />
                    <span
                      className="pointer-events-none absolute left-1.5 top-1.5 h-[160px] w-[100px] rounded-[3px]"
                      style={{
                        backgroundImage:
                          'linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px)',
                        backgroundSize: '10px 10px',
                      }}
                    />
                  </div>
                  <span className="text-[8.5px] font-semibold uppercase tracking-[0.18em] text-[color:var(--muted-2)]">{t('cape.canvasSize')}</span>
                </div>

                <div className="min-w-0 flex-1 space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {PALETTE.map((swatch) => (
                      <button
                        key={swatch}
                        onClick={() => { setColor(swatch); setTool('pen'); }}
                        aria-label={swatch}
                        className={`h-7 w-7 rounded-md border transition-transform hover:scale-105 ${
                          color === swatch && tool !== 'erase' ? 'border-white ring-2 ring-white/25' : 'border-[color:var(--border-strong)]'
                        }`}
                        style={{ background: swatch }}
                      />
                    ))}
                    <label
                      className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-md border border-dashed border-[color:var(--border-strong)]"
                      title={t('cape.customColor')}
                      style={{ background: color }}
                    >
                      <span className="pointer-events-none absolute inset-0 grid place-items-center text-[11px] font-bold text-white/80 drop-shadow-[0_1px_2px_rgba(0,0,0,.9)]">+</span>
                      <input
                        type="color"
                        value={color}
                        onChange={(e) => { setColor(e.target.value); setTool('pen'); }}
                        aria-label={t('cape.customColor')}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <ToolButton active={tool === 'pen'} onClick={() => setTool('pen')} icon={Pencil} label={t('cape.pen')} />
                    <ToolButton active={tool === 'erase'} onClick={() => setTool('erase')} icon={Eraser} label={t('cape.erase')} />
                    <ToolButton active={tool === 'fill'} onClick={() => setTool('fill')} icon={PaintBucket} label={t('cape.toolFill')} />
                    <span className="mx-1 h-5 w-px bg-white/10" />
                    <GhostIcon onClick={undo} disabled={!canUndo} icon={Undo2} label={t('cape.undo')} />
                    <GhostIcon onClick={redo} disabled={!canRedo} icon={Redo2} label={t('cape.redo')} />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <label className="btn btn-ghost cursor-pointer px-2.5 py-1.5 text-[10px]">
                      <Upload size={13} /> {t('cape.uploadCape')}
                      <input type="file" accept="image/png" onChange={(e) => importImage(e, 'cape')} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={() => api.openUrl(CAPE_GALLERY_URL).catch(() => {})}
                      title={CAPE_GALLERY_URL}
                      className="btn btn-ghost px-2.5 py-1.5 text-[10px] text-[color:var(--accent-b)]"
                    >
                      <ExternalLink size={13} /> {t('cape.downloadCapes')}
                    </button>
                    <button
                      onClick={() => clear('cape')}
                      className="btn btn-ghost px-2.5 py-1.5 text-[10px] text-[color:var(--muted)]"
                    >
                      <RotateCcw size={13} /> {t('cape.clear')}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--border)] pt-3">
                <label className="flex items-center gap-2 text-[10px] text-[color:var(--muted)]">
                  <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="accent-[color:var(--accent-a)]" />
                  {t('cape.share')}
                </label>
                <span className="text-[9px] text-[color:var(--muted-2)]">{account?.kind === 'microsoft' ? t('cape.shareHint') : t('cape.guestHint')}</span>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                onClick={() => save('cape')}
                disabled={busy}
                className="btn btn-primary flex-1 py-2.5 text-[11px] uppercase tracking-[.08em]"
              >
                <Save size={14} /> {busy ? t('cape.saving') : t('cape.saveCape')}
              </button>
              <button
                type="button"
                onClick={removeCape}
                disabled={busy}
                className="btn btn-ghost shrink-0 px-3.5 py-2.5 text-[11px] text-red-200 hover:border-red-400/40 hover:bg-red-500/15"
              >
                <X size={14} /> {t('cape.removeCape')}
              </button>
            </div>
          </section>

        </div>
      </div>
      )}

      {msg && (
        <p className="panel-flat flex items-start gap-2 px-3 py-2.5 text-xs text-zinc-200">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--accent-a)]" />
          {msg}
        </p>
      )}

      {!crosshairTab && !bgTab && (
        <section className="panel space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">{t('share.title')}</h3>
              <p className="mt-0.5 text-[10px] text-[color:var(--muted-2)]">{t('share.desc')}</p>
            </div>
            <span className="eyebrow">{t('share.input')}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={createShareCode}
              disabled={shareBusy}
              className="btn btn-primary px-4 py-2 text-[11px]"
            >
              <Share2 size={14} />
              {shareBusy
                ? t('share.creating')
                : t('share.createKind', { kind: tab === 'cape' ? t('cape.tab') : t('cape.skinTab') })}
            </button>
            {shareCode && (
              <div className="chip chip-accent gap-2 border-solid px-3 py-1.5">
                <code className="text-[13px] font-bold tracking-[.18em] text-[color:var(--accent-b)]">{shareCode}</code>
                <button
                  onClick={copyShareCode}
                  className="flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-white/20"
                >
                  <Copy size={12} /> {shareCopied ? t('share.copied') : t('share.copy')}
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--border)] pt-3">
            <input
              value={shareInput}
              onChange={(e) => setShareInput(e.target.value.toUpperCase())}
              placeholder={t('share.input')}
              maxLength={12}
              spellCheck={false}
              className="field w-40 font-bold tracking-[.16em] placeholder:tracking-normal"
            />
            <button
              onClick={loadShareCode}
              disabled={shareBusy || !shareInput.trim()}
              className="btn btn-ghost px-4 py-2 text-[11px]"
            >
              <KeyRound size={13} /> {t('share.load')}
            </button>
            <span className="text-[9px] text-[color:var(--muted-2)]">{t('share.hint')}</span>
          </div>
        </section>
      )}

      <section className="panel space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">{t('cape.gallery')}</h3>
            <p className="mt-0.5 text-[10px] text-[color:var(--muted-2)]">{serverUrl ? t('cape.galleryHint') : t('cape.setServer')}</p>
          </div>
          {!serverUrl && (
            <button
              onClick={() => onNavigate?.('settings')}
              className="btn btn-ghost px-3 py-2 text-[10px]"
            >
              {t('cape.openServerSettings')}
            </button>
          )}
        </div>
        {users.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {users.map((name) => (
              <button
                key={name}
                onClick={() => { setSelectedUser(name); setPlayerName(name); lookupPlayer(name); }}
                className={`rounded-lg border px-3 py-1.5 text-[10px] transition-colors ${
                  selectedUser === name
                    ? 'border-[color:var(--accent-a)] bg-white/[.06] text-white'
                    : 'border-[color:var(--border)] bg-white/[.02] text-[color:var(--muted)] hover:bg-white/[.05]'
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        ) : <p className="text-[10px] text-[color:var(--muted-2)]">{serverUrl ? t('cape.noUsers') : ''}</p>}
        {userCosmetics && (
          <div className="panel-flat flex flex-wrap items-end gap-4 p-3">
            <div className="min-w-0">
              <p className="eyebrow">{t('cape.localPlayer')}</p>
              <strong className="text-xs">{userCosmetics.name}</strong>
            </div>
            {sharedImages.cape && (
              <div className="flex flex-col items-center gap-1.5">
                <div className="rounded-lg border border-[color:var(--border)] p-1" style={CHECKER}>
                  <CapeImageThumb src={sharedImages.cape} />
                </div>
                <span className="text-[8.5px] uppercase tracking-widest text-[color:var(--muted-2)]">{t('cape.tab')}</span>
              </div>
            )}
            {sharedImages.skin && (
              <div className="flex flex-col items-center gap-1.5">
                <div className="rounded-lg border border-[color:var(--border)] p-1" style={CHECKER}>
                  <img src={sharedImages.skin} alt={t('cape.skinTab')} className="block h-[72px] w-[72px] object-contain [image-rendering:pixelated]" />
                </div>
                <span className="text-[8.5px] uppercase tracking-widest text-[color:var(--muted-2)]">{t('cape.skinTab')}</span>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
