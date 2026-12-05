// Kept only to restore skins painted by older launcher versions.
import { lang } from './i18n';

const STORAGE_PREFIX = 'atemingo.wardrobe.';

// 1.8+ skin düzeni: katman ikileri tabanın 16 piksel altındadır.
const HEAD = {
  top: [40, 0, 8, 8], bottom: [48, 0, 8, 8],
  right: [32, 8, 8, 8], front: [40, 8, 8, 8], left: [48, 8, 8, 8], back: [56, 8, 8, 8],
};
const BODY = {
  top: [20, 32, 8, 4], right: [16, 36, 4, 12], front: [20, 36, 8, 12], left: [28, 36, 4, 12], back: [32, 36, 8, 12],
};
const RLEG = {
  bottom: [8, 32, 4, 4], right: [0, 36, 4, 12], front: [4, 36, 4, 12], left: [8, 36, 4, 12], back: [12, 36, 4, 12],
};
const LLEG = {
  bottom: [8, 48, 4, 4], right: [0, 52, 4, 12], front: [4, 52, 4, 12], left: [8, 52, 4, 12], back: [12, 52, 4, 12],
};

export const ITEMS = [
  // ── Şapkalar ────────────────────────────────────────────────────────────
  { id: 'hat-cap-red', cat: 'hat', style: 'cap', name: { tr: 'Kırmızı Kasket', en: 'Red Cap' }, pal: { base: '#e53935', alt: '#b71c1c', trim: '#ffffff' } },
  { id: 'hat-cap-blue', cat: 'hat', style: 'cap', name: { tr: 'Mavi Kasket', en: 'Blue Cap' }, pal: { base: '#1e88e5', alt: '#0d47a1', trim: '#e3f2fd' } },
  { id: 'hat-cap-cyan', cat: 'hat', style: 'cap', name: { tr: 'Turkuaz Kasket', en: 'Cyan Cap' }, pal: { base: '#00bcd4', alt: '#006064', trim: '#e0f7fa' } },
  { id: 'hat-cap-gold', cat: 'hat', style: 'cap', name: { tr: 'Altın Kasket', en: 'Gold Cap' }, pal: { base: '#f9a825', alt: '#f57f17', trim: '#fff8e1' } },
  { id: 'hat-beanie', cat: 'hat', style: 'beanie', name: { tr: 'Örgü Bere', en: 'Knit Beanie' }, pal: { base: '#455a64', alt: '#78909c', trim: '#eceff1' } },
  { id: 'hat-beanie-pink', cat: 'hat', style: 'beanie', name: { tr: 'Pembe Bere', en: 'Pink Beanie' }, pal: { base: '#ec407a', alt: '#ad1457', trim: '#fce4ec' } },
  { id: 'hat-tophat', cat: 'hat', style: 'tophat', name: { tr: 'Silindir Şapka', en: 'Top Hat' }, pal: { base: '#212121', alt: '#37474f', trim: '#b0bec5' } },
  { id: 'hat-crown', cat: 'hat', style: 'crown', name: { tr: 'Altın Taç', en: 'Gold Crown' }, pal: { base: '#fdd835', alt: '#f9a825', trim: '#e53935' } },
  { id: 'hat-crown-ice', cat: 'hat', style: 'crown', name: { tr: 'Buz Tacı', en: 'Ice Crown' }, pal: { base: '#b3e5fc', alt: '#4fc3f7', trim: '#ffffff' } },
  { id: 'hat-wizard', cat: 'hat', style: 'wizard', name: { tr: 'Büyücü Şapkası', en: 'Wizard Hat' }, pal: { base: '#4527a0', alt: '#311b92', trim: '#ffd54f' } },
  { id: 'hat-halo', cat: 'hat', style: 'halo', name: { tr: 'Altın Hâle', en: 'Gold Halo' }, pal: { base: '#ffe082', alt: '#ffca28', trim: '#fffde7' } },
  { id: 'hat-horns', cat: 'hat', style: 'horns', name: { tr: 'Şeytan Boynuzları', en: 'Demon Horns' }, pal: { base: '#b71c1c', alt: '#4e0d0d', trim: '#ff8a80' } },
  { id: 'hat-horns-ice', cat: 'hat', style: 'horns', name: { tr: 'Buz Boynuzları', en: 'Ice Horns' }, pal: { base: '#81d4fa', alt: '#0277bd', trim: '#e1f5fe' } },
  { id: 'hat-bucket', cat: 'hat', style: 'bucket', name: { tr: 'Balıkçı Şapkası', en: 'Bucket Hat' }, pal: { base: '#c8b48a', alt: '#8d7b55', trim: '#efe3c2' } },
  { id: 'hat-chef', cat: 'hat', style: 'chef', name: { tr: 'Aşçı Şapkası', en: 'Chef Hat' }, pal: { base: '#fafafa', alt: '#e0e0e0', trim: '#cfd8dc' } },
  { id: 'hat-samurai', cat: 'hat', style: 'samurai', name: { tr: 'Samuray Miğferi', en: 'Samurai Helm' }, pal: { base: '#263238', alt: '#c62828', trim: '#ffd54f' } },
  { id: 'hat-headphones', cat: 'hat', style: 'headphones', name: { tr: 'Kulaklık', en: 'Headphones' }, pal: { base: '#263238', alt: '#546e7a', trim: '#00e5ff' } },
  { id: 'hat-flower', cat: 'hat', style: 'flower', name: { tr: 'Çiçek Toka', en: 'Flower Pin' }, pal: { base: '#f06292', alt: '#aed581', trim: '#fff59d' } },
  { id: 'hat-flower-blue', cat: 'hat', style: 'flower', name: { tr: 'Mavi Çiçek', en: 'Blue Flower' }, pal: { base: '#64b5f6', alt: '#aed581', trim: '#fff59d' } },
  { id: 'hat-pirate', cat: 'hat', style: 'pirate', name: { tr: 'Korsan Bandanası', en: 'Pirate Bandana' }, pal: { base: '#212121', alt: '#c62828', trim: '#fafafa' } },
  { id: 'hat-band', cat: 'hat', style: 'band', name: { tr: 'Spor Bandı', en: 'Sport Band' }, pal: { base: '#26a69a', alt: '#00695c', trim: '#e0f2f1' } },
  { id: 'hat-band-purple', cat: 'hat', style: 'band', name: { tr: 'Mor Band', en: 'Purple Band' }, pal: { base: '#7e57c2', alt: '#4527a0', trim: '#ede7f6' } },

  // ── Ayakkabılar ─────────────────────────────────────────────────────────
  { id: 'shoe-sneaker-white', cat: 'shoe', style: 'sneaker', name: { tr: 'Beyaz Sneaker', en: 'White Sneakers' }, pal: { base: '#fafafa', alt: '#90a4ae', trim: '#e53935' } },
  { id: 'shoe-sneaker-black', cat: 'shoe', style: 'sneaker', name: { tr: 'Siyah Sneaker', en: 'Black Sneakers' }, pal: { base: '#212121', alt: '#f5f5f5', trim: '#00e5ff' } },
  { id: 'shoe-sneaker-red', cat: 'shoe', style: 'sneaker', name: { tr: 'Kırmızı Sneaker', en: 'Red Sneakers' }, pal: { base: '#e53935', alt: '#fafafa', trim: '#ffffff' } },
  { id: 'shoe-boots', cat: 'shoe', style: 'boot', name: { tr: 'Deri Bot', en: 'Leather Boots' }, pal: { base: '#6d4c41', alt: '#3e2723', trim: '#d7ccc8' } },
  { id: 'shoe-knight', cat: 'shoe', style: 'knight', name: { tr: 'Şövalye Çizmesi', en: 'Knight Boots' }, pal: { base: '#9e9e9e', alt: '#616161', trim: '#e0e0e0' } },
  { id: 'shoe-slipper', cat: 'shoe', style: 'slipper', name: { tr: 'Tüylü Terlik', en: 'Fuzzy Slippers' }, pal: { base: '#f8bbd0', alt: '#f48fb1', trim: '#ffffff' } },
  { id: 'shoe-sandal', cat: 'shoe', style: 'sandal', name: { tr: 'Yaz Sandaleti', en: 'Summer Sandals' }, pal: { base: '#a1887f', alt: '#5d4037', trim: '#d7ccc8' } },
  { id: 'shoe-neon', cat: 'shoe', style: 'neon', name: { tr: 'Neon Spor Ayakkabı', en: 'Neon Runners' }, pal: { base: '#1a1a2e', alt: '#00e676', trim: '#76ff03' } },
  { id: 'shoe-space', cat: 'shoe', style: 'space', name: { tr: 'Uzay Botu', en: 'Space Boots' }, pal: { base: '#eceff1', alt: '#90a4ae', trim: '#00bcd4' } },
  { id: 'shoe-jester', cat: 'shoe', style: 'jester', name: { tr: 'Soytarı Ayakkabısı', en: 'Jester Shoes' }, pal: { base: '#7e57c2', alt: '#ffca28', trim: '#ffd54f' } },
  { id: 'shoe-cowboy', cat: 'shoe', style: 'cowboy', name: { tr: 'Kovboy Çizmesi', en: 'Cowboy Boots' }, pal: { base: '#8d6e63', alt: '#4e342e', trim: '#ffd54f' } },
  { id: 'shoe-bunny', cat: 'shoe', style: 'bunny', name: { tr: 'Tavşan Terlik', en: 'Bunny Slippers' }, pal: { base: '#ffffff', alt: '#f8bbd0', trim: '#e57373' } },

  // ── Çantalar ────────────────────────────────────────────────────────────
  { id: 'bag-backpack-red', cat: 'bag', style: 'backpack', name: { tr: 'Kırmızı Sırt Çantası', en: 'Red Backpack' }, pal: { base: '#e53935', alt: '#b71c1c', trim: '#ffcdd2' } },
  { id: 'bag-backpack-green', cat: 'bag', style: 'backpack', name: { tr: 'Yeşil Sırt Çantası', en: 'Green Backpack' }, pal: { base: '#43a047', alt: '#1b5e20', trim: '#c8e6c9' } },
  { id: 'bag-backpack-cyan', cat: 'bag', style: 'backpack', name: { tr: 'Turkuaz Sırt Çantası', en: 'Cyan Backpack' }, pal: { base: '#00acc1', alt: '#006064', trim: '#b2ebf2' } },
  { id: 'bag-satchel', cat: 'bag', style: 'satchel', name: { tr: 'Deri Postacı Çantası', en: 'Leather Satchel' }, pal: { base: '#8d6e63', alt: '#4e342e', trim: '#ffd54f' } },
  { id: 'bag-quiver', cat: 'bag', style: 'quiver', name: { tr: 'Ok Sırtlığı', en: 'Arrow Quiver' }, pal: { base: '#6d4c41', alt: '#3e2723', trim: '#ffd54f' } },
  { id: 'bag-jetpack', cat: 'bag', style: 'jetpack', name: { tr: 'Jet Sırtlığı', en: 'Jetpack' }, pal: { base: '#90a4ae', alt: '#455a64', trim: '#ff7043' } },
  { id: 'bag-cargo', cat: 'bag', style: 'cargo', name: { tr: 'Kargo Çantası', en: 'Cargo Pack' }, pal: { base: '#7cb342', alt: '#33691e', trim: '#dcedc8' } },
  { id: 'bag-wizard', cat: 'bag', style: 'wizard', name: { tr: 'Büyücü Çantası', en: 'Wizard Satchel' }, pal: { base: '#4527a0', alt: '#311b92', trim: '#ffd54f' } },
  { id: 'bag-sport', cat: 'bag', style: 'sport', name: { tr: 'Spor Çantası', en: 'Sport Bag' }, pal: { base: '#1e88e5', alt: '#0d47a1', trim: '#ffffff' } },
  { id: 'bag-shell', cat: 'bag', style: 'shell', name: { tr: 'Kaplumbağa Kabuğu', en: 'Turtle Shell' }, pal: { base: '#558b2f', alt: '#33691e', trim: '#c5e1a5' } },
  { id: 'bag-heart', cat: 'bag', style: 'heart', name: { tr: 'Kalp Çanta', en: 'Heart Bag' }, pal: { base: '#ec407a', alt: '#ad1457', trim: '#fce4ec' } },

  // ── Evcil hayvanlar ─────────────────────────────────────────────────────
  { id: 'pet-cat', cat: 'pet', style: 'cat', name: { tr: 'Tekir Kedi', en: 'Tabby Cat' }, pal: { base: '#f9a825', alt: '#ef6c00', trim: '#3e2723' } },
  { id: 'pet-dog', cat: 'pet', style: 'dog', name: { tr: 'Köpek', en: 'Puppy' }, pal: { base: '#a1887f', alt: '#5d4037', trim: '#3e2723' } },
  { id: 'pet-parrot', cat: 'pet', style: 'parrot', name: { tr: 'Papağan', en: 'Parrot' }, pal: { base: '#e53935', alt: '#2e7d32', trim: '#ffd54f' } },
  { id: 'pet-slime', cat: 'pet', style: 'slime', name: { tr: 'Slime', en: 'Slime' }, pal: { base: '#7cb342', alt: '#558b2f', trim: '#1b5e20' } },
  { id: 'pet-duck', cat: 'pet', style: 'duck', name: { tr: 'Ördek', en: 'Duck' }, pal: { base: '#fdd835', alt: '#f9a825', trim: '#ef6c00' } },
  { id: 'pet-bunny', cat: 'pet', style: 'bunny', name: { tr: 'Tavşan', en: 'Bunny' }, pal: { base: '#f5f5f5', alt: '#e0e0e0', trim: '#e57373' } },
  { id: 'pet-fox', cat: 'pet', style: 'fox', name: { tr: 'Tilki', en: 'Fox' }, pal: { base: '#ef6c00', alt: '#bf360c', trim: '#fafafa' } },
  { id: 'pet-dragon', cat: 'pet', style: 'dragon', name: { tr: 'Mini Ejderha', en: 'Mini Dragon' }, pal: { base: '#5e35b1', alt: '#311b92', trim: '#b388ff' } },
  { id: 'pet-frog', cat: 'pet', style: 'frog', name: { tr: 'Kurbağa', en: 'Frog' }, pal: { base: '#66bb6a', alt: '#2e7d32', trim: '#1b5e20' } },
  { id: 'pet-panda', cat: 'pet', style: 'panda', name: { tr: 'Panda', en: 'Panda' }, pal: { base: '#fafafa', alt: '#212121', trim: '#212121' } },
  { id: 'pet-penguin', cat: 'pet', style: 'penguin', name: { tr: 'Penguen', en: 'Penguin' }, pal: { base: '#263238', alt: '#fafafa', trim: '#ffb300' } },
  { id: 'pet-bee', cat: 'pet', style: 'bee', name: { tr: 'Arı', en: 'Bee' }, pal: { base: '#ffd54f', alt: '#212121', trim: '#fff8e1' } },
];

export const itemById = (id) => ITEMS.find((item) => item.id === id) ?? null;
export const itemName = (item) => (item ? item.name[lang()] ?? item.name.tr : '');
export const itemsOf = (cat) => ITEMS.filter((item) => item.cat === cat);

function fill(ctx, region, color) {
  ctx.fillStyle = color;
  ctx.fillRect(region[0], region[1], region[2], region[3]);
}

function px(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

// Yüzlerin üst kısmına satır satır bant çizer (şapka etekleri, ayakkabı
// bilekleri gibi).
function bands(ctx, faces, start, count, color) {
  for (const face of faces) {
    const height = Math.max(0, Math.min(count, face[3] - start));
    if (height > 0) fill(ctx, [face[0], face[1] + start, face[2], height], color);
  }
}

const SIDES = [HEAD.front, HEAD.back, HEAD.left, HEAD.right];

function paintHat(ctx, item) {
  const p = item.pal;
  const style = item.style;
  if (style === 'halo') {
    bands(ctx, SIDES, 0, 1, p.base);
    bands(ctx, [HEAD.front], 0, 1, p.trim);
    px(ctx, HEAD.top[0] + 3, HEAD.top[1] + 3, p.trim);
    px(ctx, HEAD.top[0] + 4, HEAD.top[1] + 4, p.trim);
    return;
  }
  if (style === 'horns') {
    fill(ctx, HEAD.top, p.alt);
    for (const [dx, dy] of [[1, 0], [6, 0], [1, 1], [6, 1]]) px(ctx, HEAD.top[0] + dx, HEAD.top[1] + dy, p.base);
    for (const x of [1, 6]) {
      for (let y = 0; y < 4; y += 1) px(ctx, HEAD.front[0] + x, HEAD.front[1] + y, y < 3 ? p.base : p.trim);
    }
    bands(ctx, SIDES, 0, 1, p.alt);
    return;
  }
  if (style === 'headphones') {
    bands(ctx, [HEAD.top], 1, 2, p.base);
    fill(ctx, [HEAD.left[0] + 2, HEAD.left[1] + 2, 3, 3], p.alt);
    fill(ctx, [HEAD.right[0] + 3, HEAD.right[1] + 2, 3, 3], p.alt);
    fill(ctx, [HEAD.left[0] + 3, HEAD.left[1] + 3, 1, 1], p.trim);
    fill(ctx, [HEAD.right[0] + 4, HEAD.right[1] + 3, 1, 1], p.trim);
    return;
  }
  if (style === 'flower') {
    bands(ctx, SIDES, 0, 1, p.alt);
    fill(ctx, [HEAD.front[0] + 5, HEAD.front[1], 2, 2], p.base);
    px(ctx, HEAD.front[0] + 5, HEAD.front[1], p.trim);
    px(ctx, HEAD.front[0] + 6, HEAD.front[1] + 1, p.trim);
    px(ctx, HEAD.front[0] + 1, HEAD.front[1], p.base);
    return;
  }
  if (style === 'band' || style === 'pirate') {
    bands(ctx, SIDES, 0, style === 'band' ? 2 : 1, p.base);
    if (style === 'pirate') {
      bands(ctx, SIDES, 1, 1, p.alt);
      fill(ctx, [HEAD.front[0] + 3, HEAD.front[1], 2, 2], p.trim);
      px(ctx, HEAD.front[0] + 3, HEAD.front[1] + 1, p.base);
      px(ctx, HEAD.front[0] + 4, HEAD.front[1], p.base);
    } else {
      for (let x = 0; x < 8; x += 2) {
        px(ctx, HEAD.front[0] + x, HEAD.front[1], p.trim);
        px(ctx, HEAD.back[0] + x + 1, HEAD.back[1] + 1, p.trim);
        px(ctx, HEAD.left[0] + x, HEAD.left[1], p.trim);
        px(ctx, HEAD.right[0] + x + 1, HEAD.right[1] + 1, p.trim);
      }
    }
    return;
  }

  // Gövde: tepe + yan bantlar; stile göre yükseklik ve süs.
  const sideRows = { cap: 3, beanie: 4, tophat: 4, crown: 3, wizard: 4, bucket: 3, chef: 4, samurai: 4 }[style] ?? 3;
  fill(ctx, HEAD.top, p.base);
  bands(ctx, SIDES, 0, sideRows, p.base);
  if (style === 'cap') {
    bands(ctx, [HEAD.front], 2, 1, p.alt);
    bands(ctx, [HEAD.back], 2, 1, p.alt);
    px(ctx, HEAD.top[0] + 4, HEAD.top[1] + 3, p.trim);
    px(ctx, HEAD.front[0] + 4, HEAD.front[1] + 1, p.trim);
  } else if (style === 'beanie') {
    bands(ctx, SIDES, sideRows - 1, 1, p.alt);
    fill(ctx, [HEAD.top[0] + 3, HEAD.top[1], 2, 2], p.trim);
  } else if (style === 'tophat') {
    bands(ctx, SIDES, 2, 1, p.alt);
    fill(ctx, [HEAD.top[0] + 2, HEAD.top[1] + 2, 4, 4], p.alt);
  } else if (style === 'crown') {
    for (const x of [0, 3, 6]) {
      fill(ctx, [HEAD.front[0] + x, HEAD.front[1] + 1, 2, 2], p.trim);
      fill(ctx, [HEAD.back[0] + x, HEAD.back[1] + 1, 2, 2], p.trim);
      px(ctx, HEAD.top[0] + x, HEAD.top[1] + 2, p.trim);
    }
    bands(ctx, SIDES, sideRows - 1, 1, p.alt);
  } else if (style === 'wizard') {
    bands(ctx, SIDES, sideRows - 1, 1, p.trim);
    fill(ctx, [HEAD.front[0] + 1, HEAD.front[1] + 1, 2, 1], p.trim);
    fill(ctx, [HEAD.front[0] + 4, HEAD.front[1] + 2, 2, 1], p.trim);
    px(ctx, HEAD.back[0] + 5, HEAD.back[1] + 1, p.trim);
    px(ctx, HEAD.back[0] + 2, HEAD.back[1] + 2, p.trim);
    px(ctx, HEAD.top[0] + 5, HEAD.top[1] + 1, p.trim);
  } else if (style === 'bucket') {
    bands(ctx, SIDES, sideRows - 1, 1, p.alt);
    bands(ctx, SIDES, sideRows, 1, p.trim);
  } else if (style === 'chef') {
    fill(ctx, [HEAD.top[0], HEAD.top[1] + 1, 8, 7], p.base);
    for (let x = 0; x < 8; x += 2) px(ctx, HEAD.top[0] + x, HEAD.top[1], p.alt);
    bands(ctx, SIDES, sideRows - 1, 1, p.trim);
  } else if (style === 'samurai') {
    bands(ctx, SIDES, 2, 1, p.alt);
    fill(ctx, [HEAD.front[0] + 3, HEAD.front[1] + 1, 2, 2], p.trim);
    px(ctx, HEAD.front[0] + 2, HEAD.front[1] + 3, p.alt);
    px(ctx, HEAD.front[0] + 5, HEAD.front[1] + 3, p.alt);
  }
}

function paintShoes(ctx, item) {
  const p = item.pal;
  const style = item.style;
  const height = { boot: 7, knight: 9, cowboy: 8, space: 6, bunny: 5, slipper: 4, sandal: 4, jester: 5 }[style] ?? 5;
  for (const leg of [RLEG, LLEG]) {
    fill(ctx, leg.bottom, p.alt);
    for (const face of [leg.right, leg.front, leg.left, leg.back]) {
      fill(ctx, [face[0], face[1] + 12 - height, face[2], height], p.base);
      fill(ctx, [face[0], face[1] + 11, face[2], 1], p.alt);
    }
    const front = leg.front;
    const top = 12 - height;
    if (style === 'sneaker') {
      fill(ctx, [front[0], front[1] + top + 1, front[2], 1], p.trim);
      px(ctx, front[0] + 1, front[1] + top, p.trim);
      px(ctx, front[0] + 2, front[1] + top + 2, p.trim);
    } else if (style === 'boot') {
      fill(ctx, [front[0], front[1] + top, front[2], 1], p.trim);
      fill(ctx, [front[0], front[1] + top + 3, front[2], 1], p.trim);
    } else if (style === 'knight') {
      fill(ctx, [front[0], front[1] + top, front[2], 1], p.trim);
      px(ctx, front[0] + 1, front[1] + top + 2, p.trim);
      px(ctx, front[0] + 3, front[1] + top + 2, p.trim);
      px(ctx, front[0] + 2, front[1] + top + 4, p.trim);
    } else if (style === 'slipper' || style === 'bunny') {
      fill(ctx, [front[0], front[1] + top, front[2], 2], p.alt);
      if (style === 'bunny') {
        px(ctx, front[0] + 1, front[1] + top, p.trim);
        px(ctx, front[0] + 2, front[1] + top, p.trim);
      }
    } else if (style === 'sandal') {
      fill(ctx, [front[0], front[1] + top + 1, front[2], 1], p.trim);
      fill(ctx, [front[0], front[1] + top + 3, front[2], 1], p.trim);
    } else if (style === 'neon') {
      fill(ctx, [front[0], front[1] + top + 2, front[2], 1], p.alt);
      fill(ctx, [leg.right[0], leg.right[1] + 10, leg.right[2], 1], p.alt);
    } else if (style === 'space') {
      fill(ctx, [front[0], front[1] + 10, front[2], 1], p.trim);
      px(ctx, front[0] + 2, front[1] + top + 2, p.trim);
    } else if (style === 'jester') {
      for (let x = 0; x < 4; x += 2) {
        fill(ctx, [front[0] + x, front[1] + top + 1, 1, 2], p.alt);
        fill(ctx, [leg.back[0] + x + 1, leg.back[1] + top + 2, 1, 2], p.alt);
      }
      px(ctx, front[0] + 1, front[1] + 10, p.trim);
    } else if (style === 'cowboy') {
      fill(ctx, [front[0], front[1] + top, front[2], 1], p.trim);
      fill(ctx, [front[0], front[1] + top + 2, front[2], 1], p.alt);
      fill(ctx, [leg.right[0], leg.right[1] + top + 4, leg.right[2], 1], p.trim);
    }
  }
}

function paintBag(ctx, item) {
  const p = item.pal;
  const style = item.style;
  const back = [BODY.back[0] + 1, BODY.back[1] + 1, BODY.back[2] - 2, BODY.back[3] - 2];
  fill(ctx, [21, BODY.top[1], 2, BODY.top[3]], p.alt);
  fill(ctx, [25, BODY.top[1], 2, BODY.top[3]], p.alt);
  fill(ctx, [21, BODY.front[1], 1, 9], p.alt);
  fill(ctx, [26, BODY.front[1], 1, 9], p.alt);
  if (style === 'jetpack') {
    fill(ctx, [back[0], back[1] + 1, 2, 8], p.base);
    fill(ctx, [back[0] + 4, back[1] + 1, 2, 8], p.base);
    fill(ctx, [back[0], back[1] + 9, 2, 1], p.alt);
    fill(ctx, [back[0] + 4, back[1] + 9, 2, 1], p.alt);
    fill(ctx, [back[0], back[1] + 10, 2, 1], p.trim);
    fill(ctx, [back[0] + 4, back[1] + 10, 2, 1], p.trim);
    return;
  }
  if (style === 'quiver') {
    fill(ctx, [back[0] + 3, back[1], 3, 10], p.base);
    fill(ctx, [back[0] + 3, back[1], 3, 1], p.alt);
    for (const x of [back[0] + 3, back[0] + 4, back[0] + 5]) px(ctx, x, back[1] - 1, p.trim);
    fill(ctx, [back[0] + 3, back[1] + 3, 3, 1], p.alt);
    return;
  }
  if (style === 'heart') {
    const cx = back[0] + 3;
    fill(ctx, [cx, back[1] + 1, 2, 1], p.base);
    fill(ctx, [cx + 3, back[1] + 1, 2, 1], p.base);
    fill(ctx, [cx - 1, back[1] + 2, 8, 3], p.base);
    fill(ctx, [cx, back[1] + 5, 6, 2], p.base);
    fill(ctx, [cx + 1, back[1] + 7, 4, 1], p.base);
    fill(ctx, [cx + 2, back[1] + 8, 2, 1], p.base);
    px(ctx, cx + 1, back[1] + 3, p.trim);
    return;
  }
  fill(ctx, back, p.base);
  fill(ctx, [back[0], back[1], back[2], 2], p.alt);
  fill(ctx, [back[0] + 3, back[1] + 2, 2, 2], p.trim);
  if (style === 'backpack') {
    fill(ctx, [back[0] + 1, back[1] + 3, 6, 1], p.alt);
    fill(ctx, [back[0] + 1, back[1] + 5, 2, 3], p.alt);
  } else if (style === 'satchel') {
    fill(ctx, [back[0], back[1] + 2, 8, 1], p.alt);
    px(ctx, back[0] + 6, back[1] + 3, p.trim);
  } else if (style === 'cargo') {
    fill(ctx, [back[0], back[1] + 5, 3, 3], p.alt);
    fill(ctx, [back[0] + 5, back[1] + 5, 3, 3], p.alt);
  } else if (style === 'wizard') {
    px(ctx, back[0] + 1, back[1] + 3, p.trim);
    fill(ctx, [back[0] + 4, back[1] + 5, 2, 1], p.trim);
    px(ctx, back[0] + 2, back[1] + 7, p.trim);
    px(ctx, back[0] + 5, back[1] + 3, p.trim);
  } else if (style === 'sport') {
    fill(ctx, [back[0], back[1] + 3, 8, 1], p.trim);
    fill(ctx, [back[0] + 2, back[1] + 6, 4, 1], p.trim);
  } else if (style === 'shell') {
    for (let y = back[1] + 1; y < back[1] + 10; y += 2) {
      for (let x = back[0]; x < back[0] + 8; x += 2) px(ctx, x + ((y / 2) % 2 ? 1 : 0), y, p.trim);
    }
    fill(ctx, [back[0], back[1], back[2], 1], p.alt);
  }
}

function paintPet(ctx, item) {
  const p = item.pal;
  const style = item.style;
  const bx = BODY.back[0] + 1;
  const by = BODY.back[1];
  fill(ctx, [bx, by + 2, 6, 6], p.base);
  fill(ctx, [bx + 1, by + 7, 1, 2], p.alt);
  fill(ctx, [bx + 4, by + 7, 1, 2], p.alt);
  if (style === 'slime') {
    fill(ctx, [bx, by + 1, 6, 7], p.base);
    fill(ctx, [bx + 1, by + 4, 1, 2], p.trim);
    fill(ctx, [bx + 4, by + 4, 1, 2], p.trim);
    fill(ctx, [bx + 2, by + 6, 2, 1], p.trim);
    return;
  }
  fill(ctx, [bx + 1, by, 4, 4], p.base);
  if (style === 'cat') {
    px(ctx, bx + 1, by - 1, p.base);
    px(ctx, bx + 4, by - 1, p.base);
    px(ctx, bx + 2, by + 1, p.trim);
    px(ctx, bx + 3, by + 1, p.trim);
    fill(ctx, [bx + 2, by + 2, 2, 1], p.alt);
    px(ctx, bx + 6, by + 5, p.alt);
    px(ctx, bx + 6, by + 6, p.alt);
  } else if (style === 'dog') {
    fill(ctx, [bx, by + 1, 1, 2], p.alt);
    fill(ctx, [bx + 5, by + 1, 1, 2], p.alt);
    px(ctx, bx + 2, by + 1, p.trim);
    px(ctx, bx + 4, by + 1, p.trim);
    fill(ctx, [bx + 2, by + 2, 2, 1], p.trim);
    px(ctx, bx + 2, by + 3, p.alt);
    px(ctx, bx + 3, by + 3, p.alt);
  } else if (style === 'parrot') {
    fill(ctx, [bx + 1, by + 1, 4, 3], p.base);
    fill(ctx, [bx + 2, by + 2, 1, 1], p.trim);
    px(ctx, bx + 5, by + 2, p.trim);
    fill(ctx, [bx, by + 4, 1, 3], p.alt);
    fill(ctx, [bx + 5, by + 4, 1, 3], p.alt);
    fill(ctx, [bx + 3, by + 2, 1, 1], p.trim);
  } else if (style === 'duck') {
    fill(ctx, [bx + 1, by + 1, 4, 3], p.base);
    px(ctx, bx + 2, by + 2, p.alt);
    fill(ctx, [bx + 3, by + 2, 2, 1], p.trim);
    px(ctx, bx + 3, by + 3, p.trim);
  } else if (style === 'bunny') {
    fill(ctx, [bx + 1, by, 1, 2], p.trim);
    fill(ctx, [bx + 4, by, 1, 2], p.trim);
    px(ctx, bx + 2, by + 1, p.alt);
    px(ctx, bx + 4, by + 1, p.alt);
    px(ctx, bx + 3, by + 2, p.trim);
  } else if (style === 'fox') {
    px(ctx, bx + 1, by - 1, p.base);
    px(ctx, bx + 4, by - 1, p.base);
    fill(ctx, [bx + 2, by + 1, 1, 1], p.trim);
    fill(ctx, [bx + 4, by + 1, 1, 1], p.trim);
    fill(ctx, [bx + 2, by + 2, 2, 2], p.trim);
    px(ctx, bx + 3, by + 2, p.alt);
    fill(ctx, [bx + 5, by + 3, 1, 4], p.alt);
  } else if (style === 'dragon') {
    px(ctx, bx + 1, by - 1, p.trim);
    px(ctx, bx + 4, by - 1, p.trim);
    px(ctx, bx + 2, by + 1, p.trim);
    px(ctx, bx + 4, by + 1, p.trim);
    fill(ctx, [bx, by + 3, 1, 2], p.trim);
    fill(ctx, [bx + 5, by + 3, 1, 2], p.trim);
    px(ctx, bx + 2, by + 4, p.base);
    px(ctx, bx + 3, by + 5, p.base);
    px(ctx, bx + 4, by + 4, p.base);
  } else if (style === 'frog') {
    fill(ctx, [bx + 1, by + 1, 4, 3], p.base);
    fill(ctx, [bx + 1, by + 1, 1, 1], p.trim);
    fill(ctx, [bx + 4, by + 1, 1, 1], p.trim);
    px(ctx, bx + 1, by + 2, p.base);
    px(ctx, bx + 4, by + 2, p.base);
    fill(ctx, [bx + 2, by + 3, 2, 1], p.alt);
  } else if (style === 'panda') {
    fill(ctx, [bx + 1, by - 1, 1, 1], p.alt);
    fill(ctx, [bx + 4, by - 1, 1, 1], p.alt);
    fill(ctx, [bx + 1, by + 1, 1, 1], p.alt);
    fill(ctx, [bx + 4, by + 1, 1, 1], p.alt);
    px(ctx, bx + 2, by + 2, p.trim);
    px(ctx, bx + 4, by + 2, p.trim);
    px(ctx, bx + 3, by + 3, p.trim);
  } else if (style === 'penguin') {
    fill(ctx, [bx + 1, by, 4, 4], p.base);
    fill(ctx, [bx + 2, by + 2, 2, 3], p.alt);
    px(ctx, bx + 2, by + 1, p.alt);
    px(ctx, bx + 4, by + 1, p.alt);
    fill(ctx, [bx + 2, by + 2, 2, 1], p.trim);
  } else if (style === 'bee') {
    fill(ctx, [bx + 1, by, 4, 4], p.base);
    fill(ctx, [bx + 1, by + 1, 4, 1], p.alt);
    fill(ctx, [bx + 1, by + 3, 4, 1], p.alt);
    fill(ctx, [bx, by - 1, 2, 1], p.trim);
    fill(ctx, [bx + 4, by - 1, 2, 1], p.trim);
    px(ctx, bx + 2, by + 2, p.alt);
    px(ctx, bx + 4, by + 2, p.alt);
  }
}

const PAINTERS = { hat: paintHat, shoe: paintShoes, bag: paintBag, pet: paintPet };

// ── Simge karalamaları (katalog kartları için 24×24) ─────────────────────
const glyphCache = new Map();

function hatGlyph(c, item) {
  const p = item.pal;
  const style = item.style;
  const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  if (style === 'halo') {
    rect(5, 4, 14, 2, p.base);
    rect(7, 6, 10, 1, p.trim);
    return;
  }
  if (style === 'horns') {
    rect(6, 12, 12, 3, p.alt);
    rect(6, 4, 3, 7, p.base);
    rect(15, 4, 3, 7, p.base);
    rect(7, 3, 1, 2, p.trim);
    rect(16, 3, 1, 2, p.trim);
    return;
  }
  if (style === 'headphones') {
    rect(4, 8, 16, 2, p.base);
    rect(2, 12, 4, 6, p.alt);
    rect(18, 12, 4, 6, p.alt);
    rect(3, 14, 2, 2, p.trim);
    rect(19, 14, 2, 2, p.trim);
    return;
  }
  if (style === 'flower') {
    rect(5, 13, 14, 2, p.alt);
    rect(13, 7, 4, 4, p.base);
    rect(15, 8, 1, 1, p.trim);
    return;
  }
  if (style === 'band' || style === 'pirate') {
    rect(4, 12, 16, 3, p.base);
    if (style === 'pirate') rect(4, 14, 16, 1, p.alt);
    else {
      for (let x = 5; x < 19; x += 2) rect(x, 13, 1, 1, p.trim);
    }
    return;
  }
  // Gövde
  const dome = { cap: 9, beanie: 11, tophat: 12, crown: 8, wizard: 12, bucket: 8, chef: 11, samurai: 10 }[style] ?? 9;
  if (style === 'crown') {
    rect(5, 9, 14, 6, p.base);
    for (const x of [5, 11, 17]) rect(x, 5, 2, 4, p.base);
    for (const x of [6, 12, 17]) rect(x, 12, 1, 1, p.trim);
  } else if (style === 'wizard') {
    rect(6, 12, 12, 3, p.base);
    rect(8, 4, 8, 8, p.base);
    rect(9, 12, 10, 1, p.trim);
    rect(10, 7, 2, 2, p.trim);
  } else if (style === 'tophat') {
    rect(4, 16, 16, 3, p.base);
    rect(7, 3, 10, 13, p.base);
    rect(7, 13, 10, 2, p.alt);
  } else if (style === 'chef') {
    rect(5, 8, 14, 4, p.base);
    rect(4, 4, 5, 5, p.base);
    rect(9, 3, 6, 6, p.base);
    rect(15, 4, 5, 5, p.base);
    rect(5, 12, 14, 5, p.alt);
  } else if (style === 'bucket') {
    rect(4, 6, 16, 6, p.base);
    rect(3, 11, 18, 3, p.alt);
    rect(4, 15, 16, 3, p.base);
    rect(4, 9, 16, 1, p.trim);
  } else {
    rect(5, 6, 14, dome, p.base);
    rect(3, 15, 18, 3, p.base);
    rect(4, 14, 16, 2, p.alt);
    if (style === 'cap') rect(14, 15, 7, 2, p.alt);
    if (style === 'samurai') rect(4, 13, 16, 2, p.alt);
    rect(11, 5, 2, 2, p.trim);
  }
}

function shoeGlyph(c, item) {
  const p = item.pal;
  const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  rect(5, 9, 12, 10, p.base);
  rect(15, 11, 4, 8, p.base);
  rect(4, 18, 16, 3, p.alt);
  rect(17, 16, 3, 2, p.base);
  if (item.style === 'sneaker') {
    rect(7, 12, 6, 1, p.trim);
    rect(13, 14, 2, 1, p.trim);
  } else if (item.style === 'boot') {
    rect(5, 8, 12, 2, p.trim);
    rect(5, 13, 12, 1, p.trim);
  } else if (item.style === 'knight') {
    rect(4, 7, 14, 2, p.trim);
    rect(8, 10, 2, 2, p.trim);
    rect(12, 13, 2, 2, p.trim);
  } else if (item.style === 'slipper' || item.style === 'bunny') {
    rect(5, 8, 14, 3, p.alt);
    if (item.style === 'bunny') {
      rect(8, 3, 3, 5, p.base);
      rect(14, 3, 3, 5, p.base);
      rect(8, 5, 1, 2, p.trim);
      rect(15, 5, 1, 2, p.trim);
    }
  } else if (item.style === 'sandal') {
    rect(6, 11, 10, 1, p.trim);
    rect(6, 14, 10, 1, p.trim);
  } else if (item.style === 'neon') {
    rect(5, 12, 12, 1, p.alt);
    rect(4, 17, 16, 1, p.alt);
  } else if (item.style === 'space') {
    rect(5, 14, 14, 1, p.trim);
    rect(8, 10, 2, 2, p.trim);
  } else if (item.style === 'jester') {
    rect(5, 9, 4, 4, p.alt);
    rect(11, 9, 4, 4, p.alt);
    rect(8, 7, 2, 2, p.trim);
    rect(16, 8, 3, 2, p.trim);
  } else if (item.style === 'cowboy') {
    rect(5, 8, 12, 1, p.trim);
    rect(5, 12, 12, 1, p.alt);
  }
}

function bagGlyph(c, item) {
  const p = item.pal;
  const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  if (item.style === 'jetpack') {
    rect(6, 6, 4, 14, p.base);
    rect(14, 6, 4, 14, p.base);
    rect(6, 19, 4, 2, p.alt);
    rect(14, 19, 4, 2, p.alt);
    rect(6, 20, 4, 2, p.trim);
    rect(14, 20, 4, 2, p.trim);
    return;
  }
  rect(5, 8, 14, 12, p.base);
  rect(5, 8, 14, 4, p.alt);
  rect(10, 11, 4, 3, p.trim);
  if (item.style === 'cargo') {
    rect(6, 14, 5, 4, p.alt);
    rect(13, 14, 5, 4, p.alt);
  } else if (item.style === 'heart') {
    rect(6, 7, 4, 3, p.base);
    rect(14, 7, 4, 3, p.base);
    rect(5, 9, 14, 6, p.base);
    rect(7, 15, 10, 3, p.base);
    rect(9, 18, 6, 2, p.base);
    rect(11, 20, 2, 1, p.base);
    return;
  } else if (item.style === 'wizard') {
    rect(8, 14, 2, 2, p.trim);
    rect(14, 16, 2, 1, p.trim);
  } else if (item.style === 'sport') {
    rect(5, 13, 14, 1, p.trim);
    rect(8, 16, 8, 1, p.trim);
  } else if (item.style === 'shell') {
    for (let y = 10; y < 20; y += 3) for (let x = 6; x < 19; x += 3) rect(x, y, 1, 1, p.trim);
  }
  rect(5, 6, 3, 3, p.alt);
  rect(16, 6, 3, 3, p.alt);
}

function petGlyph(c, item) {
  const p = item.pal;
  const style = item.style;
  const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  rect(6, 8, 12, 11, p.base);
  if (style === 'slime') {
    rect(5, 9, 14, 11, p.base);
    rect(8, 13, 2, 3, p.trim);
    rect(14, 13, 2, 3, p.trim);
    rect(10, 17, 4, 1, p.trim);
    return;
  }
  if (style === 'cat' || style === 'fox') {
    rect(6, 4, 4, 5, p.base);
    rect(14, 4, 4, 5, p.base);
    if (style === 'fox') {
      rect(6, 4, 2, 2, p.trim);
      rect(17, 4, 1, 2, p.alt);
      rect(10, 14, 4, 4, p.trim);
    }
  } else if (style === 'dog') {
    rect(5, 8, 3, 6, p.alt);
    rect(16, 8, 3, 6, p.alt);
  } else if (style === 'bunny') {
    rect(8, 1, 3, 8, p.base);
    rect(14, 1, 3, 8, p.base);
    rect(9, 3, 1, 3, p.trim);
    rect(15, 3, 1, 3, p.trim);
  } else if (style === 'parrot') {
    rect(6, 5, 12, 2, p.alt);
    rect(6, 8, 3, 8, p.alt);
  } else if (style === 'panda' || style === 'penguin') {
    rect(6, 4, 4, 4, p.alt);
    rect(14, 4, 4, 4, p.alt);
    rect(7, 6, 2, 2, p.alt);
    rect(15, 6, 2, 2, p.alt);
  } else if (style === 'bee') {
    rect(6, 8, 12, 2, p.alt);
    rect(6, 12, 12, 2, p.alt);
    rect(5, 3, 4, 4, p.trim);
    rect(15, 3, 4, 4, p.trim);
  } else if (style === 'dragon') {
    rect(6, 3, 3, 3, p.trim);
    rect(15, 3, 3, 3, p.trim);
  } else if (style === 'frog') {
    rect(6, 5, 4, 4, p.base);
    rect(14, 5, 4, 4, p.base);
    rect(7, 6, 1, 1, p.trim);
    rect(15, 6, 1, 1, p.trim);
  } else if (style === 'duck') {
    rect(15, 14, 4, 2, p.trim);
  }
  const eye = style === 'panda' || style === 'penguin' ? p.trim : '#1f2933';
  rect(8, 11, 2, 2, eye);
  rect(14, 11, 2, 2, eye);
  if (style === 'duck') rect(15, 14, 4, 2, p.trim);
}

const GLYPHS = { hat: hatGlyph, shoe: shoeGlyph, bag: bagGlyph, pet: petGlyph };

export function itemIconUrl(item, scale = 4) {
  const key = `${item.id}@${scale}`;
  if (glyphCache.has(key)) return glyphCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 24 * scale;
  canvas.height = 24 * scale;
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = false;
  const small = document.createElement('canvas');
  small.width = 24;
  small.height = 24;
  GLYPHS[item.cat](small.getContext('2d'), item);
  context.drawImage(small, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/png');
  glyphCache.set(key, url);
  return url;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('invalid-image'));
    image.src = src;
  });
}

function activeIds(state) {
  return [state?.hat, state?.shoe, state?.bag, state?.pet].filter(Boolean);
}

// Taban skinin üzerine takılı parçaları boyar. 64×32 eski skinlerde katman
// bölgeleri olmadığı için null döner; arayüz bunu 64×64 isteğiyle anlatır.
export async function composeSkin(baseBytes, state) {
  const ids = activeIds(state);
  const bytes = baseBytes instanceof Uint8Array ? baseBytes : new Uint8Array(baseBytes || []);
  if (!bytes.length) return null;
  if (!ids.length) return bytes;
  const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  try {
    const image = await loadImage(url);
    if (image.naturalWidth !== 64 || image.naturalHeight !== 64) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    context.drawImage(image, 0, 0);
    for (const id of ids) {
      const item = itemById(id);
      if (item) PAINTERS[item.cat](context, item);
    }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function load(identity) {
  try {
    const saved = JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}${identity}`) || '{}');
    const state = { hat: null, shoe: null, bag: null, pet: null };
    for (const slot of Object.keys(state)) {
      const item = itemById(saved[slot]);
      state[slot] = item && item.cat === slot ? item.id : null;
    }
    return state;
  } catch {
    return { hat: null, shoe: null, bag: null, pet: null };
  }
}

export function readWardrobe(identity) {
  return load(identity);
}
