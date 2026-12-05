# Atemingo Launcher

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![Platform](https://img.shields.io/badge/Platforms-Windows%20%7C%20Linux%20%7C%20Android-38BDF8.svg)](https://atemingo.github.io/AtemingoLauncher/)

**Atemingo Launcher**, Windows, Linux ve Android için geliştirilmiş modern, **Liquid Glass** arayüzlü açık kaynaklı Minecraft başlatıcısıdır.

- **Web Sitesi & İndirme:** https://atemingo.github.io/AtemingoLauncher/
- **Sürümler (Releases):** https://github.com/atemingo/AtemingoLauncher/releases

---

## Proje Yapısı

- `AtemingoTauri/` — **Windows & Linux** masaüstü başlatıcı kaynak kodları (Tauri v2 + Rust + React/Vite)
- `AtemingoAndroid/` — **Android** mobil başlatıcı kaynak kodları (Java + Native JNI + Liquid Glass Yatay Arayüz)
- `index.html` & `updates/` — Resmi tanıtım sitesi ve otomatik güncelleme manifesti

> **Önemli Not (Backend):** Arkadaşlar/Sohbet, Yönetici Paneli, Hata Bildirimi ve kimlik doğrulama **backend sunucu kodları bu depoya dahil değildir**; kapalı kaynak olarak ayrı ve özel (private) sunucu ortamında barındırılmaktadır.

---

## Derleme (Build)

### Windows & Linux (`AtemingoTauri`)
```bash
cd AtemingoTauri
npm install
npm run tauri build
```

### Android (`AtemingoAndroid`)
```bash
cd AtemingoAndroid
./gradlew :app_pojavlauncher:assembleRelease
```

---

## Lisans — GNU General Public License v3.0 (GPL-3.0)

Copyright (C) 2026 **Atemingo**

Bu proje **GNU General Public License v3.0 (GPL-3.0)** altında lisanslanmıştır. Tam lisans metni için [LICENSE](LICENSE) dosyasına bakın.

### Lisans Şartları ve Yasal Uyarı
- Bu kaynak kodunu **kullanan, değiştiren veya dağıtan herkes**, yaptığı tüm değişiklikleri **aynı GPL-3.0 lisansı altında açık kaynak olarak yayınlamak zorundadır**.
- Orijinal telif hakkı bildirimleri (`Copyright (C) 2026 Atemingo`) ve lisans metni **kaldırılamaz veya gizlenemez**.
- Kaynak kodunu kapalı kaynak olarak yeniden paketlemek, lisansı ihlal ederek dağıtmak veya izinsiz sahiplenmek **GPL-3.0 ihlalidir** ve telif hakkı sahibi tarafından **yasal yaptırım** uygulanır.
