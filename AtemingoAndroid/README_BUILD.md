# Atemingo Launcher Android (`v0.1.0`)

PojavLauncher tabanlı, **Atemingo** temalı, dokunmatik tuş editörlü, klavye/fare destekli ve düşük cihazlarda **30+ FPS** hedefleyen Minecraft Java Edition Android launcher projesi.

## Neler İçeriyor?
- **Paket Adı**: `com.atemingo.launcher` (PojavLauncher ile çakışmadan kurulur)
- **Atemingo Teması**: Koyu gece + buz mavisi (`#0B111A` / `#38BDF8`) arayüz ve Türkçe/İngilizce dil desteği
- **Özel Tuş Editörü**: Oyun içi dokunmatik tuş ekleme, taşıma, boyutlandırma, şeffaflık ve makro tuşları (Pojav Custom Controls)
- **Klavye & Fare Desteği**: USB OTG ve Bluetooth klavye/fare tam desteği
- **30+ FPS Mobil Optimizasyonları**:
  - Zayıf cihazlarda otomatik **540p**, güçlü cihazlarda **720p** çözünürlük ölçekleme
  - **Holy GL4ES (`opengles2`)** varsayılan yüksek uyumluluklu/yüksek FPS renderer
  - **Sustained Performance**, **Alternate SurfaceView** ve **Big Core Affinity** varsayılan açık
  - Düşük RAM'li telefonlar için takılmayı azaltan **G1GC** JVM bayrakları

## APK Nasıl Derlenir?

### Yöntem 1 — GitHub Actions (Önerilen, 5 dakikada hazır APK)
Bu bilgisayardan `dl.google.com` bağlantısı sıfırlandığı için Android SDK/NDK indirmek yerine GitHub Actions üzerinde ücretsiz derleyebilirsin:
1. `AtemingoAndroid` klasörünü yeni bir GitHub deposuna yükle.
2. GitHub'da **Actions → Atemingo Android APK Build → Run workflow** butonuna bas.
3. ~5 dakika sonra `AtemingoLauncher-0.1.0-android.apk` (JRE 8/17/21 + LWJGL3 dahil) Artifacts altından indirmeye hazır olur.

### Yöntem 2 — Bu Bilgisayarda Yerel Derleme
`dl.google.com` erişimi açıldığında (veya Android Studio kurulduğunda):
1. Android SDK Platform 34 ve NDK `25.2.9519653` kur.
2. `AtemingoAndroid` klasöründe çalıştır:
   ```powershell
   .\gradlew.bat :jre_lwjgl3glfw:build
   .\gradlew.bat :app_pojavlauncher:assembleDebug
   ```
3. Çıktı: `app_pojavlauncher\build\outputs\apk\debug\app_pojavlauncher-debug.apk`
