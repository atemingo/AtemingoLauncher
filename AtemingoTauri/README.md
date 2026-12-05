# Atemingo Launcher (Tauri + React)

Modrinth estetiğinde, `.minecraft` klasörünü doğrudan okuyan masaüstü launcher.

## Kurulum

1. [Node.js](https://nodejs.org) (LTS) ve [Rust](https://rustup.rs) kurun. Windows'ta WebView2 gerekir (Windows 10/11'de genelde hazırdır).
2. Proje klasöründe:
   ```bash
   npm install
   ```
3. İkon üretin (Tauri derlemesi `icons/icon.ico` ister). 1024x1024 bir PNG ile:
   ```bash
   npx tauri icon logo.png
   ```
4. Geliştirme modu:
   ```bash
   npm run tauri dev
   ```
5. Exe / installer:
   ```bash
   npm run tauri build
   ```
   Çıktı: `src-tauri/target/release/atemingo-launcher.exe` ve `bundle/` altındaki kurulum dosyaları.

## Yapı

- `src-tauri/src/main.rs`: Rust komutları (`.minecraft` tespiti, sürüm/mod/dünya okuma, mod aç/kapat, Modrinth indirme).
- `src/lib/api.js`: Rust komutlarına JS sarmalayıcıları.
- `src/lib/modrinth.js`: Modrinth API v2 arama ve dosya seçimi.
- `src/components/`: Splash, Sidebar, GlassModal, Skeleton.
- `src/pages/`: Dashboard, Versions, Mods, Discover.
- `atemingo-brand/`: Fabric oyun içi menüsü, FPS/tuş göstergesi ve paylaşılan skin/pelerin modunun kaynağı.

## Oyun menüsü ve kozmetik paylaşımı

- Modu derlemeden launcher'ı paketlemeyin: `atemingo-brand/DERLE.bat` yeni JAR'ı `src-tauri/mods/atemingo-brand.jar` içine kopyalar; Rust derlemesi bu dosyayı launcher'a gömer.
- Oyun menüsünde en altta `AtemingoLauncher` düğmesi görünür. FPS ve WASD/fare göstergelerini bu menüden açıp kapatabilirsiniz.
- Pelerin editörü karakterde görünen dikey 10×16 piksel yüzeyi gösterir; kaydedilen tasarım Minecraft'ın 64×32 pelerin atlasına yerleştirilir. Oyuncu adıyla arama, Mojang profil servisinden güncel skin'i ve varsa resmi pelerini getirir; seçilen görseller yerel kozmetik olarak kaydedilebilir. NameMC katalog sayfaları harici bağlantı olarak açılır; katalog görselleri otomatik içe aktarılmaz.
- Skin PNG boyutu 64×64 veya 64×32 olmalıdır.
- Pelerin ve skin yerelde saklanır ve oyun başlatılırken seçili profile kopyalanır. Kozmetik dosyası veya paylaşım sunucusu varsa gerekli ATEMINGO modu otomatik yüklenir.
- Diğer kullanıcılarla paylaşım için çalışan `friends-server` adresini Ayarlar > Arkadaşlar ve kozmetik paylaşımı bölümüne girin. Yükleme Microsoft hesabı doğrulaması gerektirir; görüntüleme aynı sunucuyu kullanan launcher/mod kullanıcılarına açıktır.
- Sunucu yüklemeleri `friends-server/cosmetics/` altında saklar. Bu klasörü sunucu yedeklerinize dahil edin.

## Bilinen eksikler

- **Oyun başlatma** (`launch_version`) henüz bağlı değil; WPF sürümündeki `GameService` mantığının portlanması gerekir. OYNA düğmesi bu yüzden açık bir hata gösterir.
- Shader **video** arka planı yerine renkli gradyan ve parçacık efekti kullanıldı.
- Modpack (`.mrpack`) içe aktarma bu sürümde yok.
- Modrinth'te bağımlılıklar otomatik kurulmaz.
- Derleme bu ortamda doğrulanamadı; ilk `npm run tauri dev` çıktısını kontrol edin.
