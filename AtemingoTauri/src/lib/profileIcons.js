import { useEffect, useState } from 'react';

/*
  Profil görselleri: bu bilgisayarda localStorage'da, profil kimliğine göre saklanır.
  - Fotoğraf (ikon): 128×128 kare, ortadan kırpılır.
  - Arka plan (kart kapağı): 720×240 (3:1), ortadan kırpılır.
  Seçilen görsel küçültülüp WEBP olarak kaydedilir (ikon ~10–20 KB, arka plan
  ~30–60 KB); böylece büyük fotoğraflar bile depoyu doldurmaz ve arayüz hızlı kalır.
*/

const MAX_BYTES = 20 * 1024 * 1024;

async function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      /* bazı biçimlerde <img> ile denenir */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Görseli hedef en-boy oranına göre ortadan kırpıp küçültür; data URL döner.
async function encode(file, width, height, quality) {
  if (!file || !/^image\//.test(file.type || '') || file.size > MAX_BYTES) throw new Error('type');
  const source = await loadBitmap(file);
  const w = source.width || source.naturalWidth;
  const h = source.height || source.naturalHeight;
  if (!w || !h) throw new Error('decode');
  const ratio = width / height;
  let sw = w;
  let sh = w / ratio;
  if (sh > h) {
    sh = h;
    sw = h * ratio;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, width, height);
  source.close?.();
  const data = canvas.toDataURL('image/webp', quality);
  return data.startsWith('data:image/webp') ? data : canvas.toDataURL('image/jpeg', quality);
}

function createStore(key, width, height, quality) {
  const event = `${key}:change`;
  let cache = null;

  const read = () => {
    if (cache) return cache;
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '{}');
      cache = parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      cache = {};
    }
    return cache;
  };

  const write = (next) => {
    localStorage.setItem(key, JSON.stringify(next));
    cache = next;
    window.dispatchEvent(new Event(event));
  };

  const get = (id) => {
    if (!id) return null;
    const value = read()[id];
    return typeof value === 'string' && value.startsWith('data:image/') ? value : null;
  };

  const remove = (id) => {
    if (!id || !read()[id]) return;
    const next = { ...read() };
    delete next[id];
    try {
      write(next);
    } catch {
      /* depolama kapalıysa sessizce geç */
    }
  };

  const setFromFile = async (id, file) => {
    if (!id) throw new Error('invalid');
    const data = await encode(file, width, height, quality);
    write({ ...read(), [id]: data });
    return data;
  };

  // Görseli izler; başka bir yerde değişirse bileşen kendiliğinden yenilenir.
  const useImage = (id) => {
    const [value, setValue] = useState(() => get(id));
    useEffect(() => {
      const sync = () => setValue(get(id));
      const onStorage = (e) => {
        if (e.key !== key) return;
        cache = null;
        sync();
      };
      sync();
      window.addEventListener(event, sync);
      window.addEventListener('storage', onStorage);
      return () => {
        window.removeEventListener(event, sync);
        window.removeEventListener('storage', onStorage);
      };
    }, [id]);
    return value;
  };

  return { get, remove, setFromFile, useImage };
}

const icons = createStore('atemingo.profileIcons', 128, 128, 0.86);
const banners = createStore('atemingo.profileBanners', 720, 240, 0.82);

export const BANNER_HINT = '1200 × 400';

export const getProfileIcon = icons.get;
export const removeProfileIcon = icons.remove;
export const setProfileIconFromFile = icons.setFromFile;
export const useProfileIcon = icons.useImage;

export const getProfileBanner = banners.get;
export const removeProfileBanner = banners.remove;
export const setProfileBannerFromFile = banners.setFromFile;
export const useProfileBanner = banners.useImage;

// Profil silinince iki görseli de temizler.
export function removeProfileImages(id) {
  icons.remove(id);
  banners.remove(id);
}
