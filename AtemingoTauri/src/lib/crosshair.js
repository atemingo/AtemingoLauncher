// Nişangah: oyunun 15×15 nişangah dokusunu piksel piksel üretir.
// Tasarım PNG'ye çevrilip kaynak paketine sarılır, böylece mod gerekmez.
export const CROSSHAIR_SIZE = 15;

const STORAGE_KEY = 'atemingo.crosshair';

export const CROSSHAIR_STYLES = ['cross', 'dot', 'ring', 't', 'x'];

export const CROSSHAIR_COLORS = [
  '#ffffff', '#e8fbff', '#5eead4', '#9fbeda',
  '#e0c58c', '#fcd34d', '#fb923c', '#0b0b13',
];

export const DEFAULT_CROSSHAIR = {
  style: 'cross',
  color: '#ffffff',
  outline: false,
  outlineColor: '#0b0b13',
  thickness: 1,
  gap: 1,
  length: 3,
  opacity: 100,
  dot: false,
};

export const CROSSHAIR_PRESETS = [
  { id: 'classic', style: 'cross', color: '#ffffff', outline: false, outlineColor: '#0b0b13', thickness: 1, gap: 1, length: 3, opacity: 100, dot: false },
  { id: 'thin', style: 'cross', color: '#e8fbff', outline: false, outlineColor: '#0b0b13', thickness: 1, gap: 2, length: 2, opacity: 85, dot: false },
  { id: 'bold', style: 'cross', color: '#ffffff', outline: true, outlineColor: '#0b0b13', thickness: 2, gap: 1, length: 3, opacity: 100, dot: false },
  { id: 'dot', style: 'dot', color: '#ffffff', outline: true, outlineColor: '#0b0b13', thickness: 2, gap: 1, length: 3, opacity: 100, dot: false },
  { id: 'ring', style: 'ring', color: '#e8fbff', outline: false, outlineColor: '#0b0b13', thickness: 1, gap: 1, length: 4, opacity: 95, dot: true },
  { id: 'tee', style: 't', color: '#ffffff', outline: true, outlineColor: '#0b0b13', thickness: 1, gap: 1, length: 4, opacity: 100, dot: false },
  { id: 'x', style: 'x', color: '#ffffff', outline: true, outlineColor: '#0b0b13', thickness: 1, gap: 1, length: 3, opacity: 100, dot: false },
  { id: 'neon', style: 'cross', color: '#5eead4', outline: true, outlineColor: '#062a26', thickness: 1, gap: 1, length: 3, opacity: 100, dot: true },
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function hexRgb(hex) {
  const value = String(hex || '').replace('#', '');
  if (value.length === 3) {
    return [0, 1, 2].map((i) => parseInt(value[i] + value[i], 16) || 0);
  }
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) || 0);
}

// 15×15 ızgarada dolu pikselleri işaretler. Merkez piksel (7,7).
function crosshairMask(settings) {
  const n = CROSSHAIR_SIZE;
  const c = (n - 1) / 2;
  const thickness = clamp(Math.round(settings.thickness), 1, 5);
  const gap = clamp(Math.round(settings.gap), 0, 4);
  const length = clamp(Math.round(settings.length), 1, 6);
  const style = CROSSHAIR_STYLES.includes(settings.style) ? settings.style : 'cross';
  const filled = new Uint8Array(n * n);
  const set = (x, y) => {
    if (x >= 0 && x < n && y >= 0 && y < n) filled[y * n + x] = 1;
  };

  const start = c - Math.floor(thickness / 2);
  const end = start + thickness - 1;

  if (style === 'cross') {
    for (let y = start; y <= end; y += 1) {
      for (let i = gap; i < gap + length; i += 1) {
        set(c - i, y);
        set(c + i, y);
      }
    }
    for (let x = start; x <= end; x += 1) {
      for (let i = gap; i < gap + length; i += 1) {
        set(x, c - i);
        set(x, c + i);
      }
    }
  } else if (style === 'dot') {
    for (let y = start; y <= end; y += 1) {
      for (let x = start; x <= end; x += 1) set(x, y);
    }
  } else if (style === 'ring') {
    const radius = clamp(length + 1, 2, 7);
    const half = thickness / 2;
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        if (Math.abs(Math.hypot(x - c, y - c) - radius) < half - 0.01) set(x, y);
      }
    }
  } else if (style === 't') {
    const top = c - length;
    for (let y = top; y <= top + thickness - 1; y += 1) {
      for (let x = c - length; x <= c + length; x += 1) set(x, y);
    }
    for (let x = start; x <= end; x += 1) {
      for (let y = top + thickness - 1; y <= c + length; y += 1) set(x, y);
    }
  } else if (style === 'x') {
    const spread = (thickness - 1) / 2;
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        const dx = Math.abs(x - c);
        const dy = Math.abs(y - c);
        const reach = Math.max(dx, dy);
        if (Math.abs(dx - dy) <= spread && reach >= gap && reach < gap + length) set(x, y);
      }
    }
  }

  if (settings.dot && style !== 'dot') {
    for (let y = start; y <= end; y += 1) {
      for (let x = start; x <= end; x += 1) set(x, y);
    }
  }

  return { filled, thickness };
}

// Renkli RGBA tamponu: kontur önce, gövde sonra boyanır.
export function crosshairPixels(settings) {
  const n = CROSSHAIR_SIZE;
  const { filled } = crosshairMask(settings);
  const data = new Uint8ClampedArray(n * n * 4);
  const alpha = Math.round(2.55 * clamp(Number(settings.opacity) || 100, 10, 100));
  const [fr, fg, fb] = hexRgb(settings.color);
  const [or_, og, ob] = hexRgb(settings.outlineColor);

  if (settings.outline) {
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        if (filled[y * n + x]) continue;
        const near =
          (x > 0 && filled[y * n + x - 1]) ||
          (x < n - 1 && filled[y * n + x + 1]) ||
          (y > 0 && filled[(y - 1) * n + x]) ||
          (y < n - 1 && filled[(y + 1) * n + x]);
        if (!near) continue;
        const i = (y * n + x) * 4;
        data[i] = or_;
        data[i + 1] = og;
        data[i + 2] = ob;
        data[i + 3] = alpha;
      }
    }
  }

  for (let i = 0; i < n * n; i += 1) {
    if (!filled[i]) continue;
    const at = i * 4;
    data[at] = fr;
    data[at + 1] = fg;
    data[at + 2] = fb;
    data[at + 3] = alpha;
  }

  return data;
}

let scratch;
function pixelCanvas(settings) {
  if (!scratch) {
    scratch = document.createElement('canvas');
    scratch.width = CROSSHAIR_SIZE;
    scratch.height = CROSSHAIR_SIZE;
  }
  const context = scratch.getContext('2d');
  context.clearRect(0, 0, CROSSHAIR_SIZE, CROSSHAIR_SIZE);
  context.putImageData(new ImageData(crosshairPixels(settings), CROSSHAIR_SIZE, CROSSHAIR_SIZE), 0, 0);
  return scratch;
}

// Önizleme tuvali: 15×15 desen katı piksel olarak büyütülür.
export function drawCrosshair(canvas, settings, scale = 1) {
  if (!canvas) return;
  const size = CROSSHAIR_SIZE * scale;
  const context = canvas.getContext('2d');
  if (!context) return;
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  context.clearRect(0, 0, size, size);
  context.imageSmoothingEnabled = false;
  context.drawImage(pixelCanvas(settings), 0, 0, size, size);
}

function canvasBytes(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error('PNG oluşturulamadı'));
        return;
      }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/png');
  });
}

// Kaynak paketi için 15×15 doku ve 64×64 paket simgesi.
export async function crosshairPackImages(settings) {
  const source = pixelCanvas(settings);

  const texture = document.createElement('canvas');
  texture.width = CROSSHAIR_SIZE;
  texture.height = CROSSHAIR_SIZE;
  const textureContext = texture.getContext('2d');
  textureContext.imageSmoothingEnabled = false;
  textureContext.drawImage(source, 0, 0);

  const icon = document.createElement('canvas');
  icon.width = 64;
  icon.height = 64;
  const iconContext = icon.getContext('2d');
  const backdrop = iconContext.createLinearGradient(0, 0, 64, 64);
  backdrop.addColorStop(0, '#2b231d');
  backdrop.addColorStop(1, '#18130f');
  iconContext.fillStyle = backdrop;
  iconContext.fillRect(0, 0, 64, 64);
  iconContext.imageSmoothingEnabled = false;
  iconContext.drawImage(source, 0, 0, CROSSHAIR_SIZE, CROSSHAIR_SIZE, 2, 2, 60, 60);

  return { texture: await canvasBytes(texture), icon: await canvasBytes(icon) };
}

export function loadCrosshair() {
  try {
    return { ...DEFAULT_CROSSHAIR, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
  } catch {
    return { ...DEFAULT_CROSSHAIR };
  }
}

export function saveCrosshair(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* depolama kapalıysa tasarım yalnızca bu oturumda kalır */
  }
}

const parseVersion = (version) => String(version).split('.').map((part) => parseInt(part, 10) || 0);

export function versionAtLeast(version, minimum) {
  const a = parseVersion(version);
  const b = parseVersion(minimum);
  for (let i = 0; i < 3; i += 1) {
    const left = a[i] || 0;
    const right = b[i] || 0;
    if (left !== right) return left > right;
  }
  return true;
}

// 1.20.2+ nişangahı ayrı sprite olarak yükler; 1.8.x ise hâlâ gui/icons.png atlasının
// sol üst 16×16 bölgesinden çizer. Diğer sürümlerde ikisi de geçerli değil.
export function crosshairSupport(version) {
  if (versionAtLeast(version, '1.20.2')) return 'modern';
  const [major, minor] = parseVersion(version);
  if (major === 1 && minor === 8) return 'legacy';
  return null;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Atlas yüklenemedi'));
    image.src = src;
  });
}

// 1.8 atlası: vanilla artı (7,7) merkezli; 16×16 bölgenin kalanı boş.
// Bölge temizlenip 15×15 tasarım aynı merkeze oturtulur, HUD'un diğer simgeleri korunur.
export async function composeLegacyIcons(base64, settings) {
  const image = await loadImage(`data:image/png;base64,${base64}`);
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth || 256;
  canvas.height = image.naturalHeight || 256;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);

  const region = context.getImageData(0, 0, 16, 16);
  region.data.fill(0);
  const pixels = crosshairPixels(settings);
  for (let y = 0; y < CROSSHAIR_SIZE; y += 1) {
    for (let x = 0; x < CROSSHAIR_SIZE; x += 1) {
      const src = (y * CROSSHAIR_SIZE + x) * 4;
      if (!pixels[src + 3]) continue;
      const dst = (y * 16 + x) * 4;
      region.data[dst] = pixels[src];
      region.data[dst + 1] = pixels[src + 1];
      region.data[dst + 2] = pixels[src + 2];
      region.data[dst + 3] = pixels[src + 3];
    }
  }
  context.putImageData(region, 0, 0);
  return canvasBytes(canvas);
}
