"""
ATEMINGO oyun içi ana menü paketi görsellerini üretir.

Çalıştırma:  python generate.py
Çıktı:       bu klasördeki *.png ve splashes.txt (launcher bunları main.rs içinde
             include_bytes! ile gömer ve her başlatmada sürüme uygun paketi yazar).

Üretilenler
- panorama_0..5.png : Launcher'ın dünya görselinden (public/backgrounds/atemingo-world-4k.jpg)
                      silindirik 360° şerit -> küp yüzleri. Şerit, görsel + aynası ile dikişsiz
                      döner; üst/alt kenarlar düz gök/su rengine yumuşakça geçer ki küpün üst ve
                      alt yüzleriyle birleşim yeri görünmesin.
- logo_modern.png   : 1.20+ düzeni (512x128, logo üst 512x88 alanda; doku 2x çözünürlük).
- logo_legacy.png   : 1.8-1.19 düzeni (512x512, logo iki parçaya bölünmüş).
- edition_modern.png, edition_legacy.png : "CLIENT" alt yazısı (256x32).
- button*.png, slider*.png : 1.20.2+ GUI sprite'ları (200x20 / 8x20, nine-slice).
- pack.png          : paket simgesi.
"""

import math
import os

from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, '..', '..', 'public', 'backgrounds', 'atemingo-world-4k.jpg')
FACE = 768


def out(name):
    return os.path.join(HERE, name)


def save(img, name):
    img.save(out(name), optimize=True)
    print(f'{name:28s} {img.size[0]}x{img.size[1]}  {os.path.getsize(out(name)) // 1024} KB')


# ----------------------------------------------------------------- panorama
def average(img, box):
    region = img.crop(box).resize((1, 1), Image.LANCZOS)
    return region.getpixel((0, 0))[:3]


def build_strip():
    src = Image.open(SOURCE).convert('RGB')
    w, h = src.size
    # Şerit en-boy oranı pi olmalı (yatayda 360°, dikeyde tan ±1); görsel + aynası = 2 parça.
    target_w = int(round(h * math.pi / 2))
    left = (w - target_w) // 2
    half = src.crop((left, 0, left + target_w, h))
    height = int(round(4 * FACE / math.pi))
    half = half.resize((2 * FACE, height), Image.LANCZOS)
    strip = Image.new('RGB', (4 * FACE, height))
    strip.paste(half, (0, 0))
    strip.paste(half.transpose(Image.FLIP_LEFT_RIGHT), (2 * FACE, 0))

    sky = average(strip, (0, 0, strip.width, max(4, height // 20)))
    water = average(strip, (0, height - max(4, height // 20), strip.width, height))
    fade = int(height * 0.14)
    px = strip.load()
    for y in range(fade):
        t = (1 - y / fade) ** 2  # üst kenarda tam gök rengi
        for x in range(strip.width):
            r, g, b = px[x, y]
            px[x, y] = (int(r + (sky[0] - r) * t), int(g + (sky[1] - g) * t), int(b + (sky[2] - b) * t))
    for i in range(fade):
        y = height - 1 - i
        t = (1 - i / fade) ** 2
        for x in range(strip.width):
            r, g, b = px[x, y]
            px[x, y] = (int(r + (water[0] - r) * t), int(g + (water[1] - g) * t), int(b + (water[2] - b) * t))
    return strip, sky, water


def side_face(strip, index):
    sw, sh = strip.size
    face = Image.new('RGB', (FACE, FACE))
    for col in range(FACE):
        x = (col + 0.5) / FACE * 2 - 1
        yaw = index * (math.pi / 2) + math.atan(x)
        # +0.25: ön yüz (panorama_0) görselin tam ortasına (aurora + dağlar) bakar; ayna dikişi yanlarda kalır.
        u = (yaw / (2 * math.pi) + 0.25) % 1 * sw
        r = math.sqrt(1 + x * x)
        top = sh * 0.5 * (1 - 1 / r)
        bottom = sh * 0.5 * (1 + 1 / r)
        u0 = int(u) % sw
        column = strip.crop((u0, int(top), u0 + 1, int(math.ceil(bottom))))
        face.paste(column.resize((1, FACE), Image.BICUBIC), (col, 0))
    return face


def cap_face(color, edge_color, darker):
    # Üst/alt yüz: merkezde koyulaşan, kenarda şeridin düz rengine eşit radyal dolgu.
    face = Image.new('RGB', (FACE, FACE))
    px = face.load()
    center = [c * darker for c in color]
    for yy in range(FACE):
        y = (yy + 0.5) / FACE * 2 - 1
        for xx in range(FACE):
            x = (xx + 0.5) / FACE * 2 - 1
            t = min(1.0, max(abs(x), abs(y)))
            t = t ** 1.5
            px[xx, yy] = tuple(int(center[i] + (edge_color[i] - center[i]) * t) for i in range(3))
    return face.filter(ImageFilter.GaussianBlur(2))


def build_panorama():
    strip, sky, water = build_strip()
    for i in range(4):
        save(side_face(strip, i), f'panorama_{i}.png')
    save(cap_face(sky, sky, 0.7), 'panorama_4.png')
    save(cap_face(water, water, 0.6), 'panorama_5.png')


# ----------------------------------------------------------------- pixel font
BIG = {
    'A': ['.####.', '##..##', '##..##', '######', '##..##', '##..##', '##..##'],
    'T': ['######', '######', '..##..', '..##..', '..##..', '..##..', '..##..'],
    'E': ['######', '##....', '##....', '#####.', '##....', '##....', '######'],
    'M': ['##...##', '###.###', '#######', '##.#.##', '##...##', '##...##', '##...##'],
    'I': ['####', '.##.', '.##.', '.##.', '.##.', '.##.', '####'],
    'N': ['##..##', '###.##', '######', '##.###', '##..##', '##..##', '##..##'],
    'G': ['.####.', '##..##', '##....', '##.###', '##..##', '##..##', '.####.'],
    'O': ['.####.', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'],
}

SMALL = {
    'A': ['.##.', '#..#', '####', '#..#', '#..#'],
    'C': ['.###', '#...', '#...', '#...', '.###'],
    'E': ['####', '#...', '###.', '#...', '####'],
    'G': ['.###', '#...', '#.##', '#..#', '.###'],
    'H': ['#..#', '#..#', '####', '#..#', '#..#'],
    'I': ['###', '.#.', '.#.', '.#.', '###'],
    'L': ['#...', '#...', '#...', '#...', '####'],
    'M': ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
    'N': ['#..#', '##.#', '#.##', '#..#', '#..#'],
    'O': ['.##.', '#..#', '#..#', '#..#', '.##.'],
    'R': ['###.', '#..#', '###.', '#.#.', '#..#'],
    'T': ['###', '.#.', '.#.', '.#.', '.#.'],
    'U': ['#..#', '#..#', '#..#', '#..#', '.##.'],
    '*': ['.#.', '###', '.#.'],
}


def text_mask(text, font, unit, gap=1):
    rows = len(next(iter(font.values())))
    width = sum(len(font[ch][0]) for ch in text) + gap * (len(text) - 1)
    mask = Image.new('L', (width * unit, rows * unit), 0)
    draw = ImageDraw.Draw(mask)
    cx = 0
    for ch in text:
        glyph = font[ch]
        oy = (rows - len(glyph)) // 2
        for y, row in enumerate(glyph):
            for x, cell in enumerate(row):
                if cell == '#':
                    draw.rectangle([(cx + x) * unit, (oy + y) * unit, (cx + x + 1) * unit - 1, (oy + y + 1) * unit - 1], fill=255)
        cx += len(glyph[0]) + gap
    return mask


def gradient(size, stops):
    w, h = size
    img = Image.new('RGBA', size)
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        for i in range(len(stops) - 1):
            if stops[i][0] <= t <= stops[i + 1][0]:
                a, ca = stops[i]
                b, cb = stops[i + 1]
                k = (t - a) / max(1e-6, b - a)
                c = tuple(int(ca[j] + (cb[j] - ca[j]) * k) for j in range(3))
                break
        for x in range(w):
            px[x, y] = c + (255,)
    return img


def dilate(mask, radius):
    return mask.filter(ImageFilter.MaxFilter(radius * 2 + 1))


def styled_word(text, font, unit, fill_stops, outline, shade, outline_px, glow=None):
    mask = text_mask(text, font, unit)
    pad = outline_px + unit * 2
    w, h = mask.size[0] + pad * 2, mask.size[1] + pad * 2 + unit
    base = Image.new('L', (w, h), 0)
    base.paste(mask, (pad, pad))
    canvas = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    if glow:
        halo = dilate(base, unit).filter(ImageFilter.GaussianBlur(unit * 1.6))
        glow_layer = Image.new('RGBA', (w, h), glow[:3] + (0,))
        glow_layer.putalpha(halo.point(lambda v: int(v * glow[3])))
        canvas = Image.alpha_composite(canvas, glow_layer)
    # 3B gölge: harf, bir birim aşağı kaydırılmış koyu kopyanın üstünde durur.
    extrude = Image.new('L', (w, h), 0)
    extrude.paste(base, (0, unit))
    from PIL import ImageChops
    body = ImageChops.lighter(base, extrude)
    edge = dilate(body, outline_px)
    canvas = Image.alpha_composite(canvas, Image.composite(Image.new('RGBA', (w, h), outline + (255,)), Image.new('RGBA', (w, h), (0, 0, 0, 0)), edge))
    canvas = Image.alpha_composite(canvas, Image.composite(Image.new('RGBA', (w, h), shade + (255,)), Image.new('RGBA', (w, h), (0, 0, 0, 0)), extrude))
    face = gradient((w, h), fill_stops)
    canvas = Image.alpha_composite(canvas, Image.composite(face, Image.new('RGBA', (w, h), (0, 0, 0, 0)), base))
    # Üst kenarda ince parlak çizgi.
    shine = ImageChops_offset(base, unit // 2)
    canvas = Image.alpha_composite(canvas, Image.composite(Image.new('RGBA', (w, h), (255, 255, 255, 70)), Image.new('RGBA', (w, h), (0, 0, 0, 0)), shine))
    return canvas.crop(canvas.getbbox())


def ImageChops_offset(mask, dy):
    # Harfin yalnızca üst şeridi: maske - aşağı kaydırılmış maske.
    from PIL import ImageChops
    shifted = Image.new('L', mask.size, 0)
    shifted.paste(mask, (0, dy))
    return ImageChops.subtract(mask, shifted)


GOLD = [(0.0, (255, 246, 214)), (0.38, (255, 216, 110)), (0.7, (242, 176, 52)), (1.0, (196, 118, 28))]


def build_logo():
    word = styled_word('ATEMINGO', BIG, 8, GOLD, (38, 20, 6), (118, 62, 14), 4, glow=(255, 190, 80, 0.55))
    # 1.20+ : doku 512x128 (2x); oyun üst 512x88 alanını çizer. Yazıyı alt tarafa yaslayarak
    # ana menüde biraz daha aşağıda ve butonlara daha dengeli durmasını sağlıyoruz.
    modern = Image.new('RGBA', (512, 128), (0, 0, 0, 0))
    fit = word.copy()
    fit.thumbnail((500, 74), Image.NEAREST)
    modern.paste(fit, ((512 - fit.width) // 2, 88 - fit.height), fit)
    save(modern, 'logo_modern.png')

    # 1.8-1.19 : logo 274x44 (2x: 548x88) iki parçaya bölünür; parça 1 (0,0), parça 2 (0,90).
    wide = Image.new('RGBA', (548, 88), (0, 0, 0, 0))
    fit = word.copy()
    fit.thumbnail((520, 74), Image.NEAREST)
    wide.paste(fit, ((548 - fit.width) // 2, 88 - fit.height), fit)
    legacy = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
    legacy.paste(wide.crop((0, 0, 310, 88)), (0, 0))
    legacy.paste(wide.crop((310, 0, 548, 88)), (0, 90))
    save(legacy, 'logo_legacy.png')

    sub = styled_word('*CLIENT*', SMALL, 4, [(0.0, (255, 255, 255)), (1.0, (200, 214, 230))], (18, 22, 30), (70, 80, 96), 2)
    # Modern: alt yazı 128x16 tam genişlikte ve ortalı çizilir (2x: 256x32).
    edition = Image.new('RGBA', (256, 32), (0, 0, 0, 0))
    fit = sub.copy()
    fit.thumbnail((240, 26), Image.NEAREST)
    edition.paste(fit, ((256 - fit.width) // 2, 32 - fit.height), fit)
    save(edition, 'edition_modern.png')
    # 1.13-1.19: dokunun yalnız sol üst 98x14'ü (2x: 196x28) çizilir; içerik oraya ortalanır.
    old = Image.new('RGBA', (256, 32), (0, 0, 0, 0))
    fit = sub.copy()
    fit.thumbnail((188, 24), Image.NEAREST)
    old.paste(fit, ((196 - fit.width) // 2, 28 - fit.height), fit)
    save(old, 'edition_legacy.png')
    return word


# ----------------------------------------------------------------- GUI sprites
def panel(w, h, fill_top, fill_bottom, border, highlight):
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        fill = tuple(int(fill_top[i] + (fill_bottom[i] - fill_top[i]) * t) for i in range(4))
        for x in range(w):
            corner = (x in (0, w - 1)) and (y in (0, h - 1))
            if corner:
                continue
            edge = x in (0, w - 1) or y in (0, h - 1)
            if edge:
                px[x, y] = border
            elif y == 1 and highlight:
                px[x, y] = highlight
            else:
                px[x, y] = fill
    return img


def build_widgets():
    save(panel(200, 20, (30, 36, 50, 205), (14, 17, 26, 220), (255, 255, 255, 64), (255, 255, 255, 26)), 'button.png')
    save(panel(200, 20, (64, 56, 40, 225), (30, 25, 16, 235), (255, 214, 120, 255), (255, 240, 200, 60)), 'button_highlighted.png')
    save(panel(200, 20, (22, 22, 28, 130), (14, 14, 18, 140), (255, 255, 255, 26), None), 'button_disabled.png')
    save(panel(200, 20, (10, 12, 18, 190), (16, 19, 28, 200), (255, 255, 255, 46), None), 'slider.png')
    save(panel(200, 20, (14, 16, 24, 205), (22, 26, 36, 215), (255, 255, 255, 80), None), 'slider_highlighted.png')
    save(panel(8, 20, (226, 232, 240, 255), (168, 178, 192, 255), (40, 44, 54, 255), (255, 255, 255, 255)), 'slider_handle.png')
    save(panel(8, 20, (255, 236, 180, 255), (230, 180, 80, 255), (70, 44, 10, 255), (255, 255, 240, 255)), 'slider_handle_highlighted.png')


def build_icon(word):
    icon = Image.open(SOURCE).convert('RGB')
    side = min(icon.size)
    icon = icon.crop(((icon.width - side) // 2, 0, (icon.width + side) // 2, side)).resize((128, 128), Image.LANCZOS).convert('RGBA')
    shade = Image.new('RGBA', (128, 128), (8, 10, 18, 110))
    icon = Image.alpha_composite(icon, shade)
    mark = word.copy()
    mark.thumbnail((116, 40), Image.NEAREST)
    icon.paste(mark, ((128 - mark.width) // 2, (128 - mark.height) // 2), mark)
    save(icon, 'pack.png')


# ----------------------------------------------------------------- inventory
def build_inventory():
    """
    1.12+ tüm sürümlerle uyumlu 2x (512x512) envanter dokusu.
    Koyu cam tarzında, göz yormayan net slotlar + üretim alanının altındaki boş
    bölgede (x=126..170, y=54..79) zarif ATEMINGO LAUNCHER imzası.
    """
    S = 2  # 2x çözünürlük (1 GUI px = 2x2 doku px)
    img = Image.new('RGBA', (256 * S, 256 * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # Ana envanter penceresi: 176x166
    pw, ph = 176 * S, 166 * S
    win = Image.new('RGBA', (pw, ph), (0, 0, 0, 0))
    wpx = win.load()
    for y in range(ph):
        t = y / max(1, ph - 1)
        r = int(28 - 10 * t)
        g = int(34 - 12 * t)
        b = int(48 - 16 * t)
        for x in range(pw):
            # 2px yuvarlatılmış dış köşe
            dist = (x < 3 and y < 3 and x + y < 3) or (x >= pw - 3 and y < 3 and (pw - 1 - x) + y < 3) or \
                   (x < 3 and y >= ph - 3 and x + (ph - 1 - y) < 3) or (x >= pw - 3 and y >= ph - 3 and (pw - 1 - x) + (ph - 1 - y) < 3)
            if dist:
                continue
            outer = x < 2 or x >= pw - 2 or y < 2 or y >= ph - 2
            inner = x in (2, 3, pw - 4, pw - 3) or y in (2, 3, ph - 4, ph - 3)
            if outer:
                wpx[x, y] = (10, 13, 20, 245)
            elif inner:
                wpx[x, y] = (180, 215, 245, 78) if y < 4 else (140, 175, 215, 42)
            else:
                wpx[x, y] = (r, g, b, 232)
    img.alpha_composite(win, (0, 0))

    # Slot çizici: koyu iç dolgu + üst/sol ince gölge + alt/sağ hafif ışık (eşyalar net seçilsin)
    def slot(gx, gy):
        x0, y0 = gx * S, gy * S
        x1, y1 = (gx + 18) * S - 1, (gy + 18) * S - 1
        d.rectangle([x0, y0, x1, y1], fill=(13, 16, 24, 215))
        # Üst ve sol iç gölge
        d.rectangle([x0, y0, x1, y0 + 1], fill=(6, 8, 13, 235))
        d.rectangle([x0, y0, x0 + 1, y1], fill=(6, 8, 13, 235))
        # Alt ve sağ ince çerçeve
        d.rectangle([x0, y1 - 1, x1, y1], fill=(165, 195, 230, 52))
        d.rectangle([x1 - 1, y0, x1, y1], fill=(165, 195, 230, 52))

    # Zırh slotları (4)
    for row in range(4):
        slot(7, 7 + row * 18)

    # Oyuncu önizleme kutusu (25, 7) -> 52x72
    px0, py0, px1, py1 = 25 * S, 7 * S, 77 * S - 1, 79 * S - 1
    d.rectangle([px0, py0, px1, py1], fill=(8, 11, 18, 245))
    d.rectangle([px0, py0, px1, py0 + 1], fill=(4, 6, 10, 255))
    d.rectangle([px0, py0, px0 + 1, py1], fill=(4, 6, 10, 255))
    d.rectangle([px0, py1 - 1, px1, py1], fill=(170, 210, 245, 65))
    d.rectangle([px1 - 1, py0, px1, py1], fill=(170, 210, 245, 65))

    # İkinci el (Offhand) slotu
    slot(76, 61)

    # 2x2 Üretim slotları + sonuç slotu
    for r in range(2):
        for c in range(2):
            slot(97 + c * 18, 17 + r * 18)
    slot(153, 27)

    # Üretim oku (x=136..150, y=31..41)
    arrow_x, arrow_y = 136 * S, 35 * S
    d.rectangle([arrow_x, arrow_y, arrow_x + 18, arrow_y + 3], fill=(225, 200, 135, 190))
    for step in range(7):
        d.line([(arrow_x + 14 + step, arrow_y - 5 + step), (arrow_x + 14 + step, arrow_y + 8 - step)], fill=(242, 206, 110, 215))

    # Ana envanter (3x9)
    for r in range(3):
        for c in range(9):
            slot(7 + c * 18, 83 + r * 18)

    # Hotbar (1x9)
    for c in range(9):
        slot(7 + c * 18, 141)

    # Eski sürümler (1.12-1.18) iksir efekti kutusu: (0, 166) -> 120x32
    ex0, ey0, ex1, ey1 = 0, 166 * S, 120 * S - 1, 198 * S - 1
    d.rectangle([ex0, ey0, ex1, ey1], fill=(20, 25, 36, 225), outline=(160, 195, 230, 70), width=2)

    # Zarif ATEMINGO LAUNCHER imzası — üretim alanının altındaki boş alan (x=126..170, y=57..79)
    # Oyuncunun hiçbir slotunu veya butonunu kapatmaz, düşük parlaklıkta şık bir marka imzası.
    def draw_mini(text, cx, top_y, color):
        m = text_mask(text, SMALL, 2, gap=1)
        x = cx - m.width // 2
        layer = Image.new('RGBA', m.size, color)
        img.paste(layer, (x, top_y), m)

    mark_cx = int(148.5 * S)
    # İnce ayırıcı çizgi
    d.rectangle([128 * S, 57 * S, 169 * S, 57 * S + 1], fill=(242, 201, 76, 55))
    draw_mini('ATEMINGO', mark_cx, 61 * S, (245, 210, 115, 185))
    draw_mini('LAUNCHER', mark_cx, 69 * S, (185, 210, 235, 140))

    save(img, 'inventory.png')


if __name__ == '__main__':
    build_panorama()
    logo = build_logo()
    build_widgets()
    build_icon(logo)
    build_inventory()
