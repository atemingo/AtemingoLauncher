import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { appWindow, appVersion as readAppVersion, isTauri, onTauriEvent } from './lib/tauri';
import Splash from './components/Splash';
import LoginGate from './components/LoginGate';
import TitleBar from './components/TitleBar';
import CrashReport from './components/CrashReport';
import LaunchSetup from './components/LaunchSetup';
import Dock, { NAV_ORDER } from './components/Dock';
import Palette from './components/Palette';
import AccountModal from './components/AccountModal';
import ChatNotifier from './components/ChatNotifier';
import TooltipLayer from './components/TooltipLayer';
import NewYearCelebration from './components/NewYearCelebration';
import { AnnouncementBar, RemoteGate } from './components/RemoteGate';

// Sayfalar splash tamamlanıp görüntüleneceği zaman kendi parçalarını yükler.
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Profiles = lazy(() => import('./pages/Profiles'));
const Mods = lazy(() => import('./pages/Mods'));
const Discover = lazy(() => import('./pages/Discover'));
const Settings = lazy(() => import('./pages/Settings'));
const Servers = lazy(() => import('./pages/Servers'));
const Friends = lazy(() => import('./pages/Friends'));
const Cape = lazy(() => import('./pages/Cape'));
const Screenshots = lazy(() => import('./pages/Screenshots'));
const MyCard = lazy(() => import('./pages/MyCard'));
const Performance = lazy(() => import('./pages/Performance'));
import { api } from './lib/api';
import { applyTheme, getSettings, saveSettings, hydrateSettingsFromDpapi, clientId, OFFICIAL_SERVER } from './lib/settings';
import { playtimeIdentity, readPlaytime, savePlaytime, readPlaytimeDetails, savePlaytimeSession } from './lib/playtime';
import { claimDaily } from './lib/dailyReward';
import { useWallpaper } from './lib/wallpaper';
import { t, lang } from './lib/i18n';
import { useLaunch } from './hooks/useLaunch';

const pages = { home: Dashboard, versions: Profiles, mods: Mods, discover: Discover, servers: Servers, friends: Friends, cape: Cape, screenshots: Screenshots, card: MyCard, performance: Performance, settings: Settings };
const pageNames = () => ({ home: t('nav.home'), versions: t('nav.profiles'), mods: t('nav.content'), discover: t('nav.modrinth'), servers: t('nav.servers'), friends: t('nav.friends'), cape: t('nav.cape'), screenshots: t('nav.screenshots'), card: t('nav.card'), performance: t('perf.title'), settings: t('nav.settings') });

// Sürüm notları launcher ile birlikte gelir; uzak version.json notlarına bağımlı değildir.
const RELEASE_NOTES = {
  '2.4.2': {
    title: 'LIQUID GLASS MOBİL ARAYÜZ, GERÇEK FPS VE GÜVENLİK',
    tr: [
      'Android için sıfırdan yatay Zalith 2 tarzı mavimsi Liquid Glass arayüz, 4K hareketli video/fotoğraf arka plan (ses aç/kapat + kaldırma) ve oval cam kontrol tuşları eklendi.',
      'Oyun içi sürüklenebilir oval Canlı FPS + 3 çizgili ayarlar düğmesi gerçek Minecraft render FPS değerini gösterecek şekilde güncellendi.',
      'Açık kaynak (GNU GPL-3.0) uyumluluğu, 2 sekmeli sohbet girişi ve genel kararlılık/güvenlik iyileştirmeleri.',
    ],
    en: [
      'Brand-new landscape Liquid Glass UI for Android with 4K animated video/image wallpaper (sound toggle & remove) and oval glass controls.',
      'Added draggable oval in-game Live FPS + menu pill reading real Minecraft render FPS.',
      'Open-source GNU GPL-3.0 release, 2-tab social login/register, and stability & security improvements.',
    ],
  },
  '2.4.1': {
    title: 'BUG FIXES & SECURITY IMPROVEMENTS',
    tr: [
      'Çeşitli hatalar giderildi, kararlılık ve güvenlik iyileştirildi.',
    ],
    en: [
      'Bugs fixed and overall stability & security improved.',
    ],
  },
  '2.4.0': {
    title: '3 ADIMLI ŞİFRE SIFIRLAMA, 1 DK SPAM KORUMASI VE ŞİFRE GÜVENLİĞİ',
    tr: [
      'Şifre sıfırlama ekranı 3 adımlı (1. E-posta → 2. 6 Haneli Kod & Devam Et → 3. Yeni Şifre) sihirbaza yükseltildi.',
      'E-postaların spam olarak algılanmaması için sunucu ve istemci tarafında 1 dakikalık kod gönderim sayacı (cooldown) eklendi.',
      'Tüm sohbet parolaları scrypt+salt, sıfırlama kodları SHA-256 ve yerel oturumlar DPAPI / Keystore ile şifreli korunur.',
    ],
    en: [
      'Upgraded password reset to a clear 3-step wizard (1. Email → 2. 6-Digit Code & Continue → 3. New Password).',
      'Added 60-second anti-spam cooldown timer on both server and clients (Windows, Linux & Android) for reset code emails.',
      'All chat passwords are protected with scrypt+salt, reset codes with SHA-256, and local sessions with DPAPI / Android Keystore.',
    ],
  },
  '2.3.9': {
    title: 'ÖZEL PROFİL FOTOĞRAFI, @KULLANICIADI, E-POSTA ŞİFRE SIFIRLAMA VE GİZLİLİK',
    tr: [
      'Kartım ve Arkadaşlar bölümünden kendi profil fotoğrafını yükleyebilirsin — tüm arkadaşların ekranında ve kartında görünür.',
      'Sohbet hesaplarına Görünen Ad ve benzersiz @kullanıcıadı sistemi eklendi; arkadaş ekleme artık @kullanıcıadı ile çalışır.',
      'Crack / sohbet hesapları için e-posta ile 6 haneli şifre sıfırlama eklendi.',
      'Arkadaşlar gizlilik ayarlarına "Arkadaşlık İsteklerine İzin Ver" ve "Arkadaş Olmayanlardan Mesaj Al" anahtarları eklendi.',
    ],
    en: [
      'Upload your own custom profile photo from My Card or Friends — visible across your card and your friends\' chat lists.',
      'Added Display Name + unique @username handle system for chat accounts; add friends by @username.',
      'Added 6-digit email password reset for social/offline chat accounts.',
      'Added Friends privacy toggles: allow/block friend requests and allow/block DMs from non-friends.',
    ],
  },
  '2.3.8': {
    title: 'DM PROFİL PAYLAŞIMI, OTOMATİK HATA ÇÖZÜCÜ VE JAVA ONARIMI',
    tr: [
      'Profiller/modpackler artık profil içindeki Arkadaşlarla Paylaş sekmesinden tekli veya toplu olarak arkadaşlara DM ile gönderilebilir; DM\'den tek tıkla kurulur.',
      'Ayarlar ve çökme ekranına Otomatik Hata Çözücü eklendi: bozuk/yarım Java (jvm.cfg), eski natives, 0 baytlık indirmeler, options.txt ve yanlış Forge modları tek tıkla onarılır.',
      'Yarım kalan Java indirmelerinden kaynaklanan jvm.cfg hatası otomatik bütünlük kontrolüyle kalıcı olarak çözüldü.',
      'OYUNDA takılma ve playtimeKeyRef hatası giderildi; ATEMINGO Brand modlarına launcher logosu eklendi ve zorunlu texture pack Linux/Windows için sağlamlaştırıldı.',
    ],
    en: [
      'Profiles/modpacks can now be shared directly via DM to one or multiple friends from inside the profile, with one-click install cards in chat.',
      'Added Automatic Error Fixer in Settings and Crash Report: repairs broken/partial Java (jvm.cfg), stale natives, 0-byte downloads, options.txt, and mismatched Forge mods in one click.',
      'Fixed partial Java downloads causing jvm.cfg errors via automatic runtime integrity verification.',
      'Fixed stuck IN-GAME button & playtimeKeyRef error, added launcher logo to all ATEMINGO Brand mods, and hardened mandatory texture pack loading on Linux & Windows.',
    ],
  },
  '2.3.7': {
    title: 'WINDOWS 10 LOCALHOST HATASI OTOMATİK ÇÖZÜMÜ',
    tr: [
      'Windows 10/11 bilgisayarlarda VPN, Proxy, GoodbyeDPI veya Antivirüs Web Kalkanı nedeniyle çıkan tauri.localhost bağlantı hatası otomatik proxy-bypass ile giderildi.',
      'WebView2 önbelleği bozulan bilgisayarlarda launcher bir sonraki açılışta bozuk EBWebView önbelleğini hesaplara dokunmadan otomatik onarır.',
      'Windows kurulum dosyası eksik Microsoft Edge WebView2 Runtime bileşenini kurulum sırasında sessizce ve otomatik yükler.',
    ],
    en: [
      'Fixed tauri.localhost connection errors on Windows 10/11 caused by VPNs, proxies, GoodbyeDPI, or antivirus web shields via automatic proxy bypass.',
      'Added automatic WebView2 self-heal: if the UI fails to load due to a corrupted EBWebView cache, the next launch cleans it automatically without touching accounts.',
      'Windows installer now silently installs missing Microsoft Edge WebView2 Runtime automatically.',
    ],
  },
  '2.3.6': {
    title: 'OTOMATİK GÜNLÜK SERİ, OYNA DÜZELTMESİ VE LİNUX 2.3.6',
    tr: [
      'Günlük seri artık Minecraft\'a girildiğinde otomatik olarak işaretlenir ve DPAPI yedeği sayesinde güncellemelerde asla sıfırlanmaz.',
      'OYNA\'ya basıp hazırlık ekranı geçtikten sonra butonun tekrar OYNA\'ya dönüp "Oyun zaten açık" hatası vermesi giderildi.',
      'Linux (.AppImage ve .deb) ve Android sürümleri de v2.3.6 olarak güncellendi.',
    ],
    en: [
      'Daily streak is now automatically claimed upon entering Minecraft and backed up via DPAPI so it never resets after updates.',
      'Fixed the Play button flashing back to Play after preparation and showing "Game is already running".',
      'Linux (.AppImage & .deb) and Android builds updated to v2.3.6.',
    ],
  },
  '2.3.5': {
    title: 'PC FPS OPTİMİZASYONU VE PARTİKÜL HAFİFLETME',
    tr: [
      'Mobilde 90+ FPS sağlayan partikül, yağmur ve kar optimizasyonu PC sürümündeki zorunlu AtemingoLauncher.zip kaynak paketine de eklendi.',
      'Patlama, yoğun duman, büyü, baloncuk, yağmur ve kar gibi FPS düşüren ağır dokular hafifletilerek çatışma ve yoğun alanlarda daha akıcı oyun performansı sağlandı.',
    ],
    en: [
      'Brought the mobile 90+ FPS particle, rain, and snow texture optimizations to the mandatory PC AtemingoLauncher.zip resource pack.',
      'Lightened heavy explosion, smoke, spell, bubble, rain, and snow textures for noticeably smoother frame rates in combat and busy areas.',
    ],
  },
  '2.3.4': {
    title: 'SUNUCULARIM, OTURUM DÜZELTMESİ VE ARAYÜZ YENİLİKLERİ',
    tr: [
      'Microsoft ve Arkadaşlar oturum süresi dolma hatası giderildi: belirteçler kilitli otomatik yenileme (refresh_token) ile sessizce yenilenir.',
      'Sunucular sayfasına Sunucularım (MyServers) sekmesi eklendi: kendi sunucularını ekle, canlı durumunu gör, sabitle ve tek tıkla direkt bağlan.',
      'Sohbetten Sunucu Daveti kartı, Arkadaş 3B Kozmetik Önizleme, Dock\'ta Hızlı Pelerin Değiştir, Akıllı RAM Öneri ve Özel Tema Rengi eklendi.',
      'Sinematik Yılbaşı açılış ekranı ve yeni yıl kutlama sahnesi yenilendi; oyun içi eski FPS/Keystrokes/Armor HUD kalıntıları tüm 1.21–1.21.11 sürümlerinden temizlendi.',
      'Görülen mesajların çık-gir yapınca tekrar bildirim düşmesi giderildi; Keşfet\'e tüm profilleri isim ve sürümüyle seçme (yalnızca Fabric), Ayarlar\'a modern TR/EN dil seçici eklendi ve tüm çeviri hataları düzeltildi.',
    ],
    en: [
      'Fixed premature Microsoft & Friends session expiration with serialized automatic refresh_token renewal.',
      'Added MyServers tab inside Servers: save your own Minecraft servers, view live status, pin favorites, and direct join in one click.',
      'Added chat Server Invite cards, 3D Friend Cosmetic Preview, Quick Cape Switcher in Dock, Smart RAM Advisor, and Custom Theme Color picker.',
      'Redesigned cinematic New Year splash screen and fireworks celebration overlay; removed leftover in-game FPS/Keystrokes/Armor HUD overlays across all 1.21–1.21.11 mod builds.',
      'Fixed duplicate chat notifications after restarting; upgraded Discover with a profile picker (name & version, Fabric-only), added a modern TR/EN language switcher in Settings, and fixed all TR/EN translation mismatches.',
    ],
  },
  '2.3.3': {
    title: 'ACİL DÜZELTME, ÇİFT TİK VE ANLIK BİLDİRİMLER',
    tr: [
      'Sayfa geçişlerinde oluşan 3B karakter çökme hatası giderildi.',
      'Arkadaşlar sohbetinde gönderilen mesajlara görüldü çift tik (✓✓) eklendi.',
      'Masaüstü, uygulama içi ve oyun içi arkadaş mesaj bildirimlerindeki gecikme ve mesaj atlama sorunu giderildi (artık 2 saniye içinde anında düşer).',
    ],
    en: [
      'Fixed the 3D character viewer crash when switching between pages.',
      'Added double-check read receipts (✓✓) to sent messages in Friends chat.',
      'Fixed desktop, in-app, and in-game chat notification delays and dropped rapid messages (now delivered within ~2 seconds).',
    ],
  },
  '2.3.2': {
    title: 'PELERİN KATALOĞU, DPAPI GÜVENLİK VE YENİ SOHBET',
    tr: [
      '320+ pelerinli çevrimiçi Pelerin Kataloğu, arama, kategori filtresi ve kişisel My Owns Cape arşivi eklendi; seçilen pelerinler tüm Atemingo Launcher kullanıcılarında görünür.',
      'Oyun içi beyaz/çift pelerin hataları giderildi; pelerinler oyun açıkken anlık değiştirilebilir veya çıkarılabilir (1.21–1.21.11 tüm Fabric sürümleri).',
      'Kış teması, özel ATEMINGO menü/envanter kaynak paketi, FPS optimizasyonları ve arayüz ses efektleri eklendi.',
      'Arkadaşlar ve sohbet arayüzü yenilendi: Çevrimiçi/Çevrimdışı gruplama, oynanan sunucu IP gösterimi ve hızlı emoji çubuğu eklendi.',
      'Hesaplar, oturumlar, sohbet geçmişi ve ayarlar Windows Data Protection API (DPAPI) ile şifreleniyor.',
      'Ana sayfaya RGB güncelleme bildirimli sürüm rozeti ve Ayarlar\'a sessiz güncelleme seçeneği eklendi; eski sürümler tek seferde en son sürüme güncellenir.',
    ],
    en: [
      'Added 320+ online Cape Catalog with search, categories, and personal My Owns Cape library; equipped capes sync across all Atemingo Launcher players.',
      'Fixed white/double cape rendering issues; capes update or unequip live in-game across all Fabric 1.21–1.21.11 versions.',
      'Added Winter theme upgrades, custom ATEMINGO menu/inventory resource pack, FPS optimizations, and UI sound effects.',
      'Redesigned Friends & Chat UI with Online/Offline groups, live playing server IP display, and quick emoji bar.',
      'Accounts, sessions, chat history, and settings are now encrypted with Windows Data Protection API (DPAPI).',
      'Added Home screen version badge with animated RGB update indicator and Silent Update toggle in Settings; older versions jump straight to the latest release.',
    ],
  },
  '2.3.1': {
    title: 'YENİ ÖZELLİKLER VE İYİLEŞTİRMELER',
    tr: [
      'Yeni özellikler eklendi ve çeşitli iyileştirmeler yapıldı.',
    ],
    en: [
      'New features and various improvements have been added.',
    ],
  },
  '2.3.0': {
    title: 'KIŞ TEMASI VE PERFORMANS İYİLEŞTİRMELERİ',
    tr: [
      'Kış temasındaki buz desenleri kart sınırlarına alındı; Oyna, Discord ve indirme düğmeleri daha görünür.',
      'Performans modunda karakter önizlemesinin sürekli çizimi durdurularak GPU yükü azaltıldı.',
      'Kış efektleri ve cam paneller hafifletildi; normal modda da daha akıcı çalışır.',
    ],
    en: [
      'Winter frost details now stay within their cards, and Play, Discord, and download buttons are easier to see.',
      'The character preview no longer renders continuously in Performance Mode, reducing GPU usage.',
      'Winter effects and glass panels are lighter for smoother performance in normal mode too.',
    ],
  },
  '2.2.9': {
    title: 'ATEMINGO BRAND PROFİL ADI DÜZELTİLDİ',
    tr: [
      'Profil oluşturma ekranındaki FPS+ adı ATEMINGO BRAND olarak düzeltildi.',
      'ATEMINGO BRAND FPS artırmaz ve FPS sayacı/HUD’u eklemez; uyumlu sürümlerde kozmetik ve ATEMINGO özelliklerini sağlar.',
      'Otomatik güncellemeler yalnızca launcher görünürken ve Minecraft kapalıyken uygulanır.',
    ],
    en: [
      'The misleading FPS+ label in profile creation is now ATEMINGO BRAND.',
      'ATEMINGO BRAND does not boost FPS or add an FPS counter/HUD; it provides cosmetics and ATEMINGO features on supported versions.',
      'Automatic updates are applied only while the launcher is visible and Minecraft is closed.',
    ],
  },
  '2.2.8': {
    title: 'FPS+ PROFİLİ + SÜRÜM GÜVENLİĞİ',
    tr: [
      'Ana sayfadaki karakter artık Kozmetik ekranıyla aynı kayıtlı temel skini kullanıyor.',
      'FPS+ yalnızca ATEMINGO modunun uyumlu ve derlenmiş olduğu Minecraft sürümlerinde sunulur.',
      'Otomatik güncelleme açıkken yeni sürüm kontrolü iki dakikada bir yapılır.',
    ],
    en: [
      'The home character now uses the same saved base skin as the Cosmetics page.',
      'FPS+ is offered only for Minecraft versions with a compatible, built ATEMINGO mod.',
      'Automatic update checks now run every two minutes while the launcher is open.',
    ],
  },
  '2.2.7': {
    title: 'PELERİN ÖNİZLEME VE SKIN GÜNCELLEMELERİ',
    tr: [
      'Pelerin sayfasındaki açılış hatası giderildi; canvas tabanlı pelerin yüklemeleri artık doğru işleniyor.',
      'Ana ekrandaki karakter artık Minecraft profilindeki güncel skini gösteriyor.',
    ],
    en: [
      'Fixed a startup crash on the cape page when loading canvas-based cape previews.',
      'The home character now shows the current Minecraft profile skin instead of an outdated saved skin.',
    ],
  },
  '2.2.6': {
    title: 'GÜNLÜK PELERİNLER + SADELEŞTİRİLMİŞ KOZMETİKLER',
    tr: [
      'Kredi sistemi kaldırıldı; hazır launcher arka planlarının tamamı ücretsiz.',
      'Her gün bir pelerin kazan. Kanatlar, şapkalar, ayakkabılar, çantalar ve evcil hayvanlar kaldırıldı.',
      'Pelerin önizlemesindeki yükleme sırası düzeltildi; pelerinler beyaz görünmemeli.',
    ],
    en: [
      'The credit system is gone; every built-in launcher background is free.',
      'Earn one cape each day. Wings, hats, shoes, bags, and pets have been removed.',
      'Cape preview loading is now sequenced to prevent white capes.',
    ],
  },
  '2.2.5': {
    title: 'TARAYICIDA MICROSOFT GİRİŞİ + KOZMETİK ÇIKARMA',
    tr: [
      'Microsoft girişi artık tarayıcıda cihaz koduyla yapılıyor: launcher içinde beyaz ekranda kalan giriş penceresi kaldırıldı. Kodu açılan Microsoft sayfasına girince launcher kendiliğinden devam eder.',
      'Kozmetikler artık gerçekten çıkarılıyor: şapka, ayakkabı, çanta, pet ve kanat çıkarıldığında sunucudaki eski seçim geri gelmiyor; görünüm anında eski haline dönüyor.',
      'Çıkarma paylaşımla birlikte işlenir: bir parçayı çıkardığında arkadaşlarının oyununda da kaybolur.',
    ],
    en: [
      'Microsoft sign-in now uses a device code in your browser: the in-app window that could stay blank is gone. Enter the code on the Microsoft page and the launcher continues automatically.',
      'Cosmetics can really be removed now: taking off a hat, shoes, bag, pet or wings no longer brings the old server entry back; the look resets instantly.',
      'Removals are shared too: when you take something off, it also disappears in your friends\' game.',
    ],
  },
  '2.2.4': {
    title: 'MASAÜSTÜ BİLDİRİMLERİ + ARKA PLAN MODU',
    tr: [
      'Bildirimler artık gerçek masaüstü bildirimi olarak düşüyor: launcher açık ama ön planda değilken gelen arkadaş mesajı Windows bildirim merkezinde görünür.',
      'Arka plan modu: Ayarlar’dan açtığında launcher penceresi kapansa bile sistem tepsisinde çalışmaya devam eder, bildirimler gelmeyi sürdürür; tepsi simgesine tıklayınca pencere geri açılır.',
      'Ayarlar > Bildirimler bölümünden masaüstü bildirimlerini ve arka plan modunu ayrı ayrı açıp kapatabilirsin.',
      'Kredi güncellemesi: yönetici panelinden geri alınan krediler launcher’ın bir sonraki açılışında bakiyene yansır; bakiye sıfırın altına inmez.',
    ],
    en: [
      'Notifications now arrive as real desktop notifications: when the launcher is open but not in front, a friend message shows up in the Windows notification center.',
      'Background mode: when enabled in Settings, the launcher keeps running in the system tray after you close the window, so notifications keep arriving; click the tray icon to bring the window back.',
      'Settings > Notifications lets you turn desktop notifications and background mode on or off separately.',
      'Credit updates: credits revoked from the admin panel are deducted from your balance the next time the launcher starts; the balance never goes below zero.',
    ],
  },
  '2.2.3': {
    title: 'SATIN ALMA ÖNİZLEMESİ + YENİ PETLER',
    tr: [
      'Katalogda bir parçaya dokunmak artık satın almaz; önce 3B önizleme açılır, satın alma yalnızca “Satın Al” düğmesine basınca olur.',
      'Evcil hayvanlar yeniden çizildi: beyaz gözler, bebekler ve kısa patiler; kurbağa artık geniş gövdesi, tepede kubbe gözleri ve uzun arka bacaklarıyla gerçek bir kurbağa.',
      'Şapkanın iki kez görünmesi düzeltildi: kozmetikler skine boyanmıyor, yalnızca oyunda 3B model olarak çiziliyor.',
      'Şapka, çanta ve ayakkabı dokularındaki renk sızması giderildi; parçalar tek parça ve doğru renkte.',
      'Pelerin takılıyken çanta sırt bölgesinde pelerinin içinden taşmaz.',
      'Eski sürümden kalan boyanmış skin otomatik temizlenir; oyunda iki kat şapka kalmaz.',
      'Şapka fare dönerken artık kafayla birlikte dönüyor; eğilince ve yukarı/aşağı bakınca kafayı takip ediyor.',
      'Pelerin ve kanatlar kendi katmanlarıyla çiziliyor: saydam boşluklar siyah kutuya dönüşmüyor, kanat takılıyken pelerin gizleniyor.',
      'Petler ışınlanmadan yanında yürüyor; launcher açıkken gelen arkadaş mesajı sağ altta bildirim olarak çıkıyor.',
      'Sohbet başlığında arkadaşın çevrimiçi mi, son ne zaman aktif olduğu yazıyor; mesaj bildirimi bilgisayarında saat kayması olsa da düşüyor.',
    ],
    en: [
      'Tapping a catalog item no longer buys it: you get a 3D preview first and the purchase happens only when you press “Buy”.',
      'Pets were rebuilt with white eyes, pupils and short legs; the frog is now a real frog with a wide body, bulging top eyes and long hind legs.',
      'The doubled hat is fixed: cosmetics are no longer baked into the skin, only drawn as 3D models in game.',
      'Colour bleed in hat, bag and shoe textures is gone; each piece keeps a single, correct colour.',
      'A bag no longer pokes through the cape on your back while a cape is worn.',
      'Skins painted by the previous version are cleaned automatically, so no double hats remain in game.',
      'Hats now follow the head when you turn the mouse, look up or down, and while crouching.',
      'Capes and wings render through cutout layers: transparent gaps no longer show as black boxes, and the cape hides itself when wings are worn.',
      'Pets walk beside you without teleporting; a friend message shows a launcher notification in the bottom-right.',
      'The chat header shows whether your friend is online and when they were last active, and message notifications still arrive if your computer clock drifts.',
    ],
  },
  '2.1.15': {
    title: 'YÖNETİCİSİZ GÜNCELLEME + OYUN İÇİ KOZMETİK',
    tr: [
      'Güncellemeler artık yönetici izni istemez; yeni sürüm kullanıcı hesabına sessizce kurulur ve doğrudan yeniden açılır.',
      'Arkadaşın mesaj atınca oyunda olsan bile sağ altta kimin yazdığını gösteren kutu çıkar.',
      'Petler artık yanında 3D olarak gezer; sana yapışmaz, kendi konumundan seni izler.',
      'Kanatlar oyunda görünür; pelerin seçimi kanadı örtmez.',
      'Launcher açıkken kozmetik değiştirirsen oyun kapanmadan saniyeler içinde yansır.',
      'Launcher kurulu arkadaşlar senin pelerinini, kanatlarını, petini; şapkanı, ayakkabını ve çantanı görür.',
      'Kozmetikler kredi ile alınır: şapka 250, ayakkabı/çanta 300, pet 400, kanat 500; bir kez alınır, kalıcıdır.',
    ],
    en: [
      'Updates no longer ask for administrator rights; the new version installs silently for your user and reopens automatically.',
      'When a friend messages you, a card in the bottom-right corner shows who wrote, even while in game.',
      'Pets now roam beside you in 3D; they follow you from their own position instead of sticking to you.',
      'Wings now appear in game; picking a cape no longer hides your wings.',
      'Changing cosmetics while the launcher is open applies in game within seconds, no restart needed.',
      'Friends with the launcher see your cape, wings and pet plus your hat, shoes and bag.',
      'Cosmetics are bought with credits: hat 250, shoes/bag 300, pet 400, wings 500; one-time permanent unlocks.',
    ],
  },
  '2.1.13': {
    title: 'GARDIROP + PAYLAŞIM + KISAYOL ONARIMI',
    tr: [
      'Kredi verilince launcher\'ı kapatmaya gerek yok; bakiye dakikalar içinde kendiliğinden güncellenir.',
      'Gardırop büyüdü: 22 şapka, 12 ayakkabı, 11 çanta, 12 evcil hayvan ve 8 kanat.',
      'Profile sürüklenen kaynak paketi ve shaderlar kendi klasörlerine kurulur; modlarla birlikte gider.',
      'Paylaşım kodu artık tüm modları, kaynak paketlerini, shaderları ve Sodium/VulkanMod ayarlarını taşır.',
      'Bir profilde "İçerik ekle" dersen içerik o profile sormadan kurulur.',
      'Güncellemeden sonra masaüstünde ikinci kısayol oluşmaz; tek kısayol kalır.',
    ],
    en: [
      'No need to restart the launcher after credits are granted; the balance refreshes within a minute.',
      'The wardrobe grew: 22 hats, 12 shoes, 11 bags, 12 pets and 8 wings.',
      'Resource packs and shaders dropped onto a profile go to their own folders and travel with its mods.',
      'Share codes now carry every mod, resource pack, shader plus Sodium/VulkanMod settings.',
      'Pressing "Add content" inside a profile installs into that profile without asking.',
      'Updating no longer leaves a second desktop shortcut; a single shortcut remains.',
    ],
  },
  '2.1.12': {
    title: 'HIZLI AÇILIŞ + TELEFON SOHBETİ',
    tr: [
      'Oyun başlatma artık arayüzü kilitlemiyor; launcher hemen geri dönüyor, oyun arka planda açılıyor.',
      'Microsoft oturumu, natives çıkarma ve Java tespiti önbelleğe alındı; tekrar açılışlar daha hızlı.',
      'Açık profile .jar sürükleyip bırakarak mod kurabilirsin; mods klasörü dışarıdan değişince liste anında yenilenir.',
      'Telefon için sohbet sayfası: aynı hesapla arkadaşlarınla yazışabilirsin.',
      'Modsuz (crack) hesaplarla arkadaş ekleme ve sohbet baştan sona test edildi.',
    ],
    en: [
      'Launching the game no longer blocks the interface; the launcher returns immediately and the game starts in the background.',
      'The Microsoft session, natives extraction and Java detection are cached, so repeat launches are faster.',
      'You can drag and drop a .jar onto the open profile to install a mod; the list refreshes instantly when the mods folder changes externally.',
      'A chat page for phones: sign in with the same account and talk to your friends.',
      'Friend requests and chat with unlicensed (crack) accounts were tested end to end.',
    ],
  },
  '2.1.11': {
    title: 'ÇÖKME EKRANI ONARIMI',
    tr: [
      'Oyun açılamadığında ham günlük artık ana ekranı kaplamıyor; hata tek satır kalıyor, ayrıntı çökme raporunda.',
      'Çökme raporundaki ham günlük isteğe bağlı açılıyor; raporu kopyalayınca günlük de kopyalanıyor.',
      'Fabric\'ın tırnaksız yazdığı eksik bağımlılıklar (ör. yet_another_config_lib_v3) artık Modrinth\'ten bulunup otomatik kuruluyor.',
      'Profil içerik sekmesine mod arama çubuğu geldi; modlar tek tek silinebiliyor ve .jar olarak eklenebiliyor.',
    ],
    en: [
      'When the game fails to start, the raw log no longer floods the home screen; the error stays a single line and details live in the crash report.',
      'The raw log in the crash report is now behind a toggle, and copying the report includes it.',
      'Missing dependencies Fabric prints without quotes (e.g. yet_another_config_lib_v3) are now found on Modrinth and installed automatically.',
      'The profile content tab now has a mod search bar; mods can be deleted individually and added as .jar files.',
    ],
  },
  '2.1.10': {
    title: 'EKSİK MOD OTOMATİK KURULUMU',
    tr: [
      'Çökme ekranı eksik bağımlılık bildirdiğinde launcher gerekli modları kendisi kuruyor; oyunu tekrar açmanız yeterli.',
      'Mod uyumsuzluğu uyarıları artık ham log yerine anlaşılır bulgular olarak gösteriliyor.',
      'CurseForge kaynağı kaldırıldı; Keşfet artık yalnızca Modrinth kullanıyor.',
      'Güncellemeden sonra oluşan bozuk masaüstü kısayolu düzeltildi; panelde premium ve crack hesaplar ayrı etiketlerle görünüyor.',
      'Arkadaş ve paylaşım sunucusu yeni adrese taşındı; yönetim panelinde yaptığın değişiklikler artık launcher\'a anında yansıyor.',
    ],
    en: [
      'When the crash screen reports a missing dependency the launcher installs the required mods itself; just start the game again.',
      'Mod incompatibility warnings now show clear findings instead of the raw log.',
      'The CurseForge source is gone; Discover now uses Modrinth only.',
      'The broken desktop shortcut created after updating is fixed, and the admin panel now labels premium and cracked accounts separately.',
      'The friends and sharing server moved to a new address; changes made in the admin panel now reach the launcher immediately.',
    ],
  },
  '2.1.9': {
    title: 'KISAYOL ONARIMI',
    tr: [
      'Güncellemeden sonra masaüstünde beliren bozuk "AtemingoLauncher" kısayol simgesi düzeltildi; kısayol artık doğru exe ve uygulama ikonunu gösteriyor.',
    ],
    en: [
      'Fixed the broken "AtemingoLauncher" desktop shortcut icon that appeared after updating; the shortcut now points to the correct exe with the app icon.',
    ],
  },
  '2.1.8': {
    title: 'FABRIC MOD KURULUMU',
    tr: [
      'Modlar artık yalnızca Fabric profillerine kurulur; Vanilla profilleri hem arayüzde hem arka uçta korunuyor.',
      'Modpacklar Modrinth üzerinden kuruluyor.',
    ],
    en: [
      'Mods now install only to Fabric profiles; Vanilla profiles are protected in the UI and in the backend.',
      'Modpacks install from Modrinth.',
    ],
  },
  '2.1.7': {
    title: 'PERFORMANS MODU',
    tr: [
      'Yeni Performans modu: cam bulanıklığı ve dekoratif animasyonlar kapanır, arka plan videosu durur.',
      'Her yerden açılır: başlık çubuğundaki ⚡, Ctrl+Shift+P, komut paleti, Ayarlar ve FPS merkezi.',
      'Sayfalar ayrı paketlere bölündü; launcher çok daha hızlı açılıyor ve geçişler hafifledi.',
      'Yalnızca launcher arayüzünü etkiler; oyun ayarlarına ve FPS ayarlarına dokunmaz.',
    ],
    en: [
      'New Performance mode: glass blur and decorative animations turn off and the background video stops.',
      'Open it from anywhere: the ⚡ in the title bar, Ctrl+Shift+P, the command palette, Settings and the FPS centre.',
      'Pages are split into separate chunks, so the launcher opens much faster and switching is lighter.',
      'Affects the launcher UI only; your game settings and FPS settings are untouched.',
    ],
  },
  '2.1.6': {
    title: 'AKILLI ÇÖKME DÜZELTMESİ',
    tr: [
      'Otomatik düzeltme artık yalnızca çökme kaydında adı geçen moda dokunuyor.',
      'Alakasız modlar çökme sonrası devre dışı bırakılmıyor; geri alma düğmesi de korundu.',
      'Mod adı logdan okunamazsa hiçbir mod kapatılmıyor, Modlar sayfası öneriliyor.',
    ],
    en: [
      'Auto-fix now only touches the mod named in the crash report.',
      'Unrelated mods are no longer disabled after a crash; undo still works.',
      'When the log does not name a mod, nothing is disabled and the Mods page is suggested.',
    ],
  },
  '2.1.5': {
    title: 'CANLI SAYAÇ',
    tr: [
      'Launcher artık kullanım bilgisini 5 dakikada bir değil, 1 dakikada bir sunucuya bildiriyor.',
      'Sayaç yalnızca Microsoft hesaplarını değil, misafir ve hesapsız açılışları da sayıyor.',
      'Böylece Discord botundaki "şu an aktif launcher kullanıcısı" sayısı gerçeği gösteriyor.',
    ],
    en: [
      'The launcher now reports usage to the server every minute instead of every five.',
      'The counter covers every open launcher: Microsoft accounts, guests and signed-out sessions.',
      'So the live "active launcher users" count in the Discord bot matches reality.',
    ],
  },
  '2.1.4': {
    title: 'ALTIN TEMA · TEMİZ YÜZEYLER',
    tr: [
      'Yeni varsayılan vurgu rengi: altın. Düğmeler, dock ve vurgular artık altın tonunda.',
      'Cam yüzeyler nötr grafite taşındı; mavimsi ve bulanık renk kirliliği kaldırıldı.',
      'Kenarlar ve kart ayrımı netleşti; okunabilirlik arttı.',
      'Ayarlar > Renk paleti: Altın, Aurora, Ocean, Ember ve Crimson arasında geçiş.',
      'Ana sayfa arka planı daha canlı; fotoğraf üzerindeki perde hafifletildi.',
    ],
    en: [
      'New default accent colour: gold. Buttons, dock and highlights now use gold tones.',
      'Glass surfaces moved to neutral graphite; the bluish, blurry colour cast is gone.',
      'Crisper edges and clearer card separation, with better readability.',
      'Settings > Colour palette: switch between Gold, Aurora, Ocean, Ember and Crimson.',
      'A livelier home backdrop; the overlay on the photo was lightened.',
    ],
  },
  '2.1.0': {
    title: 'LIQUID GLASS + GÜVENLİK',
    tr: [
      'Tasarım: tüm yüzeyler liquid glass — bulanık cam, ışık kenarı ve yumuşak yansımalar.',
      'Güvenlik: doğrulama (authentication), yetkilendirme ve sahiplik (IDOR) kontrolleri sıkılaştırıldı.',
      'Güvenlik: girdi doğrulama, XSS/CSRF koruması ve güvenli oturum çerezi.',
      'Güvenlik: sunucuda CORS izin listesi, HTTPS zorlaması ve güvenlik başlıkları.',
      'Güvenlik: tüm uçlarda hız sınırı ve denetim günlüğü (audit log).',
      'Güvenlik: yükleme doğrulaması (ZIP imzası + boyut) ve dosya adı temizliği.',
      'Güvenlik: küresel hata yakalama; sunucu ve uygulama çökmeleri kayda geçer.',
      'Güvenlik: veri katmanı SQL kullanmaz; her komut şema doğrulamasından geçer (SQL enjeksiyonu yüzeyi yok).',
      'Güvenlik: veritabanı her kayıtta diske senkronlanır ve günlük yedeklenir.',
      'Güvenlik: gizli anahtarlar yalnızca ortam değişkenlerinde; prototip kirletme engeli.',
      'Güvenlik: CI üzerinde bağımlılık taraması (npm audit, cargo audit, gitleaks).',
      'Windows ve Linux aynı güvenlik katmanını paylaşır.',
    ],
    en: [
      'Design: every surface is liquid glass — blurred panes, lit edges and soft reflections.',
      'Security: stricter authentication, authorization and ownership (IDOR) checks.',
      'Security: input validation, XSS/CSRF protection and secure session cookies.',
      'Security: CORS allowlist, HTTPS enforcement and security headers on the server.',
      'Security: rate limiting on every endpoint plus an audit log.',
      'Security: upload validation (ZIP magic bytes + size) and filename sanitising.',
      'Security: global exception handling for both app and server.',
      'Security: the data layer uses no SQL; every command is schema-validated (no SQL injection surface).',
      'Security: the database is fsynced on every save and backed up daily.',
      'Security: secrets stay in environment variables; prototype pollution blocked.',
      'Security: CI dependency scanning (npm audit, cargo audit, gitleaks).',
      'Windows and Linux share the same security layer.',
    ],
  },
  '2.0.0': {
    title: 'BEST UPDATE',
    tr: [
      'Güvenlik: sağ tık menüsü, tarayıcı kısayolları ve geliştirici araçları kapatıldı.',
      'Güvenlik: sıkı CSP, yalnızca HTTPS ve doğrulanmış indirme adresleri.',
      'Güvenlik: hesaplar Windows DPAPI ile şifrelenir; token’lar arayüze hiç gönderilmez.',
      'Güvenlik: kasa %LOCALAPPDATA%’da; DPAPI + uygulama entropy ile korunur.',
      'Güvenlik: arkadaş sunucusuna hesap token’ı yerine kısa ömürlü oturum anahtarı gider.',
      'Güvenlik: Microsoft girişinde state doğrulaması ve yalnızca Microsoft alan adları.',
      'Güvenlik: Java PATH kaçırma ve zararlı JVM seçeneklerine karşı koruma.',
      'Paylaşım kodları: pelerin, skin ve profili AT-XXXX-XXXX koduyla paylaş.',
      'Nişangah Stüdyosu: kendi crosshair’ini çiz, kaydet ve oyunda kullan.',
      'Profillere .jar mod ekleme, mod güncelleme merkezi ve FPS Merkezi.',
      'Çökme ekranında tek tıkla otomatik düzeltme.',
      'Yeni bento ana sayfa, 4K arka plan ve yenilenen dock.',
      'Kartım: başarımlar ve günlük ödüller.',
      'Canlı sunucu durumu ve arkadaşlarla sohbet.',
    ],
    en: [
      'Security: right-click menu, browser shortcuts and developer tools are disabled.',
      'Security: strict CSP, HTTPS-only endpoints and verified downloads.',
      'Security: accounts are encrypted with Windows DPAPI; tokens never reach the UI.',
      'Security: the vault lives in %LOCALAPPDATA% with DPAPI + application entropy.',
      'Security: the friend server receives a short-lived session key, not the account token.',
      'Security: OAuth state validation and Microsoft-only navigation during sign-in.',
      'Security: protection against Java PATH hijacking and malicious JVM options.',
      'Share codes: share a cape, skin or profile with an AT-XXXX-XXXX code.',
      'Crosshair Studio: draw, save and use your own crosshair.',
      'Add .jar mods to profiles, mod update center and FPS Center.',
      'One-click auto-fix on the crash screen.',
      'New bento home, 4K background and refreshed dock.',
      'My Card: achievements and daily rewards.',
      'Live server status and chat with friends.',
    ],
  },
};

const releaseNotes = (version) => {
  const entry = RELEASE_NOTES[version];
  return entry ? (entry[lang()] || entry.tr).join('\n') : null;
};

// "2.0.1" < "2.1.0" gibi sürüm karşılaştırması (sayı olmayan parçalar ayraç sayılır).
const versionLess = (current, minimum) => {
  const a = String(current).split(/[^0-9]+/).filter(Boolean).map(Number);
  const b = String(minimum).split(/[^0-9]+/).filter(Boolean).map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d < 0;
  }
  return false;
};

export default function App() {
  const [splash, setSplash] = useState(true);
  const [page, setPage] = useState('home');
  // Sayfa geçişinde hedef sekme gibi tek seferlik ipuçları burada taşınır.
  const navArgRef = useRef(null);
  const navigateTo = useCallback((next, arg = null) => {
    navArgRef.current = arg;
    setPage(next);
  }, []);
  useEffect(() => {
    navArgRef.current = null;
  }, [page]);
  const [root, setRoot] = useState(null);
  const [profiles, setProfiles] = useState(null);
  const [stats, setStats] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [fading, setFading] = useState(false);
  const [error, setError] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [account, setAccount] = useState(null);
  const playtimeKey = playtimeIdentity(account);
  const playtimeKeyRef = useRef(playtimeKey);
  playtimeKeyRef.current = playtimeKey;
  // Seçili arka plan (hazır sahne veya kendi fotoğrafı) tüm sayfaların gerisinde durur.
  const appWallpaper = useWallpaper(playtimeKey || 'local');
  const activePlaytimeRef = useRef(null);
  const gameRunningRef = useRef(false);
  const pendingLaunchRef = useRef(null);
  const [playtime, setPlaytime] = useState({ seconds: 0, sessions: 0 });
  const [playtimeDetails, setPlaytimeDetails] = useState({ profiles: [], servers: [] });
  const [accountLoaded, setAccountLoaded] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [progress, setProgress] = useState('');
  const [running, setRunning] = useState(false);
  const [update, setUpdate] = useState(null);
  const [celebrateOpen, setCelebrateOpen] = useState(false);
  const [updBusy, setUpdBusy] = useState(false);
  const [whatsNew, setWhatsNew] = useState(null);
  const [modAsk, setModAsk] = useState(() => getSettings().brandMod === null);
  const answerMod = (v) => { saveSettings({ ...getSettings(), brandMod: v }); setModAsk(false); };
  const [crash, setCrash] = useState('');
  const [appVersion, setAppVersion] = useState('');
  const [setup, setSetup] = useState(null);
  const [setupHidden, setSetupHidden] = useState(false);
  // Son okunan panel ayarları önbellekte tutulur: sunucu uykudayken de bakım/
  // minimum sürüm kuralı ilk saniyeden itibaren geçerli olur.
  const [remote, setRemote] = useState(() => {
    try { return JSON.parse(localStorage.getItem('atemingo.remote') || 'null'); } catch { return null; }
  });
  const [annSeen, setAnnSeen] = useState(() => {
    try { return localStorage.getItem('atemingo.announceSeen') || ''; } catch { return ''; }
  });

  useEffect(() => {
    readAppVersion().then((v) => { if (v) setAppVersion(v); });
    if (isTauri()) {
      import('@tauri-apps/api/core').then(({ invoke }) => invoke('webview_ready').catch(() => {})).catch(() => {});
    }
  }, []);

  const onSplashDone = useCallback(() => setSplash(false), []);

  // Launcher açık olduğu sürece dakikada bir kalp atışı: Microsoft, misafir ya da
  // hesapsız fark etmez. Microsoft hesabında ayrıca doğrulanmış ping de gider.
  useEffect(() => {
    const server = getSettings().friendServer || OFFICIAL_SERVER;
    const id = clientId();
    // Sunucu yalnızca Minecraft adı biçimini kabul eder; uymayan ad boş gönderilir.
    const raw = account?.name || '';
    const name = /^[A-Za-z0-9_]{3,16}$/.test(raw) ? raw : '';
    const beat = () => {
      if (account?.kind === 'microsoft') api.launcherPing(server).catch(() => {});
      api.launcherHello(server, id, name, account?.kind === 'microsoft' ? 'microsoft' : 'offline').catch(() => {});
    };
    beat();
    const timer = setInterval(beat, 60 * 1000);
    return () => clearInterval(timer);
  }, [account]);

  // Masaüstü bildirimi ve tepsi ayarları Rust'a yazılır; kapalı pencerede de
  // bildirim izleyicisi bu ayarlarla çalışsın diye her değişiklikte yenilenir.
  useEffect(() => {
    if (!isTauri()) return undefined;
    const sync = () => {
      const s = getSettings();
      api.notifyConfig({
        desktop: s.desktopNotifications !== false,
        background: s.backgroundNotifications === true,
        server: s.friendServer || OFFICIAL_SERVER,
      }).catch(() => {});
    };
    sync();
    addEventListener('settings-change', sync);
    return () => removeEventListener('settings-change', sync);
  }, []);

  // Panelden yayınlanan duyuru, bakım ve minimum sürüm bilgisi 20 saniyede bir
  // yenilenir; pencere öne gelince ve ayarlar değişince hemen çekilir.
  const pullRemote = useCallback(() => {
    api.serverConfig(getSettings().friendServer || OFFICIAL_SERVER)
      .then((c) => {
        setRemote(c);
        try { localStorage.setItem('atemingo.remote', JSON.stringify(c)); } catch {}
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    pullRemote();
    const id = setInterval(pullRemote, 20000);
    const onVisible = () => { if (!document.hidden) pullRemote(); };
    addEventListener('focus', pullRemote);
    addEventListener('settings-change', pullRemote);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      removeEventListener('focus', pullRemote);
      removeEventListener('settings-change', pullRemote);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [pullRemote]);

  // Oyun çökünce nedenini göster. Yeni arka uç, logdan çıkarılan mod adlarını da yollar.
  useEffect(() => {
    let unlisten;
    onTauriEvent('game-crash', (e) => {
      const raw = String(e.payload);
      let parsed = null;
      try {
        const value = JSON.parse(raw);
        if (value && typeof value === 'object') parsed = value;
      } catch {
        parsed = null;
      }
      setCrash(
        parsed
          ? {
              text: String(parsed.text || ''),
              log: typeof parsed.log === 'string' ? parsed.log : '',
              mods: Array.isArray(parsed.mods) ? parsed.mods.map(String) : [],
              required: Array.isArray(parsed.required)
                ? parsed.required
                    .filter((item) => item && typeof item === 'object' && item.id)
                    .map((item) => ({ id: String(item.id), name: String(item.name || ''), version: item.version ? String(item.version) : null }))
                : [],
            }
          : { text: raw, log: '', mods: [], required: [] },
      );
    }).then((f) => (unlisten = f));
    return () => unlisten?.();
  }, []);

  // Oyun açık/kapalı olayları ve güncelleme kontrolü.
  useEffect(() => {
    let unlisten;
    let checkForUpdate = () => {};
    onTauriEvent('game-state', (e) => {
      const now = Date.now();
      if (e.payload === 'running') {
        gameRunningRef.current = true;
        setRunning(true);
        try {
          if (playtimeKeyRef.current) claimDaily(playtimeKeyRef.current);
          if (!activePlaytimeRef.current && playtimeKeyRef.current) {
            const identity = playtimeKeyRef.current;
            const session = pendingLaunchRef.current;
            pendingLaunchRef.current = null;
            const saved = readPlaytime(identity);
            const next = { ...saved, sessions: saved.sessions + 1 };
            savePlaytime(identity, next);
            activePlaytimeRef.current = { identity, startedAt: now, baseSeconds: saved.seconds, sessions: next.sessions, session };
            setPlaytime(next);
          }
        } catch {}
      } else {
        const wasRunning = gameRunningRef.current;
        gameRunningRef.current = false;
        setRunning(false);
        try {
          const active = activePlaytimeRef.current;
          if (active) {
            const next = {
              seconds: active.baseSeconds + Math.max(0, Math.floor((now - active.startedAt) / 1000)),
              sessions: active.sessions,
            };
            savePlaytime(active.identity, next);
            if (active.identity === playtimeKeyRef.current) setPlaytime(next);
            if (active.session) {
              const details = savePlaytimeSession(active.identity, {
                ...active.session,
                seconds: Math.max(0, Math.floor((now - active.startedAt) / 1000)),
              });
              if (active.identity === playtimeKeyRef.current) setPlaytimeDetails(details);
            }
            activePlaytimeRef.current = null;
          }
        } catch {}
        if (wasRunning) checkForUpdate(false);
      }
    }).then((f) => (unlisten = f));
    // Güncelleme: yeni sürüm varsa arka planda sessizce kurulur (PowerShell gizli, NSIS /S);
    // launcher kendini yeniden başlatır. Açılışta, odaklanınca ve iki dakikada bir kontrol edilir.
    // Eski sürümler ilk açılışta otomatik güncellemeyi kendiliğinden kapatıyordu; o
    hydrateSettingsFromDpapi();
    let disposed = false;
    let installing = false;
    let lastCheck = 0;
    const canUpdate = () => !gameRunningRef.current && document.visibilityState === 'visible';
    const tryAutoInstall = (u) => {
      const cfg = getSettings();
      if (!canUpdate() || installing || !u?.available || cfg.autoUpdate === false || cfg.silentUpdate !== true) return;
      // .deb paketinde sistem kurucusu sürüm başına bir kez açılır.
      try {
        if (u.method === 'deb' && localStorage.getItem('atemingo.debUpdateOpened') === u.version) return;
      } catch {}
      installing = true;
      setUpdBusy(true);
      api.installUpdate(u.url, u.sha1, u.sha256)
        .then(() => {
          try {
            if (u.method === 'deb') localStorage.setItem('atemingo.debUpdateOpened', u.version);
          } catch {}
        })
        .catch(() => {
          // Kurulum başarısız (ağ/izin); bir sonraki kontrolde yeniden denenebilir.
          installing = false;
          setUpdBusy(false);
        });
    };
    checkForUpdate = (first) => {
      if (disposed || !canUpdate()) return;
      lastCheck = Date.now();
      api.checkUpdate().then((u) => {
        if (disposed || !canUpdate()) return;
        setUpdate(u);
        tryAutoInstall(u);
        if (!first) return;
        // Güncellemeden sonra, bu sürüm için yenilikler bir kez gösterilir.
        try {
          const seen = localStorage.getItem('atemingo.seenVersion');
          if (seen === null) localStorage.setItem('atemingo.seenVersion', u.current);
          else if (seen !== u.current) {
            const entry = RELEASE_NOTES[u.current];
            setWhatsNew({
              ...u,
              title: entry ? entry.title : '',
              notes: releaseNotes(u.current) || u.notes,
            });
            localStorage.setItem('atemingo.seenVersion', u.current);
          }
        } catch {}
      }).catch(() => {});
    };
    checkForUpdate(true);
    const updateTimer = setInterval(() => checkForUpdate(false), 2 * 60 * 1000);
    const onFocusUpdate = () => {
      if (Date.now() - lastCheck > 2 * 60 * 1000) checkForUpdate(false);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkForUpdate(false);
    };
    addEventListener('focus', onFocusUpdate);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      clearInterval(updateTimer);
      removeEventListener('focus', onFocusUpdate);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    setPlaytime(readPlaytime(playtimeKey));
    setPlaytimeDetails(readPlaytimeDetails(playtimeKey));
  }, [playtimeKey]);

  useEffect(() => {
    const timer = setInterval(() => {
      const active = activePlaytimeRef.current;
      if (!active) return;
      const next = {
        seconds: active.baseSeconds + Math.max(0, Math.floor((Date.now() - active.startedAt) / 1000)),
        sessions: active.sessions,
      };
      savePlaytime(active.identity, next);
      if (active.identity === playtimeKeyRef.current) setPlaytime(next);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  // Ayar değişince (dil dahil) arayüz yeniden çizilir.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const h = () => setTick((n) => n + 1);
    addEventListener('settings-change', h);
    return () => removeEventListener('settings-change', h);
  }, []);

  // Performans modu: kayıtlı ayarı her çizimde okur; settings-change tick'i yeniler.
  const perfMode = getSettings().perfMode === true;
  const newYearTheme = getSettings().newYearTheme !== false;
  const togglePerfMode = useCallback(() => {
    const s = getSettings();
    saveSettings({ ...s, perfMode: !s.perfMode });
  }, []);

  // Ctrl+Shift+P: performans modunu herhangi bir ekrandan açar/kapatır.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        const s = getSettings();
        saveSettings({ ...s, perfMode: !s.perfMode });
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // Kayıtlı tema, hesap ve kurulum ilerlemesi (Rust tarafından yayınlanır).
  useEffect(() => {
    applyTheme();
    api.account()
      .then((a) => { setAccount(a); setAccountLoaded(true); })
      .catch(() => setAccountLoaded(true));
    let unlisten;
    onTauriEvent('install-progress', (e) => setProgress(String(e.payload))).then((f) => (unlisten = f));
    let unlistenSetup;
    onTauriEvent('launch-setup', (e) => {
      setSetup(e.payload);
    }).then((f) => (unlistenSetup = f));
    return () => { unlisten?.(); unlistenSetup?.(); };
  }, []);

  // Açılışta .minecraft klasörünü bul.
  useEffect(() => {
    (async () => {
      try {
        const d = await api.detect();
        if (!d.exists) {
          setError(t('err.noMinecraft', { path: d.path }));
          return;
        }
        setRoot(d.path);
      } catch (e) {
        setError(String(e));
      }
    })();
  }, []);

  const refreshProfiles = useCallback(async () => {
    try {
      setProfiles(await api.profiles());
    } catch (e) {
      setError(String(e));
    }
  }, []);

  const refreshStats = useCallback(async () => {
    if (!root) return;
    try {
      setStats(await api.stats(root));
    } catch (e) {
      setError(String(e));
    }
  }, [root]);

  // Profilleri arka planda daha seyrek yenile; pencereye dönünce hemen tazele.
  useEffect(() => {
    if (!root) return;
    refreshProfiles();
    refreshStats();
    const id = setInterval(refreshProfiles, 30000);
    return () => clearInterval(id);
  }, [root, refreshProfiles, refreshStats]);

  // Dışarıdan (Explorer/AppData) mod kurulup pencereye dönüldüğünde ya da
  // ana sayfaya geçildiğinde sayaçlar tazelenir.
  useEffect(() => {
    const onFocus = () => {
      refreshProfiles();
      refreshStats();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshProfiles, refreshStats]);

  useEffect(() => {
    if (page === 'home') refreshStats();
  }, [page, refreshStats]);

  // Seçili profil yoksa ya da silindiyse ilk profili seç.
  const selected = profiles?.find((p) => p.id === selectedId) ?? profiles?.[0] ?? null;
  useEffect(() => {
    if (selected && selected.id !== selectedId) setSelectedId(selected.id);
  }, [selected, selectedId]);

  // Panelden gelen kısıtlar: bakım modu oyunu kapatır, eski sürüm güncelleme ister.
  const maintenance = Boolean(remote?.maintenance);
  const minVersion = String(remote?.minVersion || '').trim();
  const needsUpdate = Boolean(minVersion && appVersion && versionLess(appVersion, minVersion));
  const announcement = remote?.announcement;
  const showAnnouncement = Boolean(announcement?.enabled && announcement.text && String(announcement.id) !== annSeen);
  const blocked = maintenance || needsUpdate;

  // Ctrl+K: komut paleti.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // Ctrl+1…9 ve Ctrl+0: menüdeki sayfalara doğrudan geç.
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || !/^[0-9]$/.test(e.key)) return;
      const target = NAV_ORDER[e.key === '0' ? 9 : Number(e.key) - 1];
      if (!target) return;
      e.preventDefault();
      setPage(target);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // Oyun açılınca launcher fade-out ile gizlenir (ayara göre küçültülür).
  // Oyun açık: arayüz "OYUNDA" gösterir, tüm launcher animasyonları ve 3B çizim durur
  // ki GPU/CPU tamamen Minecraft'a kalsın.
  useEffect(() => {
    document.documentElement.dataset.game = running ? '1' : '0';
    window.dispatchEvent(new Event('atemingo:game-running'));
  }, [running]);

  // Oyun açılınca launcher açık kalır (ayar açıksa küçültülür).
  // Rust komutu Ok döndüğü anda oyun süreci başlamıştır; game-state olayını beklemeden
  // running=true yapılır ki buton arada tekrar "OYNA"ya dönüp "zaten açık" hatası vermesin.
  const onLaunched = useCallback(() => {
    gameRunningRef.current = true;
    setRunning(true);
    try {
      if (playtimeKeyRef.current) claimDaily(playtimeKeyRef.current);
    } catch {}
    refreshProfiles();
    if (getSettings().closeOnLaunch) appWindow()?.minimize();
  }, [refreshProfiles]);

  const { loading, error: launchError, launch: launchRaw } = useLaunch(root, onLaunched);

  // Hazırlık ekranı, başlatma bitince (ya da iptal edilince) kapanır.
  useEffect(() => {
    if (loading) return;
    setSetup(null);
    setSetupHidden(false);
  }, [loading]);

  const cancelSetup = useCallback(() => {
    setSetup(null);
    setSetupHidden(false);
    api.cancelLaunch().catch(() => {});
  }, []);
  const launch = async (id, server) => {
    if (blocked) {
      setError(t('rm.blocked'));
      return false;
    }
    setProgress('');
    setSetup(null);
    setSetupHidden(false);
    const profile = profiles?.find((item) => item.id === id);
    pendingLaunchRef.current = profile
      ? {
          profileId: profile.id,
          profileName: profile.name,
          version: profile.mc_version,
          server: String(server || '').trim(),
        }
      : null;
    const started = await launchRaw(id, server);
    if (!started) pendingLaunchRef.current = null;
    return started;
  };

  const actions = useMemo(
    () => [
      ...Object.entries(pageNames()).map(([id, name]) => ({ label: name, hint: t('palette.page'), run: () => setPage(id) })),
      { label: t('act.refreshProfiles'), hint: t('palette.action'), run: refreshProfiles },
      { label: t('act.refreshStats'), hint: t('palette.action'), run: refreshStats },
      { label: t('perf.modeToggle'), hint: t('palette.action'), run: togglePerfMode },
    ],
    [refreshProfiles, refreshStats, togglePerfMode, tick]
  );

  const Page = pages[page];
  // Modlar ve Modrinth seçili profilin klasörüne yazar.
  const contentDir = selected?.dir ?? root;

  return (
    <MotionConfig reducedMotion={perfMode ? 'always' : 'never'}>
    <div className={newYearTheme ? 'winter-theme' : ''}>
      {appWallpaper.url && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: `url("${appWallpaper.url}")`, filter: 'brightness(.5) saturate(.9)' }}
        />
      )}
      {accountLoaded && !account && !splash && <LoginGate onLogin={setAccount} winterTheme={newYearTheme} />}

      <AnimatePresence>
        {splash && (
          <motion.div key="splash" exit={{ opacity: 0 }} transition={{ duration: 0.6 }} className="fixed inset-0 z-[60]">
            <Splash onDone={onSplashDone} winterTheme={newYearTheme} />
          </motion.div>
        )}
      </AnimatePresence>


      <motion.div animate={{ opacity: fading ? 0 : 1 }} transition={{ duration: 0.5 }} className="relative z-10 flex h-screen flex-col">
        <TitleBar
          perfMode={perfMode}
          onTogglePerf={togglePerfMode}
          winterTheme={newYearTheme}
          onCelebrate={() => setCelebrateOpen(true)}
        />

        {showAnnouncement && !blocked && !splash && (
          <AnnouncementBar
            text={announcement.text}
            onClose={() => {
              const id = String(announcement.id);
              setAnnSeen(id);
              try { localStorage.setItem('atemingo.announceSeen', id); } catch {}
            }}
          />
        )}

        <div className="flex min-h-0 flex-1 flex-col">
            {!crash && (launchError || (loading && progress && !setup)) ? (
              <p role="status" className="pointer-events-none fixed right-5 top-12 z-50 line-clamp-3 max-w-md break-words rounded-lg border border-white/10 bg-[#232323]/95 px-3 py-2 text-xs text-zinc-200 shadow-xl">
                {launchError || progress}
              </p>
            ) : null}

        {crash && (
          <CrashReport
            message={crash.text || ''}
            log={crash.log || ''}
            suspects={crash.mods || []}
            required={crash.required || []}
            onClose={() => setCrash('')}
            profile={selected}
            onNavigate={setPage}
            onChanged={refreshProfiles}
          />
        )}

        {modAsk && accountLoaded && !splash && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-[#0f0f0f]/65 p-4">
            <div className="glass w-full max-w-md rounded-2xl p-6">
              <p className="text-lg font-bold">{t('mod.ask')}</p>
              <div className="mt-5 flex gap-3">
                <button onClick={() => answerMod(false)} className="flex-1 rounded-xl bg-white/10 py-2 font-semibold hover:bg-white/20">{t('mod.no')}</button>
                <button onClick={() => answerMod(true)} className="flex-1 rounded-xl bg-[#3B82F6] py-2 font-semibold text-[color:var(--accent-ink)] hover:shadow-[0_0_16px_var(--accent-glow)]">{t('mod.yes')}</button>
              </div>
            </div>
          </div>
        )}

        {whatsNew && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-[#0f0f0f]/65 p-4" onClick={() => setWhatsNew(null)}>
            <div className="glass w-full max-w-md rounded-2xl p-6" onClick={(e) => e.stopPropagation()}>
              <p className="text-lg font-black">{whatsNew.title ? `${whatsNew.title} · v${whatsNew.current}` : t('upd.whatsNew', { v: whatsNew.current })}</p>
              <ul className="mt-3 max-h-[60vh] list-disc space-y-1 overflow-y-auto pl-5 text-sm text-zinc-300">
                {String(whatsNew.notes || '').split(/\r?\n|;\s*/).filter((l) => l.trim()).map((l, i) => (
                  <li key={i}>{l.trim()}</li>
                ))}
              </ul>
              <button onClick={() => setWhatsNew(null)} className="mt-5 w-full rounded-xl bg-[color:var(--accent-a)] py-2 font-semibold text-[color:var(--accent-ink)] hover:brightness-110">
                {t('upd.close')}
              </button>
            </div>
          </div>
        )}

          <main className={`min-h-0 flex-1 ${page === 'home' ? 'overflow-y-auto p-0' : 'overflow-y-auto p-4 pb-28 lg:px-6 lg:pb-28 lg:pt-5'}`}>
            {error && (
              <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                {error}
              </div>
            )}

            {!splash && (
              <AnimatePresence mode="wait">
                <motion.div
                  key={page}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: [0.22, 0.8, 0.24, 1] }}
                  className={page === 'home' ? 'h-full min-h-0' : ''}
                >
                  <Suspense fallback={null}>
                    <Page
                      key={page}
                      rootDir={contentDir}
                      baseDir={root}
                      profiles={profiles}
                      stats={stats}
                      mcVersion={selected?.mc_version}
                      selected={selected}
                      onSelect={setSelectedId}
                      onPlay={launch}
                      loading={loading}
                      running={running}
                      launchError={launchError}
                      onRefresh={refreshStats}
                      onChanged={refreshProfiles}
                      onNavigate={navigateTo}
                      navArg={navArgRef.current}
                      account={account}
                      onAccountClick={() => setAccountOpen(true)}
                      playtime={playtime}
                      playtimeDetails={playtimeDetails}
                      remote={remote}
                      perfMode={perfMode}
                      winterTheme={newYearTheme}
                      onTogglePerf={togglePerfMode}
                      appVersion={appVersion}
                      update={update}
                      updating={updBusy}
                      onInstallUpdate={() => {
                        if (!update?.available || updBusy) return;
                        setUpdBusy(true);
                        api.installUpdate(update.url, update.sha1, update.sha256)
                          .catch(() => setUpdBusy(false));
                      }}
                    />
                  </Suspense>
                </motion.div>
              </AnimatePresence>
            )}
          </main>
        </div>

        <Dock
          page={page}
          onNavigate={setPage}
          onSearch={() => setPaletteOpen(true)}
          account={account}
          onAccountClick={() => setAccountOpen(true)}
          profiles={profiles}
          selected={selected}
          onSelect={setSelectedId}
          onPlay={launch}
          running={running}
          loading={loading}
          appVersion={appVersion}
          hasUpdate={!!update?.available}
          updating={updBusy}
        />
        <NewYearCelebration open={celebrateOpen} onClose={() => setCelebrateOpen(false)} />
      </motion.div>

      {/* Bakım/güncelleme kapısı: başlık çubuğu açık kalır, içerik kapanır. */}
      <AnimatePresence>
        {blocked && !splash && (
          <RemoteGate
            key="remote-gate"
            maintenance={maintenance}
            minVersion={minVersion}
            text={remote?.maintenanceText?.trim()}
            version={appVersion}
            onRetry={pullRemote}
          />
        )}
      </AnimatePresence>

      <AccountModal open={accountOpen} onClose={() => setAccountOpen(false)} account={account} onChanged={setAccount} />

      <Palette open={paletteOpen} onClose={() => setPaletteOpen(false)} actions={actions} />

      <ChatNotifier page={page} onOpen={navigateTo} />

      <TooltipLayer />

      <AnimatePresence>
        {setup && (
          <LaunchSetup
            key="launch-setup"
            setup={setup}
            hidden={setupHidden}
            onHide={() => setSetupHidden(true)}
            onShow={() => setSetupHidden(false)}
            onCancel={cancelSetup}
          />
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}
