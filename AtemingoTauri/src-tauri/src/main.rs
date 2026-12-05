#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use discord_rich_presence::{
    activity::{Activity, Assets, Button, Timestamps},
    DiscordIpc, DiscordIpcClient,
};
use futures::{stream, StreamExt, TryStreamExt};
use reqwest::Client;
use serde::{Deserialize, Serialize};

// Discord Developer Portal'da "ATEMINGO LAUNCHER" adlı uygulamanın Application ID'si.
// Büyük resim anahtarı (Rich Presence > Art Assets): "atemingo" (launcher ikonu)
const DISCORD_APP_ID: &str = "1563643571851231444";

// Etkinlik kartındaki iki düğme (Discord en fazla 2 tane gösterir).
const DISCORD_INVITE: &str = "https://discord.gg/jknhMGrrVG";
const DOWNLOAD_URL: &str = "https://atemingo.github.io/AtemingoLauncher/";

fn activity_buttons<'a>() -> Vec<Button<'a>> {
    vec![
        Button::new("Launcher'ı indir", DOWNLOAD_URL),
        Button::new("Discord'a katıl", DISCORD_INVITE),
    ]
}

// Discord durumu: launcher açıkken "Launcher'da", oyun açıkken "Sürüm X".
enum RpcMsg {
    Launcher,
    Game { mc: String, started: i64 },
}

static RPC_TX: std::sync::OnceLock<std::sync::mpsc::Sender<RpcMsg>> = std::sync::OnceLock::new();

fn rpc_send(msg: RpcMsg) {
    if let Some(tx) = RPC_TX.get() {
        let _ = tx.send(msg);
    }
}

// Tek bir Discord bağlantısı arka planda çalışır; Discord kapalıysa 15 sn'de bir yeniden dener.
fn rpc_start() {
    let (tx, rx) = std::sync::mpsc::channel::<RpcMsg>();
    let _ = RPC_TX.set(tx);
    rpc_send(RpcMsg::Launcher);
    std::thread::spawn(move || {
        let launcher_started = now_secs() as i64;
        let mut client: Option<DiscordIpcClient> = None;
        let mut state = RpcMsg::Launcher;
        let mut dirty = true;
        loop {
            match rx.recv_timeout(Duration::from_secs(15)) {
                Ok(msg) => {
                    state = msg;
                    dirty = true;
                }
                Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
                Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => break,
            }
            if client.is_none() {
                if let Ok(mut c) = DiscordIpcClient::new(DISCORD_APP_ID) {
                    if c.connect().is_ok() {
                        client = Some(c);
                        dirty = true;
                    }
                }
            }
            if dirty {
                if let Some(c) = client.as_mut() {
                    let ok = match &state {
                        RpcMsg::Launcher => c
                            .set_activity(
                                Activity::new()
                                    .details("ATEMINGO LAUNCHER")
                                    .state("Launcher'da")
                                    .assets(Assets::new().large_image("atemingo").large_text("ATEMINGO LAUNCHER"))
                                    .timestamps(Timestamps::new().start(launcher_started))
                                    .buttons(activity_buttons()),
                            )
                            .is_ok(),
                        RpcMsg::Game { mc, started } => c
                            .set_activity(
                                Activity::new()
                                    .details("ATEMINGO LAUNCHER")
                                    .state(&format!("Sürüm {mc}"))
                                    .assets(Assets::new().large_image("atemingo").large_text("ATEMINGO LAUNCHER"))
                                    .timestamps(Timestamps::new().start(*started))
                                    .buttons(activity_buttons()),
                            )
                            .is_ok(),
                    };
                    if ok {
                        dirty = false;
                    } else {
                        client = None;
                    }
                }
            }
        }
    });
}
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use sha2::Sha256;
use std::{
    collections::HashMap,
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    process::Command,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};use tauri::{AppHandle, Emitter, Manager};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;

// Aynı anda yalnızca bir Minecraft örneği çalışsın (ikinci açılış dosya çakışması verir).
static GAME_RUNNING: AtomicBool = AtomicBool::new(false);

// Microsoft (Azure) uygulama kimliği: cihaz kodu akışı için.
// Resmi Minecraft istemci kimliği (herkese açık); Azure onayı gerektirmez.
const MS_CLIENT_ID: &str = "00000000402b5328";
const MS_TOKEN_URL: &str = "https://login.live.com/oauth20_token.srf";
const MS_REDIRECT: &str = "https://login.live.com/oauth20_desktop.srf";
const VERSION_MANIFEST: &str = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const JAVA_INDEX: &str =
    "https://piston-meta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json";
const LIB_BASE: &str = "https://libraries.minecraft.net/";
const ASSET_BASE: &str = "https://resources.download.minecraft.net/";

#[derive(Serialize)]
struct MinecraftDir {
    path: String,
    exists: bool,
}

#[derive(Serialize)]
struct VersionInfo {
    id: String,
    kind: String,
    mc_version: String,
    jar_ok: bool,
}

#[derive(Serialize)]
struct ModInfo {
    file: String,
    name: String,
    enabled: bool,
    size: u64,
    icon: Option<String>,
}

#[derive(Serialize)]
struct ModScanResult {
    file: String,
    status: String,
    signals: Vec<String>,
}

#[derive(Serialize)]
struct ModConflictResult {
    file: String,
    mod_id: Option<String>,
    checked: bool,
    issues: Vec<String>,
}

#[derive(Serialize)]
struct WorldInfo {
    name: String,
    modified: u64,
}

#[derive(Serialize)]
struct WorldBackup {
    file: String,
    world: String,
    size: u64,
    created: u64,
}

#[derive(Serialize)]
struct ScreenshotInfo {
    name: String,
    source: String,
    modified: u64,
    size: u64,
}

#[derive(Serialize)]
struct Stats {
    size_bytes: u64,
    mod_total: usize,
    mod_enabled: usize,
    worlds: usize,
}

fn es<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn http() -> Result<Client, String> {
    Client::builder()
        .user_agent("AtemingoLauncher/0.1")
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(60))
        .build()
        .map_err(es)
}

fn http_auth() -> Result<Client, String> {
    Client::builder()
        .user_agent("AtemingoLauncher/0.1")
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(45))
        .build()
        .map_err(es)
}

// Arkadaş sunucusu istekleri: yönlendirme izlenmez, süre sınırı vardır.
fn http_strict() -> Result<Client, String> {
    Client::builder()
        .user_agent("AtemingoLauncher/0.1")
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(30))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(es)
}

// Güncelleme indirmesi: GitHub Releases adresi 302 ile release-assets.githubusercontent.com
// adresine yönlendirir, bu yüzden yalnızca güvenilir alan adlarına giden yönlendirmeler izlenir.
fn update_host_allowed(host: &str) -> bool {
    matches!(
        host,
        "github.com" | "atemingo.github.io" | "release-assets.githubusercontent.com" | "objects.githubusercontent.com"
    )
}

fn http_update() -> Result<Client, String> {
    Client::builder()
        .user_agent("AtemingoLauncher/0.1")
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(120))
        .timeout(Duration::from_secs(600))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 5 {
                return attempt.stop();
            }
            let url = attempt.url();
            let host = url.host_str().unwrap_or("").to_ascii_lowercase();
            if url.scheme() == "https" && update_host_allowed(&host) {
                attempt.follow()
            } else {
                attempt.stop()
            }
        }))
        .build()
        .map_err(es)
}

// Modrinth indirmeleri: yönlendirme izlenmez, uzun okuma süresi tanınır.
fn http_download() -> Result<Client, String> {
    Client::builder()
        .user_agent("AtemingoLauncher/0.1")
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(120))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(es)
}

// Arkadaş sunucusu adresi https olmalı; yalnızca yerel/özel ağda http kabul edilir.
fn check_server_url(base: &str) -> Result<(), String> {
    let url = reqwest::Url::parse(base).map_err(|_| "Arkadaş sunucusu adresi geçersiz".to_string())?;
    if url.username() != "" || url.password().is_some() {
        return Err("Arkadaş sunucusu adresi geçersiz".into());
    }
    let host = url.host_str().unwrap_or("").to_ascii_lowercase();
    let local = host == "localhost"
        || host == "::1"
        || host.parse::<std::net::Ipv4Addr>().map(|ip| ip.is_loopback() || ip.is_private()).unwrap_or(false);
    let ok = url.scheme() == "https" || (url.scheme() == "http" && local);
    if !ok {
        return Err("Arkadaş sunucusu adresi https:// olmalı (yerel ağda http kullanılabilir)".into());
    }
    Ok(())
}

// ---------- Yol yardımcıları ----------

// Launcher'ın sistem klasörlerine yazmasını engeller: webview ele geçirilse bile
// Windows/Program Files gibi yerlere dosya bırakılamaz.
#[cfg(target_os = "windows")]
fn is_protected_path(path: &Path) -> bool {
    if path.parent().is_none() {
        return true; // sürücü kökü (C:\)
    }
    let display = path.to_string_lossy().replace('/', "\\");
    let lower = display.trim_start_matches(r"\\?\").to_ascii_lowercase();
    let mut roots: Vec<String> = ["SystemRoot", "windir", "ProgramFiles", "ProgramFiles(x86)", "ProgramData"]
        .iter()
        .filter_map(|var| std::env::var_os(var))
        .map(|v| PathBuf::from(v).to_string_lossy().to_ascii_lowercase())
        .collect();
    roots.push("c:\\windows".into());
    roots.push("c:\\windows\\system32".into());
    roots
        .iter()
        .filter(|r| !r.is_empty())
        .any(|r| lower == *r || lower.starts_with(&format!("{r}\\")))
}

// Linux/macOS: kök ve sistem dizinleri oyun klasörü olarak seçilemez.
#[cfg(not(target_os = "windows"))]
fn is_protected_path(path: &Path) -> bool {
    if path.parent().is_none() {
        return true;
    }
    const ROOTS: [&str; 17] = [
        "/usr", "/etc", "/bin", "/sbin", "/lib", "/lib64", "/boot", "/sys", "/proc", "/dev", "/var", "/opt",
        // macOS sistem dizinleri: oyun klasörü olarak seçilemez.
        "/system", "/library", "/applications", "/private", "/cores",
    ];
    // macOS dosya sistemi büyük/küçük harf duyarsızdır: karşılaştırma da öyle olmalı.
    let display = path.to_string_lossy().to_ascii_lowercase();
    ROOTS
        .iter()
        .any(|r| display == *r || display.starts_with(&format!("{r}/")))
}

fn root(p: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(p);
    if path.is_dir() {
        let real = fs::canonicalize(&path).unwrap_or_else(|_| path.clone());
        if is_protected_path(&real) {
            return Err("Bu klasöre erişim izinli değil".into());
        }
        Ok(path)
    } else {
        Err(format!("Klasör bulunamadı: {}", path.display()))
    }
}

// Dosya adı tek bir klasör öğesi olmalı; yol ayracı, sürücü, ADS, kontrol karakteri,
// Windows aygıt adı ve sondaki boşluk/nokta reddedilir.
fn safe_file(name: &str) -> Result<&str, String> {
    let stem = name.split('.').next().unwrap_or(name).to_ascii_lowercase();
    let device = matches!(stem.as_str(), "con" | "prn" | "aux" | "nul" | "conin$" | "conout$")
        || (stem.len() == 4
            && (stem.starts_with("com") || stem.starts_with("lpt"))
            && stem.as_bytes()[3].is_ascii_digit());
    let bad = name.is_empty()
        || name.len() > 128
        || name.trim() != name
        || name.ends_with('.')
        || name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || name.chars().any(|c| c.is_control())
        || name.chars().any(|c| matches!(c, ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        || device;
    if bad {
        Err("Geçersiz dosya adı".into())
    } else {
        Ok(name)
    }
}

// Zip/Java manifest göreli yolları: mutlak yol, sürücü ve ".." içeren parça kabul edilmez.
fn safe_rel_path(rel: &str) -> bool {
    !rel.is_empty()
        && rel.len() <= 260
        && !rel.starts_with('/')
        && !rel.starts_with('\\')
        && !rel.chars().any(|c| c.is_control() || c == ':')
        && rel
            .split(|c| c == '/' || c == '\\')
            .all(|seg| !seg.is_empty() && seg != "." && seg != "..")
}

fn classify(id: &str) -> &'static str {
    if id.contains("neoforge") {
        "neoforge"
    } else if id.contains("forge") {
        "forge"
    } else if id.contains("fabric-loader") {
        "fabric"
    } else if id.contains("quilt-loader") {
        "quilt"
    } else {
        "vanilla"
    }
}

fn dir_size(p: &Path) -> u64 {
    let Ok(rd) = fs::read_dir(p) else { return 0 };
    rd.flatten()
        .map(|e| match e.metadata() {
            Ok(m) if m.is_dir() => dir_size(&e.path()),
            Ok(m) => m.len(),
            Err(_) => 0,
        })
        .sum()
}

// ---------- Listeleme komutları ----------

#[tauri::command]
fn detect_minecraft_dir() -> MinecraftDir {
    // Minecraft dosyaları launcher'ın kendi klasöründe tutulur; .minecraft aranmaz.
    let p = data_dir().join("minecraft");
    let _ = fs::create_dir_all(&p);
    MinecraftDir {
        path: p.display().to_string(),
        exists: p.is_dir(),
    }
}

#[tauri::command]
fn list_versions(root_dir: String) -> Result<Vec<VersionInfo>, String> {
    let dir = root(&root_dir)?.join("versions");
    let Ok(rd) = fs::read_dir(&dir) else { return Ok(Vec::new()) };

    let mut out = Vec::new();
    for e in rd.flatten() {
        let id = e.file_name().to_string_lossy().into_owned();
        let Ok(text) = fs::read_to_string(e.path().join(format!("{id}.json"))) else { continue };
        let Ok(v) = serde_json::from_str::<Value>(&text) else { continue };

        let inherits = v.get("inheritsFrom").and_then(|x| x.as_str()).map(str::to_string);
        let jar_ok = inherits.is_some() || e.path().join(format!("{id}.jar")).exists();

        out.push(VersionInfo {
            kind: classify(&id).into(),
            mc_version: inherits.unwrap_or_else(|| id.clone()),
            jar_ok,
            id,
        });
    }

    out.sort_by(|a, b| b.id.cmp(&a.id));
    Ok(out)
}

// Mod ikonları JAR içinden çıkarılır; pahalı olmasın diye dosya boyutu + değişim zamanına göre önbelleklenir.
static MOD_ICON_CACHE: std::sync::OnceLock<std::sync::Mutex<HashMap<String, Option<String>>>> =
    std::sync::OnceLock::new();

fn mod_icon(path: &Path) -> Option<String> {
    let meta = fs::metadata(path).ok()?;
    let stamp = meta
        .modified()
        .ok()
        .and_then(|value| value.duration_since(UNIX_EPOCH).ok())
        .map(|value| value.as_secs())
        .unwrap_or(0);
    let key = format!("{}|{}|{}", path.display(), meta.len(), stamp);
    let cache = MOD_ICON_CACHE.get_or_init(|| std::sync::Mutex::new(HashMap::new()));
    if let Ok(guard) = cache.lock() {
        if let Some(value) = guard.get(&key) {
            return value.clone();
        }
    }
    let icon = read_mod_icon(path);
    if let Ok(mut guard) = cache.lock() {
        if guard.len() > 512 {
            guard.clear();
        }
        guard.insert(key, icon.clone());
    }
    icon
}

fn read_mod_icon(path: &Path) -> Option<String> {
    let file = fs::File::open(path).ok()?;
    let mut archive = zip::ZipArchive::new(file).ok()?;
    let mut mod_id: Option<String> = None;
    let mut icon_name: Option<String> = None;

    if let Ok(mut entry) = archive.by_name("fabric.mod.json") {
        let mut text = String::new();
        if entry.read_to_string(&mut text).is_ok() {
            if let Ok(json) = serde_json::from_str::<Value>(&text) {
                mod_id = json.get("id").and_then(Value::as_str).map(str::to_string);
                icon_name = match json.get("icon") {
                    Some(Value::String(value)) => Some(value.clone()),
                    Some(Value::Object(sizes)) => sizes
                        .iter()
                        .max_by_key(|(size, _)| size.parse::<u32>().unwrap_or(0))
                        .and_then(|(_, value)| value.as_str())
                        .map(str::to_string),
                    _ => None,
                };
            }
        }
    }

    if icon_name.is_none() {
        for manifest in ["META-INF/neoforge.mods.toml", "META-INF/mods.toml"] {
            let Ok(mut entry) = archive.by_name(manifest) else { continue };
            let mut text = String::new();
            if entry.read_to_string(&mut text).is_err() {
                continue;
            }
            for line in text.lines() {
                let line = line.trim();
                if line.is_empty() || line.starts_with('#') {
                    continue;
                }
                let Some((key, value)) = line.split_once('=') else { continue };
                let value = value.trim().trim_matches('"').trim_matches('\'').to_string();
                if value.is_empty() {
                    continue;
                }
                if key.trim() == "logoFile" && icon_name.is_none() {
                    icon_name = Some(value);
                } else if key.trim() == "modId" && mod_id.is_none() {
                    mod_id = Some(value);
                }
            }
            break;
        }
    }

    let mut candidates: Vec<String> = Vec::new();
    if let Some(name) = icon_name {
        if !name.starts_with("http") {
            candidates.push(name);
        }
    }
    candidates.push("icon.png".into());
    candidates.push("logo.png".into());
    candidates.push("pack.png".into());
    if let Some(id) = mod_id.as_deref() {
        let clean = !id.is_empty()
            && id
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.');
        if clean {
            candidates.push(format!("assets/{id}/icon.png"));
            candidates.push(format!("assets/{id}/logo.png"));
        }
    }

    for name in candidates {
        let Ok(mut entry) = archive.by_name(&name) else { continue };
        if entry.size() == 0 || entry.size() > 512 * 1024 {
            continue;
        }
        let mut bytes = Vec::with_capacity(entry.size() as usize);
        if entry.read_to_end(&mut bytes).is_err() {
            continue;
        }
        let mime = if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
            "image/png"
        } else if bytes.starts_with(b"\xff\xd8\xff") {
            "image/jpeg"
        } else if bytes.starts_with(b"GIF8") {
            "image/gif"
        } else if bytes.len() > 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
            "image/webp"
        } else {
            continue;
        };
        return Some(format!("data:{mime};base64,{}", BASE64.encode(&bytes)));
    }
    None
}

#[tauri::command]
fn list_mods(root_dir: String) -> Result<Vec<ModInfo>, String> {
    let dir = root(&root_dir)?.join("mods");
    let Ok(rd) = fs::read_dir(&dir) else { return Ok(Vec::new()) };

    let mut out = Vec::new();
    for e in rd.flatten() {
        let file = e.file_name().to_string_lossy().into_owned();
        let (name, enabled) = if let Some(n) = file.strip_suffix(".jar.disabled") {
            (n.to_string(), false)
        } else if let Some(n) = file.strip_suffix(".jar") {
            (n.to_string(), true)
        } else {
            continue;
        };
        let size = e.metadata().map(|m| m.len()).unwrap_or(0);
        let icon = mod_icon(&e.path());
        out.push(ModInfo { file, name, enabled, size, icon });
    }

    out.sort_by_key(|m| m.name.to_lowercase());
    Ok(out)
}

// Mods klasörü parmak izi: yalnızca dosya adı + boyut + değişim zamanı.
// 2-3 saniyelik yoklamada ikon kopyalamadan değişiklik tespiti sağlar.
#[tauri::command]
fn mods_stamp(root_dir: String) -> Result<String, String> {
    let dir = root(&root_dir)?.join("mods");
    let Ok(rd) = fs::read_dir(&dir) else { return Ok(String::new()) };

    let mut parts = Vec::new();
    for e in rd.flatten() {
        let file = e.file_name().to_string_lossy().into_owned();
        if !file.ends_with(".jar") && !file.ends_with(".jar.disabled") {
            continue;
        }
        let Ok(meta) = e.metadata() else { continue };
        let modified = meta
            .modified()
            .ok()
            .and_then(|value| value.duration_since(UNIX_EPOCH).ok())
            .map(|value| value.as_millis())
            .unwrap_or(0);
        parts.push(format!("{file}:{}:{modified}", meta.len()));
    }
    parts.sort();
    Ok(parts.join("|"))
}

fn inspect_mod_jar(path: &Path, file: String) -> ModScanResult {
    const MAX_ARCHIVE_SIZE: u64 = 300 * 1024 * 1024;
    const MAX_CLASS_SIZE: u64 = 2 * 1024 * 1024;
    const MAX_SCANNED_SIZE: u64 = 64 * 1024 * 1024;

    let unscannable = || ModScanResult {
        file: file.clone(),
        status: "unscannable".into(),
        signals: Vec::new(),
    };
    let Ok(metadata) = fs::metadata(path) else { return unscannable() };
    if metadata.len() > MAX_ARCHIVE_SIZE {
        return unscannable();
    }
    let Ok(archive_file) = fs::File::open(path) else { return unscannable() };
    let Ok(mut archive) = zip::ZipArchive::new(archive_file) else { return unscannable() };

    let sources = [
        "login data",
        "local state",
        "cookies",
        "discord/local storage",
        "discord\\local storage",
        "passwords",
        "credential",
    ];
    let exfiltration = [
        "/api/webhooks",
        "webhook.site",
        "pastebin.com",
        "transfer.sh",
        "grabber",
        "stealer",
    ];
    let mut source_hits = Vec::new();
    let mut exfiltration_hits = Vec::new();
    let mut fractureiser = false;
    let mut scanned_size = 0u64;
    let mut incomplete = false;

    for index in 0..archive.len() {
        let Ok(mut entry) = archive.by_index(index) else { return unscannable() };
        if !entry.name().ends_with(".class") {
            continue;
        }
        if entry.size() > MAX_CLASS_SIZE || scanned_size.saturating_add(entry.size()) > MAX_SCANNED_SIZE {
            incomplete = true;
            break;
        }
        let mut bytes = Vec::with_capacity(entry.size() as usize);
        if entry.read_to_end(&mut bytes).is_err() {
            return unscannable();
        }
        scanned_size = scanned_size.saturating_add(bytes.len() as u64);
        let text = String::from_utf8_lossy(&bytes).to_ascii_lowercase();
        fractureiser |= text.contains("fractureiser");
        source_hits.extend(sources.iter().filter(|signal| text.contains(**signal)).copied());
        exfiltration_hits.extend(exfiltration.iter().filter(|signal| text.contains(**signal)).copied());
    }

    if incomplete {
        return unscannable();
    }
    source_hits.sort_unstable();
    source_hits.dedup();
    exfiltration_hits.sort_unstable();
    exfiltration_hits.dedup();

    let mut signals = Vec::new();
    let status = if fractureiser {
        signals.push("fractureiser-marker".into());
        "high"
    } else if source_hits.len() >= 2 && !exfiltration_hits.is_empty() {
        signals.push("credential-access".into());
        signals.push("data-transfer".into());
        "high"
    } else if !source_hits.is_empty() && !exfiltration_hits.is_empty() {
        signals.push("credential-access".into());
        signals.push("data-transfer".into());
        "review"
    } else {
        "clear"
    };

    ModScanResult { file, status: status.into(), signals }
}

#[tauri::command]
fn scan_mods(root_dir: String) -> Result<Vec<ModScanResult>, String> {
    let base = root(&root_dir)?;
    let mod_dir = base.join("mods");
    let mut results = Vec::new();
    for item in list_mods(root_dir)? {
        let name = safe_file(&item.file)?;
        results.push(inspect_mod_jar(&mod_dir.join(name), item.file));
    }
    Ok(results)
}

fn fabric_mod_metadata(path: &Path) -> Option<(String, Vec<String>, Vec<String>)> {
    const MAX_ARCHIVE_SIZE: u64 = 300 * 1024 * 1024;
    const MAX_METADATA_SIZE: u64 = 512 * 1024;
    let metadata = fs::metadata(path).ok()?;
    if metadata.len() > MAX_ARCHIVE_SIZE {
        return None;
    }
    let file = fs::File::open(path).ok()?;
    let mut archive = zip::ZipArchive::new(file).ok()?;
    let index = archive.file_names().position(|name| name == "fabric.mod.json")?;
    let mut entry = archive.by_index(index).ok()?;
    if entry.size() > MAX_METADATA_SIZE {
        return None;
    }
    let mut bytes = Vec::with_capacity(entry.size() as usize);
    entry.read_to_end(&mut bytes).ok()?;
    let value: Value = serde_json::from_slice(&bytes).ok()?;
    let id = value.get("id")?.as_str()?.to_ascii_lowercase();
    if id.is_empty() {
        return None;
    }
    let keys = |field: &str| -> Vec<String> {
        value
            .get(field)
            .and_then(Value::as_object)
            .map(|dependencies| {
                dependencies
                    .keys()
                    .filter(|key| !matches!(key.as_str(), "minecraft" | "java" | "fabricloader"))
                    .map(|key| key.to_ascii_lowercase())
                    .collect()
            })
            .unwrap_or_default()
    };
    let mut conflicts = keys("breaks");
    conflicts.extend(keys("conflicts"));
    conflicts.sort_unstable();
    conflicts.dedup();
    Some((id, keys("depends"), conflicts))
}

#[tauri::command]
fn check_mod_conflicts(root_dir: String) -> Result<Vec<ModConflictResult>, String> {
    let mod_dir = root(&root_dir)?.join("mods");
    let mods = list_mods(root_dir)?;
    let mut metadata = Vec::new();
    let mut installed = std::collections::HashMap::<String, usize>::new();

    for item in mods.into_iter().filter(|item| item.enabled) {
        let name = safe_file(&item.file)?;
        let parsed = fabric_mod_metadata(&mod_dir.join(name));
        if let Some((id, depends, breaks)) = parsed {
            *installed.entry(id.clone()).or_default() += 1;
            metadata.push((item.file, Some(id), depends, breaks));
        } else {
            metadata.push((item.file, None, Vec::new(), Vec::new()));
        }
    }

    let mut results = Vec::with_capacity(metadata.len());
    for (file, id, depends, breaks) in metadata {
        let mut issues = Vec::new();
        if let Some(id) = id.as_deref() {
            if installed.get(id).copied().unwrap_or_default() > 1 {
                issues.push("duplicate".to_string());
            }
            for dependency in depends {
                if !installed.contains_key(&dependency) {
                    issues.push(format!("missing:{dependency}"));
                }
            }
            for conflict in breaks {
                if installed.contains_key(&conflict) {
                    issues.push(format!("conflict:{conflict}"));
                }
            }
        }
        results.push(ModConflictResult {
            file,
            checked: id.is_some(),
            mod_id: id,
            issues,
        });
    }
    Ok(results)
}

#[tauri::command]
fn toggle_mod(root_dir: String, file: String, enabled: bool) -> Result<(), String> {
    let dir = root(&root_dir)?.join("mods");
    let name = safe_file(&file)?;

    let target = if enabled {
        match name.strip_suffix(".disabled") {
            Some(n) => n.to_string(),
            None => return Ok(()),
        }
    } else if name.ends_with(".jar") {
        format!("{name}.disabled")
    } else {
        return Ok(());
    };

    fs::rename(dir.join(name), dir.join(&target)).map_err(es)
}

// Profil kartından tek tıkla mod ekleme: seçilen .jar profilin mods klasörüne kopyalanır.
// Aynı adlı dosya varsa "-2", "-3" diye numaralanır; mevcut mod ezilmez.
#[tauri::command]
fn import_mod_file(root_dir: String, file_path: String) -> Result<ModInfo, String> {
    const MAX_MOD_SIZE: u64 = 300 * 1024 * 1024;
    ensure_mod_target(&root_dir, "mod")?;
    let dir = root(&root_dir)?.join("mods");
    let src = PathBuf::from(&file_path);
    let file_name = src
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("Dosya adı okunamadı")?
        .to_string();
    if !file_name.to_ascii_lowercase().ends_with(".jar") {
        return Err("Yalnızca .jar uzantılı mod dosyaları eklenebilir.".into());
    }
    let meta = fs::metadata(&src).map_err(|_| "Seçilen mod dosyası bulunamadı.".to_string())?;
    if !meta.is_file() {
        return Err("Seçilen yol bir dosya değil.".into());
    }
    // Uzantı yetmez: JAR gerçekten bir ZIP arşivi mi? Bozuk/yanıltıcı dosyalar kopyalanmaz.
    validate_zip_file(&src, MAX_MOD_SIZE)?;
    fs::create_dir_all(&dir).map_err(es)?;
    let mut target = file_name.clone();
    if dir.join(&target).exists() {
        let stem = file_name.trim_end_matches(".jar").to_string();
        let mut n = 2;
        while dir.join(format!("{stem}-{n}.jar")).exists() {
            n += 1;
        }
        target = format!("{stem}-{n}.jar");
    }
    let dest = dir.join(&target);
    fs::copy(&src, &dest).map_err(es)?;
    audit("mod-import", &target);
    Ok(ModInfo {
        name: target.trim_end_matches(".jar").to_string(),
        file: target,
        enabled: true,
        size: meta.len(),
        icon: mod_icon(&dest),
    })
}

// Profil içerik listesinden mod silme: yalnızca mods klasöründeki jar (veya devre
// dışı .jar.disabled) kaldırılır; alt klasör, dünya, ayar dosyası silinemez.
#[tauri::command]
fn delete_mod(root_dir: String, file: String) -> Result<(), String> {
    let dir = root(&root_dir)?.join("mods");
    let name = safe_file(&file)?;
    if !name.ends_with(".jar") && !name.ends_with(".jar.disabled") {
        return Err("Yalnızca mod dosyaları silinebilir.".into());
    }
    let path = dir.join(name);
    if !path.is_file() {
        return Err("Mod dosyası bulunamadı.".into());
    }
    fs::remove_file(&path).map_err(es)?;
    audit("mod-delete", name);
    Ok(())
}

#[derive(Serialize)]
struct DroppedContent {
    kind: String,
    name: String,
}

// Bir .zip'in kaynak paketi mi shader paketi mi olduğunu içindekilere bakarak
// belirler: shader paketlerinde kökte shaders/ klasörü, kaynak paketlerinde
// pack.mcmeta bulunur.
fn detect_pack_kind(src: &Path) -> Result<&'static str, String> {
    let file = fs::File::open(src).map_err(es)?;
    let mut archive = zip::ZipArchive::new(file).map_err(|_| "Zip arşivi okunamadı".to_string())?;
    let mut meta = false;
    let mut shaders = false;
    let mut assets = false;
    for index in 0..archive.len().min(6000) {
        let Ok(entry) = archive.by_index(index) else { continue };
        let raw = entry.name().replace('\\', "/").to_ascii_lowercase();
        let name = raw.trim_start_matches("./");
        if name.starts_with("shaders/") || name.ends_with(".vsh") || name.ends_with(".fsh") || name.ends_with(".glsl") {
            shaders = true;
        } else if name == "pack.mcmeta" || name.ends_with("/pack.mcmeta") {
            meta = true;
        } else if name.starts_with("assets/minecraft/") || name.starts_with("assets/") {
            assets = true;
        }
    }
    if shaders {
        Ok("shader")
    } else if meta || assets {
        Ok("resourcepack")
    } else {
        Err("Zip içinde kaynak paketi (pack.mcmeta) veya shader (shaders/) bulunamadı".into())
    }
}

fn numbered_file(dir: &Path, file_name: &str) -> String {
    if !dir.join(file_name).exists() {
        return file_name.to_string();
    }
    let path = Path::new(file_name);
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("paket");
    let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
    let mut n = 2;
    loop {
        let candidate = if ext.is_empty() {
            format!("{stem}-{n}")
        } else {
            format!("{stem}-{n}.{ext}")
        };
        if !dir.join(&candidate).exists() {
            return candidate;
        }
        n += 1;
    }
}

// Profil penceresine bırakılan dosya: .jar moda, .zip ise içeriğine göre
// resourcepacks/ veya shaderpacks/ klasörüne kurulur. Kaynak paketi anında
// options.txt'ye de yazılır ki oyunda etkin gelsin.
#[tauri::command]
fn import_content_file(root_dir: String, file_path: String) -> Result<DroppedContent, String> {
    const MAX_PACK_SIZE: u64 = 1024 * 1024 * 1024;
    let base = root(&root_dir)?;
    let src = PathBuf::from(&file_path);
    let file_name = src
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("Dosya adı okunamadı")?
        .to_string();
    let lower = file_name.to_ascii_lowercase();
    if lower.ends_with(".jar") {
        let info = import_mod_file(root_dir, file_path)?;
        return Ok(DroppedContent { kind: "mod".into(), name: info.file });
    }
    if !lower.ends_with(".zip") {
        return Err("Yalnızca .jar, .zip veya .mrpack bırakılabilir.".into());
    }
    validate_zip_file(&src, MAX_PACK_SIZE)?;
    let kind = detect_pack_kind(&src)?;
    let sub = if kind == "shader" { "shaderpacks" } else { "resourcepacks" };
    let dir = base.join(sub);
    fs::create_dir_all(&dir).map_err(es)?;
    let safe_name = safe_file(&file_name)?.to_string();
    let target = numbered_file(&dir, &safe_name);
    fs::copy(&src, dir.join(&target)).map_err(es)?;
    audit("pack-import", &format!("{sub}/{target}"));
    if kind == "resourcepack" {
        // Paket listede de görünsün; oyun ayarı yoksa sessizce geç.
        let _ = enable_resource_pack(&base, &target);
    }
    Ok(DroppedContent { kind: kind.into(), name: target })
}

#[derive(Serialize)]
struct ContentHash {
    file: String,
    sha1: String,
    size: u64,
    kind: String,
    enabled: bool,
}

// Paylaşım kodu için profil içeriğinin parmak izleri: alıcı dosyaları
// Modrinth'te hash ile bulup indirir, böylece adı bilinmeyen jar'lar da gider.
#[tauri::command]
fn content_hashes(root_dir: String) -> Result<Vec<ContentHash>, String> {
    let base = root(&root_dir)?;
    let mut out = Vec::new();
    let mut scan = |sub: &str, kind: &str, mods: bool| -> Result<(), String> {
        let dir = base.join(sub);
        let Ok(entries) = fs::read_dir(&dir) else { return Ok(()) };
        for entry in entries.flatten() {
            if out.len() >= 400 {
                break;
            }
            let Ok(file_type) = entry.file_type() else { continue };
            if !file_type.is_file() {
                continue;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            let lower = name.to_ascii_lowercase();
            let (enabled, supported) = if mods && lower.ends_with(".jar.disabled") {
                (false, true)
            } else if lower.ends_with(".jar") {
                (true, true)
            } else if lower.ends_with(".zip") {
                (true, true)
            } else {
                (true, false)
            };
            if !supported {
                continue;
            }
            // Launcher'ın kendi yazdığı dosyalar paylaşıma girmesin.
            if lower.starts_with("atemingo") {
                continue;
            }
            let Ok(meta) = entry.metadata() else { continue };
            if !meta.is_file() || meta.len() == 0 || meta.len() > 1024 * 1024 * 1024 {
                continue;
            }
            let Ok(bytes) = fs::read(entry.path()) else { continue };
            out.push(ContentHash {
                file: name,
                sha1: hex(&Sha1::digest(&bytes)),
                size: meta.len(),
                kind: kind.to_string(),
                enabled,
            });
        }
        Ok(())
    };
    scan("mods", "mod", true)?;
    scan("resourcepacks", "resourcepack", false)?;
    scan("shaderpacks", "shader", false)?;
    Ok(out)
}

// Paylaşım koduna giren oyun ayarları: Sodium, VulkanMod, Iris ve options.txt.
// Yalnızca bu dosyalar okunur/yazılır; anahtarlar ve oturumlar paylaşılmaz.
const SHARE_CONFIG_FILES: [&str; 8] = [
    "options.txt",
    "config/vulkanmod_settings.json",
    "config/sodium-options.json",
    "config/sodium-extra-options.json",
    "config/sodium-extra.properties",
    "config/iris.properties",
    "config/not-enough-vulkan-options.json",
    "config/not-enough-vulkan.properties",
];

fn share_config_path(dir: &Path, name: &str) -> Option<PathBuf> {
    if !SHARE_CONFIG_FILES.contains(&name) {
        return None;
    }
    let path = dir.join(name.replace('/', std::path::MAIN_SEPARATOR_STR));
    Some(path)
}

#[tauri::command]
fn read_share_configs(root_dir: String) -> Result<HashMap<String, String>, String> {
    let base = root(&root_dir)?;
    let mut out = HashMap::new();
    let mut total = 0usize;
    for name in SHARE_CONFIG_FILES {
        let Some(path) = share_config_path(&base, name) else { continue };
        let Ok(meta) = fs::metadata(&path) else { continue };
        if !meta.is_file() || meta.len() > 256 * 1024 {
            continue;
        }
        let Ok(text) = fs::read_to_string(&path) else { continue };
        total += text.len();
        if total > 512 * 1024 {
            break;
        }
        out.insert(name.to_string(), text);
    }
    Ok(out)
}

#[tauri::command]
fn apply_share_configs(root_dir: String, files: HashMap<String, String>) -> Result<usize, String> {
    let base = root(&root_dir)?;
    let mut written = 0usize;
    let mut total = 0usize;
    for (name, text) in files {
        let Some(path) = share_config_path(&base, &name) else { continue };
        if text.len() > 256 * 1024 {
            continue;
        }
        total += text.len();
        if total > 512 * 1024 {
            break;
        }
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(es)?;
        }
        fs::write(&path, text).map_err(es)?;
        written += 1;
    }
    Ok(written)
}

// Launcher'ın örnek klasöründe düzenleyebileceği dosyalar (şimdilik oyun ayarları).
const EDITABLE_FILES: [&str; 2] = ["options.txt", "options.txt.atemingo-backup"];

fn editable_file(name: &str) -> Result<&str, String> {
    let name = safe_file(name)?;
    if EDITABLE_FILES.contains(&name) {
        Ok(name)
    } else {
        Err("Bu dosya launcher'dan düzenlenemez".into())
    }
}

#[tauri::command]
fn read_instance_text(dir: String, name: String) -> Result<Option<String>, String> {
    let base = root(&dir)?;
    let path = base.join(editable_file(&name)?);
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(path).map(Some).map_err(es)
}

#[tauri::command]
fn write_instance_text(dir: String, name: String, contents: String, backup: bool) -> Result<bool, String> {
    let base = root(&dir)?;
    let name = editable_file(&name)?;
    let path = base.join(name);
    let mut backed_up = false;
    // İlk yazmadan önceki hâli korunur; sonraki yazmalar bu yedeğin üzerine gitmez.
    if backup && path.exists() {
        let bak = base.join(format!("{name}.atemingo-backup"));
        if !bak.exists() {
            fs::copy(&path, &bak).map_err(es)?;
        }
        backed_up = true;
    }
    fs::write(&path, contents.as_bytes()).map_err(es)?;
    Ok(backed_up)
}

#[tauri::command]
fn list_worlds(root_dir: String) -> Result<Vec<WorldInfo>, String> {
    let dir = root(&root_dir)?.join("saves");
    let Ok(rd) = fs::read_dir(&dir) else { return Ok(Vec::new()) };

    let mut out: Vec<WorldInfo> = rd
        .flatten()
        .filter(|e| e.path().join("level.dat").exists())
        .map(|e| {
            let modified = e
                .metadata()
                .and_then(|m| m.modified())
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            WorldInfo {
                name: e.file_name().to_string_lossy().into_owned(),
                modified,
            }
        })
        .collect();

    out.sort_by(|a, b| b.modified.cmp(&a.modified));
    Ok(out)
}

// ---------- Dünya yedekleri ----------

fn backups_dir(root: &Path) -> PathBuf {
    root.join("atemingo-backups")
}

fn add_world_to_zip(
    zip: &mut zip::ZipWriter<fs::File>,
    dir: &Path,
    base: &Path,
    opts: zip::write::SimpleFileOptions,
) -> Result<(), String> {
    let rd = fs::read_dir(dir).map_err(es)?;
    for entry in rd.flatten() {
        let path = entry.path();
        let rel = path.strip_prefix(base).map_err(es)?;
        let name = rel.to_string_lossy().replace('\\', "/");
        let meta = entry.metadata().map_err(es)?;
        if meta.is_dir() {
            zip.add_directory(format!("{name}/"), opts).map_err(es)?;
            add_world_to_zip(zip, &path, base, opts)?;
        } else {
            zip.start_file(name, opts).map_err(es)?;
            let mut f = fs::File::open(&path).map_err(es)?;
            std::io::copy(&mut f, zip).map_err(es)?;
        }
    }
    Ok(())
}

fn make_world_backup(root_dir: &Path, world: &str) -> Result<WorldBackup, String> {
    let world = safe_file(world)?;
    let src = root_dir.join("saves").join(world);
    if !src.join("level.dat").exists() {
        return Err("Dünya bulunamadı".into());
    }
    let dir = backups_dir(root_dir);
    fs::create_dir_all(&dir).map_err(es)?;

    let mut stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let path = loop {
        let candidate = dir.join(format!("{world}-{stamp}.zip"));
        if !candidate.exists() {
            break candidate;
        }
        stamp += 1;
    };

    let out = fs::File::create(&path).map_err(es)?;
    let mut zip = zip::ZipWriter::new(out);
    let opts = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);
    add_world_to_zip(&mut zip, &src, &src, opts)?;
    zip.finish().map_err(es)?;

    Ok(WorldBackup {
        file: path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default(),
        world: world.to_string(),
        size: fs::metadata(&path).map(|m| m.len()).unwrap_or(0),
        created: stamp,
    })
}

#[tauri::command]
fn backup_world(root_dir: String, world: String) -> Result<WorldBackup, String> {
    let root_path = root(&root_dir)?;
    make_world_backup(&root_path, &world)
}

#[tauri::command]
fn list_world_backups(root_dir: String) -> Result<Vec<WorldBackup>, String> {
    let dir = backups_dir(&root(&root_dir)?);
    let Ok(rd) = fs::read_dir(&dir) else { return Ok(Vec::new()) };

    let mut out: Vec<WorldBackup> = rd
        .flatten()
        .filter_map(|e| {
            let file = e.file_name().to_string_lossy().into_owned();
            let stem = file.strip_suffix(".zip")?;
            let (world, stamp) = stem.rsplit_once('-')?;
            let created = stamp.parse::<u64>().ok()?;
            let world = world.to_string();
            Some(WorldBackup {
                size: e.metadata().ok()?.len(),
                file,
                world,
                created,
            })
        })
        .collect();

    out.sort_by(|a, b| b.created.cmp(&a.created));
    Ok(out)
}

// Dünya adı: yol ayracı, "." / "..", baştaki-sondaki boşluk ve Windows'ta yasak karakterler olmaz.
fn safe_world(name: &str) -> Result<&str, String> {
    let ok = !name.is_empty()
        && name.len() <= 64
        && name != "."
        && name != ".."
        && !name.starts_with('.')
        && !name.ends_with('.')
        && !name.ends_with(' ')
        && !name.chars().any(|c| c.is_control() || matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'));
    if ok {
        Ok(name)
    } else {
        Err("Geçersiz dünya adı".into())
    }
}

#[tauri::command]
fn restore_world_backup(root_dir: String, file: String) -> Result<String, String> {
    let file = safe_file(&file)?;
    if !file.to_ascii_lowercase().ends_with(".zip") {
        return Err("Yedek dosyası .zip olmalı".into());
    }
    let root_path = root(&root_dir)?;
    let path = backups_dir(&root_path).join(file);
    if !path.is_file() {
        return Err("Yedek bulunamadı".into());
    }
    let stem = file.strip_suffix(".zip").ok_or("Geçersiz yedek adı")?;
    let (world, _) = stem.rsplit_once('-').ok_or("Geçersiz yedek adı")?;
    let world = safe_world(world)?;

    // Geri yüklemeden önce mevcut dünyayı yedekle: geri dönüş her zaman mümkün olsun.
    let saves = root_path.join("saves");
    let dest = saves.join(world);
    if dest.join("level.dat").exists() {
        make_world_backup(&root_path, world)?;
    }

    // Önce geçici klasöre açılır; bozuk yedek mevcut dünyayı silmez.
    let tmp = saves.join(format!(".restore-{}", std::process::id()));
    let _ = fs::remove_dir_all(&tmp);
    fs::create_dir_all(&tmp).map_err(es)?;
    let f = fs::File::open(&path).map_err(es)?;
    let mut archive = zip::ZipArchive::new(f).map_err(es)?;
    let mut entries = 0usize;
    let mut total = 0u64;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(es)?;
        let Some(rel) = entry.enclosed_name() else { continue };
        if entry.is_dir() {
            fs::create_dir_all(tmp.join(&rel)).map_err(es)?;
            continue;
        }
        if let Some(mode) = entry.unix_mode() {
            if mode & 0o170000 == 0o120000 {
                continue; // sembolik bağlantılar açılmaz
            }
        }
        entries += 1;
        total = total.saturating_add(entry.size());
        if entries > 50_000 || total > 4 * 1024 * 1024 * 1024 {
            let _ = fs::remove_dir_all(&tmp);
            return Err("Yedek dosyası çok büyük".into());
        }
        let out = tmp.join(&rel);
        if let Some(parent) = out.parent() {
            fs::create_dir_all(parent).map_err(es)?;
        }
        let mut target = fs::File::create(&out).map_err(es)?;
        std::io::copy(&mut entry, &mut target).map_err(es)?;
    }
    if !tmp.join("level.dat").exists() {
        let _ = fs::remove_dir_all(&tmp);
        return Err("Yedek geçerli bir dünya içermiyor".into());
    }
    if dest.exists() {
        fs::remove_dir_all(&dest).map_err(es)?;
    }
    fs::rename(&tmp, &dest).map_err(es)?;
    Ok(world.to_string())
}

#[tauri::command]
fn delete_world_backup(root_dir: String, file: String) -> Result<(), String> {
    let file = safe_file(&file)?;
    let path = backups_dir(&root(&root_dir)?).join(file);
    if !path.is_file() {
        return Err("Yedek bulunamadı".into());
    }
    fs::remove_file(path).map_err(es)
}

fn screenshot_dir(path: &Path) -> PathBuf {
    path.join("screenshots")
}

fn screenshot_path(root_dir: &str, base_dir: &str, source: &str, name: &str) -> Result<PathBuf, String> {
    let name = safe_file(name)?;
    if !name.to_ascii_lowercase().ends_with(".png") {
        return Err("Ekran görüntüsü PNG olmalı".into());
    }
    let base = match source {
        "profile" => root(root_dir)?,
        "minecraft" => root(base_dir)?,
        _ => return Err("Geçersiz ekran görüntüsü kaynağı".into()),
    };
    let dir = screenshot_dir(&base).canonicalize().map_err(es)?;
    let path = dir.join(name).canonicalize().map_err(es)?;
    if path.parent() != Some(dir.as_path()) || !path.is_file() {
        return Err("Ekran görüntüsü bulunamadı".into());
    }
    Ok(path)
}

#[tauri::command]
fn list_screenshots(root_dir: String, base_dir: String) -> Result<Vec<ScreenshotInfo>, String> {
    let profile = root(&root_dir)?;
    let base = root(&base_dir)?;
    let mut out = Vec::new();
    for (dir, source) in [(screenshot_dir(&profile), "profile"), (screenshot_dir(&base), "minecraft")] {
        let entries = match fs::read_dir(dir) {
            Ok(entries) => entries,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => continue,
            Err(error) => return Err(es(error)),
        };
        for entry in entries {
            let entry = entry.map_err(es)?;
            let path = entry.path();
            if !path.is_file() || path.extension().and_then(|ext| ext.to_str()).map(|ext| !ext.eq_ignore_ascii_case("png")).unwrap_or(true) {
                continue;
            }
            let metadata = entry.metadata().map_err(es)?;
            let modified = metadata
                .modified()
                .ok()
                .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
                .map(|duration| duration.as_secs())
                .unwrap_or(0);
            out.push(ScreenshotInfo {
                name: entry.file_name().to_string_lossy().into_owned(),
                source: source.to_string(),
                modified,
                size: metadata.len(),
            });
        }
    }
    out.sort_by(|left, right| right.modified.cmp(&left.modified));
    out.truncate(100);
    Ok(out)
}

#[tauri::command]
fn read_screenshot(root_dir: String, base_dir: String, source: String, name: String) -> Result<String, String> {
    let path = screenshot_path(&root_dir, &base_dir, &source, &name)?;
    let metadata = fs::metadata(&path).map_err(es)?;
    if metadata.len() > 8 * 1024 * 1024 {
        return Err("Önizleme için ekran görüntüsü 8 MB'dan küçük olmalı".into());
    }
    let bytes = fs::read(path).map_err(es)?;
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("Dosya geçerli bir PNG değil".into());
    }
    Ok(BASE64.encode(bytes))
}

#[tauri::command]
fn reveal_screenshot(root_dir: String, base_dir: String, source: String, name: String) -> Result<(), String> {
    let path = screenshot_path(&root_dir, &base_dir, &source, &name)?;
    #[cfg(target_os = "windows")]
    let result = hidden(Command::new("explorer.exe").arg(format!("/select,{}", path.display()))).spawn();
    #[cfg(target_os = "macos")]
    let result = Command::new("open").arg(path.parent().ok_or("Ekran görüntüsü klasörü bulunamadı")?).spawn();
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let result = Command::new("xdg-open").arg(path.parent().ok_or("Ekran görüntüsü klasörü bulunamadı")?).spawn();
    result.map(|_| ()).map_err(es)
}

#[tauri::command]
fn dir_stats(root_dir: String) -> Result<Stats, String> {
    let base = root(&root_dir)?;
    let mods = list_mods(root_dir.clone())?;
    let worlds = list_worlds(root_dir)?.len();

    let size_bytes = ["mods", "saves", "resourcepacks", "shaderpacks"]
        .iter()
        .map(|d| dir_size(&base.join(d)))
        .sum();

    Ok(Stats {
        size_bytes,
        mod_total: mods.len(),
        mod_enabled: mods.iter().filter(|m| m.enabled).count(),
        worlds,
    })
}

// ---------- Modrinth indirme ----------

// Modlar ve shaderlar yalnızca Fabric profillerine kurulur; Vanilla profil klasörüne
// yazım arayüzden bağımsız olarak burada da reddedilir.
fn ensure_mod_target(root_dir: &str, kind: &str) -> Result<(), String> {
    if kind != "mod" && kind != "shader" {
        return Ok(());
    }
    let target = Path::new(root_dir);
    if let Some(profile) = load_profiles().into_iter().find(|p| instance_dir(&p.id).as_path() == target) {
        if profile.loader != "fabric" {
            return Err("Modlar yalnızca Fabric profillerine kurulabilir.".into());
        }
    }
    Ok(())
}

#[tauri::command]
async fn download_file(
    root_dir: String,
    url: String,
    filename: String,
    kind: String,
    sha1: Option<String>,
) -> Result<String, String> {
    let parsed = reqwest::Url::parse(&url).map_err(|_| "İndirme adresi geçersiz".to_string())?;
    let host = parsed.host_str().unwrap_or("").to_ascii_lowercase();
    let modrinth = host == "cdn.modrinth.com" || host.ends_with(".cdn.modrinth.com");
    if parsed.scheme() != "https"
        || !parsed.username().is_empty()
        || parsed.password().is_some()
        || !modrinth
    {
        return Err("Yalnızca Modrinth CDN bağlantıları indirilebilir".into());
    }

    let sub = match kind.as_str() {
        "mod" => "mods",
        "resourcepack" => "resourcepacks",
        "shader" => "shaderpacks",
        "modpack" => "modpacks",
        _ => return Err("Bilinmeyen içerik türü".into()),
    };
    ensure_mod_target(&root_dir, &kind)?;

    let name = safe_file(&filename)?;
    let dir = root(&root_dir)?.join(sub);
    fs::create_dir_all(&dir).map_err(es)?;

    let c = http_download()?;
    let mut res = c.get(&url).send().await.map_err(es)?;
    if !res.status().is_success() {
        return Err(format!("İndirme başarısız: {}", res.status()));
    }
    const MAX_DOWNLOAD: u64 = 1024 * 1024 * 1024;
    if res.content_length().unwrap_or(0) > MAX_DOWNLOAD {
        return Err("Dosya çok büyük".into());
    }
    let mut bytes: Vec<u8> = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(es)? {
        if bytes.len() as u64 + chunk.len() as u64 > MAX_DOWNLOAD {
            return Err("Dosya çok büyük".into());
        }
        bytes.extend_from_slice(&chunk);
    }

    if let Some(expected) = sha1 {
        if !hex(&Sha1::digest(&bytes)).eq_ignore_ascii_case(&expected) {
            return Err("SHA1 doğrulaması başarısız, dosya kaydedilmedi".into());
        }
    }
    if kind == "resourcepack" {
        let mut archive = zip::ZipArchive::new(std::io::Cursor::new(&bytes))
            .map_err(|_| "Kaynak paketi ZIP dosyası geçersiz".to_string())?;
        if archive.by_name("pack.mcmeta").is_err() {
            return Err("Kaynak paketinde pack.mcmeta bulunamadı".into());
        }
    }

    let dest = dir.join(name);
    let tmp = dir.join(format!("{name}.part"));
    fs::write(&tmp, &bytes).map_err(es)?;
    fs::rename(&tmp, &dest).map_err(es)?;
    if kind == "resourcepack" {
        enable_resource_pack(Path::new(&root_dir), name)?;
    }

    Ok(dest.display().to_string())
}

// ---------- Hesap (Microsoft / misafir) ----------

#[derive(Serialize, Deserialize, Clone)]
struct Account {
    kind: String, // "microsoft" | "guest"
    name: String,
    uuid: String,
    mc_token: String,
    refresh_token: String,
    #[serde(default)]
    expires_at: u64, // Minecraft erişim belirtecinin bitişi (unix sn); 0 = bilinmiyor
}

// Arayüze yalnızca kimlik bilgisi döner; tokenlar webview'a gönderilmez.
#[derive(Serialize)]
struct AccountView {
    kind: String,
    name: String,
}

fn data_dir() -> PathBuf {
    let base = std::env::var_os("APPDATA")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("AtemingoLauncher")
}

fn vault_file() -> PathBuf {
    secret_dir().join("vault.dat")
}

// Gizli veriler (vault.dat, sessions.dat) %LOCALAPPDATA% altında tutulur; %APPDATA%
// roaming profillerde ağa senkronize olabildiği için token dosyaları oraya yazılmaz.
fn secret_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .or_else(|| std::env::var_os("APPDATA"))
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("AtemingoLauncher")
}

// 2.0.0 öncesi kasa konumu: bir kez okunup yeni konuma taşınır.
fn legacy_vault_file() -> PathBuf {
    data_dir().join("vault.dat")
}

// Gizli dosya/klasör izinleri: klasör 0700, dosyalar 0600. Şifreleme tek başına
// yetmez; aynı makinedeki başka kullanıcılar dosyayı hiç okuyamasın.
// Windows'ta DPAPI veriyi kullanıcıya bağladığı için ACL değişikliği gerekmez.
#[cfg(unix)]
fn lock_down_dir(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o700));
}

#[cfg(not(unix))]
fn lock_down_dir(_path: &Path) {}

#[cfg(unix)]
fn lock_down_file(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
}

#[cfg(not(unix))]
fn lock_down_file(_path: &Path) {}

// ---------- Güvenlik katmanı (Windows + Linux/macOS, tek kod) ----------
// Denetim kaydı, giriş doğrulama, dosya imzası kontrolü, oran sınırı ve panik
// yakalama burada toplanır. Platform ayrımı yoktur; yeni koruma iki tarafta birden geçerli olur.

fn audit_file() -> PathBuf {
    let dir = secret_dir().join("logs");
    let _ = fs::create_dir_all(&dir);
    lock_down_dir(&dir);
    dir.join("audit.jsonl")
}

// Denetim kaydı yalnızca olay adı ve kısa ayrıntı yazar; belirteç/parola asla yazılmaz.
fn audit(event: &str, detail: &str) {
    let line = json!({
        "at": now_secs(),
        "event": clip_text(event, 40),
        "detail": clip_text(detail, 240),
        "version": env!("CARGO_PKG_VERSION"),
    });
    let path = audit_file();
    if fs::metadata(&path).map(|m| m.len() > 512 * 1024).unwrap_or(false) {
        let old = path.with_extension("jsonl.1");
        let _ = fs::remove_file(&old);
        let _ = fs::rename(&path, old);
    }
    if let Ok(mut file) = fs::OpenOptions::new().create(true).append(true).open(&path) {
        let _ = writeln!(file, "{line}");
    }
    lock_down_file(&path);
}

// Denetim karakterlerini atar; JSONL satırının bozulmasını ve log enjeksiyonunu engeller.
fn clip_text(text: &str, max: usize) -> String {
    let out: String = text.chars().filter(|c| !c.is_control()).take(max).collect();
    if out.trim().is_empty() {
        "-".into()
    } else {
        out
    }
}

fn valid_player_name(name: &str) -> bool {
    (3..=16).contains(&name.len())
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

fn valid_server_name(name: &str) -> bool {
    let name = name.trim();
    (1..=40).contains(&name.chars().count())
        && name.chars().all(|c| !c.is_control() && c != '<' && c != '>')
}

fn valid_server_addr(addr: &str) -> bool {
    let addr = addr.trim();
    if addr.is_empty() || addr.chars().count() > 120 {
        return false;
    }
    let (host, port) = match addr.rsplit_once(':') {
        Some((h, p)) => (h, Some(p)),
        None => (addr, None),
    };
    if host.is_empty()
        || host.len() > 100
        || !host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_')
    {
        return false;
    }
    match port {
        Some(p) => {
            !p.is_empty()
                && p.chars().all(|c| c.is_ascii_digit())
                && p.parse::<u16>().map(|n| n > 0).unwrap_or(false)
        }
        None => true,
    }
}

// Sohbet metni: kontrol karakterleri boşluğa çevrilir, fazla boşluk kırpılır, 500 karakter sınırı.
fn clean_chat_text(text: &str) -> Result<String, String> {
    let cleaned: String = text
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    let cleaned = cleaned.split_whitespace().collect::<Vec<_>>().join(" ");
    if cleaned.is_empty() {
        return Err("Mesaj boş olamaz".into());
    }
    if cleaned.chars().count() > 500 {
        return Err("Mesaj 500 karakteri aşamaz".into());
    }
    Ok(cleaned)
}

// Uzantıya güvenmek yetmez: dosyanın ilk baytları geçerli bir ZIP/JAR imzası olmalı.
fn has_zip_magic(bytes: &[u8]) -> bool {
    bytes.len() >= 4
        && (bytes.starts_with(b"PK\x03\x04")
            || bytes.starts_with(b"PK\x05\x06")
            || bytes.starts_with(b"PK\x07\x08"))
}

fn validate_zip_file(path: &Path, max_bytes: u64) -> Result<u64, String> {
    let meta = fs::metadata(path).map_err(es)?;
    if !meta.is_file() {
        return Err("Dosya bulunamadı".into());
    }
    if meta.len() > max_bytes {
        return Err("Dosya çok büyük".into());
    }
    let mut head = [0u8; 4];
    let mut file = fs::File::open(path).map_err(es)?;
    file.read_exact(&mut head)
        .map_err(|_| "Dosya bozuk veya boş".to_string())?;
    if !has_zip_magic(&head) {
        return Err("Dosya geçerli bir ZIP/JAR arşivi değil".into());
    }
    Ok(meta.len())
}

struct RateBucket {
    start: Instant,
    count: u32,
}

static RATE_LIMITS: std::sync::OnceLock<std::sync::Mutex<HashMap<String, RateBucket>>> =
    std::sync::OnceLock::new();

// Sır/asılsız komutlar için pencere tabanlı hız sınırı (istemci tarafı kötüye kullanımı azaltır).
fn rate_ok(key: &str, max: u32, window: Duration) -> bool {
    let now = Instant::now();
    let cell = RATE_LIMITS.get_or_init(|| std::sync::Mutex::new(HashMap::new()));
    let mut map = match cell.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };
    if map.len() > 512 {
        map.retain(|_, bucket| now.duration_since(bucket.start) < Duration::from_secs(600));
    }
    let bucket = map.entry(key.to_string()).or_insert(RateBucket { start: now, count: 0 });
    if now.duration_since(bucket.start) >= window {
        bucket.start = now;
        bucket.count = 0;
    }
    bucket.count = bucket.count.saturating_add(1);
    bucket.count <= max
}

// Beklenmeyen bir hata launcher'ı sessizce kapatmasın: olay denetim kaydına düşer.
fn install_panic_hook() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        audit("panic", &info.to_string());
        default_hook(info);
    }));
}

fn ensure_secret_dir() -> Result<PathBuf, String> {
    let dir = secret_dir();
    fs::create_dir_all(&dir).map_err(es)?;
    lock_down_dir(&dir);
    Ok(dir)
}

// Gizli dosya yazımı: Unix'te dosya 0600 izniyle doğar (önce yazıp sonra chmod etmek,
// arada dosyayı okuyabilecek bir pencere bırakır) ve rename öncesi diske senkronlanır.
#[cfg(unix)]
fn write_secret(path: &Path, data: &[u8]) -> Result<(), String> {
    use std::io::Write;
    use std::os::unix::fs::OpenOptionsExt;
    let mut f = fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(path)
        .map_err(es)?;
    f.write_all(data).map_err(es)?;
    f.sync_all().map_err(es)?;
    lock_down_file(path);
    Ok(())
}

#[cfg(not(unix))]
fn write_secret(path: &Path, data: &[u8]) -> Result<(), String> {
    fs::write(path, data).map_err(es)
}

// PLATFORM PARİTESİ: kasa ve oturum dosyaları her platformda şifrelenir.
// Windows = DPAPI (bu kullanıcıya bağlı), Unix (Linux/macOS/yeni hedefler) = AES-256-GCM
// + 0600 anahtar dosyası. Bu bölüme yeni bir veri koruması eklerken taşınabilir yazın;
// yalnızca bir platforma özel kalacaksa diğer dal için de karşılığını ekleyin.

// Hesap verisi Windows DPAPI ile şifrelenir: yalnızca bu Windows kullanıcısı çözebilir.
// Uygulama entropy'si, aynı kullanıcıdaki başka uygulamaların blob'u çözmesini engeller.
#[cfg(windows)]
const SECRET_ENTROPY: &[u8] = b"atemingo-launcher-secret-v1";

#[cfg(windows)]
fn encrypt_bytes(data: &[u8]) -> Result<Vec<u8>, String> {
    windows_dpapi::encrypt_data(data, windows_dpapi::Scope::User, Some(SECRET_ENTROPY)).map_err(es)
}

#[cfg(windows)]
fn decrypt_bytes(data: &[u8]) -> Result<Vec<u8>, String> {
    windows_dpapi::decrypt_data(data, windows_dpapi::Scope::User, Some(SECRET_ENTROPY)).map_err(es)
}

#[cfg(windows)]
fn decrypt_bytes_legacy(data: &[u8]) -> Result<Vec<u8>, String> {
    windows_dpapi::decrypt_data(data, windows_dpapi::Scope::User, None).map_err(es)
}

// Linux/macOS: DPAPI yok. 32 baytlık anahtar secret_dir/vault.key içinde (0600) tutulur ve
// kasa AES-256-GCM ile şifrelenir. Kayıt biçimi: "ATM1" + 12 bayt nonce + şifreli veri.
// Tüm Unix platformları aynı yolu kullanır; yeni bir Unix hedefi eklendiğinde
// şifreleme desteği kendiliğinden gelir, "desteklenmiyor" durumuna düşmez.
#[cfg(unix)]
fn unix_vault_key() -> Result<[u8; 32], String> {
    use std::os::unix::fs::PermissionsExt;
    let dir = ensure_secret_dir()?;
    let _ = fs::set_permissions(&dir, fs::Permissions::from_mode(0o700));
    let path = dir.join("vault.key");
    if let Ok(bytes) = fs::read(&path) {
        if bytes.len() == 32 {
            lock_down_file(&path);
            return bytes.try_into().map_err(|_| "Kasa anahtarı geçersiz".to_string());
        }
    }
    let mut key = [0u8; 32];
    rand::RngCore::fill_bytes(&mut rand::rngs::OsRng, &mut key);
    let tmp = dir.join("vault.key.tmp");
    write_secret(&tmp, &key)?;
    fs::rename(&tmp, &path).map_err(es)?;
    lock_down_file(&path);
    Ok(key)
}

// AES-256-GCM: kimlik doğrulamalı şifreleme. Nonce her kayıtta rastgele üretilir;
// kayıt kurcalanırsa çözme başarısız olur. Anahtar parametre olarak alınır ki
// testler gerçek kasa dosyasına dokunmadan doğrulayabilsin.
#[cfg(unix)]
fn aes_seal(key: &[u8; 32], data: &[u8]) -> Result<Vec<u8>, String> {
    use aes_gcm::aead::{Aead, KeyInit};
    use aes_gcm::{Aes256Gcm, Nonce};
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| "Kasa anahtarı geçersiz".to_string())?;
    let mut nonce = [0u8; 12];
    rand::RngCore::fill_bytes(&mut rand::rngs::OsRng, &mut nonce);
    let enc = cipher
        .encrypt(Nonce::from_slice(&nonce), data)
        .map_err(|_| "Kasa şifrelenemedi".to_string())?;
    let mut out = Vec::with_capacity(4 + 12 + enc.len());
    out.extend_from_slice(b"ATM1");
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&enc);
    Ok(out)
}

#[cfg(unix)]
fn aes_open(key: &[u8; 32], data: &[u8]) -> Result<Vec<u8>, String> {
    use aes_gcm::aead::{Aead, KeyInit};
    use aes_gcm::{Aes256Gcm, Nonce};
    if data.len() < 17 || &data[..4] != b"ATM1" {
        return Err("Kasa kaydı okunamadı".into());
    }
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| "Kasa anahtarı geçersiz".to_string())?;
    cipher
        .decrypt(Nonce::from_slice(&data[4..16]), &data[16..])
        .map_err(|_| "Kasa kaydı çözülemedi".to_string())
}

#[cfg(unix)]
fn encrypt_bytes(data: &[u8]) -> Result<Vec<u8>, String> {
    aes_seal(&unix_vault_key()?, data)
}

#[cfg(unix)]
fn decrypt_bytes(data: &[u8]) -> Result<Vec<u8>, String> {
    aes_open(&unix_vault_key()?, data)
}

#[cfg(unix)]
fn decrypt_bytes_legacy(data: &[u8]) -> Result<Vec<u8>, String> {
    decrypt_bytes(data)
}

// Windows (DPAPI) ve Unix (AES) dışında kalan hedef: kasa şifrelemesi olmadığı için
// derleme bilerek durdurulur. Yeni bir platform eklenirse önce şifreleme yazılmalı;
// veri korumasız bir sürüm hiçbir platformda yayınlanmaz.
#[cfg(not(any(windows, unix)))]
compile_error!(
    "Bu platformda kasa şifrelemesi yok. encrypt_bytes/decrypt_bytes uygulaması eklenmeden derleme yapılmaz."
);

// Entropy'li kayıt açılamazsa eski (entropy'siz) kayıt biçimi denenir.
fn decrypt_any(data: &[u8]) -> Result<(Vec<u8>, bool), String> {
    match decrypt_bytes(data) {
        Ok(plain) => Ok((plain, false)),
        Err(_) => decrypt_bytes_legacy(data).map(|plain| (plain, true)),
    }
}

// Eski düz metin dosyalarını ve Microsoft oturum çerezlerini siler.
fn remove_legacy() {
    let _ = fs::remove_file(data_dir().join("account.json"));
    let _ = fs::remove_dir_all(data_dir().join("ms-session"));
}

#[derive(Serialize, Deserialize, Default)]
struct Vault {
    active: String,
    accounts: Vec<Account>,
}

fn decode_vault(bytes: &[u8]) -> Option<(Vault, bool)> {
    let (plain, legacy) = decrypt_any(bytes).ok()?;
    if let Ok(v) = serde_json::from_slice::<Vault>(&plain) {
        return Some((v, legacy));
    }
    // Eski tek hesaplı kayıt biçimi
    serde_json::from_slice::<Account>(&plain)
        .ok()
        .map(|a| (Vault { active: a.uuid.clone(), accounts: vec![a] }, legacy))
}

fn load_vault() -> Vault {
    if let Ok(bytes) = fs::read(vault_file()) {
        lock_down_file(&vault_file());
        let Some((v, legacy)) = decode_vault(&bytes) else { return Vault::default() };
        if legacy {
            // Entropy'siz eski kayıt: yeni biçimle yeniden yazılır.
            let _ = save_vault(&v);
        }
        return v;
    }
    // 2.0.0 öncesi %APPDATA% konumundan tek seferlik göç.
    let old = legacy_vault_file();
    let Ok(bytes) = fs::read(&old) else { return Vault::default() };
    let Some((v, _)) = decode_vault(&bytes) else { return Vault::default() };
    if save_vault(&v).is_ok() {
        let _ = fs::remove_file(&old);
    }
    v
}

fn save_vault(v: &Vault) -> Result<(), String> {
    if v.accounts.is_empty() {
        let _ = fs::remove_file(vault_file());
        remove_legacy();
        return Ok(());
    }
    let dir = ensure_secret_dir()?;
    let enc = encrypt_bytes(&serde_json::to_vec(v).map_err(es)?)?;
    let tmp = dir.join("vault.tmp");
    write_secret(&tmp, &enc)?;
    fs::rename(&tmp, vault_file()).map_err(es)?;
    lock_down_file(&vault_file());
    remove_legacy();
    Ok(())
}

// Arkadaş sunucusu oturum anahtarları: sunucu + hesap başına kısa ömürlü AT-SESS- token'ları.
#[derive(Serialize, Deserialize, Default)]
struct SessionStore {
    tokens: std::collections::BTreeMap<String, String>,
    // Crack/misafir launcher hesaplarının sohbet oturumu: sunucu adresi -> token ve ad.
    #[serde(default)]
    mp: std::collections::BTreeMap<String, String>,
    #[serde(default)]
    mp_names: std::collections::BTreeMap<String, String>,
}

fn sessions_file() -> PathBuf {
    secret_dir().join("sessions.dat")
}

fn session_key(base: &str, uuid: &str) -> String {
    format!("{base}\n{uuid}")
}

fn load_sessions_from(path: &Path) -> SessionStore {
    let Ok(bytes) = fs::read(path) else { return SessionStore::default() };
    lock_down_file(path);
    let Ok((plain, _)) = decrypt_any(&bytes) else { return SessionStore::default() };
    serde_json::from_slice(&plain).unwrap_or_default()
}

fn save_sessions_to(path: &Path, store: &SessionStore) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(es)?;
        if dir == secret_dir() {
            lock_down_dir(dir);
        }
    }
    let enc = encrypt_bytes(&serde_json::to_vec(store).map_err(es)?)?;
    let tmp = path.with_extension("tmp");
    write_secret(&tmp, &enc)?;
    fs::rename(&tmp, path).map_err(es)?;
    lock_down_file(path);
    Ok(())
}

fn load_sessions() -> SessionStore {
    load_sessions_from(&sessions_file())
}

fn save_sessions(store: &SessionStore) -> Result<(), String> {
    save_sessions_to(&sessions_file(), store)
}

fn clear_sessions_for(uuid: &str) {
    let mut store = load_sessions();
    let suffix = format!("\n{uuid}");
    let before = store.tokens.len();
    store.tokens.retain(|key, _| !key.ends_with(&suffix));
    if store.tokens.len() != before {
        let _ = save_sessions(&store);
    }
}

fn chat_vault_file() -> PathBuf {
    secret_dir().join("chat.dat")
}

fn load_chat_vault_map(path: &Path) -> HashMap<String, String> {
    let Ok(bytes) = fs::read(path) else { return HashMap::new() };
    let Ok((plain, _)) = decrypt_any(&bytes) else { return HashMap::new() };
    serde_json::from_slice(&plain).unwrap_or_default()
}

fn save_chat_vault_map(path: &Path, map: &HashMap<String, String>) -> Result<(), String> {
    let dir = path.parent().ok_or("Sohbet kasası klasörü bulunamadı")?;
    fs::create_dir_all(dir).map_err(es)?;
    let raw = serde_json::to_vec(map).map_err(es)?;
    let enc = encrypt_bytes(&raw)?;
    let tmp = dir.join("chat.dat.tmp");
    write_secret(&tmp, &enc)?;
    fs::rename(&tmp, path).map_err(es)?;
    lock_down_file(path);
    Ok(())
}

#[tauri::command]
fn chat_vault_load(key: String) -> Option<String> {
    let clean = key.trim();
    if clean.is_empty() || clean.len() > 128 {
        return None;
    }
    load_chat_vault_map(&chat_vault_file()).remove(clean)
}

#[tauri::command]
fn chat_vault_save(key: String, payload: String) -> Result<(), String> {
    let clean = key.trim();
    if clean.is_empty() || clean.len() > 128 {
        return Err("Geçersiz sohbet anahtarı".into());
    }
    if payload.len() > 1024 * 1024 {
        return Err("Sohbet kaydı çok büyük".into());
    }
    let path = chat_vault_file();
    let mut map = load_chat_vault_map(&path);
    if map.len() >= 200 && !map.contains_key(clean) {
        if let Some(oldest) = map.keys().next().cloned() {
            map.remove(&oldest);
        }
    }
    map.insert(clean.to_string(), payload);
    save_chat_vault_map(&path, &map)
}

fn app_vault_file() -> PathBuf {
    secret_dir().join("app_vault.dat")
}

#[tauri::command]
fn dpapi_vault_load(key: String) -> Option<String> {
    let clean = key.trim();
    if clean.is_empty() || clean.len() > 128 {
        return None;
    }
    load_chat_vault_map(&app_vault_file()).remove(clean)
}

#[tauri::command]
fn dpapi_vault_save(key: String, payload: String) -> Result<(), String> {
    let clean = key.trim();
    if clean.is_empty() || clean.len() > 128 {
        return Err("Geçersiz kasa anahtarı".into());
    }
    if payload.len() > 1024 * 1024 {
        return Err("Kasa kaydı çok büyük".into());
    }
    let path = app_vault_file();
    let mut map = load_chat_vault_map(&path);
    if map.len() >= 200 && !map.contains_key(clean) {
        if let Some(oldest) = map.keys().next().cloned() {
            map.remove(&oldest);
        }
    }
    map.insert(clean.to_string(), payload);
    save_chat_vault_map(&path, &map)
}

#[tauri::command]
fn security_encryption_status() -> Value {
    json!({
        "dpapi": cfg!(windows),
        "algorithm": if cfg!(windows) { "Windows DPAPI (CryptProtectData)" } else { "AES-256-GCM" },
        "protected": ["vault.dat", "sessions.dat", "chat.dat", "app_vault.dat"],
    })
}

fn load_account() -> Option<Account> {
    let v = load_vault();
    v.accounts
        .iter()
        .find(|a| a.uuid == v.active)
        .or(v.accounts.first())
        .cloned()
}

// Hesabı ekler ya da günceller ve aktif yapar.
fn save_account(a: &Account) -> Result<(), String> {
    let mut v = load_vault();
    match v.accounts.iter_mut().find(|x| x.uuid == a.uuid) {
        Some(slot) => *slot = a.clone(),
        None => v.accounts.push(a.clone()),
    }
    v.active = a.uuid.clone();
    save_vault(&v)
}

#[derive(Serialize)]
struct AccountRow {
    kind: String,
    name: String,
    uuid: String,
    active: bool,
}

fn view(a: &Account) -> AccountView {
    AccountView {
        kind: a.kind.clone(),
        name: a.name.clone(),
    }
}

// Çevrimdışı UUID: "OfflinePlayer:<isim>" değerinin MD5'i, v3 bitleriyle.
fn offline_uuid(name: &str) -> String {
    let mut b: [u8; 16] = md5::compute(format!("OfflinePlayer:{name}")).0;
    b[6] = (b[6] & 0x0f) | 0x30;
    b[8] = (b[8] & 0x3f) | 0x80;
    dash_uuid(&hex(&b))
}

fn dash_uuid(raw: &str) -> String {
    if raw.len() != 32 {
        return raw.to_string();
    }
    format!("{}-{}-{}-{}-{}", &raw[0..8], &raw[8..12], &raw[12..16], &raw[16..20], &raw[20..32])
}

#[tauri::command]
fn get_account() -> Option<AccountView> {
    load_account().map(|a| view(&a))
}

#[tauri::command]
fn set_guest(name: String) -> Result<AccountView, String> {
    let name = name.trim().to_string();
    let ok = (3..=16).contains(&name.len()) && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
    if !ok {
        return Err("İsim 3-16 karakter olmalı; yalnızca harf, rakam ve _ kullanılabilir".into());
    }
    let a = Account {
        kind: "guest".into(),
        uuid: offline_uuid(&name),
        name,
        mc_token: "0".into(),
        refresh_token: String::new(),
        expires_at: 0,
    };
    save_account(&a)?;
    Ok(view(&a))
}

// Çıkış: aktif hesabı kasadan çıkarır; başka hesap varsa onu aktif yapar.
#[tauri::command]
fn logout() -> Result<(), String> {
    let mut v = load_vault();
    let active = v.active.clone();
    v.accounts.retain(|a| a.uuid != active);
    v.active = v.accounts.first().map(|a| a.uuid.clone()).unwrap_or_default();
    clear_sessions_for(&active);
    save_vault(&v)?;
    audit("logout", "hesap ve oturum belirteçleri silindi");
    Ok(())
}

#[tauri::command]
fn list_accounts() -> Vec<AccountRow> {
    let v = load_vault();
    v.accounts
        .iter()
        .map(|a| AccountRow {
            kind: a.kind.clone(),
            name: a.name.clone(),
            uuid: a.uuid.clone(),
            active: a.uuid == v.active,
        })
        .collect()
}

#[tauri::command]
fn select_account(uuid: String) -> Result<AccountView, String> {
    let mut v = load_vault();
    let a = v.accounts.iter().find(|a| a.uuid == uuid).cloned().ok_or("Hesap bulunamadı")?;
    v.active = uuid;
    save_vault(&v)?;
    Ok(view(&a))
}

#[tauri::command]
fn remove_account(uuid: String) -> Result<(), String> {
    let mut v = load_vault();
    v.accounts.retain(|a| a.uuid != uuid);
    if v.active == uuid {
        v.active = v.accounts.first().map(|a| a.uuid.clone()).unwrap_or_default();
    }
    clear_sessions_for(&uuid);
    save_vault(&v)
}

// Yanıt başarısızsa Microsoft/Xbox'ın döndürdüğü gövdeyi de hataya ekler.
async fn ok_json(resp: reqwest::Response, what: &str) -> Result<Value, String> {
    let st = resp.status();
    let text = resp.text().await.map_err(es)?;
    if !st.is_success() {
        let short: String = text.chars().take(300).collect();
        return Err(format!("{what} başarısız ({st}): {short}"));
    }
    serde_json::from_str(&text).map_err(es)
}

fn ms_tokens(tok: &Value) -> Result<(String, String), String> {
    let access = tok["access_token"].as_str().ok_or_else(|| {
        tok["error_description"]
            .as_str()
            .unwrap_or("Microsoft belirteci alınamadı")
            .to_string()
    })?;
    let refresh = tok["refresh_token"].as_str().unwrap_or_default();
    Ok((access.to_string(), refresh.to_string()))
}

// Microsoft erişim belirtecinden Xbox -> XSTS -> Minecraft -> profil zinciri.
async fn mc_login(c: &Client, ms_access: &str, ms_refresh: &str) -> Result<Account, String> {
    let xbl = ok_json(
        c.post("https://user.auth.xboxlive.com/user/authenticate")
            .header("Accept", "application/json")
            .json(&json!({
                "Properties": {
                    "AuthMethod": "RPS",
                    "SiteName": "user.auth.xboxlive.com",
                    "RpsTicket": format!("d={ms_access}")
                },
                "RelyingParty": "http://auth.xboxlive.com",
                "TokenType": "JWT"
            }))
            .send()
            .await
            .map_err(es)?,
        "Xbox girişi",
    )
    .await?;
    let xbl_token = xbl["Token"].as_str().ok_or("Xbox Live belirteci alınamadı")?.to_string();
    let uhs = xbl
        .pointer("/DisplayClaims/xui/0/uhs")
        .and_then(|v| v.as_str())
        .ok_or("Xbox kullanıcı kimliği alınamadı")?
        .to_string();

    let xsts_resp = c
        .post("https://xsts.auth.xboxlive.com/xsts/authorize")
        .header("Accept", "application/json")
        .json(&json!({
            "Properties": { "SandboxId": "RETAIL", "UserTokens": [xbl_token] },
            "RelyingParty": "rp://api.minecraftservices.com/",
            "TokenType": "JWT"
        }))
        .send()
        .await
        .map_err(es)?;
    let st = xsts_resp.status();
    let xsts: Value = xsts_resp.json().await.unwrap_or(Value::Null);
    if !st.is_success() {
        return Err(match xsts["XErr"].as_u64() {
            Some(2148916233) => "Bu Microsoft hesabında Xbox profili yok. xbox.com'da bir kez oturum açıp profil oluşturun.".into(),
            Some(2148916238) => "Bu hesap çocuk hesabı; bir yetişkin hesaba eklenmesi gerekiyor.".into(),
            _ => format!("Xbox doğrulaması başarısız ({st})"),
        });
    }
    let xsts_token = xsts["Token"].as_str().ok_or("XSTS belirteci alınamadı")?;

    let mc = ok_json(
        c.post("https://api.minecraftservices.com/authentication/login_with_xbox")
            .json(&json!({ "identityToken": format!("XBL3.0 x={uhs};{xsts_token}") }))
            .send()
            .await
            .map_err(es)?,
        "Minecraft girişi",
    )
    .await?;
    let mc_token = mc["access_token"].as_str().ok_or("Minecraft belirteci alınamadı")?.to_string();

    let pr = c
        .get("https://api.minecraftservices.com/minecraft/profile")
        .bearer_auth(&mc_token)
        .send()
        .await
        .map_err(es)?;
    if pr.status() == reqwest::StatusCode::NOT_FOUND {
        return Err("Bu Microsoft hesabında Minecraft Java Edition yok.".into());
    }
    let p = ok_json(pr, "Minecraft profili").await?;
    let raw = p["id"].as_str().ok_or("Profil kimliği alınamadı")?;

    let expires_in = mc["expires_in"].as_u64().unwrap_or(0);
    Ok(Account {
        kind: "microsoft".into(),
        name: p["name"].as_str().unwrap_or_default().to_string(),
        uuid: dash_uuid(raw),
        mc_token,
        refresh_token: ms_refresh.to_string(),
        expires_at: if expires_in > 0 { now_secs() + expires_in } else { 0 },
    })
}

// CSRF state: her giriş denemesinde rastgele üretilen tek kullanımlık değer.
fn random_state() -> String {
    use std::hash::{BuildHasher, Hasher};
    let mut out = String::with_capacity(64);
    for round in 0..4u32 {
        let mut h = std::collections::hash_map::RandomState::new().build_hasher();
        h.write_u32(round);
        h.write_u128(
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0),
        );
        h.write_u32(std::process::id());
        out.push_str(&format!("{:016x}", h.finish()));
    }
    out
}

// Microsoft girişi tarayıcıda cihaz koduyla yapılır: gömülü WebView2 penceresi
// login.live.com'da boş ekranda kalabildiği için Microsoft sayfası kullanıcının
// kendi tarayıcısında açılır; kod girilince burada otomatik devam eder.
const MS_DEVICE_URL: &str = "https://login.live.com/oauth20_connect.srf";
const MS_DEVICE_GRANT: &str = "urn:ietf:params:oauth:grant-type:device_code";

struct DeviceFlow {
    id: String,
    code: String,
    interval: u64,
    started: Instant,
}

static DEVICE_FLOW: std::sync::Mutex<Option<DeviceFlow>> = std::sync::Mutex::new(None);

#[tauri::command]
async fn ms_device_start() -> Result<Value, String> {
    if !rate_ok("ms-login", 5, Duration::from_secs(300)) {
        return Err("Çok fazla giriş denemesi. Birkaç dakika sonra tekrar deneyin.".into());
    }
    let c = http()?;
    let tok: Value = c
        .post(MS_DEVICE_URL)
        .form(&[
            ("client_id", MS_CLIENT_ID),
            ("scope", "XboxLive.signin offline_access"),
            ("response_type", "device_code"),
        ])
        .send()
        .await
        .map_err(es)?
        .json()
        .await
        .map_err(es)?;
    let code = tok
        .get("user_code")
        .and_then(Value::as_str)
        .ok_or("Microsoft cihaz kodu alınamadı.")?
        .to_string();
    let device = tok
        .get("device_code")
        .and_then(Value::as_str)
        .ok_or("Microsoft cihaz kodu alınamadı.")?
        .to_string();
    let url = tok
        .get("verification_uri")
        .and_then(Value::as_str)
        .unwrap_or("https://www.microsoft.com/link")
        .to_string();
    let interval = tok.get("interval").and_then(Value::as_u64).unwrap_or(5).clamp(2, 30);
    let id = random_state();
    *DEVICE_FLOW.lock().map_err(es)? = Some(DeviceFlow { id: id.clone(), code: device, interval, started: Instant::now() });
    audit("login-device", &code);
    #[cfg(windows)]
    let _ = hidden(Command::new("rundll32").args(["url.dll,FileProtocolHandler", url.as_str()])).spawn();
    #[cfg(not(windows))]
    let _ = Command::new("xdg-open").arg(&url).spawn();
    Ok(json!({ "id": id, "code": code, "interval": interval }))
}

#[tauri::command]
async fn ms_device_poll(id: String) -> Result<Value, String> {
    let (code, interval) = {
        let guard = DEVICE_FLOW.lock().map_err(es)?;
        let flow = guard
            .as_ref()
            .filter(|flow| flow.id == id)
            .ok_or("Giriş oturumu bulunamadı.")?;
        if flow.started.elapsed() > Duration::from_secs(900) {
            return Err("Kodun süresi doldu, yeniden deneyin.".into());
        }
        (flow.code.clone(), flow.interval)
    };
    let c = http()?;
    let res = c
        .post(MS_TOKEN_URL)
        .form(&[
            ("client_id", MS_CLIENT_ID),
            ("grant_type", MS_DEVICE_GRANT),
            ("device_code", code.as_str()),
        ])
        .send()
        .await
        .map_err(es)?;
    let status = res.status();
    let tok: Value = res.json().await.map_err(es)?;
    if !status.is_success() {
        return match tok.get("error").and_then(Value::as_str).unwrap_or("") {
            "authorization_pending" => Ok(json!({ "status": "pending", "interval": interval })),
            "slow_down" => Ok(json!({ "status": "slow", "interval": interval + 2 })),
            "expired_token" => Err("Kodun süresi doldu, yeniden deneyin.".into()),
            "authorization_declined" | "access_denied" => Err("Microsoft girişi reddedildi.".into()),
            other => {
                audit("login-fail", other);
                Err(format!(
                    "Microsoft girişi başarısız ({}).",
                    if other.is_empty() { status.as_str() } else { other }
                ))
            }
        };
    }
    let (access, refresh) = ms_tokens(&tok)?;
    let acc = mc_login(&c, &access, &refresh).await?;
    save_account(&acc)?;
    audit("login-ok", &acc.name);
    *DEVICE_FLOW.lock().map_err(es)? = None;
    Ok(json!({ "status": "ok", "account": view(&acc) }))
}

static MS_REFRESH_LOCK: std::sync::OnceLock<tokio::sync::Mutex<()>> = std::sync::OnceLock::new();

fn ms_refresh_lock() -> &'static tokio::sync::Mutex<()> {
    MS_REFRESH_LOCK.get_or_init(|| tokio::sync::Mutex::new(()))
}

// Microsoft oturumunu erişim belirteci bitmek üzereyken (veya force=true ise hemen) yeniler.
// Eşzamanlı isteklerin dönen refresh_token'ı yakmaması için MS_REFRESH_LOCK ile sıraya alınır.
async fn refresh_account_inner(c: &Client, acc: Account, force: bool) -> Result<Account, String> {
    if acc.kind != "microsoft" {
        return Ok(acc);
    }
    if !force && acc.expires_at > now_secs() + 3600 {
        return Ok(acc);
    }
    let _guard = ms_refresh_lock().lock().await;
    let old_mc_token = acc.mc_token.clone();
    // Kilit beklerken başka bir istek hesabı zaten yenilemiş olabilir; güncel kaydı oku.
    let current = load_account()
        .filter(|a| a.kind == "microsoft" && a.uuid == acc.uuid)
        .unwrap_or(acc);
    if !force && current.expires_at > now_secs() + 3600 {
        return Ok(current);
    }
    if force && current.mc_token != old_mc_token && current.expires_at > now_secs() + 300 {
        return Ok(current);
    }
    if current.refresh_token.trim().is_empty() {
        return Err("Microsoft oturumunun süresi doldu. Hesap penceresinden yeniden giriş yapın.".into());
    }
    let tok: Value = c
        .post(MS_TOKEN_URL)
        .form(&[
            ("client_id", MS_CLIENT_ID),
            ("refresh_token", current.refresh_token.as_str()),
            ("grant_type", "refresh_token"),
            ("redirect_uri", MS_REDIRECT),
            ("scope", "XboxLive.signin offline_access"),
        ])
        .send()
        .await
        .map_err(es)?
        .json()
        .await
        .map_err(es)?;
    let (access, refresh) = ms_tokens(&tok)
        .map_err(|e| format!("Microsoft oturumu yenilenemedi, çıkış yapıp tekrar girin. ({e})"))?;
    let fresh = mc_login(c, &access, &refresh).await?;
    save_account(&fresh)?;
    Ok(fresh)
}

async fn refresh_account(c: &Client, acc: Account) -> Result<Account, String> {
    refresh_account_inner(c, acc, false).await
}

// ---------- Sürüm kurulumu (indirme) ----------

struct Task {
    url: String,
    dest: PathBuf,
    sha: Option<String>,
    size: u64,
}

const LAUNCH_CANCELLED: &str = "Başlatma iptal edildi";

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

// Hazırlık ekranına giden ilerleme: dosya sayısı ve bayt toplamı.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct LaunchSetup {
    profile: String,
    version: String,
    stage: String,
    label: String,
    done: u64,
    total: u64,
    bytes: u64,
    total_bytes: u64,
    needed: bool,
}

// İlk açılış hazırlığı boyunca sayaçlar ve iptal bayrağı paylaşılır.
#[derive(Clone)]
struct LaunchCtx {
    app: AppHandle,
    profile: String,
    version: String,
    cancel: Arc<AtomicBool>,
    done: Arc<AtomicU64>,
    total: Arc<AtomicU64>,
    bytes: Arc<AtomicU64>,
    total_bytes: Arc<AtomicU64>,
    needed: Arc<AtomicBool>,
    last_emit: Arc<AtomicU64>,
}

impl LaunchCtx {
    fn new(app: &AppHandle, profile: &str, version: &str, cancel: Arc<AtomicBool>) -> Self {
        Self {
            app: app.clone(),
            profile: profile.to_string(),
            version: version.to_string(),
            cancel,
            done: Arc::new(AtomicU64::new(0)),
            total: Arc::new(AtomicU64::new(0)),
            bytes: Arc::new(AtomicU64::new(0)),
            total_bytes: Arc::new(AtomicU64::new(0)),
            needed: Arc::new(AtomicBool::new(false)),
            last_emit: Arc::new(AtomicU64::new(0)),
        }
    }

    fn cancelled(&self) -> bool {
        self.cancel.load(Ordering::SeqCst)
    }

    fn emit(&self, stage: &str, label: &str) {
        let payload = LaunchSetup {
            profile: self.profile.clone(),
            version: self.version.clone(),
            stage: stage.to_string(),
            label: label.to_string(),
            done: self.done.load(Ordering::Relaxed),
            total: self.total.load(Ordering::Relaxed),
            bytes: self.bytes.load(Ordering::Relaxed),
            total_bytes: self.total_bytes.load(Ordering::Relaxed),
            needed: self.needed.load(Ordering::Relaxed),
        };
        let _ = self.app.emit("launch-setup", payload);
    }
}

#[derive(Default)]
struct LaunchControl {
    cancel: Arc<AtomicBool>,
}

#[tauri::command]
fn cancel_launch(state: tauri::State<'_, LaunchControl>) -> Result<(), String> {
    state.cancel.store(true, Ordering::SeqCst);
    Ok(())
}

fn sha1_file(path: &Path) -> Result<String, String> {
    let mut file = fs::File::open(path).map_err(es)?;
    let mut hasher = Sha1::new();
    let mut buffer = [0u8; 64 * 1024];
    loop {
        let count = file.read(&mut buffer).map_err(es)?;
        if count == 0 {
            break;
        }
        hasher.update(&buffer[..count]);
    }
    Ok(hex(&hasher.finalize()))
}

// Dosya varsa atlar; sha verilmişse içeriğini doğrular, değilse yalnızca varlığına bakar.
async fn fetch_file(
    c: &Client,
    url: &str,
    dest: &Path,
    sha: Option<&str>,
    ctx: Option<&LaunchCtx>,
) -> Result<(), String> {
    if ctx.is_some_and(LaunchCtx::cancelled) {
        return Err(LAUNCH_CANCELLED.to_string());
    }
    if dest.exists() {
        match sha {
            None => return Ok(()),
            Some(h) => {
                if sha1_file(dest)?.eq_ignore_ascii_case(h) {
                    return Ok(());
                }
            }
        }
    }
    let mut res = c.get(url).send().await.map_err(es)?;
    if !res.status().is_success() {
        return Err(format!("İndirme başarısız: {url} ({})", res.status()));
    }
    const MAX_FILE: u64 = 1024 * 1024 * 1024;
    if res.content_length().unwrap_or(0) > MAX_FILE {
        return Err(format!("Dosya çok büyük: {url}"));
    }
    if let Some(p) = dest.parent() {
        fs::create_dir_all(p).map_err(es)?;
    }
    let mut tmp_name = dest.file_name().ok_or("Geçersiz indirme yolu")?.to_os_string();
    tmp_name.push(".part");
    let tmp = dest.with_file_name(tmp_name);
    let mut file = fs::File::create(&tmp).map_err(es)?;
    let download_result = async {
        let mut hasher = Sha1::new();
        let mut downloaded = 0u64;
        while let Some(chunk) = res.chunk().await.map_err(es)? {
            if ctx.is_some_and(LaunchCtx::cancelled) {
                return Err(LAUNCH_CANCELLED.to_string());
            }
            downloaded = downloaded.saturating_add(chunk.len() as u64);
            if downloaded > MAX_FILE {
                return Err(format!("Dosya çok büyük: {url}"));
            }
            file.write_all(&chunk).map_err(es)?;
            if sha.is_some() {
                hasher.update(&chunk);
            }
        }
        if let Some(expected) = sha {
            if !hex(&hasher.finalize()).eq_ignore_ascii_case(expected) {
                return Err(format!("SHA1 uyuşmuyor: {url}"));
            }
        }
        file.flush().map_err(es)?;
        Ok::<(), String>(())
    }
    .await;
    drop(file);
    if let Err(error) = download_result {
        return match fs::remove_file(&tmp) {
            Ok(()) => Err(error),
            Err(cleanup) if cleanup.kind() == std::io::ErrorKind::NotFound => Err(error),
            Err(cleanup) => Err(format!("{error}; geçici indirme dosyası silinemedi: {cleanup}")),
        };
    }
    if dest.exists() {
        fs::remove_file(dest).map_err(es)?;
    }
    fs::rename(&tmp, dest).map_err(es)
}

async fn get_json(c: &Client, url: &str) -> Result<Value, String> {
    c.get(url)
        .send()
        .await
        .map_err(es)?
        .error_for_status()
        .map_err(es)?
        .json()
        .await
        .map_err(es)
}

async fn download_all(
    c: &Client,
    tasks: Vec<Task>,
    ctx: Option<&LaunchCtx>,
    label: &str,
) -> Result<(), String> {
    // Hazırlık ekranı yalnızca gerçekten eksik dosya varsa açılır; günlük açılışta görünmez.
    if let Some(ctx) = ctx {
        ctx.total.fetch_add(tasks.len() as u64, Ordering::Relaxed);
        ctx.total_bytes
            .fetch_add(tasks.iter().map(|t| t.size).sum::<u64>(), Ordering::Relaxed);
        if tasks.iter().any(|t| !t.dest.exists()) {
            ctx.needed.store(true, Ordering::SeqCst);
            ctx.emit("download", label);
        }
    }

    let counter = ctx.cloned();
    stream::iter(tasks)
        .map(move |t| {
            let ctx = counter.clone();
            async move {
                if let Some(ctx) = &ctx {
                    if ctx.cancelled() {
                        return Err(LAUNCH_CANCELLED.to_string());
                    }
                }
                fetch_file(c, &t.url, &t.dest, t.sha.as_deref(), ctx.as_ref()).await?;
                if let Some(ctx) = &ctx {
                    ctx.done.fetch_add(1, Ordering::Relaxed);
                    ctx.bytes.fetch_add(t.size, Ordering::Relaxed);
                    if ctx.needed.load(Ordering::Relaxed) {
                        let now = now_ms();
                        if now.saturating_sub(ctx.last_emit.load(Ordering::Relaxed)) > 120 {
                            ctx.last_emit.store(now, Ordering::Relaxed);
                            ctx.emit("download", label);
                        }
                    }
                }
                Ok(())
            }
        })
        .buffer_unordered(8)
        .try_collect::<Vec<()>>()
        .await?;
    if let Some(ctx) = ctx {
        if ctx.cancelled() {
            return Err(LAUNCH_CANCELLED.to_string());
        }
    }
    Ok(())
}

// Sürüm JSON'u yerelde yoksa Mojang sürüm listesinden indirir.
async fn ensure_json(c: &Client, root: &Path, id: &str) -> Result<(), String> {
    let p = root.join("versions").join(id).join(format!("{id}.json"));
    if p.exists() {
        return Ok(());
    }
    let manifest = get_json(c, VERSION_MANIFEST).await?;
    let entry = manifest["versions"]
        .as_array()
        .into_iter()
        .flatten()
        .find(|v| v.get("id").and_then(|x| x.as_str()) == Some(id))
        .ok_or_else(|| format!("'{id}' Mojang sürüm listesinde yok. Sürüm Mojang listesinde bulunamadı, Fabric için profili yeniden oluşturun."))?;
    let url = entry["url"].as_str().ok_or("Sürüm adresi bulunamadı")?;
    let v = get_json(c, url).await?;
    if let Some(d) = p.parent() {
        fs::create_dir_all(d).map_err(es)?;
    }
    fs::write(&p, serde_json::to_string_pretty(&v).map_err(es)?).map_err(es)
}

// Kütüphane listesinden indirilecek dosyaları çıkarır (kurallar Windows'a göre süzülür).
fn library_tasks(root: &Path, v: &Value) -> Vec<Task> {
    let lib_root = root.join("libraries");
    let mut out = Vec::new();
    for lib in v.get("libraries").and_then(|x| x.as_array()).into_iter().flatten() {
        if !rules_allow(lib.get("rules")) {
            continue;
        }
        let name = lib.get("name").and_then(|x| x.as_str()).unwrap_or_default();
        let classifier_key = lib
            .pointer(&format!("/natives/{}", natives_key()))
            .and_then(|k| k.as_str())
            .map(|k| k.replace("${arch}", "64"));
        if lib.get("natives").is_some() && classifier_key.is_none() {
            continue;
        }

        let art = match &classifier_key {
            Some(key) => lib.pointer(&format!("/downloads/classifiers/{key}")),
            None => lib.pointer("/downloads/artifact"),
        };
        if let Some(art) = art {
            let path = art.get("path").and_then(|x| x.as_str());
            let url = art.get("url").and_then(|x| x.as_str()).unwrap_or_default();
            if let (Some(path), false) = (path, url.is_empty()) {
                out.push(Task {
                    url: url.to_string(),
                    dest: lib_root.join(path),
                    sha: art.get("sha1").and_then(|x| x.as_str()).map(str::to_string),
                    size: art.get("size").and_then(|x| x.as_u64()).unwrap_or(0),
                });
                continue;
            }
        }

        if classifier_key.is_none() {
            if let Some(path) = maven_path(name) {
                let base = lib.get("url").and_then(|x| x.as_str()).unwrap_or(LIB_BASE);
                let base = if base.ends_with('/') { base.to_string() } else { format!("{base}/") };
                out.push(Task {
                    url: format!("{base}{path}"),
                    dest: lib_root.join(&path),
                    sha: lib.get("sha1").and_then(|x| x.as_str()).map(str::to_string),
                    size: 0,
                });
            }
        }
    }
    out
}

// Tek bir sürüm dosyasının (istemci, kütüphaneler, varlıklar) eksiklerini indirir.
async fn install_one(
    app: &AppHandle,
    c: &Client,
    root: &Path,
    vid: &str,
    ctx: Option<&LaunchCtx>,
) -> Result<(), String> {
    let v = read_version(root, vid)?;
    let mut tasks = Vec::new();

    if v.get("inheritsFrom").is_none() {
        if let Some(url) = v.pointer("/downloads/client/url").and_then(|x| x.as_str()) {
            tasks.push(Task {
                url: url.to_string(),
                dest: root.join("versions").join(vid).join(format!("{vid}.jar")),
                sha: v.pointer("/downloads/client/sha1").and_then(|x| x.as_str()).map(str::to_string),
                size: v.pointer("/downloads/client/size").and_then(|x| x.as_u64()).unwrap_or(0),
            });
        }
    }

    tasks.extend(library_tasks(root, &v));

    if let Some(idx_url) = v.pointer("/assetIndex/url").and_then(|x| x.as_str()) {
        let idx_id = v.pointer("/assetIndex/id").and_then(|x| x.as_str()).unwrap_or("legacy");
        let idx_sha = v.pointer("/assetIndex/sha1").and_then(|x| x.as_str());
        let idx_path = root.join("assets").join("indexes").join(format!("{idx_id}.json"));
        fetch_file(c, idx_url, &idx_path, idx_sha, ctx).await?;
        let idx: Value = serde_json::from_str(&fs::read_to_string(&idx_path).map_err(es)?).map_err(es)?;
        if let Some(objs) = idx["objects"].as_object() {
            for obj in objs.values() {
                if let Some(h) = obj.get("hash").and_then(|x| x.as_str()) {
                    if h.len() < 3 {
                        continue;
                    }
                    tasks.push(Task {
                        url: format!("{ASSET_BASE}{}/{h}", &h[..2]),
                        dest: root.join("assets").join("objects").join(&h[..2]).join(h),
                        sha: None,
                        size: obj.get("size").and_then(|x| x.as_u64()).unwrap_or(0),
                    });
                }
            }
        }
    }

    let _ = app.emit("install-progress", format!("{vid}: {} dosya kontrol ediliyor", tasks.len()));
    download_all(c, tasks, ctx, "Minecraft indiriliyor").await
}

// Loader sürümleri (inheritsFrom) için üst sürüm de kurulur.
async fn install_version(
    app: &AppHandle,
    c: &Client,
    root: &Path,
    id: &str,
    ctx: Option<&LaunchCtx>,
) -> Result<(), String> {
    let mut chain = vec![id.to_string()];
    loop {
        let last = chain.last().cloned().unwrap_or_default();
        ensure_json(c, root, &last).await?;
        let parent = read_version(root, &last)?
            .get("inheritsFrom")
            .and_then(|v| v.as_str())
            .map(str::to_string);
        match parent {
            Some(p) if chain.len() < 5 => chain.push(p),
            Some(_) => return Err("Sürüm zinciri çok derin".into()),
            None => break,
        }
    }
    for vid in &chain {
        install_one(app, c, root, vid, ctx).await?;
    }
    Ok(())
}

// Mojang Java runtime anahtarı: Windows'ta windows-x64, Linux'ta linux, macOS'ta mac-os.
fn java_platform() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows-x64"
    } else if cfg!(target_os = "macos") {
        "mac-os"
    } else {
        "linux"
    }
}

fn java_bin() -> &'static str {
    if cfg!(windows) {
        "javaw.exe"
    } else {
        "java"
    }
}

fn java_runtime_ready(base: &Path) -> bool {
    let has_bin = base.join("bin").join(java_bin()).is_file();
    let has_cfg = base.join("lib").join("jvm.cfg").is_file()
        || base.join("lib").join("amd64").join("jvm.cfg").is_file()
        || base.join("jre").join("lib").join("amd64").join("jvm.cfg").is_file();
    has_bin && has_cfg && base.join(".atemingo-java-complete").is_file()
}

// Minecraft'ın kendi Java çalışma zamanını (runtime) indirir.
async fn install_java(
    c: &Client,
    root: &Path,
    component: &str,
    ctx: Option<&LaunchCtx>,
) -> Result<(), String> {
    let platform = java_platform();
    let base = root.join("runtime").join(component).join(platform).join(component);
    if java_runtime_ready(&base) {
        return Ok(());
    }
    let _ = fs::remove_file(base.join(".atemingo-java-complete"));
    let index = get_json(c, JAVA_INDEX).await?;
    let mani = index
        .pointer(&format!("/{platform}/{component}/0/manifest/url"))
        .and_then(|x| x.as_str())
        .ok_or_else(|| format!("Java çalışma zamanı bulunamadı: {component}"))?;
    let manifest = get_json(c, mani).await?;
    let files = manifest["files"].as_object().ok_or("Java manifesti okunamadı")?;

    let mut tasks = Vec::new();
    #[cfg(unix)]
    let mut exec_files: Vec<String> = Vec::new();
    for (rel, entry) in files {
        if !safe_rel_path(rel) {
            return Err("Java manifesti güvenli olmayan dosya yolu içeriyor".into());
        }
        match entry.get("type").and_then(|x| x.as_str()) {
            Some("directory") => {
                fs::create_dir_all(base.join(rel)).map_err(es)?;
            }
            Some("file") => {
                if let Some(raw) = entry.pointer("/downloads/raw") {
                    if let Some(url) = raw.get("url").and_then(|x| x.as_str()) {
                        #[cfg(unix)]
                        {
                            if entry.get("executable").and_then(|x| x.as_bool()).unwrap_or(false) {
                                exec_files.push(rel.clone());
                            }
                        }
                        tasks.push(Task {
                            url: url.to_string(),
                            dest: base.join(rel),
                            sha: raw.get("sha1").and_then(|x| x.as_str()).map(str::to_string),
                            size: raw.get("size").and_then(|x| x.as_u64()).unwrap_or(0),
                        });
                    }
                }
            }
            _ => {}
        }
    }
    download_all(c, tasks, ctx, "Java").await?;
    // Linux/macOS: JVM çalıştırılabilir bayrağıyla indirilmez, elle verilir.
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        for rel in exec_files {
            let p = base.join(&rel);
            if p.is_file() {
                let _ = fs::set_permissions(&p, fs::Permissions::from_mode(0o755));
            }
        }
    }
    let _ = fs::write(base.join(".atemingo-java-complete"), b"ok");
    Ok(())
}

fn component_of(root: &Path, id: &str) -> String {
    let mut cur = id.to_string();
    for _ in 0..5 {
        let Ok(v) = read_version(root, &cur) else { break };
        if let Some(c) = v.pointer("/javaVersion/component").and_then(|x| x.as_str()) {
            return c.to_string();
        }
        match v.get("inheritsFrom").and_then(|x| x.as_str()) {
            Some(p) => cur = p.to_string(),
            None => break,
        }
    }
    "jre-legacy".to_string()
}

// ---------- Oyun başlatma ----------

// Sürüm JSON'unu okur. Loader sürümleri (inheritsFrom) üst sürümle birleştirilir.
struct Launch {
    ver: Value,
    jar_id: String,
}

fn read_version(root: &Path, id: &str) -> Result<Value, String> {
    let p = root.join("versions").join(id).join(format!("{id}.json"));
    let text = fs::read_to_string(&p).map_err(|_| format!("Sürüm dosyası bulunamadı: {}", p.display()))?;
    serde_json::from_str(&text).map_err(|e| format!("Sürüm dosyası bozuk ({id}): {e}"))
}

fn merge(base: &Value, child: &Value, id: &str) -> Value {
    let mut out = base.clone();
    out["id"] = Value::String(id.to_string());
    if let Some(m) = child.get("mainClass") {
        out["mainClass"] = m.clone();
    }

    // Loader kütüphaneleri önce, vanilla sonra
    let mut libs = child.get("libraries").and_then(|v| v.as_array()).cloned().unwrap_or_default();
    libs.extend(base.get("libraries").and_then(|v| v.as_array()).cloned().unwrap_or_default());
    out["libraries"] = Value::Array(libs);

    // Argümanlar: önce vanilla, sonra loader
    if child.get("arguments").is_some() || base.get("arguments").is_some() {
        let mut args = serde_json::Map::new();
        for key in ["jvm", "game"] {
            let mut arr = Vec::new();
            for src in [base, child] {
                if let Some(a) = src.pointer(&format!("/arguments/{key}")).and_then(|a| a.as_array()) {
                    arr.extend(a.iter().cloned());
                }
            }
            args.insert(key.to_string(), Value::Array(arr));
        }
        out["arguments"] = Value::Object(args);
    }
    out
}

fn load_launch(root: &Path, id: &str) -> Result<Launch, String> {
    let child = read_version(root, id)?;
    match child.get("inheritsFrom").and_then(|v| v.as_str()).map(str::to_string) {
        None => Ok(Launch {
            ver: child,
            jar_id: id.to_string(),
        }),
        Some(parent) => {
            let base = read_version(root, &parent)?;
            Ok(Launch {
                ver: merge(&base, &child, id),
                jar_id: parent,
            })
        }
    }
}

// Mojang kural/natives adları: kuralda "osx", sınıflandırıcıda "macos" kullanılır.
fn os_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "osx"
    } else {
        "linux"
    }
}

fn natives_key() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "osx"
    } else {
        "linux"
    }
}

fn natives_suffix() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}

// Mojang kuralları çalıştığı işletim sistemine ve mimariye göre süzülür.
fn rules_allow(rules: Option<&Value>) -> bool {
    let Some(arr) = rules.and_then(|r| r.as_array()) else { return true };
    let mut allowed = false;
    for r in arr {
        if r.get("features").is_some() {
            continue;
        }
        let os_match = match r.pointer("/os/name").and_then(|n| n.as_str()) {
            Some(name) => name == os_name(),
            None => true,
        };
        // 64-bit paketlerde yalnızca x86_64 (veya arch belirtilmemiş) kurallar geçerlidir.
        let arch_match = match r.pointer("/os/arch").and_then(|a| a.as_str()) {
            Some("x86") => cfg!(target_arch = "x86"),
            Some(arch) => arch == std::env::consts::ARCH || (arch == "amd64" && cfg!(target_arch = "x86_64")),
            None => true,
        };
        if os_match && arch_match {
            allowed = r.get("action").and_then(|a| a.as_str()) == Some("allow");
        }
    }
    allowed
}

fn maven_path(name: &str) -> Option<String> {
    let p: Vec<&str> = name.split(':').collect();
    if p.len() < 3 {
        return None;
    }
    let classifier = if p.len() > 3 { format!("-{}", p[3]) } else { String::new() };
    Some(format!(
        "{}/{}/{}/{}-{}{}.jar",
        p[0].replace('.', "/"),
        p[1],
        p[2],
        p[1],
        p[2],
        classifier
    ))
}

struct Libs {
    cp: Vec<PathBuf>,
    natives: Vec<PathBuf>,
}

fn collect_libs(root: &Path, ver: &Value) -> Result<Libs, String> {
    let lib_root = root.join("libraries");
    let mut cp = Vec::new();
    let mut natives = Vec::new();

    for lib in ver.get("libraries").and_then(|v| v.as_array()).into_iter().flatten() {
        if !rules_allow(lib.get("rules")) {
            continue;
        }
        let name = lib.get("name").and_then(|v| v.as_str()).unwrap_or_default();

        let classifier_key = lib
            .pointer(&format!("/natives/{}", natives_key()))
            .and_then(|k| k.as_str())
            .map(|k| k.replace("${arch}", "64"));
        if lib.get("natives").is_some() && classifier_key.is_none() {
            continue;
        }
        let is_native_new = name.ends_with(&format!(":natives-{}", natives_suffix()));

        let rel = if let Some(key) = &classifier_key {
            lib.pointer(&format!("/downloads/classifiers/{key}/path"))
                .and_then(|p| p.as_str())
                .map(str::to_string)
        } else if let Some(p) = lib.pointer("/downloads/artifact/path").and_then(|p| p.as_str()) {
            Some(p.to_string())
        } else {
            maven_path(name)
        };
        let Some(rel) = rel else { continue };

        let full = lib_root.join(&rel);
        if !full.exists() {
            return Err(format!("Kütüphane indirilemedi: {rel}"));
        }
        if classifier_key.is_some() || is_native_new {
            natives.push(full);
        } else {
            cp.push(full);
        }
    }
    Ok(Libs { cp, natives })
}

fn extract_natives(jars: &[PathBuf], dest: &Path) -> Result<usize, String> {
    fs::create_dir_all(dest).map_err(es)?;
    let mut written = 0;
    for jar in jars {
        let file = fs::File::open(jar).map_err(es)?;
        let mut zip = zip::ZipArchive::new(file).map_err(es)?;
        for i in 0..zip.len() {
            let mut entry = zip.by_index(i).map_err(es)?;
            let name = entry.name().to_string();
            if entry.is_dir() || name.starts_with("META-INF") || name.contains("..") {
                continue;
            }
            let Some(fname) = Path::new(&name).file_name() else { continue };
            let mut out = fs::File::create(dest.join(fname)).map_err(es)?;
            std::io::copy(&mut entry, &mut out).map_err(es)?;
            written += 1;
        }
    }
    Ok(written)
}

// Dosyanın (yol, boyut, tarih) parmak izi; içerik değişmedikçe pahalı işler tekrarlanmaz.
fn path_signature(path: &Path) -> String {
    let meta = fs::metadata(path).ok();
    let len = meta.as_ref().map(|m| m.len()).unwrap_or(0);
    let mtime = meta
        .as_ref()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis())
        .unwrap_or(0);
    format!("{}:{len}:{mtime}", path.display())
}

fn natives_signature(jars: &[PathBuf]) -> String {
    let mut parts: Vec<String> = jars.iter().map(|p| path_signature(p)).collect();
    parts.sort();
    parts.join("|")
}

// Natives DLL'leri her başlatmada yeniden çıkarılmaz; jar'lar ve dosya sayısı
// değişmediyse klasör olduğu gibi kalır (silinen DLL varsa yeniden çıkarılır).
fn ensure_natives(jars: &[PathBuf], dest: &Path) -> Result<(), String> {
    let stamp = dest.join(".stamp");
    let sig = natives_signature(jars);
    let present = || {
        fs::read_dir(dest)
            .map(|d| d.filter_map(|e| e.ok()).filter(|e| e.file_name() != ".stamp").count())
            .unwrap_or(0)
    };
    if let Ok(cached) = fs::read_to_string(&stamp) {
        if cached == format!("{sig}|{}", present()) {
            return Ok(());
        }
    }
    let _ = fs::remove_dir_all(dest);
    let written = extract_natives(jars, dest)?;
    fs::write(&stamp, format!("{sig}|{written}")).map_err(es)
}

// Java sürüm çıktısı exe değişmedikçe yeniden çalıştırılmaz (her başlatmada ~yüz ms).
fn probe_java(java: &str) -> Result<String, String> {
    let key = path_signature(Path::new(java));
    let cache_path = data_dir().join("java-probe.json");
    if let Ok(raw) = fs::read_to_string(&cache_path) {
        if let Ok(v) = serde_json::from_str::<Value>(&raw) {
            if v.get("key").and_then(|x| x.as_str()) == Some(key.as_str()) {
                if let Some(text) = v.get("text").and_then(|x| x.as_str()) {
                    return Ok(text.to_string());
                }
            }
        }
    }
    let out = hidden(Command::new(java).arg("-version"))
        .output()
        .map_err(|e| format!("Java bulunamadı ({java}): {e}"))?;
    let text = String::from_utf8_lossy(&out.stderr).to_string();
    let _ = fs::create_dir_all(data_dir());
    let _ = fs::write(&cache_path, json!({ "key": key, "text": text }).to_string());
    Ok(text)
}

// Önce Minecraft'ın kendi çalışma zamanı, yoksa PATH'teki javaw.
// Java mutlak yolla çözülür: PATH'teki göreli girdiler ve oyun klasörüne bırakılmış
// sahte java.exe çalıştırılmaz (CWE-426: güvenilmeyen arama yolu).
fn find_java(root: &Path, component: &str) -> Result<String, String> {
    let bundled = root
        .join("runtime")
        .join(component)
        .join(java_platform())
        .join(component)
        .join("bin")
        .join(java_bin());
    if bundled.is_file() {
        return Ok(bundled.display().to_string());
    }
    let exe = java_bin();
    let root_real = fs::canonicalize(root).unwrap_or_else(|_| root.to_path_buf());
    if let Some(path) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path) {
            if dir.as_os_str().is_empty() || dir.is_relative() {
                continue;
            }
            let candidate = dir.join(exe);
            if !candidate.is_file() {
                continue;
            }
            let real = fs::canonicalize(&candidate).unwrap_or(candidate);
            if real.starts_with(&root_real) {
                continue;
            }
            return Ok(real.display().to_string());
        }
    }
    Err("Java bulunamadı. Sürümü launcher'dan yeniden kurun veya Java 21 yükleyin.".into())
}

// Konsol penceresi açmadan çalıştırır (Windows).
fn hidden(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd
}

fn subst(s: &str, vars: &[(&str, String)]) -> String {
    let mut out = s.to_string();
    for (k, v) in vars {
        out = out.replace(&format!("${{{k}}}"), v);
    }
    out
}

fn expand_args(items: Option<&Value>, vars: &[(&str, String)]) -> Vec<String> {
    let mut out = Vec::new();
    for it in items.and_then(|v| v.as_array()).into_iter().flatten() {
        match it {
            Value::String(s) => out.push(subst(s, vars)),
            Value::Object(_) => {
                if !rules_allow(it.get("rules")) {
                    continue;
                }
                match it.get("value") {
                    Some(Value::String(s)) => out.push(subst(s, vars)),
                    Some(Value::Array(a)) => {
                        for x in a {
                            if let Some(s) = x.as_str() {
                                out.push(subst(s, vars));
                            }
                        }
                    }
                    _ => {}
                }
            }
            _ => {}
        }
    }
    out
}

// Oyunu hesap bilgisiyle başlatır. Tüm dosyalar install_version ile hazır olmalıdır.
// Oyun çökünce hata kaydını (game-launch.log, latest.log, crash-reports) birleştirir.
// Arayüzdeki "Ham günlük" görünümü için son satırlar. Launcher penceresine
// megabaytlarca metin taşınmasın diye satır ve karakter sayısı sınırlanır.
fn crash_log_tail(text: &str) -> String {
    const MAX_LINES: usize = 500;
    const MAX_CHARS: usize = 120_000;
    let lines: Vec<&str> = text.lines().collect();
    let start = lines.len().saturating_sub(MAX_LINES);
    let mut out = lines[start..].join("\n");
    if out.len() > MAX_CHARS {
        let mut cut = out.len() - MAX_CHARS;
        while cut < out.len() && !out.is_char_boundary(cut) {
            cut += 1;
        }
        out = out[cut..].to_string();
    }
    out
}

fn crash_text(game_dir: &Path, log_path: &Path) -> String {
    let mut text = fs::read_to_string(log_path).unwrap_or_default();
    text.push_str(&fs::read_to_string(game_dir.join("logs").join("latest.log")).unwrap_or_default());
    if let Ok(rd) = fs::read_dir(game_dir.join("crash-reports")) {
        let mut newest: Option<(std::time::SystemTime, PathBuf)> = None;
        for e in rd.flatten() {
            if let Ok(m) = e.metadata().and_then(|m| m.modified()) {
                if newest.as_ref().map_or(true, |(t, _)| m > *t) {
                    newest = Some((m, e.path()));
                }
            }
        }
        if let Some((_, p)) = newest {
            text.push_str(&fs::read_to_string(p).unwrap_or_default());
        }
    }
    text
}

// Bilinen hata kalıplarını Türkçe açıklamaya çevirir.
fn diagnose_crash(text: &str) -> Vec<String> {
    let t = text.to_lowercase();
    let mut out = Vec::new();
    if t.contains("incompatible mods found") || t.contains("requires version") || t.contains("requires minecraft") {
        out.push("• Mod sürüm uyumsuzluğu: bazı modlar bu Minecraft sürümüyle çalışmıyor. Modların sürümünü kontrol edip Minecraft'a uygun olanları kurun.".into());
    }
    if t.contains("requires fabric api") || t.contains("fabric-api") && t.contains("could not find") {
        out.push("• Eksik bağımlılık: bir mod Fabric API istiyor. Profile Fabric API modunu ekleyin.".into());
    }
    if t.contains("could not find required mod") || t.contains("requires mod")
        || (t.contains("which is missing") && !t.contains("of minecraft"))
    {
        out.push("• Eksik mod: bir modun gerektirdiği başka bir mod kurulu değil.".into());
    }
    if t.contains("mixin apply failed") || t.contains("mixintransformererror") {
        out.push("• Mixin hatası: iki mod aynı kodu değiştirmeye çalışıyor. Son eklenen modu kaldırıp tekrar deneyin.".into());
    }
    if t.contains("duplicate mod") || t.contains("duplicatemodsfound") {
        out.push("• Aynı mod iki kez kurulu. Klasördeki kopyalardan birini silin.".into());
    }
    if t.contains("outofmemoryerror") {
        out.push("• Bellek yetersiz: Ayarlar'dan RAM miktarını artırın.".into());
    }
    if t.contains("unsupportedclassversionerror") {
        out.push("• Java sürümü uyumsuz: bu Minecraft sürümü için farklı bir Java gerekiyor.".into());
    }
    if t.contains("noclassdeffounderror") || t.contains("classnotfoundexception") {
        out.push("• Eksik sınıf: bir mod ya da kütüphane eksik ya da yanlış sürümde.".into());
    }
    out
}

// Çökme metninde adı geçen mod kimlikleri/jar adları. Otomatik düzeltme
// yalnızca bu modlara dokunur; aksi halde alakasız modlar kapatılıyordu.
fn crash_suspects(text: &str) -> Vec<String> {
    fn is_token(c: char) -> bool {
        c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.' | '+')
    }
    fn find_all(hay: &[char], pat: &str) -> Vec<usize> {
        let pat: Vec<char> = pat.chars().collect();
        if pat.is_empty() || pat.len() > hay.len() {
            return Vec::new();
        }
        hay.windows(pat.len())
            .enumerate()
            .filter(|(_, window)| *window == pat.as_slice())
            .map(|(index, _)| index)
            .collect()
    }
    fn token_at(hay: &[char], start: usize) -> String {
        let mut index = start;
        while index < hay.len() && !is_token(hay[index]) {
            index += 1;
        }
        let begin = index;
        while index < hay.len() && is_token(hay[index]) {
            index += 1;
        }
        hay[begin..index].iter().collect()
    }
    fn token_before(hay: &[char], end: usize) -> String {
        let mut index = end;
        while index > 0 && is_token(hay[index - 1]) {
            index -= 1;
        }
        hay[index..end].iter().collect()
    }
    fn push(list: &mut Vec<String>, raw: &str) {
        let value = raw.trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '_' && c != '-' && c != '.');
        if value.len() < 3 || value.len() > 64 || list.len() >= 10 {
            return;
        }
        if value.chars().all(|c| c.is_ascii_digit() || c == '.') {
            return;
        }
        if let Some(rest) = value.strip_prefix("mc") {
            if !rest.is_empty() && rest.chars().all(|c| c.is_ascii_digit() || c == '.') {
                return;
            }
        }
        if matches!(
            value,
            "jar" | "mod" | "mods" | "minecraft" | "fabric" | "forge" | "neoforge" | "quilt" | "java" | "mixin" | "mixins" | "fabric-loader"
        ) {
            return;
        }
        if !list.iter().any(|seen| seen == value) {
            list.push(value.to_string());
        }
    }

    let lower = text.to_lowercase();
    let chars: Vec<char> = lower.chars().collect();
    let mut out: Vec<String> = Vec::new();

    // "sodium.mixins.json" / "mixins.sodium.json"
    for position in find_all(&chars, ".mixins.json") {
        let run = token_before(&chars, position);
        let id = run
            .rsplit_once('.')
            .map(|(left, _)| left.rsplit('.').next().unwrap_or(left))
            .unwrap_or(run.as_str());
        push(&mut out, id);
    }
    for position in find_all(&chars, "mixins.") {
        let candidate = token_at(&chars, position + "mixins.".chars().count());
        let candidate = candidate.strip_suffix(".json").unwrap_or(&candidate).to_string();
        if candidate != "json" {
            push(&mut out, &candidate);
        }
    }
    // "mod id: sodium", "modid: sodium"
    for pattern in ["mod id:", "modid:"] {
        for position in find_all(&chars, pattern) {
            push(&mut out, &token_at(&chars, position + pattern.chars().count()));
        }
    }
    // Mod 'Sodium' (sodium) · requires mod 'fabric-api'
    for position in find_all(&chars, "mod '") {
        let start = position + "mod '".chars().count();
        if let Some(offset) = chars[start..].iter().position(|c| *c == '\'') {
            let quote = start + offset;
            let mut index = quote + 1;
            while index < chars.len() && chars[index] == ' ' {
                index += 1;
            }
            if index < chars.len() && chars[index] == '(' {
                push(&mut out, &token_at(&chars, index + 1));
            } else {
                let quoted: String = chars[start..quote].iter().collect();
                push(&mut out, &quoted);
            }
        }
    }
    // Doğrudan geçen jar adları
    for position in find_all(&chars, ".jar") {
        let base = token_before(&chars, position);
        push(&mut out, &base);
    }
    out
}

// Fabric "Incompatible mods found" ekranından kurulması gereken modları çıkarır.
// Çıktı kimlikleri (ör. "fabric-api") Modrinth slug'ı olarak kullanılır.
fn crash_required(text: &str) -> Vec<Value> {
    fn blocked(id: &str) -> bool {
        matches!(
            id,
            "minecraft" | "java" | "fabric" | "fabric-loader" | "fabric-api" | "forge" | "neoforge" | "quilt"
        )
    }
    fn slug(value: &str) -> String {
        let mut out = String::new();
        let mut dash = false;
        for c in value.to_lowercase().chars() {
            if c.is_ascii_alphanumeric() {
                out.push(c);
                dash = false;
            } else if !out.is_empty() && !dash {
                out.push('-');
                dash = true;
            }
        }
        out.trim_end_matches('-').to_string()
    }
    // "install ..." / "requires ..." parçasındaki 'Ad' (kimlik) çiftleri.
    fn pairs(fragment: &str) -> Vec<(String, String)> {
        let chars: Vec<char> = fragment.chars().collect();
        let mut out = Vec::new();
        let mut index = 0;
        while index < chars.len() {
            if chars[index] == '\'' {
                if let Some(offset) = chars[index + 1..].iter().position(|c| *c == '\'') {
                    let end = index + 1 + offset;
                    let name: String = chars[index + 1..end].iter().collect();
                    let mut next = end + 1;
                    while next < chars.len() && chars[next].is_whitespace() {
                        next += 1;
                    }
                    let mut id = String::new();
                    if next < chars.len() && chars[next] == '(' {
                        if let Some(ioff) = chars[next + 1..].iter().position(|c| *c == ')') {
                            id = chars[next + 1..next + 1 + ioff].iter().collect();
                        }
                    }
                    let id = id.trim().to_lowercase();
                    let id = if id.is_empty() { slug(&name) } else { id };
                    if !name.trim().is_empty() && !id.is_empty() {
                        out.push((name.trim().to_string(), id));
                    }
                    index = end + 1;
                    continue;
                }
            }
            index += 1;
        }
        out
    }

    let mut out: Vec<Value> = Vec::new();
    for line in text.lines() {
        let lower = line.to_lowercase();
        // Yalnızca kurulum önerisi ve eksik bağımlılık satırları; sürüm
        // uyumsuzluğu satırlarındaki mevcut mod adları kurulacak mod değildir.
        let (fragment, is_install) = if let Some(pos) = lower.find("requires ") {
            if !line.is_char_boundary(pos) {
                continue;
            }
            (&line[pos..], false)
        } else if let Some(pos) = lower.find("install ") {
            if !line.is_char_boundary(pos) {
                continue;
            }
            (&line[pos..], true)
        } else {
            continue;
        };
        if !is_install && !lower.contains("which is missing") {
            continue;
        }
        let version = fragment
            .to_lowercase()
            .find("version ")
            .and_then(|pos| fragment.get(pos + 8..))
            .map(|rest| {
                rest.split(|c: char| !(c.is_ascii_alphanumeric() || matches!(c, '.' | '+' | '-')))
                    .next()
                    .unwrap_or("")
                    .trim()
                    .to_string()
            })
            .filter(|v| v.chars().next().map_or(false, |c| c.is_ascii_digit()));
        for (name, id) in pairs(fragment) {
            if blocked(&id) || out.len() >= 8 {
                continue;
            }
            if out.iter().any(|item| item.get("id").and_then(|v| v.as_str()) == Some(id.as_str())) {
                continue;
            }
            out.push(json!({ "id": id, "name": name, "version": version }));
        }
        // Fabric bazı satırlarda eksik modu tırnaksız yazar:
        //   "Install yet_another_config_lib_v3 version 3.8.2 or later."
        //   "... requires version 3.8.2 or later of yet_another_config_lib_v3, which is missing!"
        let lower_fragment = fragment.to_lowercase();
        let mut plain: Vec<String> = Vec::new();
        if let Some(pos) = lower_fragment.find(" of ") {
            let tail = &fragment[pos + 4..];
            plain.push(
                tail.split(|c: char| !(c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.')))
                    .next()
                    .unwrap_or("")
                    .to_string(),
            );
        }
        if is_install {
            let id = fragment[7..]
                .trim_start()
                .split(|c: char| c.is_whitespace() || c == ',')
                .next()
                .unwrap_or("")
                .trim();
            if id.chars().next().map_or(false, |c| c.is_ascii_alphanumeric()) {
                plain.push(id.to_string());
            }
        }
        for raw in plain {
            let id = raw
                .trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '_' && c != '-')
                .to_lowercase();
            if id.len() < 3 || id.len() > 64 || blocked(&id) || out.len() >= 8 {
                continue;
            }
            if id.chars().all(|c| c.is_ascii_digit() || c == '.') {
                continue;
            }
            if out.iter().any(|item| item.get("id").and_then(|v| v.as_str()) == Some(id.as_str())) {
                continue;
            }
            out.push(json!({ "id": id, "name": id, "version": version }));
        }
    }
    out
}

fn spawn_game(app: &AppHandle, root: &Path, version_id: &str, acc: &Account, game_dir: &Path, opts: &LaunchOpts, mc_version: &str) -> Result<(), String> {
    if GAME_RUNNING.load(Ordering::SeqCst) {
        return Err("Oyun zaten açık. Önce açık olan oyunu kapatın.".into());
    }
    // İlk açılışta options.txt henüz yoksa, yüksek FPS'li ve dengeli başlangıç ayarları yaz
    // (oyuncunun mevcut ayarlarına asla dokunulmaz).
    ensure_initial_fps_options(game_dir);
    let _ = ensure_branding(game_dir, mc_version);
    let has_cosmetics = cape_path().exists()
        || skin_path().exists()
        || elytra_path().exists()
        || pet_path().exists()
        || !opts.cosmetic_server.trim().is_empty();
    ensure_brand_mod(game_dir, mc_version, opts.brand_mod || has_cosmetics)?;
    ensure_cape(game_dir)?;
    ensure_skin(game_dir)?;
    ensure_elytra(game_dir)?;
    ensure_cosmetic_server(game_dir, &opts.cosmetic_server)?;
    ensure_data_pointer(game_dir)?;
    let _ = ensure_crosshair(game_dir, mc_version);
    let launch = load_launch(root, version_id)?;
    let ver = &launch.ver;

    let jar = root
        .join("versions")
        .join(&launch.jar_id)
        .join(format!("{}.jar", launch.jar_id));
    if !jar.exists() {
        return Err(format!("İstemci jar'ı indirilemedi: {}", jar.display()));
    }
    let libs = collect_libs(root, ver)?;
    let mut cp: Vec<String> = libs.cp.iter().map(|p| p.display().to_string()).collect();
    cp.push(jar.display().to_string());

    let natives_dir = root.join("natives").join(version_id);
    ensure_natives(&libs.natives, &natives_dir)?;

    let asset_index = ver
        .pointer("/assetIndex/id")
        .and_then(|v| v.as_str())
        .or_else(|| ver.get("assets").and_then(|v| v.as_str()))
        .unwrap_or("legacy")
        .to_string();

    let sep = if cfg!(windows) { ";" } else { ":" };
    let vars: Vec<(&str, String)> = vec![
        ("auth_player_name", acc.name.clone()),
        ("version_name", version_id.into()),
        ("game_directory", game_dir.display().to_string()),
        ("assets_root", root.join("assets").display().to_string()),
        ("assets_index_name", asset_index),
        ("auth_uuid", acc.uuid.clone()),
        ("auth_access_token", acc.mc_token.clone()),
        ("clientid", MS_CLIENT_ID.into()),
        ("auth_xuid", String::new()),
        ("auth_session", acc.mc_token.clone()),
        ("library_directory", root.join("libraries").display().to_string()),
        ("classpath_separator", sep.into()),
        ("user_type", (if acc.kind == "microsoft" { "msa" } else { "legacy" }).into()),
        ("version_type", ver.get("type").and_then(|v| v.as_str()).unwrap_or("release").into()),
        ("user_properties", "{}".into()),
        ("natives_directory", natives_dir.display().to_string()),
        ("launcher_name", "AtemingoLauncher".into()),
        ("launcher_version", "0.1.0".into()),
        ("classpath", cp.join(sep)),
        ("resolution_width", "1280".into()),
        ("resolution_height", "720".into()),
    ];

    let main_class = ver
        .get("mainClass")
        .and_then(|v| v.as_str())
        .ok_or("Sürüm dosyasında mainClass yok")?
        .to_string();

    let (mut jvm, mut game): (Vec<String>, Vec<String>) = if ver.get("arguments").is_some() {
        (
            expand_args(ver.pointer("/arguments/jvm"), &vars),
            expand_args(ver.pointer("/arguments/game"), &vars),
        )
    } else {
        // Eski sürüm formatı
        let jvm = vec![
            format!("-Djava.library.path={}", natives_dir.display()),
            "-cp".to_string(),
            cp.join(sep),
        ];
        let legacy = ver.get("minecraftArguments").and_then(|v| v.as_str()).unwrap_or("");
        let game = legacy.split_whitespace().map(|s| subst(s, &vars)).collect();
        (jvm, game)
    };
    // Ayarlardan gelen RAM ve ek JVM argümanları (başa eklenir).
    // Java ajanı / sınıf yolu gibi kod çalıştıran bayraklar kabul edilmez.
    let mut pre: Vec<String> = vec![format!("-Xmx{}M", opts.ram_mb.clamp(1024, 65536))];
    for arg in opts.jvm_args.split_whitespace() {
        let lower = arg.to_ascii_lowercase();
        let blocked = ["-javaagent", "-agentlib", "-agentpath", "-xbootclasspath", "-cp", "-classpath", "-jar"]
            .iter()
            .any(|flag| lower.starts_with(flag));
        if blocked {
            return Err(format!("Desteklenmeyen JVM argümanı: {arg}"));
        }
        pre.push(arg.to_string());
    }
    for (i, a) in pre.into_iter().enumerate() {
        jvm.insert(i, a);
    }
    // Pencere: tam ekran ya da ayarlanan boyut.
    if opts.fullscreen {
        game.push("--fullscreen".into());
    } else {
        game.push("--width".into());
        game.push(opts.width.to_string());
        game.push("--height".into());
        game.push(opts.height.to_string());
    }
    // Sunucuya tek tıkla bağlanma (1.20+ quickPlay).
    if !opts.server.is_empty() {
        game.push("--quickPlayMultiplayer".into());
        game.push(opts.server.clone());
    }

    let java = find_java(root, &component_of(root, version_id))?;
    let log_dir = data_dir().join("logs");
    fs::create_dir_all(&log_dir).map_err(es)?;
    let log_path = log_dir.join("game-launch.log");

    // Java gerçekten çalışıyor mu? Sürüm çıktısı ve komut loga yazılır (çıktı önbelleklenir).
    let java_version = probe_java(&java)?;
    let mut header = String::new();
    header.push_str(&format!("Java: {java}\n"));
    header.push_str(&format!("Java sürümü:\n{java_version}\n\n"));
    header.push_str(&format!(
        "Başlatma argümanı sayısı: {}\nAna sınıf: {}\n\n",
        jvm.len() + game.len(),
        main_class
    ));
    fs::write(&log_path, header).map_err(es)?;

    let out = fs::OpenOptions::new().append(true).open(&log_path).map_err(es)?;
    let err = out.try_clone().map_err(es)?;
    let mut launch_cmd = Command::new(&java);
    launch_cmd
        .args(&jvm)
        .arg(&main_class)
        .args(&game)
        .current_dir(game_dir)
        // Ortam değişkeniyle JVM'e ajan/bayrak enjekte edilmesini engelle.
        .env_remove("JAVA_TOOL_OPTIONS")
        .env_remove("_JAVA_OPTIONS")
        .env_remove("JDK_JAVA_OPTIONS");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // CREATE_NO_WINDOW | ABOVE_NORMAL_PRIORITY_CLASS: arka plan uygulamaları oyun FPS'ini düşürmesin.
        launch_cmd.creation_flags(0x0800_0000 | 0x0000_8000);
    }
    let mut child = launch_cmd
        .stdout(out)
        .stderr(err)
        .spawn()
        .map_err(|e| format!("Oyun başlatılamadı ({java}): {e}"))?;

    // Oyun açık: arayüz "OYUNDA" gösterir, Discord "Sürüm X" gösterir. Kapanınca ikisi de sıfırlanır.
    // İzleme arka planda yapılır; başlatma isteği süreci bekletmeden hemen döner.
    GAME_RUNNING.store(true, Ordering::SeqCst);
    let _ = app.emit("game-state", "running");
    start_chat_watch(&opts.cosmetic_server);
    let rpc_on = opts.discord_rpc;
    if rpc_on {
        rpc_send(RpcMsg::Game { mc: launch.jar_id.clone(), started: now_secs() as i64 });
    }
    let app_exit = app.clone();
    let crash_dir = game_dir.to_path_buf();
    let crash_log = log_path.clone();
    std::thread::spawn(move || {
        // İlk 8 saniyede kapanan süreç açılamamış sayılır; geç çökme de rapora gider.
        std::thread::sleep(Duration::from_secs(8));
        let status = match child.try_wait() {
            Ok(Some(st)) => Some(st),
            _ => child.wait().ok(),
        };
        GAME_RUNNING.store(false, Ordering::SeqCst);
        if let Some(st) = status {
            if !st.success() {
                let text = crash_text(&crash_dir, &crash_log);
                let mut advice = diagnose_crash(&text);
                let required = crash_required(&text);
                if advice.is_empty() && !required.is_empty() {
                    let names: Vec<&str> = required.iter().filter_map(|item| item.get("name").and_then(|v| v.as_str())).collect();
                    advice.push(format!("• Eksik mod: {}. Otomatik düzeltme kurmayı deneyecek.", names.join(", ")));
                }
                let payload = json!({
                    "text": advice.join("\n"),
                    "mods": crash_suspects(&text),
                    "required": required,
                    "log": crash_log_tail(&text),
                });
                let _ = app_exit.emit("game-crash", payload.to_string());
            }
        }
        if rpc_on {
            rpc_send(RpcMsg::Launcher);
        }
        let _ = app_exit.emit("game-state", "exited");
    });
    Ok(())
}

// ---------- Profiller (her profilin kendi klasörü ve modları var) ----------

#[derive(Serialize, Deserialize, Clone)]
struct Profile {
    id: String,
    name: String,
    mc_version: String,
    loader: String,   // "vanilla" | "fabric"
    #[serde(default)]
    fps_plus: bool,
    launch_id: String, // başlatılacak sürüm kimliği (fabric ise fabric-loader-...)
    created: u64,
    last_played: u64,
}

#[derive(Serialize)]
struct ProfileView {
    id: String,
    name: String,
    mc_version: String,
    loader: String,
    fps_plus: bool,
    last_played: u64,
    dir: String,
}

fn profiles_file() -> PathBuf {
    data_dir().join("profiles.json")
}

fn instance_dir(id: &str) -> PathBuf {
    data_dir().join("instances").join(id)
}

fn load_profiles() -> Vec<Profile> {
    let list: Vec<Profile> = fs::read_to_string(profiles_file())
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default();
    // profiles.json elle düzenlenirse `id`, sürüm kimlikleri ve instances klasörünün
    // dışına çıkılamasın.
    list.into_iter()
        .filter(|p| safe_id(&p.id) && safe_version_id(&p.mc_version) && safe_version_id(&p.launch_id))
        .collect()
}

fn save_profiles(list: &[Profile]) -> Result<(), String> {
    fs::create_dir_all(data_dir()).map_err(es)?;
    fs::write(profiles_file(), serde_json::to_string_pretty(list).map_err(es)?).map_err(es)
}

fn now_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn profile_view(p: &Profile) -> ProfileView {
    ProfileView {
        id: p.id.clone(),
        name: p.name.clone(),
        mc_version: p.mc_version.clone(),
        loader: p.loader.clone(),
        fps_plus: p.fps_plus,
        last_played: p.last_played,
        dir: instance_dir(&p.id).display().to_string(),
    }
}

// Profil adından klasör kimliği: yalnızca küçük harf, rakam ve tire.
fn slugify(name: &str) -> String {
    let mut out = String::new();
    for c in name.to_lowercase().chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c);
        } else if !out.is_empty() && !out.ends_with('-') {
            out.push('-');
        }
    }
    out.trim_matches('-').to_string()
}

fn safe_id(id: &str) -> bool {
    !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

// Mojang/Fabric sürüm kimlikleri klasör adı olarak kullanılır; yol ayracı kabul edilmez.
fn safe_version_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 80
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | '+'))
}

// Fabric profil JSON'unu Fabric meta'sından indirir; sürüm kimliğini döndürür.
async fn install_fabric_json(c: &Client, root: &Path, mc: &str) -> Result<String, String> {
    let loaders = get_json(c, &format!("https://meta.fabricmc.net/v2/versions/loader/{mc}")).await?;
    let lv = loaders
        .as_array()
        .and_then(|a| a.first())
        .and_then(|x| x.pointer("/loader/version"))
        .and_then(|v| v.as_str())
        .ok_or("Bu Minecraft sürümü için Fabric yükleyici bulunamadı")?
        .to_string();
    let prof = get_json(
        c,
        &format!("https://meta.fabricmc.net/v2/versions/loader/{mc}/{lv}/profile/json"),
    )
    .await?;
    let id = prof["id"].as_str().ok_or("Fabric profil kimliği alınamadı")?.to_string();
    let p = root.join("versions").join(&id).join(format!("{id}.json"));
    if let Some(d) = p.parent() {
        fs::create_dir_all(d).map_err(es)?;
    }
    fs::write(&p, serde_json::to_string_pretty(&prof).map_err(es)?).map_err(es)?;
    Ok(id)
}

#[tauri::command]
fn list_profiles() -> Vec<ProfileView> {
    let mut list = load_profiles();
    list.sort_by(|a, b| b.last_played.cmp(&a.last_played).then(a.created.cmp(&b.created)));
    list.iter().map(profile_view).collect()
}

// Mojang sürüm listesi (yalnızca kararlı sürümler, en yeni önce).
// Kırpma yok: 1.8.9 gibi eski PvP sürümleri de profilde seçilebilmeli.
#[tauri::command]
async fn mc_versions() -> Result<Vec<String>, String> {
    let c = http()?;
    let m = get_json(&c, VERSION_MANIFEST).await?;
    Ok(m["versions"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|v| v.get("type").and_then(|t| t.as_str()) == Some("release"))
        .filter_map(|v| v.get("id").and_then(|i| i.as_str()).map(str::to_string))
        .collect())
}

#[tauri::command]
async fn create_profile(
    root_dir: String,
    name: String,
    mc_version: String,
    loader: String,
    fps_plus: bool,
) -> Result<ProfileView, String> {
    let base = root(&root_dir)?;
    let name = name.trim().to_string();
    if name.is_empty() || name.chars().count() > 40 {
        return Err("Profil adı 1-40 karakter olmalı".into());
    }
    if mc_version.is_empty() || !mc_version.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-') {
        return Err("Geçersiz Minecraft sürümü".into());
    }
    let loader = if loader == "fabric" { "fabric" } else { "vanilla" }.to_string();
    if fps_plus && loader != "fabric" {
        return Err("ATEMINGO BRAND profili için Fabric yükleyicisi gerekir.".into());
    }
    if fps_plus && brand_mod_for_version(&mc_version).is_none() {
        return Err("Bu Minecraft sürümü ATEMINGO BRAND modunu desteklemiyor.".into());
    }
    let c = http()?;
    let launch_id = if loader == "fabric" {
        install_fabric_json(&c, &base, &mc_version).await?
    } else {
        ensure_json(&c, &base, &mc_version).await?;
        mc_version.clone()
    };

    let mut list = load_profiles();
    let mut id = slugify(&name);
    if id.is_empty() {
        id = "profil".into();
    }
    let stem = id.clone();
    let mut n = 2;
    while list.iter().any(|p| p.id == id) {
        id = format!("{stem}-{n}");
        n += 1;
    }
    for sub in ["mods", "resourcepacks", "shaderpacks", "saves", "config"] {
        fs::create_dir_all(instance_dir(&id).join(sub)).map_err(es)?;
    }

    let p = Profile {
        id,
        name,
        mc_version,
        loader,
        fps_plus,
        launch_id,
        created: now_secs(),
        last_played: 0,
    };
    let view = profile_view(&p);
    list.push(p);
    save_profiles(&list)?;
    Ok(view)
}

#[tauri::command]
fn delete_profile(id: String) -> Result<(), String> {
    if !safe_id(&id) {
        return Err("Geçersiz profil".into());
    }
    let mut list = load_profiles();
    list.retain(|p| p.id != id);
    save_profiles(&list)?;
    fs::remove_dir_all(instance_dir(&id)).map_err(es)
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase", default)]
struct LaunchOpts {
    ram_mb: u32,
    jvm_args: String,
    fullscreen: bool,
    width: u32,
    height: u32,
    discord_rpc: bool,
    server: String,
    brand_mod: bool,
    cosmetic_server: String,
}

impl Default for LaunchOpts {
    fn default() -> Self {
        Self { ram_mb: 4096, jvm_args: String::new(), fullscreen: false, width: 1280, height: 720, discord_rpc: true, server: String::new(), brand_mod: false, cosmetic_server: String::new() }
    }
}

#[tauri::command]
async fn launch_version(
    app: AppHandle,
    state: tauri::State<'_, LaunchControl>,
    root_dir: String,
    profile_id: String,
    opts: Option<LaunchOpts>,
) -> Result<(), String> {
    let mut opts = opts.unwrap_or_default();
    let cancel = state.cancel.clone();
    cancel.store(false, Ordering::SeqCst);
    let base = root(&root_dir)?;
    if !safe_id(&profile_id) {
        return Err("Geçersiz profil".into());
    }
    let mut list = load_profiles();
    let idx = list
        .iter()
        .position(|p| p.id == profile_id)
        .ok_or("Profil bulunamadı; listeyi yenileyin")?;
    opts.brand_mod |= list[idx].fps_plus;
    let version_id = list[idx].launch_id.clone();
    let profile_name = list[idx].name.clone();
    let mc_version = list[idx].mc_version.clone();
    let game_dir = instance_dir(&profile_id);
    fs::create_dir_all(&game_dir).map_err(es)?;

    let acc = load_account().ok_or("Önce giriş yapın: alt çubuktaki hesap alanına tıklayın")?;
    let ctx = LaunchCtx::new(&app, &profile_name, &mc_version, cancel.clone());
    ctx.emit("preparing", "Hesap kontrol ediliyor");
    let auth_client = http_auth()?;
    let acc = refresh_account(&auth_client, acc).await?;
    if ctx.cancelled() {
        return Err(LAUNCH_CANCELLED.to_string());
    }
    let c = http()?;

    // Fabric profilinin sürüm dosyası eksikse (silinmiş ya da yarım kalmış), Fabric'i yeniden kur.
    let mut version_id = version_id;
    if version_id.starts_with("fabric-loader-")
        && !base.join("versions").join(&version_id).join(format!("{version_id}.json")).exists()
    {
        version_id = install_fabric_json(&c, &base, &list[idx].mc_version).await?;
        list[idx].launch_id = version_id.clone();
    }

    if ctx.cancelled() {
        return Err(LAUNCH_CANCELLED.to_string());
    }
    install_version(&app, &c, &base, &version_id, Some(&ctx)).await?;
    if ctx.cancelled() {
        return Err(LAUNCH_CANCELLED.to_string());
    }
    let component = component_of(&base, &version_id);
    install_java(&c, &base, &component, Some(&ctx)).await?;
    if cancel.load(Ordering::SeqCst) {
        return Err(LAUNCH_CANCELLED.to_string());
    }
    if ctx.needed.load(Ordering::Relaxed) {
        ctx.emit("starting", "Oyun başlatılıyor");
    }

    list[idx].last_played = now_secs();
    save_profiles(&list)?;

    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || spawn_game(&app2, &base, &version_id, &acc, &game_dir, &opts, &mc_version))
        .await
        .map_err(es)?
}

// Modrinth modpack (.mrpack): yollar önce doğrulanır, sonra profil oluşturulur ve modlar indirilir.
// Bir hata olursa oluşturulan profil silinir.
async fn install_pack_contents(
    app: &AppHandle,
    archive: &mut zip::ZipArchive<fs::File>,
    inst: &Path,
    tasks: Vec<(String, String, Option<String>)>,
) -> Result<(), String> {
    let c = http()?;
    let total = tasks.len();
    let mut jobs: Vec<(String, PathBuf, Option<String>)> = Vec::new();
    for (url, rel, sha) in tasks {
        let dest = inst.join(&rel);
        if let Some(d) = dest.parent() {
            fs::create_dir_all(d).map_err(es)?;
        }
        jobs.push((url, dest, sha));
    }
    let results: Vec<Result<(), String>> = stream::iter(jobs)
        .map(|(url, dest, sha)| {
            let c = c.clone();
            async move { fetch_file(&c, &url, &dest, sha.as_deref(), None).await }
        })
        .buffer_unordered(8)
        .collect()
        .await;
    let mut done = 0usize;
    for r in results {
        r?;
        done += 1;
        if done % 10 == 0 || done == total {
            let _ = app.emit("install-progress", format!("Modlar indiriliyor: {done}/{total}"));
        }
    }

    let _ = app.emit("install-progress", "Ayarlar kopyalanıyor…".to_string());
    let mut entries = 0usize;
    let mut total = 0u64;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(es)?;
        let Some(name) = entry.enclosed_name() else { continue };
        let rel = name
            .strip_prefix("overrides")
            .or_else(|_| name.strip_prefix("client-overrides"))
            .ok()
            .map(|p| p.to_path_buf());
        let Some(rel) = rel else { continue };
        if rel.as_os_str().is_empty() {
            continue;
        }
        let out = inst.join(&rel);
        if entry.is_dir() {
            fs::create_dir_all(&out).map_err(es)?;
            continue;
        }
        entries += 1;
        total = total.saturating_add(entry.size());
        if entries > 20_000 || total > 2 * 1024 * 1024 * 1024 {
            return Err("Modpack içeriği çok büyük".into());
        }
        if let Some(d) = out.parent() {
            fs::create_dir_all(d).map_err(es)?;
        }
        let mut f = fs::File::create(&out).map_err(es)?;
        std::io::copy(&mut entry, &mut f).map_err(es)?;
    }
    Ok(())
}

#[tauri::command]
async fn import_mrpack(app: AppHandle, root_dir: String, file_path: String) -> Result<ProfileView, String> {
    validate_zip_file(Path::new(&file_path), 2 * 1024 * 1024 * 1024)?;
    let result = import_mrpack_inner(app, root_dir, file_path).await;
    match &result {
        Ok(view) => audit("modpack-import", &view.name),
        Err(e) => audit("modpack-import-fail", e),
    }
    result
}

async fn import_mrpack_inner(app: AppHandle, root_dir: String, file_path: String) -> Result<ProfileView, String> {
    let file = fs::File::open(&file_path).map_err(es)?;
    let mut archive = zip::ZipArchive::new(file).map_err(es)?;
    let index: Value = {
        let mut entry = archive
            .by_name("modrinth.index.json")
            .map_err(|_| "Bu dosya geçerli bir .mrpack değil (modrinth.index.json yok)".to_string())?;
        if entry.size() > 4 * 1024 * 1024 {
            return Err("Modpack dizini çok büyük".into());
        }
        let mut text = String::new();
        std::io::Read::read_to_string(&mut entry, &mut text).map_err(es)?;
        serde_json::from_str(&text).map_err(es)?
    };

    let pack_name: String = index["name"].as_str().unwrap_or("Modpack").chars().take(40).collect();
    let deps = &index["dependencies"];
    let mc = deps["minecraft"]
        .as_str()
        .ok_or("Modpack Minecraft sürümünü belirtmiyor")?
        .to_string();
    if deps.get("fabric-loader").is_none() {
        return Err("Yalnızca Fabric modpack'leri destekleniyor. Bu paket Fabric kullanmıyor.".into());
    }

    // Dosya yollarını profil oluşturmadan önce doğrula.
    let mut tasks: Vec<(String, String, Option<String>)> = Vec::new();
    for f in index["files"].as_array().cloned().unwrap_or_default() {
        if f["env"]["client"].as_str() == Some("unsupported") {
            continue;
        }
        let rel = f["path"].as_str().ok_or("Geçersiz dosya yolu")?;
        let safe = !rel.is_empty()
            && !rel.contains('\\')
            && Path::new(rel).components().all(|c| matches!(c, std::path::Component::Normal(_)));
        if !safe {
            return Err(format!("Güvensiz dosya yolu reddedildi: {rel}"));
        }
        let url = f["downloads"]
            .as_array()
            .and_then(|a| a.iter().find_map(|u| u.as_str().filter(|s| s.starts_with("https://cdn.modrinth.com/"))))
            .ok_or("Modpack dosyası için indirme bağlantısı bulunamadı")?;
        tasks.push((url.to_string(), rel.to_string(), f["hashes"]["sha1"].as_str().map(str::to_string)));
    }

    let _ = app.emit("install-progress", "Modpack profili oluşturuluyor…".to_string());
    let view = create_profile(root_dir, pack_name, mc, "fabric".to_string(), false).await?;
    let inst = PathBuf::from(&view.dir);

    if let Err(e) = install_pack_contents(&app, &mut archive, &inst, tasks).await {
        let _ = delete_profile(view.id.clone());
        return Err(e);
    }
    let _ = app.emit("install-progress", "Modpack hazır".to_string());
    Ok(view)
}

// ---------- Modpack dışa aktarma (.mrpack) ----------

// Yerel modlar ve ayarlar overrides/ altına gömülür: paket çevrimdışı da kurulabilir.
fn add_tree_to_zip(
    zip: &mut zip::ZipWriter<fs::File>,
    dir: &Path,
    prefix: &str,
    opts: zip::write::SimpleFileOptions,
) -> Result<usize, String> {
    let Ok(rd) = fs::read_dir(dir) else { return Ok(0) };
    let mut files = 0usize;
    for entry in rd.flatten() {
        let ft = entry.file_type().map_err(es)?;
        if ft.is_symlink() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().replace('\\', "/");
        let zip_name = format!("{prefix}/{name}");
        if ft.is_dir() {
            zip.add_directory(format!("{zip_name}/"), opts).map_err(es)?;
            files += add_tree_to_zip(zip, &entry.path(), &zip_name, opts)?;
        } else {
            zip.start_file(zip_name, opts).map_err(es)?;
            let mut f = fs::File::open(entry.path()).map_err(es)?;
            std::io::copy(&mut f, zip).map_err(es)?;
            files += 1;
        }
    }
    Ok(files)
}

fn write_mrpack(
    dir: &Path,
    name: &str,
    mc: &str,
    loader: &str,
    launch_id: &str,
    out: &Path,
) -> Result<usize, String> {
    if !dir.is_dir() {
        return Err("Profil klasörü bulunamadı".into());
    }

    let mut deps = serde_json::Map::new();
    deps.insert("minecraft".into(), Value::String(mc.to_string()));
    if loader == "fabric" {
        if let Some(rest) = launch_id.strip_prefix("fabric-loader-") {
            let suffix = format!("-{mc}");
            let lv = rest.strip_suffix(&suffix).unwrap_or(rest);
            deps.insert("fabric-loader".into(), Value::String(lv.to_string()));
        }
    }

    let index = json!({
        "formatVersion": 1,
        "game": "minecraft",
        "versionId": "1.0.0",
        "name": name,
        "summary": "",
        "files": [],
        "dependencies": deps,
    });

    if let Some(parent) = out.parent() {
        fs::create_dir_all(parent).map_err(es)?;
    }
    let file = fs::File::create(out).map_err(es)?;
    let mut zip = zip::ZipWriter::new(file);
    let opts = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);

    zip.start_file("modrinth.index.json", opts).map_err(es)?;
    zip.write_all(serde_json::to_string_pretty(&index).map_err(es)?.as_bytes())
        .map_err(es)?;

    let mut count = 0usize;
    // Modlar ve ayarların yanında kaynak paketleri, shaderlar ve oyunun kendi
    // video ayarları (options.txt) da taşınır ki profil karşı tarafta aynı görünsün.
    for folder in ["mods", "config", "defaultconfigs", "resourcepacks", "shaderpacks"] {
        let src = dir.join(folder);
        if !src.is_dir() {
            continue;
        }
        zip.add_directory(format!("overrides/{folder}/"), opts).map_err(es)?;
        count += add_tree_to_zip(&mut zip, &src, &format!("overrides/{folder}"), opts)?;
    }
    let options = dir.join("options.txt");
    if options.is_file() {
        zip.start_file("overrides/options.txt", opts).map_err(es)?;
        let mut f = fs::File::open(&options).map_err(es)?;
        std::io::copy(&mut f, &mut zip).map_err(es)?;
        count += 1;
    }
    zip.finish().map_err(es)?;
    Ok(count)
}

#[tauri::command]
fn export_mrpack(profile_id: String, out_path: String) -> Result<Value, String> {
    if !safe_id(&profile_id) {
        return Err("Geçersiz profil".into());
    }
    let profile = load_profiles()
        .into_iter()
        .find(|p| p.id == profile_id)
        .ok_or("Profil bulunamadı")?;
    let out = out_path.trim().to_string();
    if out.is_empty() {
        return Err("Kayıt konumu seçilmedi".into());
    }
    let out = if out.to_ascii_lowercase().ends_with(".mrpack") {
        out
    } else {
        format!("{out}.mrpack")
    };
    let dest = PathBuf::from(&out);
    let files = write_mrpack(
        &instance_dir(&profile.id),
        &profile.name,
        &profile.mc_version,
        &profile.loader,
        &profile.launch_id,
        &dest,
    )?;
    Ok(json!({ "path": dest.display().to_string(), "files": files }))
}

// Arkadaş sunucusuna Microsoft belirteciyle istek atar; sunucu hesabı Mojang'dan doğrular.
async fn request_with_token(
    c: &Client,
    url: &str,
    get: bool,
    body: Option<&Value>,
    token: &str,
) -> Result<(reqwest::StatusCode, Value), String> {
    let req = if get {
        c.get(url)
    } else {
        match body {
            Some(b) => c.post(url).json(b),
            None => c.post(url),
        }
    };
    let resp = req
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| format!("Arkadaş sunucusuna ulaşılamadı: {e}"))?;
    let status = resp.status();
    let json: Value = resp.json().await.unwrap_or(Value::Null);
    Ok((status, json))
}

// Minecraft belirteci yalnızca burada, oturum anahtarı almak için kullanılır.
async fn fetch_session(c: &Client, base: &str, mc_token: &str) -> Result<String, String> {
    let (status, json) =
        request_with_token(c, &format!("{base}/servers/whoami"), false, None, mc_token).await?;
    if status == reqwest::StatusCode::UNAUTHORIZED {
        return Err("Microsoft oturumunun süresi doldu. Hesap penceresinden yeniden giriş yapın.".into());
    }
    if !status.is_success() {
        return Err(json["error"].as_str().unwrap_or("Arkadaş sunucusu oturum anahtarı vermedi").to_string());
    }
    match json["session"].as_str() {
        Some(token) if token.starts_with("AT-SESS-") => Ok(token.to_string()),
        _ => Err("Arkadaş sunucusu güncel değil: güvenli oturum anahtarı vermedi. Sunucuyu güncelleyin.".into()),
    }
}

// Arkadaş sunucusuna oturum anahtarıyla istek atar; Minecraft belirteci üçüncü tarafa gitmez.
// Microsoft hesabı kendi oturumunu kullanır; crack/misafir hesap, cihazda saklanan
// sohbet oturumunu (mp) kullanır.
async fn server_call(server_url: &str, get: bool, path: &str, body: Option<Value>) -> Result<Value, String> {
    let base = server_url.trim_end_matches('/');
    if base.is_empty() {
        return Err("Arkadaş sunucusu adresi ayarlanmadı. Ayarlar'dan sunucu adresini girin.".into());
    }
    check_server_url(base)?;
    let c = http_strict()?;
    let url = format!("{base}{path}");
    if let Some(mut acc) = load_account().filter(|a| a.kind == "microsoft") {
        let key = session_key(base, &acc.uuid);
        let mut store = load_sessions();
        let mut token = store.tokens.get(&key).cloned().unwrap_or_default();
        if token.is_empty() {
            // Belirteç süresi yaklaşmışsa önce Microsoft oturumunu sessizce yenile.
            if let Ok(fresh) = refresh_account(&c, acc.clone()).await {
                acc = fresh;
            }
            token = match fetch_session(&c, base, &acc.mc_token).await {
                Ok(t) => t,
                Err(_) => {
                    // Sunucu eski mc_token'ı reddettiyse refresh_token ile zorunlu yenile ve tekrar dene.
                    acc = refresh_account_inner(&c, acc, true).await?;
                    fetch_session(&c, base, &acc.mc_token).await?
                }
            };
            store.tokens.insert(key.clone(), token.clone());
            let _ = save_sessions(&store);
        }
        let (mut status, mut json) =
            request_with_token(&c, &url, get, body.as_ref(), &token).await?;
        if status == reqwest::StatusCode::UNAUTHORIZED {
            // Sunucu oturumu süresi dolmuş olabilir; gerekirse Microsoft belirtecini de yenileyip tekrar dene.
            if let Ok(fresh) = refresh_account(&c, acc.clone()).await {
                acc = fresh;
            }
            token = match fetch_session(&c, base, &acc.mc_token).await {
                Ok(t) => t,
                Err(_) => {
                    acc = refresh_account_inner(&c, acc, true).await?;
                    fetch_session(&c, base, &acc.mc_token).await?
                }
            };
            store.tokens.insert(key, token.clone());
            let _ = save_sessions(&store);
            let (retry_status, retry_json) =
                request_with_token(&c, &url, get, body.as_ref(), &token).await?;
            status = retry_status;
            json = retry_json;
        }
        if status == reqwest::StatusCode::UNAUTHORIZED {
            return Err("Microsoft oturumunun süresi doldu. Hesap penceresinden yeniden giriş yapın.".into());
        }
        if !status.is_success() {
            return Err(json["error"].as_str().unwrap_or("İstek reddedildi").to_string());
        }
        return Ok(json);
    }

    let store = load_sessions();
    let mp_token = store.mp.get(base).cloned().unwrap_or_default();
    if mp_token.is_empty() {
        return Err("Sohbet için önce bir sohbet hesabı oluşturun.".into());
    }
    let (status, json) = request_with_token(&c, &url, get, body.as_ref(), &mp_token).await?;
    if status == reqwest::StatusCode::UNAUTHORIZED {
        return Err("Sohbet oturumunun süresi doldu. Arkadaşlar sayfasından yeniden giriş yapın.".into());
    }
    if !status.is_success() {
        return Err(json["error"].as_str().unwrap_or("İstek reddedildi").to_string());
    }
    Ok(json)
}

#[tauri::command]
async fn server_whoami(server_url: String) -> Result<Value, String> {
    server_call(&server_url, false, "/servers/whoami", None).await
}

#[tauri::command]
async fn server_add(server_url: String, name: String, ip: String) -> Result<Value, String> {
    if !valid_server_name(&name) {
        return Err("Sunucu adı 1-40 karakter olmalı ve < > içeremez.".into());
    }
    if !valid_server_addr(ip.trim()) {
        return Err("Sunucu adresi geçersiz. Örnek: play.ornek.com:25565".into());
    }
    if !rate_ok("server-add", 5, Duration::from_secs(60)) {
        return Err("Çok fazla sunucu ekleme denemesi. Bir dakika sonra tekrar deneyin.".into());
    }
    audit("server-add", &format!("{name} {}", ip.trim()));
    server_call(&server_url, false, "/servers/add", Some(json!({ "name": name, "ip": ip.trim() }))).await
}

#[tauri::command]
async fn chat_send(server_url: String, to: String, text: String) -> Result<Value, String> {
    if !valid_player_name(&to) {
        return Err("Geçersiz alıcı adı.".into());
    }
    let text = clean_chat_text(&text)?;
    if !rate_ok("chat-send", 20, Duration::from_secs(10)) {
        return Err("Çok hızlı mesaj gönderiyorsunuz. Kısa bir mola verin.".into());
    }
    server_call(&server_url, false, "/chat/send", Some(json!({ "to": to, "text": text }))).await
}

#[tauri::command]
async fn chat_inbox(server_url: String, since: i64) -> Result<Value, String> {
    server_call(&server_url, true, &format!("/chat/inbox?since={}", since.max(0)), None).await
}

#[tauri::command]
async fn chat_thread(server_url: String, other: String, since: i64) -> Result<Value, String> {
    if !valid_player_name(&other) {
        return Err("Geçersiz oyuncu adı.".into());
    }
    server_call(
        &server_url,
        true,
        &format!("/chat/thread?with={other}&since={}", since.max(0)),
        None,
    )
    .await
}

#[tauri::command]
async fn friends_state(server_url: String) -> Result<Value, String> {
    server_call(&server_url, false, "/friends/state", None).await
}

#[tauri::command]
async fn friends_request(server_url: String, name: String) -> Result<Value, String> {
    let clean = name.trim().trim_start_matches('@').trim();
    if !valid_player_name(clean) {
        return Err("Geçersiz kullanıcı adı (@).".into());
    }
    if !rate_ok("friend-action", 20, Duration::from_secs(60)) {
        return Err("Çok fazla arkadaşlık isteği. Bir dakika sonra tekrar deneyin.".into());
    }
    server_call(&server_url, false, "/friends/request", Some(json!({ "name": clean }))).await
}

#[tauri::command]
async fn social_update_profile(
    server_url: String,
    display_name: Option<String>,
    email: Option<String>,
    allow_friend_requests: Option<bool>,
    allow_non_friend_dm: Option<bool>,
) -> Result<Value, String> {
    let mut obj = serde_json::Map::new();
    if let Some(dn) = display_name {
        obj.insert("displayName".into(), json!(dn.trim()));
    }
    if let Some(em) = email {
        obj.insert("email".into(), json!(em.trim()));
    }
    if let Some(v) = allow_friend_requests {
        obj.insert("allowFriendRequests".into(), json!(v));
    }
    if let Some(v) = allow_non_friend_dm {
        obj.insert("allowNonFriendDm".into(), json!(v));
    }
    server_call(&server_url, false, "/mp/profile", Some(Value::Object(obj))).await
}

#[tauri::command]
async fn social_upload_avatar(server_url: String, avatar: String) -> Result<Value, String> {
    if avatar.len() > 180_000 {
        return Err("Profil fotoğrafı çok büyük (maks 130 KB).".into());
    }
    server_call(&server_url, false, "/mp/avatar", Some(json!({ "avatar": avatar }))).await
}

#[tauri::command]
async fn friends_accept(server_url: String, name: String) -> Result<Value, String> {
    if !valid_player_name(&name) {
        return Err("Geçersiz oyuncu adı.".into());
    }
    server_call(&server_url, false, "/friends/accept", Some(json!({ "name": name }))).await
}

#[tauri::command]
async fn friends_decline(server_url: String, name: String) -> Result<Value, String> {
    if !valid_player_name(&name) {
        return Err("Geçersiz oyuncu adı.".into());
    }
    server_call(&server_url, false, "/friends/decline", Some(json!({ "name": name }))).await
}

#[tauri::command]
async fn friends_remove(server_url: String, name: String) -> Result<Value, String> {
    if !valid_player_name(&name) {
        return Err("Geçersiz oyuncu adı.".into());
    }
    server_call(&server_url, false, "/friends/remove", Some(json!({ "name": name }))).await
}

#[tauri::command]
async fn friends_search(server_url: String, query: String) -> Result<Value, String> {
    let query = query.trim();
    if query.is_empty() || query.chars().count() > 16 || !valid_player_name(query) {
        return Err("Arama 3-16 karakterlik bir oyuncu adı olmalı.".into());
    }
    if !rate_ok("friend-search", 20, Duration::from_secs(60)) {
        return Err("Çok fazla arama. Bir dakika sonra tekrar deneyin.".into());
    }
    server_call(&server_url, false, "/players/search", Some(json!({ "q": query }))).await
}

fn detect_active_mc_server() -> Option<String> {
    let log_path = data_dir().join("logs").join("latest.log");
    let modified = fs::metadata(&log_path).ok()?.modified().ok()?;
    if modified.elapsed().ok()? > Duration::from_secs(15 * 60) {
        return None;
    }
    let raw = fs::read_to_string(log_path).ok()?;
    let mut last_server: Option<String> = None;
    for line in raw.lines().rev().take(400) {
        if line.contains("Stopping!") || line.contains("Disconnecting") || line.contains("Disconnected") {
            return None;
        }
        if let Some(pos) = line.find("Connecting to ") {
            let rest = &line[pos + "Connecting to ".len()..];
            let host = rest.split(',').next().unwrap_or("").trim();
            let port = rest.split(',').nth(1).unwrap_or("").trim().split_whitespace().next().unwrap_or("");
            if !host.is_empty() && host.len() <= 128 && host.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_')) {
                last_server = Some(if !port.is_empty() && port != "25565" && port.chars().all(|c| c.is_ascii_digit()) {
                    format!("{host}:{port}")
                } else {
                    host.to_string()
                });
                break;
            }
        }
    }
    last_server
}

#[tauri::command]
async fn launcher_ping(server_url: String) -> Result<Value, String> {
    let body = detect_active_mc_server().map(|s| json!({ "server": s, "serverIp": s }));
    server_call(&server_url, false, "/launcher/ping", body).await
}

// Kalp atışı: hesap türünden bağımsız çalışır, kimlik doğrulaması istemez.
// Kurulum kimliği, varsa oyuncu adı ve hesap türü gönderilir; panel premium/crack ayırır.
#[tauri::command]
async fn launcher_hello(server_url: String, client_id: String, name: String, kind: String) -> Result<Value, String> {
    let id = client_id.trim();
    if !(8..=64).contains(&id.len()) || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("İstemci kimliği geçersiz".into());
    }
    let name = name.trim();
    if !name.is_empty() && !valid_player_name(name) {
        return Err("Oyuncu adı geçersiz".into());
    }
    let kind = if kind == "microsoft" { "microsoft" } else { "offline" };
    server_public_post(&server_url, "/launcher/hello", &json!({ "id": id, "name": name, "kind": kind })).await
}

// ---- Crack / misafir hesaplar için sohbet hesabı ----
// Parola sunucuda scrypt ile saklanır; cihazda yalnızca kısa ömürlü oturum anahtarı tutulur.
async fn social_post(server_url: &str, path: &str, body: &Value) -> Result<(reqwest::StatusCode, Value), String> {
    let base = server_url.trim_end_matches('/');
    if base.is_empty() {
        return Err("Arkadaş sunucusu adresi ayarlanmadı. Ayarlar'dan sunucu adresini girin.".into());
    }
    check_server_url(base)?;
    let response = http_strict()?
        .post(format!("{base}{path}"))
        .json(body)
        .send()
        .await
        .map_err(|e| format!("Arkadaş sunucusuna ulaşılamadı: {e}"))?;
    let status = response.status();
    let json: Value = response.json().await.unwrap_or(Value::Null);
    Ok((status, json))
}

fn valid_social_password(password: &str) -> bool {
    (6..=64).contains(&password.chars().count()) && !password.chars().any(|c| c.is_control())
}

fn store_mp_session(base: &str, token: &str, name: &str) {
    let mut store = load_sessions();
    store.mp.insert(base.to_string(), token.to_string());
    store.mp_names.insert(base.to_string(), name.to_string());
    let _ = save_sessions(&store);
}

#[tauri::command]
async fn social_status(server_url: String) -> Result<Value, String> {
    if let Some(acc) = load_account().filter(|a| a.kind == "microsoft") {
        return Ok(json!({ "linked": true, "kind": "microsoft", "name": acc.name }));
    }
    let base = server_url.trim_end_matches('/');
    if base.is_empty() {
        return Ok(json!({ "linked": false, "kind": null, "name": null }));
    }
    check_server_url(base)?;
    let store = load_sessions();
    let token = store.mp.get(base).cloned().unwrap_or_default();
    let name = store.mp_names.get(base).cloned().unwrap_or_default();
    if token.is_empty() || name.is_empty() {
        return Ok(json!({ "linked": false, "kind": null, "name": null }));
    }
    let c = http_strict()?;
    let (status, json) = request_with_token(&c, &format!("{base}/mp/whoami"), false, None, &token).await?;
    if !status.is_success() {
        // Ağ/sunucu hatasında yerel hesap korunur; kullanıcı yeniden giriş yapana kadar sohbet çevrimdışı kalır.
        return Ok(json!({ "linked": false, "kind": "mp", "name": name, "expired": true }));
    }
    Ok(json!({ "linked": true, "kind": "mp", "name": json["name"].as_str().unwrap_or(&name) }))
}

#[tauri::command]
async fn social_register(
    server_url: String,
    name: String,
    password: String,
    display_name: Option<String>,
    email: Option<String>,
) -> Result<Value, String> {
    let name = name.trim().trim_start_matches('@').trim();
    if !valid_player_name(name) {
        return Err("Kullanıcı adı (@) 3-16 karakter olmalı; yalnızca harf, rakam ve _.".into());
    }
    if !valid_social_password(&password) {
        return Err("Parola 6-64 karakter olmalı.".into());
    }
    if !rate_ok("social-account", 6, Duration::from_secs(60)) {
        return Err("Çok fazla deneme. Bir dakika sonra tekrar deneyin.".into());
    }
    let dn = display_name.unwrap_or_default().trim().to_string();
    let em = email.unwrap_or_default().trim().to_string();
    let (status, json) = social_post(
        &server_url,
        "/mp/register",
        &json!({
            "name": name,
            "displayName": if dn.is_empty() { name } else { dn.as_str() },
            "email": em,
            "password": password,
        }),
    )
    .await?;
    if status.is_success() {
        let base = server_url.trim_end_matches('/');
        if let Some(session) = json["session"].as_str() {
            if let Some(saved) = json["name"].as_str() {
                store_mp_session(base, session, saved);
            }
        }
        audit("social-register", name);
        return Ok(json);
    }
    if status == reqwest::StatusCode::CONFLICT {
        return Err(
            json["error"]
                .as_str()
                .unwrap_or("Bu kullanıcı adı (@) zaten alınmış. Farklı bir kullanıcı adı deneyin.")
                .to_string(),
        );
    }
    Err(json["error"].as_str().unwrap_or("Sohbet hesabı oluşturulamadı").to_string())
}

#[tauri::command]
async fn social_login(server_url: String, name: String, password: String) -> Result<Value, String> {
    let raw = name.trim();
    let clean = raw.trim_start_matches('@').trim();
    let is_email = raw.contains('@') && raw.contains('.');
    if (!is_email && !valid_player_name(clean)) || password.is_empty() || password.chars().count() > 64 {
        return Err("Kullanıcı adı veya parola geçersiz.".into());
    }
    if !rate_ok("social-account", 6, Duration::from_secs(60)) {
        return Err("Çok fazla deneme. Bir dakika sonra tekrar deneyin.".into());
    }
    let login_id = if is_email { raw } else { clean };
    let (status, json) = social_post(&server_url, "/mp/login", &json!({ "name": login_id, "password": password })).await?;
    if status.is_success() {
        let base = server_url.trim_end_matches('/');
        if let Some(session) = json["session"].as_str() {
            if let Some(saved) = json["name"].as_str() {
                store_mp_session(base, session, saved);
            }
        }
        audit("social-login", login_id);
        return Ok(json);
    }
    if json["code"].as_str() == Some("MP_NO_ACCOUNT") {
        return Err("Bu adla kayıtlı sohbet hesabı yok. Önce hesap oluşturun.".into());
    }
    Err(json["error"].as_str().unwrap_or("Giriş başarısız").to_string())
}

#[tauri::command]
async fn social_reset_request(server_url: String, name: String, email: String) -> Result<Value, String> {
    let clean = name.trim().trim_start_matches('@').trim();
    let mail = email.trim();
    if mail.is_empty() || !mail.contains('@') {
        return Err("Geçerli bir e-posta adresi girin.".into());
    }
    let (status, json) = social_post(
        &server_url,
        "/mp/reset-request",
        &json!({ "name": clean, "email": mail }),
    )
    .await?;
    if status.is_success() {
        return Ok(json);
    }
    Err(json["error"].as_str().unwrap_or("Şifre sıfırlama isteği gönderilemedi.").to_string())
}

#[tauri::command]
async fn social_reset_confirm(
    server_url: String,
    name: String,
    email: String,
    code: String,
    new_password: String,
) -> Result<Value, String> {
    let clean = name.trim().trim_start_matches('@').trim();
    if !valid_social_password(&new_password) {
        return Err("Yeni parola 6-64 karakter olmalı.".into());
    }
    let (status, json) = social_post(
        &server_url,
        "/mp/reset-confirm",
        &json!({
            "name": clean,
            "email": email.trim(),
            "code": code.trim(),
            "newPassword": new_password,
        }),
    )
    .await?;
    if status.is_success() {
        let base = server_url.trim_end_matches('/');
        if let Some(session) = json["session"].as_str() {
            if let Some(saved) = json["name"].as_str() {
                store_mp_session(base, session, saved);
            }
        }
        return Ok(json);
    }
    Err(json["error"].as_str().unwrap_or("Şifre sıfırlama başarısız.").to_string())
}

#[tauri::command]
async fn social_logout(server_url: String) -> Result<Value, String> {
    let base = server_url.trim_end_matches('/').to_string();
    let mut store = load_sessions();
    let before = store.mp.len();
    store.mp.remove(&base);
    store.mp_names.remove(&base);
    if store.mp.len() != before {
        save_sessions(&store)?;
    }
    audit("social-logout", &base);
    Ok(json!({ "ok": true }))
}

async fn server_public_post(server_url: &str, path: &str, body: &Value) -> Result<Value, String> {
    let base = server_url.trim_end_matches('/');
    if base.is_empty() {
        return Err("Arkadaş sunucusu adresi ayarlanmadı. Ayarlar'dan sunucu adresini girin.".into());
    }
    check_server_url(base)?;
    let response = http_strict()?
        .post(format!("{base}{path}"))
        .json(body)
        .send()
        .await
        .map_err(|e| format!("Arkadaş sunucusuna ulaşılamadı: {e}"))?;
    let status = response.status();
    let json: Value = response.json().await.map_err(es)?;
    if !status.is_success() {
        return Err(json["error"].as_str().unwrap_or("İstek reddedildi").to_string());
    }
    Ok(json)
}

// Yönetim panelinden yayınlanan ayarlar (duyuru, bakım, minimum sürüm).
#[tauri::command]
async fn server_config(server_url: String) -> Result<Value, String> {
    server_public_get(&server_url, "/config").await
}

async fn server_public_get(server_url: &str, path: &str) -> Result<Value, String> {
    let base = server_url.trim_end_matches('/');
    if base.is_empty() {
        return Err("Arkadaş sunucusu adresi ayarlanmadı. Ayarlar'dan sunucu adresini girin.".into());
    }
    check_server_url(base)?;
    let response = http_strict()?
        .get(format!("{base}{path}"))
        .send()
        .await
        .map_err(|e| format!("Arkadaş sunucusuna ulaşılamadı: {e}"))?;
    let status = response.status();
    let json: Value = response.json().await.map_err(es)?;
    if !status.is_success() {
        return Err(json["error"].as_str().unwrap_or("İstek reddedildi").to_string());
    }
    Ok(json)
}

#[tauri::command]
async fn publish_cosmetic(
    server_url: String,
    kind: String,
    bytes: Option<Vec<u8>>,
    data: Option<Value>,
) -> Result<Value, String> {
    let body = match kind.as_str() {
        "cape" | "skin" | "elytra" => match bytes {
            Some(bytes) => {
                validate_cosmetic_png(&bytes, &kind)?;
                json!({ "kind": kind, "image": bytes })
            }
            None => json!({ "kind": kind, "data": null }),
        },
        "pet" | "outfit" => match data {
            None | Some(Value::Null) => json!({ "kind": kind, "data": null }),
            Some(data) => {
                if kind == "pet" {
                    validate_avatar(&data, "pet-")?;
                } else {
                    validate_outfit(&data)?;
                }
                json!({ "kind": kind, "data": data })
            }
        },
        _ => return Err("Geçersiz kozmetik türü".into()),
    };
    if !rate_ok("cosmetic-upload", 10, Duration::from_secs(60)) {
        return Err("Çok fazla yükleme denemesi. Bir dakika sonra tekrar deneyin.".into());
    }
    audit("cosmetic-upload", &kind);
    server_call(&server_url, false, "/cosmetics", Some(body)).await
}

#[tauri::command]
async fn cosmetic_users(server_url: String) -> Result<Value, String> {
    server_public_get(&server_url, "/cosmetics").await
}

#[tauri::command]
async fn get_cosmetics(server_url: String, name: String) -> Result<Value, String> {
    let valid_name = (3..=16).contains(&name.len())
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
    if !valid_name {
        return Err("Geçersiz oyuncu adı".into());
    }
    server_public_get(&server_url, &format!("/cosmetics/{name}")).await
}

// Paylaşım kodları "AT-XXXX-XXXX" biçimindedir (12 karakter).
fn valid_share_code(code: &str) -> bool {
    let bytes = code.as_bytes();
    bytes.len() == 12
        && code.starts_with("AT")
        && bytes[2] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(i, b)| i == 2 || i == 7 || b.is_ascii_uppercase() || (b'2'..=b'9').contains(b))
}

// Kozmetik görselini ya da profil mod listesini kısa bir kodla paylaşır.
#[tauri::command]
async fn share_create(
    server_url: String,
    kind: String,
    image: Option<Vec<u8>>,
    profile: Option<Value>,
) -> Result<Value, String> {
    let body = match (kind.as_str(), image, profile) {
        ("skin" | "cape", Some(bytes), _) => {
            validate_cosmetic_png(&bytes, &kind)?;
            let list: Vec<Value> = bytes.into_iter().map(Value::from).collect();
            json!({ "kind": kind, "image": list })
        }
        ("profile", _, Some(p)) => json!({ "kind": kind, "profile": p }),
        _ => return Err("Paylaşılacak içerik bulunamadı".into()),
    };
    if !rate_ok("share-create", 10, Duration::from_secs(60)) {
        return Err("Çok fazla paylaşım kodu oluşturdunuz. Bir dakika sonra tekrar deneyin.".into());
    }
    audit("share-create", &kind);
    server_call(&server_url, false, "/share", Some(body)).await
}

#[tauri::command]
async fn share_get(server_url: String, code: String) -> Result<Value, String> {
    let code = code.trim().to_ascii_uppercase();
    if !valid_share_code(&code) {
        return Err("Paylaşım kodu geçersiz (AT-XXXX-XXXX)".into());
    }
    server_public_get(&server_url, &format!("/share/{code}")).await
}

#[derive(Deserialize)]
struct MinecraftProfileIdentity {
    id: String,
    name: String,
}

#[derive(Serialize)]
struct MinecraftProfile {
    id: String,
    name: String,
    skin: Vec<u8>,
    cape: Option<Vec<u8>>,
}

async fn official_texture(c: &Client, url: Option<&str>, kind: &str) -> Result<Option<Vec<u8>>, String> {
    let Some(url) = url else {
        return Ok(None);
    };
    let texture_id = url
        .strip_prefix("https://textures.minecraft.net/texture/")
        .or_else(|| url.strip_prefix("http://textures.minecraft.net/texture/"))
        .filter(|id| !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_hexdigit()))
        .ok_or_else(|| format!("Minecraft {kind} adresi geçersiz."))?;
    let texture_url = format!("https://textures.minecraft.net/texture/{texture_id}");
    let response = c
        .get(texture_url)
        .send()
        .await
        .map_err(|e| format!("Minecraft {kind} dokusu indirilemedi: {e}"))?
        .error_for_status()
        .map_err(|e| format!("Minecraft {kind} dokusu alınamadı: {e}"))?;
    if response.content_length().is_some_and(|length| length > 512 * 1024) {
        return Err(format!("Minecraft {kind} dokusu 512 KB sınırını aşıyor."));
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|e| format!("Minecraft {kind} dokusu okunamadı: {e}"))?;
    if bytes.len() > 512 * 1024 || !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err(format!("Minecraft {kind} dokusu geçersiz veya çok büyük."));
    }
    Ok(Some(bytes.to_vec()))
}

#[tauri::command]
async fn minecraft_profile(name: String) -> Result<MinecraftProfile, String> {
    let name = name.trim();
    let valid_name = (3..=16).contains(&name.len())
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
    if !valid_name {
        return Err("Geçersiz Minecraft oyuncu adı.".into());
    }

    let c = http()?;
    let response = c
        .get(format!("https://api.mojang.com/users/profiles/minecraft/{name}"))
        .send()
        .await
        .map_err(|e| format!("Minecraft profili aranamadı: {e}"))?;
    if response.status() == reqwest::StatusCode::NOT_FOUND {
        return Err("Bu isimle Minecraft hesabı bulunamadı.".into());
    }
    let profile = response
        .error_for_status()
        .map_err(|e| format!("Minecraft profili alınamadı: {e}"))?
        .json::<MinecraftProfileIdentity>()
        .await
        .map_err(|e| format!("Minecraft profili okunamadı: {e}"))?;
    let session_profile: Value = c
        .get(format!(
            "https://sessionserver.mojang.com/session/minecraft/profile/{}",
            profile.id
        ))
        .send()
        .await
        .map_err(|e| format!("Minecraft skin bilgisi alınamadı: {e}"))?
        .error_for_status()
        .map_err(|e| format!("Minecraft skin bilgisi alınamadı: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Minecraft skin bilgisi okunamadı: {e}"))?;
    let encoded_textures = session_profile
        .pointer("/properties")
        .and_then(Value::as_array)
        .and_then(|properties| {
            properties.iter().find(|property| {
                property.get("name").and_then(Value::as_str) == Some("textures")
            })
        })
        .and_then(|property| property.get("value"))
        .and_then(Value::as_str)
        .ok_or_else(|| "Minecraft profilinde skin bilgisi bulunamadı.".to_string())?;
    let texture_data: Value = serde_json::from_slice(
        &BASE64
            .decode(encoded_textures)
            .map_err(|e| format!("Minecraft skin bilgisi çözülemedi: {e}"))?,
    )
    .map_err(|e| format!("Minecraft skin bilgisi okunamadı: {e}"))?;
    let skin_url = texture_data.pointer("/textures/SKIN/url").and_then(Value::as_str);
    let cape_url = texture_data.pointer("/textures/CAPE/url").and_then(Value::as_str);
    let skin = official_texture(&c, skin_url, "skin")
        .await?
        .ok_or_else(|| "Bu Minecraft hesabında kullanılabilir skin bulunamadı.".to_string())?;
    let cape = official_texture(&c, cape_url, "pelerin").await?;
    Ok(MinecraftProfile {
        id: profile.id,
        name: profile.name,
        skin,
        cape,
    })
}

// ---------- Güncelleme: site üzerindeki version.json ----------
const UPDATE_URL: &str = "https://atemingo.github.io/AtemingoLauncher/updates/version.json";

#[derive(Serialize)]
struct UpdateInfo {
    available: bool,
    current: String,
    version: String,
    notes: String,
    url: String,
    sha1: String,
    sha256: String,
    // Kurulum yöntemi: "exe" (Windows), "appimage" (Linux AppImage), "deb" (Linux paketi).
    method: String,
}

fn version_newer(new: &str, cur: &str) -> bool {
    let parse = |v: &str| -> Vec<u64> {
        v.trim_start_matches('v').split('.').map(|p| p.parse::<u64>().unwrap_or(0)).collect()
    };
    let (a, b) = (parse(new), parse(cur));
    for i in 0..a.len().max(b.len()) {
        let x = a.get(i).copied().unwrap_or(0);
        let y = b.get(i).copied().unwrap_or(0);
        if x != y {
            return x > y;
        }
    }
    false
}

// Sunucu listesi: webview yerine Rust üzerinden çekilir (tarayıcı kısıtlarından etkilenmez).
const SERVERS_URL: &str = "https://atemingo.github.io/AtemingoLauncher/updates/servers.json";

#[tauri::command]
async fn server_list() -> Result<Value, String> {
    let c = http()?;
    get_json(&c, SERVERS_URL).await
}

// Canlı sunucu durumu: mcsrvstat.us üzerinden çevrimiçi/oyuncu bilgisi.
#[tauri::command]
async fn server_status(host: String) -> Result<Value, String> {
    let host = host.trim().to_string();
    let valid = !host.is_empty()
        && host.len() <= 200
        && host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | ':' | '_'));
    if !valid {
        return Err("Geçersiz sunucu adresi".into());
    }
    let c = http()?;
    get_json(&c, &format!("https://api.mcsrvstat.us/3/{host}")).await
}

#[tauri::command]
async fn check_update() -> Result<UpdateInfo, String> {
    let c = http()?;
    let j = get_json(&c, UPDATE_URL).await?;
    let default_version = j["version"].as_str().unwrap_or("0.0.0");
    let default_notes = j["notes"].as_str().unwrap_or_default();
    // Linux: AppImage olarak çalışıyorsa AppImage, kurulu paket ise .deb güncellemesi indirilir.
    let (version, notes, url, sha1, sha256, method) = if cfg!(target_os = "linux") {
        let version = j["linux_version"].as_str().unwrap_or(default_version).to_string();
        let notes = j["linux_notes"].as_str().unwrap_or(default_notes).to_string();
        if std::env::var_os("APPIMAGE").is_some() {
            (
                version,
                notes,
                j["linux_url"].as_str().unwrap_or_default().to_string(),
                j["linux_sha1"].as_str().unwrap_or_default().to_string(),
                j["linux_sha256"].as_str().unwrap_or_default().to_string(),
                "appimage".to_string(),
            )
        } else {
            (
                version,
                notes,
                j["linux_deb"].as_str().unwrap_or_default().to_string(),
                j["linux_deb_sha1"].as_str().unwrap_or_default().to_string(),
                j["linux_deb_sha256"].as_str().unwrap_or_default().to_string(),
                "deb".to_string(),
            )
        }
    } else {
        (
            default_version.to_string(),
            default_notes.to_string(),
            j["url"].as_str().unwrap_or_default().to_string(),
            j["sha1"].as_str().unwrap_or_default().to_string(),
            j["sha256"].as_str().unwrap_or_default().to_string(),
            "exe".to_string(),
        )
    };
    Ok(UpdateInfo {
        available: !url.trim().is_empty()
            && (sha256.len() == 64 || sha1.len() == 40)
            && version_newer(&version, env!("CARGO_PKG_VERSION")),
        current: env!("CARGO_PKG_VERSION").to_string(),
        version,
        notes,
        url,
        sha1,
        sha256,
        method,
    })
}

// PowerShell tek tırnaklı metin: içindeki tırnaklar ikilenir.
fn ps(path: &Path) -> String {
    format!("'{}'", path.to_string_lossy().replace('\'', "''"))
}

// Kurulum dosyasını indirir, özetini doğrular, kurulumu uygular.
// Yalnızca https + güvenilir alan adı; özet zorunlu; yönlendirme yalnızca güvenilir alan adlarına.
// Windows'ta NSIS kurucusu, Linux'ta AppImage yerinde değiştirilir; .deb paketi
// sistem kurucusuna devredilir.
#[tauri::command]
async fn install_update(app: AppHandle, url: String, sha1: String, sha256: Option<String>) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        install_update_windows(app, url, sha1, sha256).await
    }
    #[cfg(target_os = "linux")]
    {
        install_update_linux(app, url, sha1, sha256).await
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        let _ = (app, url, sha1, sha256);
        Err("Otomatik güncelleme bu sistemde desteklenmiyor. Sürümü siteden indirin.".into())
    }
}

#[cfg(target_os = "windows")]
async fn install_update_windows(app: AppHandle, url: String, sha1: String, sha256: Option<String>) -> Result<(), String> {
    let target = reqwest::Url::parse(url.trim()).map_err(|_| "Güncelleme bağlantısı geçersiz".to_string())?;
    let host = target.host_str().unwrap_or("").to_ascii_lowercase();
    let trusted = target.scheme() == "https"
        && ((host == "github.com" && target.path().starts_with("/atemingo/AtemingoLauncher/releases/download/"))
            || (host == "atemingo.github.io" && target.path().starts_with("/AtemingoLauncher/")));
    if !trusted {
        return Err("Güncelleme bağlantısı güvenilir değil".into());
    }
    let want_sha256 = sha256.unwrap_or_default().trim().to_ascii_lowercase();
    let want_sha1 = sha1.trim().to_ascii_lowercase();
    if want_sha256.len() != 64 && want_sha1.len() != 40 {
        return Err("Güncelleme dosyasının özeti eksik; kurulum iptal edildi".into());
    }
    let c = http_update()?;
    let resp = c.get(target).send().await.map_err(es)?.error_for_status().map_err(es)?;
    let final_host = resp.url().host_str().unwrap_or("").to_ascii_lowercase();
    if !update_host_allowed(&final_host) {
        return Err("Güncelleme bağlantısı güvenilir değil".into());
    }
    let bytes = resp.bytes().await.map_err(es)?;
    if bytes.len() > 300 * 1024 * 1024 || !bytes.starts_with(b"MZ") {
        return Err("Güncelleme dosyası geçerli bir kurulum değil".into());
    }
    let ok = if want_sha256.len() == 64 {
        hex(&Sha256::digest(&bytes)).eq_ignore_ascii_case(&want_sha256)
    } else {
        hex(&Sha1::digest(&bytes)).eq_ignore_ascii_case(&want_sha1)
    };
    if !ok {
        return Err("Güncelleme dosyası doğrulanamadı (özet uyuşmuyor)".into());
    }
    let dir = data_dir().join("updates");
    fs::create_dir_all(&dir).map_err(es)?;
    let path = dir.join("AtemingoLauncher-setup.exe");
    fs::write(&path, &bytes).map_err(es)?;
    let me = std::env::current_exe().map_err(es)?;
    let pid = std::process::id();
    // Arka planda gizlice: launcher kapandıktan sonra kurucu /S (sessiz) çalışır, kullanıcı verileri
    // korunur (kaldırma yapılmaz), ardından yeni sürüm yeniden başlatılır.
    // Kurulum kullanıcı hesabına yapıldığı için UAC istemi yok; eski sürüm Program Files'ta
    // çalışıyor olsa bile yeniden açılan sürüm her zaman yeni kurulan exe'dir.
    let (setup, me_path) = (ps(&path), ps(&me));
    let script = format!(
        "try {{ Wait-Process -Id {pid} -Timeout 120 -ErrorAction SilentlyContinue }} catch {{}}; \
         try {{ Start-Process -FilePath {setup} -ArgumentList '/S' -Wait -ErrorAction Stop }} catch {{}}; \
         $new = Join-Path $env:LOCALAPPDATA 'AtemingoLauncher/atemingo-launcher.exe'; \
         if (Test-Path $new) {{ Start-Process -FilePath $new }} else {{ Start-Process -FilePath {me_path} }}",
    );
    hidden(
        std::process::Command::new("powershell").args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script]),
    )
    .spawn()
    .map_err(es)?;
    app.exit(0);
    Ok(())
}

// Kabuk komutu için tek tırnaklı yol: içindeki tırnaklar kaçırılır.
#[cfg(target_os = "linux")]
fn sh_quote(path: &Path) -> String {
    format!("'{}'", path.to_string_lossy().replace('\'', "'\\''"))
}

// Linux güncellemesi: AppImage çalışıyorsa yeni dosya kendi yerine geçirilip launcher
// yeniden başlatılır. Kurulu paket (.deb) ise dosya indirilip sistem kurucusuna verilir.
#[cfg(target_os = "linux")]
async fn install_update_linux(app: AppHandle, url: String, sha1: String, sha256: Option<String>) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;

    let target = reqwest::Url::parse(url.trim()).map_err(|_| "Güncelleme bağlantısı geçersiz".to_string())?;
    let host = target.host_str().unwrap_or("").to_ascii_lowercase();
    let trusted = target.scheme() == "https"
        && ((host == "github.com" && target.path().starts_with("/atemingo/AtemingoLauncher/releases/download/"))
            || (host == "atemingo.github.io" && target.path().starts_with("/AtemingoLauncher/")));
    if !trusted {
        return Err("Güncelleme bağlantısı güvenilir değil".into());
    }
    let want_sha256 = sha256.unwrap_or_default().trim().to_ascii_lowercase();
    let want_sha1 = sha1.trim().to_ascii_lowercase();
    if want_sha256.len() != 64 && want_sha1.len() != 40 {
        return Err("Güncelleme dosyasının özeti eksik; kurulum iptal edildi".into());
    }
    let c = http_update()?;
    let resp = c.get(target.clone()).send().await.map_err(es)?.error_for_status().map_err(es)?;
    let final_host = resp.url().host_str().unwrap_or("").to_ascii_lowercase();
    if !update_host_allowed(&final_host) {
        return Err("Güncelleme bağlantısı güvenilir değil".into());
    }
    let bytes = resp.bytes().await.map_err(es)?;
    if bytes.len() > 400 * 1024 * 1024 {
        return Err("Güncelleme dosyası çok büyük".into());
    }
    let is_deb = target.path().ends_with(".deb") || bytes.starts_with(b"!<arch>\n");
    if !is_deb && !bytes.starts_with(b"\x7fELF") {
        return Err("Güncelleme dosyası geçerli bir Linux kurulumu değil".into());
    }
    let ok = if want_sha256.len() == 64 {
        hex(&Sha256::digest(&bytes)).eq_ignore_ascii_case(&want_sha256)
    } else {
        hex(&Sha1::digest(&bytes)).eq_ignore_ascii_case(&want_sha1)
    };
    if !ok {
        return Err("Güncelleme dosyası doğrulanamadı (özet uyuşmuyor)".into());
    }

    // AppImage: çalışan dosyanın yanına yazılır; launcher kapanınca yerine geçirilip açılır.
    if let Some(appimage) = std::env::var_os("APPIMAGE").map(PathBuf::from).filter(|p| p.is_file()) {
        if is_deb {
            return Err("AppImage olarak çalışıyorsunuz; .deb güncellemesi uygulanamaz.".into());
        }
        let name = appimage
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "AtemingoLauncher.AppImage".into());
        let new_path = appimage.with_file_name(format!(".{name}.yeni"));
        fs::write(&new_path, &bytes).map_err(|e| format!("Güncelleme yazılamadı (klasör salt okunur olabilir): {e}"))?;
        fs::set_permissions(&new_path, fs::Permissions::from_mode(0o755)).map_err(es)?;
        let pid = std::process::id();
        // Arka planda: launcher kapanana kadar beklenir, dosya yerine geçirilir ve yeniden açılır.
        let script = format!(
            "i=0; while kill -0 {pid} 2>/dev/null && [ \"$i\" -lt 600 ]; do sleep 0.2; i=$((i+1)); done; \
             mv -f {new} {old}; chmod +x {old}; nohup {old} >/dev/null 2>&1 &",
            new = sh_quote(&new_path),
            old = sh_quote(&appimage),
        );
        let spawned = hidden(
            Command::new("setsid")
                .arg("sh")
                .arg("-c")
                .arg(&script)
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null()),
        )
        .spawn();
        if spawned.is_err() {
            hidden(
                Command::new("sh")
                    .arg("-c")
                    .arg(&script)
                    .stdin(std::process::Stdio::null())
                    .stdout(std::process::Stdio::null())
                    .stderr(std::process::Stdio::null()),
            )
            .spawn()
            .map_err(es)?;
        }
        app.exit(0);
        return Ok(());
    }

    // Kurulu paket: .deb indirilip sistem kurucusuna verilir; launcher açık kalır.
    if is_deb {
        let dir = data_dir().join("updates");
        fs::create_dir_all(&dir).map_err(es)?;
        let path = dir.join("AtemingoLauncher-linux.deb");
        fs::write(&path, &bytes).map_err(es)?;
        fs::set_permissions(&path, fs::Permissions::from_mode(0o644)).map_err(es)?;
        hidden(
            Command::new("xdg-open")
                .arg(&path)
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null()),
        )
        .spawn()
        .map_err(|e| format!("Paket kurucusu açılamadı: {e}"))?;
        return Ok(());
    }
    Err("Bu kurulum türünde otomatik güncelleme desteklenmiyor; site üzerinden AppImage indirin.".into())
}

// Başlangıç ekranı ve splash metni: Mojang yerine ATEMINGO, splash yazısı "ATEMİNGO LAUNCHER".
// Paket her başlatmada profil klasörüne yazılır ve options.txt'de etkinleştirilir.
const BRANDING_PACK_FILE: &str = "AtemingoLauncher.zip";
const LEGACY_BRANDING_PACK_FILE: &str = "atemingo-branding.zip";
const OLD_MENU_PACK_FILE: &str = "atemingo-menu.zip";

// Pelerin: launcher'da çizilen PNG data_dir/capes/active.png'de saklanır, her oyun açılışında
// oyun klasörüne atemingo-cape.png olarak kopyalanır (ATEMİNGO modu bu dosyayı kullanır).
fn cape_path() -> PathBuf {
    data_dir().join("capes").join("active.png")
}

fn cape_library_dir() -> PathBuf {
    data_dir().join("capes").join("library")
}

fn cape_library_index_path() -> PathBuf {
    cape_library_dir().join("index.json")
}

#[derive(Serialize, Deserialize, Clone, Default)]
struct CapeLibraryEntry {
    name: String,
    updated_at: u64,
}

#[derive(Serialize)]
struct SavedCape {
    id: String,
    name: String,
    bytes: Vec<u8>,
    active: bool,
    updated_at: u64,
}

fn cape_id_for_bytes(bytes: &[u8]) -> String {
    let digest = hex(&Sha256::digest(bytes));
    digest.chars().take(16).collect()
}

fn valid_cape_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_hexdigit())
}

fn clean_cape_name(raw: Option<&str>) -> String {
    let trimmed = raw
        .unwrap_or("")
        .trim()
        .trim_end_matches(".png")
        .trim_end_matches(".PNG")
        .trim();
    let cleaned: String = trimmed
        .chars()
        .filter(|c| !c.is_control())
        .take(36)
        .collect();
    if cleaned.is_empty() {
        "Pelerin".to_string()
    } else {
        cleaned
    }
}

fn load_cape_library_index() -> HashMap<String, CapeLibraryEntry> {
    fs::read_to_string(cape_library_index_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_cape_library_index(index: &HashMap<String, CapeLibraryEntry>) {
    let dir = cape_library_dir();
    let _ = fs::create_dir_all(&dir);
    if let Ok(json) = serde_json::to_string_pretty(index) {
        let _ = fs::write(cape_library_index_path(), json);
    }
}

fn archive_cape_to_library(bytes: &[u8], name: Option<&str>) -> Result<String, String> {
    let dir = cape_library_dir();
    fs::create_dir_all(&dir).map_err(es)?;
    let id = cape_id_for_bytes(bytes);
    let file_path = dir.join(format!("{id}.png"));
    if !file_path.exists() {
        fs::write(&file_path, bytes).map_err(es)?;
    }
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let mut index = load_cape_library_index();
    let entry = index.entry(id.clone()).or_insert_with(|| CapeLibraryEntry {
        name: clean_cape_name(name),
        updated_at: now,
    });
    if let Some(n) = name.filter(|s| !s.trim().is_empty()) {
        entry.name = clean_cape_name(Some(n));
    }
    entry.updated_at = now;
    save_cape_library_index(&index);
    Ok(id)
}

fn validate_cosmetic_png(bytes: &[u8], kind: &str) -> Result<(), String> {
    if bytes.len() < 24
        || bytes.len() > 512 * 1024
        || !bytes.starts_with(b"\x89PNG\r\n\x1a\n")
        || &bytes[12..16] != b"IHDR"
    {
        return Err("Geçersiz veya çok büyük PNG dosyası".into());
    }
    let width = u32::from_be_bytes(bytes[16..20].try_into().map_err(es)?);
    let height = u32::from_be_bytes(bytes[20..24].try_into().map_err(es)?);
    let valid_dimensions = match kind {
        "cape" | "elytra" => width == 64 && height == 32,
        "skin" => width == 64 && (height == 64 || height == 32),
        _ => false,
    };
    if !valid_dimensions {
        return Err(match kind {
            "cape" => "Pelerin PNG boyutu 64×32 olmalı".into(),
            "elytra" => "Kanat PNG boyutu 64×32 olmalı".into(),
            _ => "Skin PNG boyutu 64×64 veya 64×32 olmalı".into(),
        });
    }
    Ok(())
}

#[tauri::command]
fn save_cape(bytes: Vec<u8>, name: Option<String>) -> Result<(), String> {
    validate_cosmetic_png(&bytes, "cape")?;
    let p = cape_path();
    if let Some(d) = p.parent() {
        fs::create_dir_all(d).map_err(es)?;
    }
    fs::write(&p, &bytes).map_err(es)?;
    let _ = archive_cape_to_library(&bytes, name.as_deref());
    Ok(())
}

#[tauri::command]
fn clear_cape() -> Result<(), String> {
    let p = cape_path();
    if p.exists() {
        fs::remove_file(&p).map_err(es)?;
    }
    Ok(())
}

#[tauri::command]
fn get_cape() -> Vec<u8> {
    fs::read(cape_path()).unwrap_or_default()
}

#[tauri::command]
fn list_saved_capes() -> Vec<SavedCape> {
    let active_bytes = fs::read(cape_path()).unwrap_or_default();
    let active_id = if !active_bytes.is_empty() && validate_cosmetic_png(&active_bytes, "cape").is_ok() {
        let id = cape_id_for_bytes(&active_bytes);
        let lib_file = cape_library_dir().join(format!("{id}.png"));
        if !lib_file.exists() {
            let _ = archive_cape_to_library(&active_bytes, Some("Pelerin"));
        }
        Some(id)
    } else {
        None
    };

    let dir = cape_library_dir();
    let Ok(entries) = fs::read_dir(&dir) else {
        return Vec::new();
    };
    let index = load_cape_library_index();
    let mut out = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()).map(|s| s.eq_ignore_ascii_case("png")) != Some(true) {
            continue;
        }
        let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };
        if !valid_cape_id(stem) {
            continue;
        }
        let Ok(bytes) = fs::read(&path) else {
            continue;
        };
        if validate_cosmetic_png(&bytes, "cape").is_err() {
            continue;
        }
        let meta = index.get(stem);
        let updated_at = meta
            .map(|m| m.updated_at)
            .unwrap_or_else(|| {
                entry
                    .metadata()
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_secs())
                    .unwrap_or(0)
            });
        let name = meta
            .map(|m| m.name.clone())
            .filter(|n| !n.trim().is_empty())
            .unwrap_or_else(|| "Pelerin".to_string());
        out.push(SavedCape {
            id: stem.to_string(),
            name,
            bytes,
            active: active_id.as_deref() == Some(stem),
            updated_at,
        });
    }
    out.sort_by(|a, b| b.updated_at.cmp(&a.updated_at).then_with(|| a.id.cmp(&b.id)));
    out.truncate(100);
    out
}

#[tauri::command]
fn equip_saved_cape(id: String) -> Result<Vec<u8>, String> {
    if !valid_cape_id(&id) {
        return Err("Geçersiz pelerin kimliği".into());
    }
    let src = cape_library_dir().join(format!("{id}.png"));
    let bytes = fs::read(&src).map_err(|_| "Kayıtlı pelerin bulunamadı".to_string())?;
    validate_cosmetic_png(&bytes, "cape")?;
    let p = cape_path();
    if let Some(d) = p.parent() {
        fs::create_dir_all(d).map_err(es)?;
    }
    fs::write(&p, &bytes).map_err(es)?;
    Ok(bytes)
}

#[tauri::command]
fn delete_saved_cape(id: String) -> Result<(), String> {
    if !valid_cape_id(&id) {
        return Err("Geçersiz pelerin kimliği".into());
    }
    let target = cape_library_dir().join(format!("{id}.png"));
    if target.exists() {
        fs::remove_file(&target).map_err(es)?;
    }
    let mut index = load_cape_library_index();
    if index.remove(&id).is_some() {
        save_cape_library_index(&index);
    }
    Ok(())
}

#[derive(Serialize, Deserialize, Clone)]
struct CatalogCape {
    uuid: String,
    name: String,
    #[serde(default)]
    creator: String,
    icon: String,
    texture: String,
    #[serde(default)]
    category: String,
}

const CAPE_CATALOG_URL: &str = "https://bedrock-cosmos.app/capes/capes.json";

fn cape_catalog_cache_path() -> PathBuf {
    data_dir().join("capes").join("catalog-cache.json")
}

fn is_valid_catalog_cape(item: &CatalogCape) -> bool {
    !item.uuid.trim().is_empty()
        && !item.name.trim().is_empty()
        && (item.texture.starts_with("https://bedrock-cosmos.app/capes/")
            || item.texture.starts_with("https://capes.bedrock-cosmos.app/"))
        && (item.icon.starts_with("https://capes.bedrock-cosmos.app/")
            || item.icon.starts_with("https://bedrock-cosmos.app/"))
}

#[tauri::command]
async fn fetch_cape_catalog() -> Result<Vec<CatalogCape>, String> {
    let client = http()?;
    match client.get(CAPE_CATALOG_URL).send().await {
        Ok(resp) if resp.status().is_success() => {
            let raw = resp.text().await.map_err(es)?;
            let parsed: Vec<CatalogCape> = serde_json::from_str(&raw).map_err(es)?;
            let clean: Vec<CatalogCape> = parsed.into_iter().filter(is_valid_catalog_cape).collect();
            if !clean.is_empty() {
                let cache = cape_catalog_cache_path();
                if let Some(d) = cache.parent() {
                    let _ = fs::create_dir_all(d);
                }
                if let Ok(json) = serde_json::to_string(&clean) {
                    let _ = fs::write(&cache, json);
                }
            }
            Ok(clean)
        }
        err => {
            if let Ok(cached) = fs::read_to_string(cape_catalog_cache_path()) {
                if let Ok(list) = serde_json::from_str::<Vec<CatalogCape>>(&cached) {
                    if !list.is_empty() {
                        return Ok(list);
                    }
                }
            }
            match err {
                Ok(resp) => Err(format!("Pelerin kataloğu alınamadı (HTTP {})", resp.status())),
                Err(e) => Err(format!("Pelerin kataloğu alınamadı: {e}")),
            }
        }
    }
}

#[tauri::command]
async fn fetch_cape_texture(url: String) -> Result<Vec<u8>, String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://bedrock-cosmos.app/capes/")
        || trimmed.starts_with("https://capes.bedrock-cosmos.app/"))
    {
        return Err("İzin verilmeyen pelerin adresi".into());
    }
    let client = http()?;
    let resp = client.get(trimmed).send().await.map_err(es)?;
    if !resp.status().is_success() {
        return Err(format!("Pelerin indirilemedi (HTTP {})", resp.status()));
    }
    let bytes = resp.bytes().await.map_err(es)?;
    if bytes.len() < 24 || bytes.len() > 512 * 1024 || !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("Geçersiz pelerin PNG dosyası".into());
    }
    Ok(bytes.to_vec())
}

fn skin_path() -> PathBuf {
    data_dir().join("skins").join("active.png")
}

// Kozmetik katmanları oyuna yazılırken taban skin bozulmasın diye ayrıca saklanır.
fn skin_base_path() -> PathBuf {
    data_dir().join("skins").join("base.png")
}

#[tauri::command]
fn save_skin(bytes: Vec<u8>) -> Result<(), String> {
    validate_cosmetic_png(&bytes, "skin")?;
    let p = skin_path();
    if let Some(d) = p.parent() {
        fs::create_dir_all(d).map_err(es)?;
    }
    fs::write(&p, &bytes).map_err(es)
}

#[tauri::command]
fn get_skin() -> Vec<u8> {
    fs::read(skin_path()).unwrap_or_default()
}

#[tauri::command]
fn save_skin_base(bytes: Vec<u8>) -> Result<(), String> {
    validate_cosmetic_png(&bytes, "skin")?;
    let p = skin_base_path();
    if let Some(d) = p.parent() {
        fs::create_dir_all(d).map_err(es)?;
    }
    fs::write(&p, &bytes).map_err(es)
}

// Taban skin bir kez oluşturulur; eski cihazlarda aktif skin kopyalanır.
#[tauri::command]
fn get_skin_base() -> Vec<u8> {
    let base = skin_base_path();
    if base.is_file() {
        return fs::read(base).unwrap_or_default();
    }
    let active = skin_path();
    if active.is_file() {
        let bytes = fs::read(&active).unwrap_or_default();
        if !bytes.is_empty() {
            let _ = fs::write(&base, &bytes);
        }
        return bytes;
    }
    Vec::new()
}

fn elytra_path() -> PathBuf {
    data_dir().join("elytra").join("active.png")
}

#[tauri::command]
fn save_elytra(bytes: Vec<u8>) -> Result<(), String> {
    validate_cosmetic_png(&bytes, "elytra")?;
    let p = elytra_path();
    if let Some(d) = p.parent() {
        fs::create_dir_all(d).map_err(es)?;
    }
    fs::write(&p, &bytes).map_err(es)
}

#[tauri::command]
fn clear_elytra() -> Result<(), String> {
    let p = elytra_path();
    if p.exists() {
        fs::remove_file(p).map_err(es)?;
    }
    Ok(())
}

#[tauri::command]
fn get_elytra() -> Vec<u8> {
    fs::read(elytra_path()).unwrap_or_default()
}

// Launcher arka planı: kullanıcının seçtiği fotoğraf data_dir/wallpapers/active.img
// altında orijinal baytlarıyla saklanır (PNG/JPEG/WebP, en fazla 12 MB).
fn wallpaper_path() -> PathBuf {
    data_dir().join("wallpapers").join("active.img")
}

fn validate_wallpaper(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() < 128 || bytes.len() > 12 * 1024 * 1024 {
        return Err("Arka plan fotoğrafı en fazla 12 MB olabilir".into());
    }
    let png = bytes.starts_with(b"\x89PNG\r\n\x1a\n");
    let jpeg = bytes.starts_with(&[0xFF, 0xD8, 0xFF]);
    let webp = &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP";
    if !(png || jpeg || webp) {
        return Err("Yalnızca PNG, JPEG veya WebP fotoğraflar kullanılabilir".into());
    }
    Ok(())
}

#[tauri::command]
fn save_wallpaper(bytes: Vec<u8>) -> Result<(), String> {
    validate_wallpaper(&bytes)?;
    let p = wallpaper_path();
    if let Some(d) = p.parent() {
        fs::create_dir_all(d).map_err(es)?;
    }
    fs::write(&p, &bytes).map_err(es)
}

#[tauri::command]
fn get_wallpaper() -> Vec<u8> {
    fs::read(wallpaper_path()).unwrap_or_default()
}

#[tauri::command]
fn read_wallpaper_file(path: String) -> Result<Vec<u8>, String> {
    let p = PathBuf::from(&path);
    if !p.is_file() {
        return Err("Fotoğraf dosyası bulunamadı.".into());
    }
    if fs::metadata(&p).map_err(es)?.len() > 12 * 1024 * 1024 {
        return Err("Arka plan fotoğrafı en fazla 12 MB olabilir".into());
    }
    let bytes = fs::read(&p).map_err(es)?;
    validate_wallpaper(&bytes)?;
    Ok(bytes)
}

// Pencereye sürüklenen skin dosyası: yalnızca PNG imzası taşıyan ve 512 KB'ı aşmayan dosyalar okunur.
#[tauri::command]
fn read_png_file(path: String) -> Result<Vec<u8>, String> {
    const MAX: u64 = 512 * 1024;
    let meta = fs::metadata(&path).map_err(|_| "Dosya bulunamadı.".to_string())?;
    if !meta.is_file() {
        return Err("Seçilen yol bir dosya değil.".into());
    }
    if meta.len() > MAX {
        return Err("Görsel en fazla 512 KB olabilir.".into());
    }
    let bytes = fs::read(&path).map_err(es)?;
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("Yalnızca PNG dosyaları destekleniyor.".into());
    }
    Ok(bytes)
}

fn ensure_cape(game_dir: &Path) -> Result<(), String> {
    let dst = game_dir.join("atemingo-cape.png");
    let src = cape_path();
    if src.exists() {
        fs::create_dir_all(game_dir).map_err(es)?;
        fs::copy(&src, &dst).map_err(es)?;
    } else if dst.exists() {
        fs::remove_file(&dst).map_err(es)?;
    }
    Ok(())
}

fn ensure_skin(game_dir: &Path) -> Result<(), String> {
    let dst = game_dir.join("atemingo-skin.png");
    let src = skin_path();
    if src.exists() {
        fs::create_dir_all(game_dir).map_err(es)?;
        fs::copy(&src, &dst).map_err(es)?;
    } else if dst.exists() {
        fs::remove_file(&dst).map_err(es)?;
    }
    Ok(())
}

// Kanatlar elytra dokusu olarak yazılır: oyuncu elytra takınca mod bunu gösterir.
fn ensure_elytra(game_dir: &Path) -> Result<(), String> {
    let dst = game_dir.join("atemingo-elytra.png");
    let src = elytra_path();
    if src.exists() {
        fs::create_dir_all(game_dir).map_err(es)?;
        fs::copy(&src, &dst).map_err(es)?;
    } else if dst.exists() {
        fs::remove_file(&dst).map_err(es)?;
    }
    Ok(())
}

fn ensure_cosmetic_server(game_dir: &Path, server_url: &str) -> Result<(), String> {
    let path = game_dir.join("atemingo-server.txt");
    let server_url = server_url.trim();
    if server_url.is_empty() {
        if path.exists() {
            fs::remove_file(path).map_err(es)?;
        }
    } else {
        // Kozmetik modu bu adresten görsel çekecek: düz metin http kabul edilmez.
        check_server_url(server_url)?;
        fs::write(path, server_url).map_err(es)?;
    }
    Ok(())
}

// Mod, launcher veri klasörünü bu dosyadan öğrenir: oyun içinde kozmetik değişince
// dosyaları yeniden okur ve pet seçimini buradan alır.
fn ensure_data_pointer(game_dir: &Path) -> Result<(), String> {
    fs::create_dir_all(game_dir).map_err(es)?;
    fs::write(
        game_dir.join("atemingo-data.txt"),
        data_dir().display().to_string(),
    )
    .map_err(es)?;
    // Yeni oyun oturumu: eski mesaj bildirimleri tekrar gösterilmesin.
    fs::write(chat_toast_path(), b"[]").map_err(es)
}

fn pet_path() -> PathBuf {
    data_dir().join("pet.json")
}

fn outfit_path() -> PathBuf {
    data_dir().join("outfit.json")
}

fn chat_toast_path() -> PathBuf {
    data_dir().join("chat-toast.json")
}

// Pet seçimi sunucuya da gönderilir; diğer oyuncuların modu bunu çiziyor.
fn validate_avatar(piece: &Value, prefix: &str) -> Result<(), String> {
    let id = piece.get("id").and_then(Value::as_str).unwrap_or("");
    let style = piece.get("style").and_then(Value::as_str).unwrap_or("");
    let pal = piece.get("pal").ok_or("Kozmetik seçimi eksik")?;
    let hex = |key: &str| {
        pal.get(key)
            .and_then(Value::as_str)
            .map_or(false, |value| {
                value.len() == 7
                    && value.starts_with('#')
                    && value[1..].chars().all(|c| c.is_ascii_hexdigit())
            })
    };
    let style_ok = (2..=16).contains(&style.len())
        && style.chars().all(|c| c.is_ascii_lowercase());
    if !(id.starts_with(prefix) && id.len() <= 32 && style_ok && hex("base") && hex("alt") && hex("trim")) {
        return Err("Kozmetik seçimi geçersiz".into());
    }
    Ok(())
}

#[tauri::command]
fn save_pet(pet: Value) -> Result<(), String> {
    validate_avatar(&pet, "pet-")?;
    fs::create_dir_all(data_dir()).map_err(es)?;
    fs::write(pet_path(), serde_json::to_vec(&pet).map_err(es)?).map_err(es)
}

fn validate_outfit(outfit: &Value) -> Result<(), String> {
    let object = outfit.as_object().ok_or("Kıyafet seçimi geçersiz")?;
    for slot in ["hat", "shoe", "bag"] {
        match object.get(slot) {
            None | Some(Value::Null) => {}
            Some(piece) => validate_avatar(piece, &format!("{slot}-"))?,
        }
    }
    Ok(())
}

#[tauri::command]
fn get_pet() -> Value {
    fs::read(pet_path())
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or(Value::Null)
}

#[tauri::command]
fn clear_pet() -> Result<(), String> {
    let path = pet_path();
    if path.exists() {
        fs::remove_file(path).map_err(es)?;
    }
    Ok(())
}

#[tauri::command]
fn save_outfit(outfit: Option<Value>) -> Result<(), String> {
    let path = outfit_path();
    match outfit {
        None | Some(Value::Null) => {
            if path.exists() {
                fs::remove_file(path).map_err(es)?;
            }
            Ok(())
        }
        Some(outfit) => {
            validate_outfit(&outfit)?;
            fs::create_dir_all(data_dir()).map_err(es)?;
            fs::write(path, serde_json::to_vec(&outfit).map_err(es)?).map_err(es)
        }
    }
}

// Oyun içi bildirimler: arkadaş sunucusundan alınan yeni mesajlar burada birikir,
// ATEMİNGO modu sağ altta toast olarak çizer.
#[tauri::command]
fn chat_toast_push(items: Vec<Value>) -> Result<(), String> {
    let path = chat_toast_path();
    let mut list: Vec<Value> = fs::read(&path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    for item in items {
        let id = item.get("id").and_then(Value::as_str).unwrap_or("");
        if id.is_empty()
            || list
                .iter()
                .any(|entry| entry.get("id").and_then(Value::as_str) == Some(id))
        {
            continue;
        }
        list.push(item);
    }
    if list.len() > 20 {
        list.drain(..list.len() - 20);
    }
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(es)?;
    }
    fs::write(&path, serde_json::to_vec(&list).map_err(es)?).map_err(es)
}

// Oyun açıkken gelen arkadaş mesajlarını 5 saniyede bir çekip bildirim
// dosyasına yazar; mod bunları oyun içinde sağ altta gösterir.
fn start_chat_watch(server_url: &str) {
    let base = server_url.trim().trim_end_matches('/').to_string();
    if base.is_empty() {
        return;
    }
    tauri::async_runtime::spawn(async move {
        // İmleç sunucunun mesaj zamanlarından ilerler; yerel saat kayması
        // bildirimlerin hiç düşmemesine yol açmasın.
        let mut last: i64 = 0;
        let mut primed = false;
        let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
        loop {
            tokio::time::sleep(Duration::from_secs(2)).await;
            if !GAME_RUNNING.load(Ordering::SeqCst) {
                return;
            }
            let since = (last - 1000).max(0);
            let path = format!("/chat/inbox?since={since}");
            let Ok(json) = server_call(&base, true, &path, None).await else {
                continue;
            };
            let me = json["me"].as_str().unwrap_or("").to_string();
            let cutoff = (now_ms() as i64) - 2 * 60 * 1000;
            let mut pushes = Vec::new();
            if let Some(list) = json["messages"].as_array() {
                for m in list {
                    let at = m["at"].as_i64().unwrap_or(0);
                    if at > last {
                        last = at;
                    }
                    let from = m["from"].as_str().unwrap_or("");
                    let to = m["to"].as_str().unwrap_or("");
                    let text = m["text"].as_str().unwrap_or("");
                    if at <= 0
                        || from.is_empty()
                        || from.eq_ignore_ascii_case(&me)
                        || !to.eq_ignore_ascii_case(&me)
                    {
                        continue;
                    }
                    let key = format!("{at}|{from}|{text}");
                    if !seen.insert(key) {
                        continue;
                    }
                    if !primed && at < cutoff {
                        continue;
                    }
                    pushes.push(json!({
                        "id": m["id"],
                        "from": from,
                        "text": text,
                        "at": at,
                    }));
                }
            }
            if seen.len() > 500 {
                seen.clear();
            }
            primed = true;
            if !pushes.is_empty() {
                let _ = chat_toast_push(pushes);
            }
        }
    });
}

// ---- Masaüstü bildirimleri ve tepsi ----
// Launcher penceresi öndeyken mesajlar uygulama içi kartla görünür; pencere
// arkadaysa/küçültülmüşse/tepsideyse Windows bildirimi düşer. Arka plan modu
// açıkken kapatma düğmesi uygulamayı kapatmaz, tepeye gizler.
const TRAY_ID: &str = "atemingo-tray";

static NOTIFY_DESKTOP: AtomicBool = AtomicBool::new(true);
static NOTIFY_BACKGROUND: AtomicBool = AtomicBool::new(false);
static NOTIFY_SERVER: std::sync::Mutex<String> = std::sync::Mutex::new(String::new());

fn notify_config_path() -> PathBuf {
    data_dir().join("notify.json")
}

fn read_notify_config() -> (bool, bool, String) {
    let parsed = fs::read(notify_config_path())
        .ok()
        .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok());
    match parsed {
        Some(value) => (
            value.get("desktop").and_then(Value::as_bool).unwrap_or(true),
            value.get("background").and_then(Value::as_bool).unwrap_or(false),
            value
                .get("server")
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim_end_matches('/')
                .to_string(),
        ),
        None => (true, false, String::new()),
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn ensure_tray(app: &AppHandle) {
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
    if app.tray_by_id(TRAY_ID).is_some() {
        return;
    }
    let Ok(open) = MenuItem::with_id(app, "open", "Aç", true, None::<&str>) else {
        return;
    };
    let Ok(quit) = MenuItem::with_id(app, "quit", "Çıkış", true, None::<&str>) else {
        return;
    };
    let Ok(menu) = Menu::with_items(app, &[&open, &quit]) else {
        return;
    };
    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("Atemingo Launcher")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_main_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    let _ = builder.build(app);
}

fn sync_tray(app: &AppHandle) {
    let visible = NOTIFY_BACKGROUND.load(Ordering::SeqCst);
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_visible(visible);
        return;
    }
    // Tepsi simgesi açılışta bir kez oluşturulur; buraya yalnızca oluşturma
    // başarısız olduysa düşülür, bu yüzden yeniden deneme ana iş parçacığında yapılır.
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        ensure_tray(&handle);
        if let Some(tray) = handle.tray_by_id(TRAY_ID) {
            let _ = tray.set_visible(visible);
        }
    });
}

// Ayarlar React tarafında tutulur; her değişiklikte buraya yazılır ki pencere
// kapalıyken de bildirim izleyicisi doğru çalışsın.
#[tauri::command]
fn notify_config(app: AppHandle, desktop: bool, background: bool, server: String) -> Result<(), String> {
    let server = server.trim().trim_end_matches('/').to_string();
    NOTIFY_DESKTOP.store(desktop, Ordering::SeqCst);
    NOTIFY_BACKGROUND.store(background, Ordering::SeqCst);
    if let Ok(mut slot) = NOTIFY_SERVER.lock() {
        *slot = server.clone();
    }
    fs::create_dir_all(data_dir()).map_err(es)?;
    fs::write(
        notify_config_path(),
        serde_json::to_vec(&json!({ "desktop": desktop, "background": background, "server": server }))
            .map_err(es)?,
    )
    .map_err(es)?;
    sync_tray(&app);
    Ok(())
}

// Pencere önde değilken gelen arkadaş mesajlarını Windows bildirimi olarak gösterir.
fn start_notify_watch(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut last: i64 = 0;
        let mut primed = false;
        let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
        loop {
            tokio::time::sleep(Duration::from_secs(2)).await;
            if !NOTIFY_DESKTOP.load(Ordering::SeqCst) {
                primed = false;
                continue;
            }
            let away = match app.get_webview_window("main") {
                Some(window) => {
                    let hidden = !window.is_visible().unwrap_or(false)
                        || window.is_minimized().unwrap_or(false);
                    hidden || !window.is_focused().unwrap_or(false)
                }
                None => true,
            };
            let server = NOTIFY_SERVER
                .lock()
                .map(|value| value.clone())
                .unwrap_or_default();
            if server.is_empty() {
                continue;
            }
            let since = (last - 1000).max(0);
            let path = format!("/chat/inbox?since={since}");
            let Ok(json) = server_call(&server, true, &path, None).await else {
                continue;
            };
            let me = json["me"].as_str().unwrap_or("").to_string();
            let mut fresh = Vec::new();
            if let Some(list) = json["messages"].as_array() {
                for message in list {
                    let at = message["at"].as_i64().unwrap_or(0);
                    if at > last {
                        last = at;
                    }
                    let from = message["from"].as_str().unwrap_or("");
                    let to = message["to"].as_str().unwrap_or("");
                    let text = message["text"].as_str().unwrap_or("");
                    if at <= 0
                        || from.is_empty()
                        || from.eq_ignore_ascii_case(&me)
                        || !to.eq_ignore_ascii_case(&me)
                    {
                        continue;
                    }
                    let key = format!("{at}|{from}|{text}");
                    if !seen.insert(key) {
                        continue;
                    }
                    // İlk açılışta mevcut mesajları sessizce imlece al; çık-gir yapınca
                    // zaten görülmüş mesajlar tekrar masaüstü bildirimi olarak düşmesin.
                    if !primed {
                        continue;
                    }
                    if away {
                        fresh.push((from.to_string(), text.to_string()));
                    }
                }
            }
            if seen.len() > 500 {
                seen.clear();
            }
            primed = true;
            for (from, text) in fresh {
                use tauri_plugin_notification::NotificationExt;
                let body: String = text.chars().take(180).collect();
                let _ = app
                    .notification()
                    .builder()
                    .title(&from)
                    .body(&body)
                    .show();
            }
        }
    });
}
// Nişangah: launcher'da çizilen 15×15 doku kaynak paketine sarılır; mod gerekmez.
// Paket her başlatmada profile yazılır, oyun kapanınca options.txt'yi yeniden yazsa bile geri gelir.
const CROSSHAIR_PACK_FILE: &str = "atemingo-crosshair.zip";
const CROSSHAIR_PACK_META: &str = r#"{"pack":{"pack_format":34,"description":"ATEMİNGO Nişangah","supported_formats":{"min_inclusive":18,"max_inclusive":999}}}"#;
// 1.8.x'te nişangah ayrı bir sprite değil: gui/icons.png atlasının sol üst 16×16 bölgesinde durur.
// Bu yüzden eski sürüm paketi, oyunun kendi atlasının nişangah bölgesi değiştirilmiş kopyasını taşır.
const CROSSHAIR_LEGACY_META: &str = r#"{"pack":{"pack_format":1,"description":"ATEMİNGO Nişangah"}}"#;
const CROSSHAIR_LEGACY_ATLAS: &str = "assets/minecraft/textures/gui/icons.png";

fn crosshair_dir() -> PathBuf {
    data_dir().join("crosshair")
}

fn crosshair_texture_path() -> PathBuf {
    crosshair_dir().join("crosshair.png")
}

fn crosshair_icon_path() -> PathBuf {
    crosshair_dir().join("icon.png")
}

// 1.8.x için tarayıcıda üretilen, nişangahı işlenmiş icons.png atlası.
fn crosshair_legacy_path() -> PathBuf {
    crosshair_dir().join("icons-1.8.png")
}

fn png_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    if bytes.len() < 24 || !bytes.starts_with(b"\x89PNG\r\n\x1a\n") || &bytes[12..16] != b"IHDR" {
        return None;
    }
    let width = u32::from_be_bytes(bytes[16..20].try_into().ok()?);
    let height = u32::from_be_bytes(bytes[20..24].try_into().ok()?);
    Some((width, height))
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum CrosshairEra {
    // 1.20.2+: nişangah ayrı sprite (sprites/hud/crosshair.png).
    Modern,
    // 1.8.x: nişangah gui/icons.png atlasının içinde.
    Legacy,
    Unsupported,
}

fn crosshair_era(version: &str) -> CrosshairEra {
    let mut parts = version.split('.').map(|part| part.trim().parse::<u32>().unwrap_or(0));
    let major = parts.next().unwrap_or(0);
    let minor = parts.next().unwrap_or(0);
    let patch = parts.next().unwrap_or(0);
    if (major, minor, patch) >= (1, 20, 2) {
        CrosshairEra::Modern
    } else if (major, minor) == (1, 8) {
        CrosshairEra::Legacy
    } else {
        CrosshairEra::Unsupported
    }
}

fn build_crosshair_pack(era: CrosshairEra) -> Result<Vec<u8>, String> {
    use std::io::Write;
    let (meta, entry, source) = match era {
        CrosshairEra::Modern => (
            CROSSHAIR_PACK_META,
            "assets/minecraft/textures/gui/sprites/hud/crosshair.png",
            crosshair_texture_path(),
        ),
        CrosshairEra::Legacy => (CROSSHAIR_LEGACY_META, CROSSHAIR_LEGACY_ATLAS, crosshair_legacy_path()),
        CrosshairEra::Unsupported => return Err("Bu sürüm nişangah paketini desteklemiyor".into()),
    };
    let texture = fs::read(source).map_err(es)?;
    let icon = fs::read(crosshair_icon_path()).ok();
    let mut buffer = Vec::new();
    {
        let mut zip = zip::ZipWriter::new(std::io::Cursor::new(&mut buffer));
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Stored);
        zip.start_file("pack.mcmeta", options).map_err(es)?;
        zip.write_all(meta.as_bytes()).map_err(es)?;
        zip.start_file(entry, options).map_err(es)?;
        zip.write_all(&texture).map_err(es)?;
        if let Some(icon) = icon {
            zip.start_file("pack.png", options).map_err(es)?;
            zip.write_all(&icon).map_err(es)?;
        }
        zip.finish().map_err(es)?;
    }
    Ok(buffer)
}

fn remove_resource_pack(game_dir: &Path, filename: &str) -> Result<(), String> {
    let options = game_dir.join("options.txt");
    let text = match fs::read_to_string(&options) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(error) => return Err(es(error)),
    };
    let entry = format!("\"file/{filename}\"");
    let mut changed = false;
    let mut lines = Vec::new();
    for line in text.lines() {
        match line.strip_prefix("resourcePacks:[") {
            Some(rest) => {
                let inner = rest.trim_end().trim_end_matches(']');
                let kept: Vec<&str> = inner
                    .split(',')
                    .map(str::trim)
                    .filter(|part| !part.is_empty() && *part != entry)
                    .collect();
                let rebuilt = format!("resourcePacks:[{}]", kept.join(","));
                if rebuilt != line {
                    changed = true;
                }
                lines.push(rebuilt);
            }
            None => lines.push(line.to_string()),
        }
    }
    if !changed {
        return Ok(());
    }
    fs::write(&options, lines.join("\n") + "\n").map_err(es)
}

fn ensure_crosshair(game_dir: &Path, mc_version: &str) -> Result<(), String> {
    let era = crosshair_era(mc_version);
    let source = match era {
        CrosshairEra::Modern => Some(crosshair_texture_path()),
        CrosshairEra::Legacy => Some(crosshair_legacy_path()),
        CrosshairEra::Unsupported => None,
    };
    let target = game_dir.join("resourcepacks").join(CROSSHAIR_PACK_FILE);
    if !source.is_some_and(|path| path.is_file()) {
        if target.is_file() {
            fs::remove_file(&target).map_err(es)?;
        }
        return remove_resource_pack(game_dir, CROSSHAIR_PACK_FILE);
    }
    fs::create_dir_all(game_dir.join("resourcepacks")).map_err(es)?;
    fs::write(&target, build_crosshair_pack(era)?).map_err(es)?;
    enable_resource_pack(game_dir, CROSSHAIR_PACK_FILE)
}

fn apply_crosshair_all() -> Result<(), String> {
    let mut failures = Vec::new();
    for profile in load_profiles() {
        if ensure_crosshair(&instance_dir(&profile.id), &profile.mc_version).is_err() {
            failures.push(profile.name);
        }
    }
    if failures.is_empty() {
        Ok(())
    } else {
        Err(format!("Şu profillere yazılamadı: {}", failures.join(", ")))
    }
}

// ATEMINGO oyun içi ana menü paketi: panorama arka plan, logo, butonlar, dil ve açılış yazıları.
// Görseller menu-pack/generate.py ile üretilir ve exe'ye gömülür. Paket her başlatmada
// profilin sürümüne göre AtemingoLauncher.zip olarak yazılır ve otomatik etkinleştirilir.
const MENU_PANORAMA: [&[u8]; 6] = [
    include_bytes!("../menu-pack/panorama_0.png"),
    include_bytes!("../menu-pack/panorama_1.png"),
    include_bytes!("../menu-pack/panorama_2.png"),
    include_bytes!("../menu-pack/panorama_3.png"),
    include_bytes!("../menu-pack/panorama_4.png"),
    include_bytes!("../menu-pack/panorama_5.png"),
];
const MENU_LOGO_MODERN: &[u8] = include_bytes!("../menu-pack/logo_modern.png");
const MENU_LOGO_LEGACY: &[u8] = include_bytes!("../menu-pack/logo_legacy.png");
const MENU_EDITION_MODERN: &[u8] = include_bytes!("../menu-pack/edition_modern.png");
const MENU_EDITION_LEGACY: &[u8] = include_bytes!("../menu-pack/edition_legacy.png");
const MENU_SPLASHES: &[u8] = include_bytes!("../menu-pack/splashes.txt");
const MENU_ICON: &[u8] = include_bytes!("../menu-pack/pack.png");
const MENU_INVENTORY: &[u8] = include_bytes!("../menu-pack/inventory.png");
const MENU_EXTRA_ASSETS: [(&str, &[u8]); 11] = [
    ("assets/minecraft/lang/en_us.json", include_bytes!("../menu-pack/en_us.json")),
    ("assets/minecraft/lang/tr_tr.json", include_bytes!("../menu-pack/tr_tr.json")),
    ("assets/minecraft/textures/gui/footer_separator.png", include_bytes!("../menu-pack/footer_separator.png")),
    ("assets/minecraft/textures/gui/header_separator.png", include_bytes!("../menu-pack/header_separator.png")),
    ("assets/minecraft/textures/gui/inworld_footer_separator.png", include_bytes!("../menu-pack/inworld_footer_separator.png")),
    ("assets/minecraft/textures/gui/inworld_header_separator.png", include_bytes!("../menu-pack/inworld_header_separator.png")),
    ("assets/minecraft/textures/gui/inworld_menu_background.png", include_bytes!("../menu-pack/inworld_menu_background.png")),
    ("assets/minecraft/textures/gui/inworld_menu_list_background.png", include_bytes!("../menu-pack/inworld_menu_list_background.png")),
    ("assets/minecraft/textures/gui/menu_background.png", include_bytes!("../menu-pack/menu_background.png")),
    ("assets/minecraft/textures/gui/menu_list_background.png", include_bytes!("../menu-pack/menu_list_background.png")),
    ("assets/minecraft/textures/gui/title/mojangstudios.png", include_bytes!("../menu-pack/mojangstudios.png")),
];
const MENU_SPRITES: [(&str, &[u8], u32, u32, u32); 7] = [
    ("button", include_bytes!("../menu-pack/button.png"), 200, 20, 3),
    ("button_highlighted", include_bytes!("../menu-pack/button_highlighted.png"), 200, 20, 3),
    ("button_disabled", include_bytes!("../menu-pack/button_disabled.png"), 200, 20, 3),
    ("slider", include_bytes!("../menu-pack/slider.png"), 200, 20, 3),
    ("slider_highlighted", include_bytes!("../menu-pack/slider_highlighted.png"), 200, 20, 3),
    ("slider_handle", include_bytes!("../menu-pack/slider_handle.png"), 8, 20, 2),
    ("slider_handle_highlighted", include_bytes!("../menu-pack/slider_handle_highlighted.png"), 8, 20, 2),
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum MenuEra {
    // 1.20.2+: logo tek parça, butonlar ayrı GUI sprite dosyaları.
    Sprites,
    // 1.20 - 1.20.1: logo tek parça; butonlar hâlâ widgets.png atlasında (dokunulmaz).
    ModernLogo,
    // 1.13 - 1.19.x: logo iki parça + "Java Edition" alt yazısı.
    Legacy,
    // 1.8 - 1.12.x: logo iki parça, alt yazı yok; options.txt'de "file/" öneki yok.
    Old,
}

fn mc_version_tuple(version: &str) -> (u32, u32, u32) {
    let mut parts = version.split(['.', '-', ' ']).map(|part| part.trim().parse::<u32>().unwrap_or(0));
    (parts.next().unwrap_or(0), parts.next().unwrap_or(0), parts.next().unwrap_or(0))
}

fn menu_era(version: &str) -> MenuEra {
    let v = mc_version_tuple(version);
    // 26.x gibi yeni sürüm numaraları da en yeni düzeni kullanır.
    if v.0 != 1 || v >= (1, 20, 2) {
        MenuEra::Sprites
    } else if v >= (1, 20, 0) {
        MenuEra::ModernLogo
    } else if v >= (1, 13, 0) {
        MenuEra::Legacy
    } else {
        MenuEra::Old
    }
}

// Paket biçimi: 1.20.2+ hem supported_formats hem de 1.21.9+ için zorunlu olan
// min_format/max_format alanlarını bildirir; daha eskilerde oyun uyumsuz paketi
// options.txt'den sildiği için tam pack_format numarası yazılır.
fn menu_pack_meta(version: &str) -> String {
    let v = mc_version_tuple(version);
    let description = "Zorunlu texture pack · AtemingoLauncher";
    if v.0 != 1 || v >= (1, 20, 2) {
        return format!(
            r#"{{"pack":{{"pack_format":75,"min_format":15,"max_format":999,"supported_formats":{{"min_inclusive":15,"max_inclusive":999}},"description":"{description}"}}}}"#
        );
    }
    let format = match (v.1, v.2) {
        (20, _) => 15,
        (19, 4) => 13,
        (19, 3) => 12,
        (19, _) => 9,
        (18, _) => 8,
        (17, _) => 7,
        (16, p) if p >= 2 => 6,
        (15, _) | (16, _) => 5,
        (13, _) | (14, _) => 4,
        (11, _) | (12, _) => 3,
        (9, _) | (10, _) => 2,
        _ => 1,
    };
    format!(r#"{{"pack":{{"pack_format":{format},"description":"{description}"}}}}"#)
}

// 1x1 şeffaf PNG (68 bayt): ağır partikül, yağmur ve kar dokularını sıfır maliyetli yapar.
const TRANSPARENT_1X1_PNG: &[u8] = &[
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4,
    0x89, 0x00, 0x00, 0x00, 0x0B, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0x60, 0x00, 0x02, 0x00,
    0x00, 0x05, 0x00, 0x01, 0xE2, 0x26, 0x05, 0x9B, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44,
    0xAE, 0x42, 0x60, 0x82,
];

const FPS_PARTICLE_TEXTURES: &[&str] = &[
    "assets/minecraft/textures/environment/rain.png",
    "assets/minecraft/textures/environment/snow.png",
    "assets/minecraft/textures/particle/big_smoke_0.png",
    "assets/minecraft/textures/particle/big_smoke_1.png",
    "assets/minecraft/textures/particle/big_smoke_2.png",
    "assets/minecraft/textures/particle/big_smoke_3.png",
    "assets/minecraft/textures/particle/big_smoke_4.png",
    "assets/minecraft/textures/particle/big_smoke_5.png",
    "assets/minecraft/textures/particle/big_smoke_6.png",
    "assets/minecraft/textures/particle/big_smoke_7.png",
    "assets/minecraft/textures/particle/big_smoke_8.png",
    "assets/minecraft/textures/particle/big_smoke_9.png",
    "assets/minecraft/textures/particle/big_smoke_10.png",
    "assets/minecraft/textures/particle/big_smoke_11.png",
    "assets/minecraft/textures/particle/bubble.png",
    "assets/minecraft/textures/particle/bubble_pop_0.png",
    "assets/minecraft/textures/particle/bubble_pop_1.png",
    "assets/minecraft/textures/particle/bubble_pop_2.png",
    "assets/minecraft/textures/particle/bubble_pop_3.png",
    "assets/minecraft/textures/particle/bubble_pop_4.png",
    "assets/minecraft/textures/particle/effect_0.png",
    "assets/minecraft/textures/particle/effect_1.png",
    "assets/minecraft/textures/particle/effect_2.png",
    "assets/minecraft/textures/particle/effect_3.png",
    "assets/minecraft/textures/particle/effect_4.png",
    "assets/minecraft/textures/particle/effect_5.png",
    "assets/minecraft/textures/particle/effect_6.png",
    "assets/minecraft/textures/particle/effect_7.png",
    "assets/minecraft/textures/particle/explosion_0.png",
    "assets/minecraft/textures/particle/explosion_1.png",
    "assets/minecraft/textures/particle/explosion_2.png",
    "assets/minecraft/textures/particle/explosion_3.png",
    "assets/minecraft/textures/particle/explosion_4.png",
    "assets/minecraft/textures/particle/explosion_5.png",
    "assets/minecraft/textures/particle/explosion_6.png",
    "assets/minecraft/textures/particle/explosion_7.png",
    "assets/minecraft/textures/particle/explosion_8.png",
    "assets/minecraft/textures/particle/explosion_9.png",
    "assets/minecraft/textures/particle/explosion_10.png",
    "assets/minecraft/textures/particle/explosion_11.png",
    "assets/minecraft/textures/particle/explosion_12.png",
    "assets/minecraft/textures/particle/explosion_13.png",
    "assets/minecraft/textures/particle/explosion_14.png",
    "assets/minecraft/textures/particle/explosion_15.png",
    "assets/minecraft/textures/particle/flame.png",
    "assets/minecraft/textures/particle/generic_0.png",
    "assets/minecraft/textures/particle/generic_1.png",
    "assets/minecraft/textures/particle/generic_2.png",
    "assets/minecraft/textures/particle/generic_3.png",
    "assets/minecraft/textures/particle/generic_4.png",
    "assets/minecraft/textures/particle/generic_5.png",
    "assets/minecraft/textures/particle/generic_6.png",
    "assets/minecraft/textures/particle/generic_7.png",
    "assets/minecraft/textures/particle/lava.png",
    "assets/minecraft/textures/particle/sga_a.png",
    "assets/minecraft/textures/particle/soul_fire_flame.png",
    "assets/minecraft/textures/particle/spark_0.png",
    "assets/minecraft/textures/particle/spark_1.png",
    "assets/minecraft/textures/particle/spark_2.png",
    "assets/minecraft/textures/particle/spark_3.png",
    "assets/minecraft/textures/particle/spark_4.png",
    "assets/minecraft/textures/particle/spark_5.png",
    "assets/minecraft/textures/particle/spark_6.png",
    "assets/minecraft/textures/particle/spark_7.png",
    "assets/minecraft/textures/particle/spell_0.png",
    "assets/minecraft/textures/particle/spell_1.png",
    "assets/minecraft/textures/particle/spell_2.png",
    "assets/minecraft/textures/particle/spell_3.png",
    "assets/minecraft/textures/particle/spell_4.png",
    "assets/minecraft/textures/particle/spell_5.png",
    "assets/minecraft/textures/particle/spell_6.png",
    "assets/minecraft/textures/particle/spell_7.png",
    "assets/minecraft/textures/particle/splash_0.png",
    "assets/minecraft/textures/particle/splash_1.png",
    "assets/minecraft/textures/particle/splash_2.png",
    "assets/minecraft/textures/particle/splash_3.png",
];

fn build_menu_pack(version: &str) -> Result<Vec<u8>, String> {
    use std::io::Write;
    let era = menu_era(version);
    let mut buffer = Vec::new();
    {
        let mut zip = zip::ZipWriter::new(std::io::Cursor::new(&mut buffer));
        // PNG'ler zaten sıkıştırılmış; yeniden sıkıştırmak yalnızca zaman kaybettirir.
        let options = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
        let mut add = |name: &str, bytes: &[u8]| -> Result<(), String> {
            zip.start_file(name, options).map_err(es)?;
            zip.write_all(bytes).map_err(es)
        };
        add("pack.mcmeta", menu_pack_meta(version).as_bytes())?;
        add("pack.png", MENU_ICON)?;
        for (index, bytes) in MENU_PANORAMA.iter().enumerate() {
            add(&format!("assets/minecraft/textures/gui/title/background/panorama_{index}.png"), bytes)?;
        }
        add("assets/minecraft/texts/splashes.txt", MENU_SPLASHES)?;
        for (path, bytes) in MENU_EXTRA_ASSETS {
            add(path, bytes)?;
        }
        // Envanter dokusu 1.12+ (tarif kitabı + offhand düzeni) ile birebir uyumlu;
        // 1.8-1.11'de üretim ızgarası 10 px solda olduğu için onlara yazılmaz.
        let ver = mc_version_tuple(version);
        if ver.0 != 1 || ver >= (1, 12, 0) {
            add("assets/minecraft/textures/gui/container/inventory.png", MENU_INVENTORY)?;
        }
        let (logo, edition) = match era {
            MenuEra::Sprites | MenuEra::ModernLogo => (MENU_LOGO_MODERN, Some(MENU_EDITION_MODERN)),
            MenuEra::Legacy => (MENU_LOGO_LEGACY, Some(MENU_EDITION_LEGACY)),
            MenuEra::Old => (MENU_LOGO_LEGACY, None),
        };
        add("assets/minecraft/textures/gui/title/minecraft.png", logo)?;
        if let Some(edition) = edition {
            add("assets/minecraft/textures/gui/title/edition.png", edition)?;
        }
        if era == MenuEra::Sprites {
            for (name, bytes, width, height, border) in MENU_SPRITES {
                let base = format!("assets/minecraft/textures/gui/sprites/widget/{name}.png");
                add(&base, bytes)?;
                let meta = format!(
                    r#"{{"gui":{{"scaling":{{"type":"nine_slice","width":{width},"height":{height},"border":{border}}}}}}}"#
                );
                add(&format!("{base}.mcmeta"), meta.as_bytes())?;
            }
        }
        // FPS optimizasyonu: ağır partikül, yağmur ve kar dokularını şeffaf 1x1 PNG ile hafiflet.
        for path in FPS_PARTICLE_TEXTURES {
            if path.contains("/particle/") && ver.0 == 1 && ver < (1, 14, 0) {
                continue;
            }
            add(path, TRANSPARENT_1X1_PNG)?;
        }
        zip.finish().map_err(es)?;
    }
    Ok(buffer)
}

// options.txt'deki resourcePacks listesine girdi ekler/çıkarır. Menü paketi listenin
// sonuna eklenir (en yüksek öncelik) ve her başlatmada otomatik açık kalır.
fn edit_pack_entry(game_dir: &Path, entry: &str, add: bool) -> Result<(), String> {
    let options = game_dir.join("options.txt");
    let text = match fs::read_to_string(&options) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            if !add {
                return Ok(());
            }
            String::new()
        }
        Err(error) => return Err(es(error)),
    };
    let quoted = format!("\"{entry}\"");
    let mut found = false;
    let mut changed = false;
    let mut lines = Vec::new();
    for line in text.lines() {
        if add {
            if let Some(incompat_rest) = line.strip_prefix("incompatibleResourcePacks:[") {
                let inner = incompat_rest.trim_end().trim_end_matches(']');
                let parts: Vec<&str> = inner
                    .split(',')
                    .map(str::trim)
                    .filter(|part| !part.is_empty() && *part != quoted)
                    .collect();
                let rebuilt = format!("incompatibleResourcePacks:[{}]", parts.join(","));
                if rebuilt != line {
                    changed = true;
                }
                lines.push(rebuilt);
                continue;
            }
        }
        let Some(rest) = line.strip_prefix("resourcePacks:[") else {
            lines.push(line.to_string());
            continue;
        };
        found = true;
        let inner = rest.trim_end().trim_end_matches(']');
        let mut parts: Vec<&str> = inner.split(',').map(str::trim).filter(|part| !part.is_empty() && *part != quoted).collect();
        if add {
            parts.push(quoted.as_str());
        }
        let rebuilt = format!("resourcePacks:[{}]", parts.join(","));
        if rebuilt != line {
            changed = true;
        }
        lines.push(rebuilt);
    }
    if !found && add {
        lines.push(format!("resourcePacks:[\"vanilla\",{quoted}]"));
        changed = true;
    }
    if !changed {
        return Ok(());
    }
    fs::write(&options, lines.join("\n") + "\n").map_err(es)
}

#[tauri::command]
fn save_crosshair(
    texture: Vec<u8>,
    icon: Option<Vec<u8>>,
    legacy: Option<Vec<u8>>,
) -> Result<(), String> {
    if texture.len() > 96 * 1024 || png_dimensions(&texture) != Some((15, 15)) {
        return Err("Nişangah PNG boyutu 15×15 olmalı".into());
    }
    let icon = match icon {
        Some(bytes) if !bytes.is_empty() => {
            if bytes.len() > 512 * 1024 || png_dimensions(&bytes) != Some((64, 64)) {
                return Err("Paket simgesi 64×64 PNG olmalı".into());
            }
            Some(bytes)
        }
        _ => None,
    };
    let legacy = match legacy {
        Some(bytes) if !bytes.is_empty() => {
            if bytes.len() > 1024 * 1024 || png_dimensions(&bytes) != Some((256, 256)) {
                return Err("1.8 atlası 256×256 PNG olmalı".into());
            }
            Some(bytes)
        }
        _ => None,
    };
    fs::create_dir_all(crosshair_dir()).map_err(es)?;
    fs::write(crosshair_texture_path(), &texture).map_err(es)?;
    match icon {
        Some(bytes) => fs::write(crosshair_icon_path(), bytes).map_err(es)?,
        None => {
            let _ = fs::remove_file(crosshair_icon_path());
        }
    }
    // 1.8 atlası gönderilmediyse eski tasarımın kalıntısı kullanılmasın.
    match legacy {
        Some(bytes) => fs::write(crosshair_legacy_path(), bytes).map_err(es)?,
        None => {
            let _ = fs::remove_file(crosshair_legacy_path());
        }
    }
    apply_crosshair_all()
}

// 1.8.x nişangahı istemci jar'ındaki gui/icons.png atlasının içinde; tarayıcı atlası işleyip geri gönderir.
#[tauri::command]
fn crosshair_legacy_base() -> Result<Option<String>, String> {
    use std::io::Read;
    let root = data_dir().join("minecraft");
    for version in ["1.8.9", "1.8.8", "1.8.7", "1.8"] {
        let jar = root
            .join("versions")
            .join(version)
            .join(format!("{version}.jar"));
        if !jar.is_file() {
            continue;
        }
        let Ok(file) = fs::File::open(&jar) else { continue };
        let Ok(mut archive) = zip::ZipArchive::new(file) else { continue };
        let Ok(mut entry) = archive.by_name(CROSSHAIR_LEGACY_ATLAS) else { continue };
        let mut bytes = Vec::new();
        entry.read_to_end(&mut bytes).map_err(es)?;
        if png_dimensions(&bytes) == Some((256, 256)) {
            return Ok(Some(BASE64.encode(&bytes)));
        }
    }
    Ok(None)
}

#[tauri::command]
fn clear_crosshair() -> Result<(), String> {
    let _ = fs::remove_file(crosshair_texture_path());
    let _ = fs::remove_file(crosshair_icon_path());
    let _ = fs::remove_file(crosshair_legacy_path());
    apply_crosshair_all()
}

#[tauri::command]
fn crosshair_state() -> bool {
    crosshair_texture_path().is_file()
}

const BRAND_MOD_VARIANTS: &[(&str, &[u8])] = &[
    ("1.21", include_bytes!("../mods/variants/atemingo-brand-1.21.jar")),
    ("1.21.1", include_bytes!("../mods/variants/atemingo-brand-1.21.1.jar")),
    ("1.21.2", include_bytes!("../mods/variants/atemingo-brand-1.21.2.jar")),
    ("1.21.3", include_bytes!("../mods/variants/atemingo-brand-1.21.3.jar")),
    ("1.21.4", include_bytes!("../mods/variants/atemingo-brand-1.21.4.jar")),
    ("1.21.5", include_bytes!("../mods/variants/atemingo-brand-1.21.5.jar")),
    ("1.21.6", include_bytes!("../mods/variants/atemingo-brand-1.21.6.jar")),
    ("1.21.7", include_bytes!("../mods/variants/atemingo-brand-1.21.7.jar")),
    ("1.21.8", include_bytes!("../mods/variants/atemingo-brand-1.21.8.jar")),
    ("1.21.9", include_bytes!("../mods/variants/atemingo-brand-1.21.9.jar")),
    ("1.21.10", include_bytes!("../mods/variants/atemingo-brand-1.21.10.jar")),
    ("1.21.11", include_bytes!("../mods/atemingo-brand.jar")),
];

fn brand_mod_for_version(mc_version: &str) -> Option<&'static [u8]> {
    BRAND_MOD_VARIANTS
        .iter()
        .find(|(version, _)| *version == mc_version)
        .map(|(_, bytes)| *bytes)
}

#[tauri::command]
fn brand_mod_versions() -> Vec<String> {
    BRAND_MOD_VARIANTS
        .iter()
        .map(|(version, _)| (*version).to_string())
        .collect()
}

// Unsupported versions never receive a JAR built against a different Minecraft API.
fn ensure_brand_mod(game_dir: &Path, mc_version: &str, enabled: bool) -> Result<(), String> {
    let mods = game_dir.join("mods");
    let file = mods.join("atemingo-brand.jar");
    let Some(bytes) = enabled.then(|| brand_mod_for_version(mc_version)).flatten() else {
        if file.exists() {
            fs::remove_file(&file).map_err(es)?;
        }
        return Ok(());
    };
    if bytes.is_empty() {
        return Err("ATEMINGO oyun modu paketi boş; kozmetik yüklenemedi.".into());
    }
    fs::create_dir_all(&mods).map_err(es)?;
    fs::write(&file, bytes).map_err(es)
}

fn enable_resource_pack(game_dir: &Path, filename: &str) -> Result<(), String> {
    let filename = safe_file(filename)?;
    if !filename.to_ascii_lowercase().ends_with(".zip")
        || filename.chars().any(|ch| ch.is_control() || matches!(ch, '"' | '\\' | ',' | '[' | ']'))
    {
        return Err("Kaynak paketi dosya adı desteklenmiyor".into());
    }
    if !game_dir.join("resourcepacks").join(filename).is_file() {
        return Err("İndirilen kaynak paketi bulunamadı".into());
    }

    let options = game_dir.join("options.txt");
    let text = match fs::read_to_string(&options) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(error) => return Err(es(error)),
    };
    let entry = format!("\"file/{filename}\"");
    let mut found = false;
    let mut lines = Vec::new();
    for line in text.lines() {
        if let Some(rest) = line.strip_prefix("resourcePacks:[") {
            found = true;
            let inner = rest.trim_end().trim_end_matches(']');
            let new_inner = if inner.contains(&entry) {
                inner.to_string()
            } else if inner.trim().is_empty() {
                entry.clone()
            } else {
                format!("{entry},{inner}")
            };
            lines.push(format!("resourcePacks:[{new_inner}]"));
        } else {
            lines.push(line.to_string());
        }
    }
    if !found {
        lines.push(format!("resourcePacks:[\"vanilla\",{entry}]"));
    }
    fs::write(&options, lines.join("\n") + "\n").map_err(es)
}

// Yeni bir profil ilk kez başlatılırken options.txt henüz yoksa, görsel kaliteyi bozmadan
// belirgin FPS artışı sağlayan dengeli başlangıç ayarları yazar. Dosya zaten varsa dokunmaz.
fn ensure_initial_fps_options(game_dir: &Path) {
    let options = game_dir.join("options.txt");
    if options.exists() {
        return;
    }
    let _ = fs::create_dir_all(game_dir);
    let defaults = [
        "enableVsync:false",
        "maxFps:260",
        "simulationDistance:8",
        "biomeBlendRadius:1",
        "clouds:\"fast\"",
        "entityShadows:false",
        "tutorialStep:none",
    ]
    .join("\n")
        + "\n";
    let _ = fs::write(options, defaults);
}

fn ensure_branding(game_dir: &Path, mc_version: &str) -> Result<(), String> {
    let packs = game_dir.join("resourcepacks");
    fs::create_dir_all(&packs).map_err(es)?;
    let target = packs.join(BRANDING_PACK_FILE);
    let bytes = build_menu_pack(mc_version)?;
    // Aynı içerik zaten yazılıysa diske dokunma (her başlatmada 4 MB yazmasın).
    if fs::read(&target).ok().as_deref() != Some(bytes.as_slice()) {
        fs::write(&target, &bytes).map_err(es)?;
    }
    for old_file in [LEGACY_BRANDING_PACK_FILE, OLD_MENU_PACK_FILE] {
        let p = packs.join(old_file);
        if p.is_file() {
            let _ = fs::remove_file(p);
        }
        let _ = edit_pack_entry(game_dir, &format!("file/{old_file}"), false);
        let _ = edit_pack_entry(game_dir, old_file, false);
    }

    // Paket zorunlu: eski kayıtlar temizlenip listenin en sonuna (en yüksek öncelik) yazılır.
    let file_entry = format!("file/{BRANDING_PACK_FILE}");
    if menu_era(mc_version) == MenuEra::Old {
        edit_pack_entry(game_dir, &file_entry, false)?;
        edit_pack_entry(game_dir, BRANDING_PACK_FILE, true)
    } else {
        edit_pack_entry(game_dir, BRANDING_PACK_FILE, false)?;
        edit_pack_entry(game_dir, &file_entry, true)
    }
}

// Launcher'ın açabileceği dış bağlantı alan adları.
const ALLOWED_LINK_HOSTS: [&str; 10] = [
    "discord.gg",
    "discord.com",
    "atemingo.github.io",
    "github.com",
    "namemc.com",
    "modrinth.com",
    "www.modrinth.com",
    "minecraft.net",
    "www.minecraft.net",
    "bedrock-cosmos.app",
];

fn check_link_url(url: &str) -> Result<(), String> {
    let parsed = reqwest::Url::parse(url).map_err(|_| "Bağlantı geçersiz".to_string())?;
    if parsed.scheme() != "https" {
        return Err("Yalnızca https bağlantıları açılabilir".into());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Bağlantı adresi geçersiz".into());
    }
    let host = parsed.host_str().unwrap_or("").to_ascii_lowercase();
    let allowed = ALLOWED_LINK_HOSTS
        .iter()
        .any(|allowed| host == *allowed || host.ends_with(&format!(".{allowed}")));
    if !allowed {
        return Err("Bu bağlantı adresine izin verilmiyor".into());
    }
    Ok(())
}

// Yalnızca izinli https bağlantıları varsayılan tarayıcıda açılır (Discord, Modrinth vb.).
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    check_link_url(&url)?;
    #[cfg(windows)]
    let spawned = hidden(Command::new("rundll32").args(["url.dll,FileProtocolHandler", url.as_str()])).spawn();
    #[cfg(not(windows))]
    let spawned = Command::new("xdg-open").arg(&url).spawn();
    spawned.map(|_| ()).map_err(es)
}

// Hata bildirimleri güvenli sunucu API'si üzerinden iletilir; Discord webhook adresi istemcide tutulmaz.
const BUG_REPORT_API: &str = "https://atemingo-friends.vercel.app/bug-report";

fn sanitize_discord_mentions(input: &str) -> String {
    // Discord'da @everyone, @here, <@id> ve <@&rol> etiketlerinin tetiklenmesini
    // ve vurgu oluşturmasını sıfır genişlikli boşlukla tamamen engelle.
    input.replace('@', "@\u{200B}")
}

#[tauri::command]
async fn send_bug_report(message: String, version: String, player_name: Option<String>) -> Result<(), String> {
    let endpoint = reqwest::Url::parse(BUG_REPORT_API).map_err(|_| "Hata bildirimi adresi geçersiz".to_string())?;

    let message = message.trim();
    if message.is_empty() || message.chars().count() > 1600 {
        return Err("Hata açıklaması 1-1600 karakter olmalı".into());
    }
    let version: String = sanitize_discord_mentions(
        &version.chars().filter(|ch| !ch.is_control()).take(32).collect::<String>()
    );
    let raw_player = player_name
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| {
            let v = load_vault();
            v.accounts
                .iter()
                .find(|a| a.uuid == v.active)
                .or_else(|| v.accounts.first())
                .map(|a| a.name.clone())
        })
        .unwrap_or_else(|| "Bilinmiyor".to_string());
    let clean_player: String = sanitize_discord_mentions(
        &raw_player
            .chars()
            .filter(|ch| !ch.is_control() && *ch != '`' && *ch != '*')
            .take(32)
            .collect::<String>()
    );
    let safe_message = sanitize_discord_mentions(message);
    let platform = if cfg!(target_os = "windows") {
        "Windows"
    } else if cfg!(target_os = "linux") {
        "Linux"
    } else {
        "Desktop"
    };
    let payload = json!({
        "version": version,
        "player": clean_player,
        "platform": platform,
        "message": safe_message,
    });
    let client = Client::builder()
        .user_agent("AtemingoLauncher/2.4")
        .timeout(Duration::from_secs(12))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(es)?;
    let response = client
        .post(endpoint)
        .json(&payload)
        .send()
        .await
        .map_err(|error| format!("Hata bildirimi sunucusuna erişilemedi: {}", error.without_url()))?;
    if !response.status().is_success() {
        let status = response.status();
        let err_msg = response
            .json::<serde_json::Value>()
            .await
            .ok()
            .and_then(|v| v.get("error").and_then(|e| e.as_str()).map(|s| s.to_string()));
        return Err(err_msg.unwrap_or_else(|| format!("Hata bildirimi kabul edilmedi (HTTP {})", status)));
    }
    Ok(())
}

// WebView2: sağ tık menüsü (Yenile, Yazdır, İncele) ve tarayıcı kısayolları kapatılır;
// release derlemesinde geliştirici araçları tamamen devre dışıdır.
#[cfg(target_os = "windows")]
fn lock_down_webview(app: &AppHandle) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
    use windows_core::Interface;
    let Some(window) = app.get_webview_window("main") else { return };
    let _ = window.with_webview(|webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else { return };
        let Ok(settings) = core.Settings() else { return };
        let _ = settings.SetAreDefaultContextMenusEnabled(false);
        if let Ok(s3) = settings.cast::<ICoreWebView2Settings3>() {
            let _ = s3.SetAreBrowserAcceleratorKeysEnabled(false);
        }
        if !cfg!(debug_assertions) {
            let _ = settings.SetAreDevToolsEnabled(false);
        }
    });
}

#[tauri::command]
fn webview_ready() {
    let _ = fs::remove_file(data_dir().join("webview_boot.flag"));
}

// Otomatik Hata Çözücü (Windows & Linux): bozuk/yarım Java runtime, eski natives,
// 0 bayt/yarım indirmeler, uyumsuz/bozuk options.txt ve yanlış loader modlarını tek tıkla onarır.
#[tauri::command]
fn auto_repair(profile_dir: Option<String>, mc_version: Option<String>) -> Result<Value, String> {
    let root = data_dir().join("minecraft");
    let mut fixed: Vec<String> = Vec::new();
    let mut checked: u32 = 0;

    // 1. Bozuk veya yarım kalmış Java çalışma zamanlarını tespit et ve temizle
    let runtime_root = root.join("runtime");
    checked += 1;
    if runtime_root.is_dir() {
        let platform = java_platform();
        if let Ok(entries) = fs::read_dir(&runtime_root) {
            for entry in entries.flatten() {
                let comp_dir = entry.path();
                if !comp_dir.is_dir() {
                    continue;
                }
                let comp_name = entry.file_name().to_string_lossy().to_string();
                let base = comp_dir.join(platform).join(&comp_name);
                if base.exists() && !java_runtime_ready(&base) {
                    if fs::remove_dir_all(&comp_dir).is_ok() {
                        fixed.push(format!(
                            "Eksik/bozuk Java ({comp_name}) temizlendi — sonraki açılışta tam indirilecek."
                        ));
                    }
                }
            }
        }
    }

    // 2. Eski/bozuk natives klasörünü temizle (GLFW / UnsatisfiedLinkError önler)
    let natives_dir = root.join("natives");
    checked += 1;
    if natives_dir.is_dir() {
        let has_files = fs::read_dir(&natives_dir)
            .map(|mut it| it.next().is_some())
            .unwrap_or(false);
        if has_files && fs::remove_dir_all(&natives_dir).is_ok() {
            fixed.push("Eski yerel kütüphaneler (natives) sıfırlandı.".into());
        }
    }

    // 3. libraries / versions / assets içinde yarım kalmış .tmp veya 0 baytlık bozuk dosyaları sil
    checked += 1;
    let mut removed_corrupt = 0u32;
    fn clean_corrupt_files(dir: &Path, depth: u8, count: &mut u32) {
        if depth == 0 || !dir.is_dir() {
            return;
        }
        let Ok(rd) = fs::read_dir(dir) else { return };
        for entry in rd.flatten() {
            let p = entry.path();
            if p.is_dir() {
                clean_corrupt_files(&p, depth - 1, count);
            } else if let Ok(meta) = entry.metadata() {
                let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
                let is_tmp = name.ends_with(".tmp") || name.ends_with(".part");
                let is_empty_jar = meta.len() == 0 && (name.ends_with(".jar") || name.ends_with(".json"));
                if (is_tmp || is_empty_jar) && fs::remove_file(&p).is_ok() {
                    *count += 1;
                }
            }
        }
    }
    for sub in ["libraries", "versions", "assets"] {
        clean_corrupt_files(&root.join(sub), 6, &mut removed_corrupt);
    }
    if removed_corrupt > 0 {
        fixed.push(format!("{removed_corrupt} yarım/bozuk önbellek dosyası temizlendi."));
    }

    // 4. Seçili profil varsa: options.txt + zorunlu texture pack + yanlış Forge/NeoForge modlarını kontrol et
    if let Some(dir_str) = profile_dir.filter(|s| !s.trim().is_empty()) {
        let pdir = PathBuf::from(dir_str);
        if pdir.is_dir() {
            checked += 1;
            let opt_path = pdir.join("options.txt");
            if let Ok(raw) = fs::read(&opt_path) {
                if raw.contains(&0u8) {
                    let cleaned: Vec<u8> = raw.into_iter().filter(|&b| b != 0).collect();
                    if fs::write(&opt_path, cleaned).is_ok() {
                        fixed.push("Bozuk options.txt dosyası onarıldı.".into());
                    }
                }
            }
            if let Some(mc) = mc_version.as_deref().filter(|s| !s.trim().is_empty()) {
                if ensure_branding(&pdir, mc).is_ok() {
                    fixed.push("Zorunlu texture pack ve options.txt doğrulandı.".into());
                }
            }

            // Fabric profilinde unutulmuş Forge/NeoForge modlarını devre dışı bırak
            checked += 1;
            let mods_dir = pdir.join("mods");
            if mods_dir.is_dir() {
                let mut disabled_wrong = 0u32;
                if let Ok(rd) = fs::read_dir(&mods_dir) {
                    for entry in rd.flatten() {
                        let p = entry.path();
                        if !p.is_file() {
                            continue;
                        }
                        let name = entry.file_name().to_string_lossy().to_string();
                        let lower = name.to_ascii_lowercase();
                        if lower.ends_with(".jar")
                            && (lower.contains("forge") || lower.contains("neoforge"))
                            && !lower.contains("fabric")
                        {
                            let target = mods_dir.join(format!("{name}.disabled"));
                            if fs::rename(&p, &target).is_ok() {
                                disabled_wrong += 1;
                            }
                        }
                    }
                }
                if disabled_wrong > 0 {
                    fixed.push(format!(
                        "{disabled_wrong} uyumsuz Forge/NeoForge modu otomatik kapatıldı."
                    ));
                }
            }
        }
    }

    // 5. WebView önbellek kilit bayrağını temizle
    checked += 1;
    let boot_flag = data_dir().join("webview_boot.flag");
    if boot_flag.exists() && fs::remove_file(&boot_flag).is_ok() {
        fixed.push("Arayüz önbellek kilidi temizlendi.".into());
    }

    Ok(json!({
        "ok": true,
        "checked": checked,
        "fixed": fixed,
    }))
}

#[cfg(target_os = "windows")]
fn self_heal_windows_webview() {
    let flag = data_dir().join("webview_boot.flag");
    if flag.is_file() {
        // Önceki açılışta arayüz yüklenemeden kapandı (örn. bozuk EBWebView / tauri.localhost hatası).
        // Hesaplara ve ayarlara dokunmadan yalnızca WebView2 önbellek klasörünü sıfırla.
        if let Ok(local_app) = std::env::var("LOCALAPPDATA") {
            let base = PathBuf::from(local_app);
            for folder in ["com.atemingo.launcher", "AtemingoLauncher"] {
                let eb = base.join(folder).join("EBWebView");
                if eb.is_dir() {
                    let _ = fs::remove_dir_all(&eb);
                }
            }
        }
        audit("webview", "self-heal-ebwebview");
    }
    let _ = fs::create_dir_all(data_dir());
    let _ = fs::write(&flag, b"1");
}

fn main() {
    // Proxy/VPN/GoodbyeDPI açık Windows bilgisayarlarda WebView2'nin tauri.localhost ve
    // ipc.localhost adreslerini proxy'ye yönlendirip bağlantı reddi vermesini engelle.
    #[cfg(target_os = "windows")]
    {
        if std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").is_none() {
            std::env::set_var(
                "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
                "--proxy-bypass-list=<-loopback>;localhost;*.localhost;tauri.localhost;ipc.localhost",
            );
        }
        self_heal_windows_webview();
    }
    #[cfg(target_os = "linux")]
    {
        // Linux'ta da proxy/VPN açıkken tauri.localhost / ipc.localhost takılmasını önle.
        let bypass = "localhost,127.0.0.1,tauri.localhost,ipc.localhost";
        for key in ["NO_PROXY", "no_proxy"] {
            let merged = match std::env::var(key) {
                Ok(cur) if !cur.trim().is_empty() => {
                    if cur.contains("tauri.localhost") { cur } else { format!("{cur},{bypass}") }
                }
                _ => bypass.to_string(),
            };
            std::env::set_var(key, merged);
        }
    }
    install_panic_hook();
    audit("start", "launcher");
    rpc_start();
    let run = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            #[cfg(target_os = "windows")]
            lock_down_webview(app.handle());
            let (desktop, background, server) = read_notify_config();
            NOTIFY_DESKTOP.store(desktop, Ordering::SeqCst);
            NOTIFY_BACKGROUND.store(background, Ordering::SeqCst);
            if let Ok(mut slot) = NOTIFY_SERVER.lock() {
                *slot = server;
            }
            ensure_tray(app.handle());
            sync_tray(app.handle());
            start_notify_watch(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            // Arka plan modu açıkken kapatma, uygulamayı kapatmak yerine tepeye gizler.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if NOTIFY_BACKGROUND.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .manage(LaunchControl::default())
        .invoke_handler(tauri::generate_handler![
            detect_minecraft_dir,
            list_versions,
            list_mods,
            mods_stamp,
            scan_mods,
            check_mod_conflicts,
            toggle_mod,
            import_mod_file,
            import_content_file,
            content_hashes,
            read_share_configs,
            apply_share_configs,
            delete_mod,
            read_instance_text,
            write_instance_text,
            list_worlds,
            backup_world,
            list_world_backups,
            restore_world_backup,
            delete_world_backup,
            list_screenshots,
            read_screenshot,
            reveal_screenshot,
            webview_ready,
            auto_repair,
            dir_stats,
            download_file,
            launch_version,
            cancel_launch,
            list_profiles,
            mc_versions,
            brand_mod_versions,
            create_profile,
            delete_profile,
            get_account,
            set_guest,
            logout,
            ms_device_start,
            ms_device_poll,
            open_url,
            send_bug_report,
            import_mrpack,
            export_mrpack,
            server_whoami,
            server_add,
            list_accounts,
            select_account,
            remove_account,
            chat_send,
            chat_inbox,
            chat_thread,
            chat_vault_load,
            chat_vault_save,
            dpapi_vault_load,
            dpapi_vault_save,
            security_encryption_status,
            friends_state,
            friends_request,
            friends_accept,
            friends_decline,
            friends_remove,
            friends_search,
            social_status,
            social_register,
            social_login,
            social_reset_request,
            social_reset_confirm,
            social_update_profile,
            social_upload_avatar,
            social_logout,
            launcher_ping,
            launcher_hello,
            server_config,
            check_update,
            install_update,
            server_list,
            server_status,
            save_cape,
            clear_cape,
            get_cape,
            list_saved_capes,
            equip_saved_cape,
            delete_saved_cape,
            fetch_cape_catalog,
            fetch_cape_texture,
            save_skin,
            get_skin,
            save_skin_base,
            get_skin_base,
            save_elytra,
            clear_elytra,
            get_elytra,
            save_pet,
            get_pet,
            clear_pet,
            save_outfit,
            chat_toast_push,
            notify_config,
            save_wallpaper,
            get_wallpaper,
            read_wallpaper_file,
            save_crosshair,
            clear_crosshair,
            crosshair_state,
            crosshair_legacy_base,
            read_png_file,
            publish_cosmetic,
            cosmetic_users,
            get_cosmetics,
            share_create,
            share_get,
            minecraft_profile,
        ])
        .run(tauri::generate_context!());
    if let Err(error) = run {
        audit("fatal", &error.to_string());
        eprintln!("AtemingoLauncher başlatılamadı: {error}");
        std::process::exit(1);
    }
}

#[cfg(test)]
mod backup_tests {
    use super::*;

    #[test]
    fn world_backup_roundtrip() {
        let base = std::env::temp_dir().join(format!("atemingo-backup-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let world = base.join("saves").join("TestDunya");
        fs::create_dir_all(world.join("region")).unwrap();
        fs::write(world.join("level.dat"), b"v1").unwrap();
        fs::write(world.join("region").join("r.0.0.mca"), b"region-data").unwrap();

        let root = base.display().to_string();
        let b = backup_world(root.clone(), "TestDunya".into()).unwrap();
        assert!(b.size > 0);
        assert_eq!(list_world_backups(root.clone()).unwrap().len(), 1);

        fs::write(world.join("level.dat"), b"v2").unwrap();
        restore_world_backup(root.clone(), b.file.clone()).unwrap();
        assert_eq!(fs::read(world.join("level.dat")).unwrap(), b"v1");
        assert_eq!(
            fs::read(world.join("region").join("r.0.0.mca")).unwrap(),
            b"region-data"
        );

        // Geri yüklemeden önceki dünya (v2) otomatik yedeklenmeli.
        assert_eq!(list_world_backups(root.clone()).unwrap().len(), 2);

        delete_world_backup(root.clone(), b.file).unwrap();
        assert_eq!(list_world_backups(root).unwrap().len(), 1);
        let _ = fs::remove_dir_all(&base);
    }
}

#[cfg(test)]
mod wallpaper_tests {
    use super::*;

    #[test]
    fn accepts_png_jpeg_webp_and_rejects_others() {
        let mut png = b"\x89PNG\r\n\x1a\n".to_vec();
        png.extend_from_slice(&[0u8; 200]);
        let mut jpeg = vec![0xFF, 0xD8, 0xFF, 0xE0];
        jpeg.extend_from_slice(&[0u8; 200]);
        let mut webp = b"RIFF".to_vec();
        webp.extend_from_slice(&[0u8; 4]);
        webp.extend_from_slice(b"WEBP");
        webp.extend_from_slice(&[0u8; 200]);
        assert!(validate_wallpaper(&png).is_ok());
        assert!(validate_wallpaper(&jpeg).is_ok());
        assert!(validate_wallpaper(&webp).is_ok());
        assert!(validate_wallpaper(b"not an image at all").is_err());
        assert!(validate_wallpaper(&vec![0u8; 13 * 1024 * 1024]).is_err());
    }
}

#[cfg(test)]
mod mod_delete_tests {
    use super::*;

    #[test]
    fn delete_removes_only_mod_jars() {
        let base = std::env::temp_dir().join(format!("atemingo-mod-delete-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let mods = base.join("mods");
        fs::create_dir_all(&mods).unwrap();
        fs::write(mods.join("sodium.jar"), b"jar").unwrap();
        fs::write(mods.join("off.jar.disabled"), b"off").unwrap();
        fs::write(mods.join("notes.txt"), b"txt").unwrap();

        let root_dir = base.display().to_string();
        delete_mod(root_dir.clone(), "sodium.jar".into()).unwrap();
        delete_mod(root_dir.clone(), "off.jar.disabled".into()).unwrap();
        assert!(!mods.join("sodium.jar").exists());
        assert!(!mods.join("off.jar.disabled").exists());

        assert!(delete_mod(root_dir.clone(), "notes.txt".into()).is_err());
        assert!(delete_mod(root_dir.clone(), "../mods/sodium.jar".into()).is_err());
        assert!(delete_mod(root_dir, "missing.jar".into()).is_err());
        assert!(mods.join("notes.txt").exists());

        let _ = fs::remove_dir_all(&base);
    }
}

#[cfg(test)]
mod mrpack_tests {
    use super::*;

    #[test]
    fn export_writes_index_and_overrides() {
        let base = std::env::temp_dir().join(format!("atemingo-mrpack-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let inst = base.join("inst");
        fs::create_dir_all(inst.join("mods")).unwrap();
        fs::create_dir_all(inst.join("config")).unwrap();
        fs::write(inst.join("mods").join("sodium.jar"), b"jar").unwrap();
        fs::write(inst.join("mods").join("off.jar.disabled"), b"off").unwrap();
        fs::write(inst.join("config").join("fps.toml"), b"cfg").unwrap();
        fs::write(inst.join("options.txt"), b"renderDistance:12").unwrap();
        fs::create_dir_all(inst.join("resourcepacks")).unwrap();
        fs::create_dir_all(inst.join("shaderpacks")).unwrap();
        fs::write(inst.join("resourcepacks").join("pixel.zip"), b"rp").unwrap();
        fs::write(inst.join("shaderpacks").join("shiny.zip"), b"sp").unwrap();

        let out = base.join("pack.mrpack");
        let n = write_mrpack(
            &inst,
            "Test Pack",
            "1.20.1",
            "fabric",
            "fabric-loader-0.16.9-1.20.1",
            &out,
        )
        .unwrap();
        assert_eq!(n, 6);

        let mut zip = zip::ZipArchive::new(fs::File::open(&out).unwrap()).unwrap();
        let index: Value = {
            let mut entry = zip.by_name("modrinth.index.json").unwrap();
            let mut text = String::new();
            entry.read_to_string(&mut text).unwrap();
            serde_json::from_str(&text).unwrap()
        };
        assert_eq!(index["name"], "Test Pack");
        assert_eq!(index["dependencies"]["minecraft"], "1.20.1");
        assert_eq!(index["dependencies"]["fabric-loader"], "0.16.9");
        assert!(index["files"].as_array().unwrap().is_empty());

        for name in [
            "overrides/mods/sodium.jar",
            "overrides/mods/off.jar.disabled",
            "overrides/config/fps.toml",
            "overrides/options.txt",
            "overrides/resourcepacks/pixel.zip",
            "overrides/shaderpacks/shiny.zip",
        ] {
            assert!(zip.by_name(name).is_ok(), "eksik: {name}");
        }

        let _ = fs::remove_dir_all(&base);
    }
}

#[cfg(test)]
mod branding_tests {
    use super::*;

    #[test]
    fn brand_mod_only_advertises_built_minecraft_versions() {
        let versions = brand_mod_versions();
        assert_eq!(
            versions,
            vec!["1.21", "1.21.1", "1.21.2", "1.21.3", "1.21.4", "1.21.5", "1.21.6", "1.21.7", "1.21.8", "1.21.9", "1.21.10", "1.21.11"]
        );
        for version in &versions {
            let bytes = brand_mod_for_version(version).unwrap();
            let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).unwrap();
            let meta: Value = {
                let mut text = String::new();
                zip.by_name("fabric.mod.json").unwrap().read_to_string(&mut text).unwrap();
                serde_json::from_str(&text).unwrap()
            };
            assert_eq!(meta["version"], "1.1.6");
            assert_eq!(meta["depends"]["minecraft"], format!("={version}"));
            let min_loader = match version.as_str() {
                "1.21" | "1.21.1" => "0.16.5",
                "1.21.2" | "1.21.3" | "1.21.4" => "0.16.9",
                "1.21.5" | "1.21.6" | "1.21.7" | "1.21.8" => "0.16.14",
                "1.21.9" | "1.21.10" | "1.21.11" => "0.20.1",
                _ => panic!("missing loader minimum for {version}"),
            };
            assert_eq!(meta["depends"]["fabricloader"], format!(">={min_loader}"));
        }
        assert!(brand_mod_for_version("1.16.5").is_none());
        assert!(brand_mod_for_version("1.20.6").is_none());
        assert!(brand_mod_for_version("26.3").is_none());
    }

    #[test]
    fn unsupported_brand_mod_version_is_not_installed() {
        let base = std::env::temp_dir().join(format!("atemingo-brand-mod-test-{}", std::process::id()));
        let mods = base.join("mods");
        fs::create_dir_all(&mods).unwrap();
        fs::write(mods.join("atemingo-brand.jar"), b"stale").unwrap();

        ensure_brand_mod(&base, "26.3", true).unwrap();
        assert!(!mods.join("atemingo-brand.jar").exists());
        for version in ["1.21.1", "1.21.4", "1.21.10", "1.21.11"] {
            ensure_brand_mod(&base, version, true).unwrap();
            assert_eq!(fs::read(mods.join("atemingo-brand.jar")).unwrap(), brand_mod_for_version(version).unwrap());
        }
        let _ = fs::remove_dir_all(&base);
    }

    // 1.21.9+ sürüm aralığı bildiren paketlerde min_format/max_format zorunlu tutuyor; eksikse
    // oyun paketi kaldırıyor. Bu alanlar olmadan menü içeriği hiç yüklenmiyor.
    #[test]
    fn branding_pack_declares_supported_range() {
        let bytes = build_menu_pack("1.21.11").unwrap();
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).unwrap();
        let meta: Value = {
            let mut text = String::new();
            zip.by_name("pack.mcmeta").unwrap().read_to_string(&mut text).unwrap();
            serde_json::from_str(&text).unwrap()
        };
        assert!(meta["pack"]["pack_format"].is_i64(), "mcmeta: {meta}");
        assert!(meta["pack"]["min_format"].as_i64().unwrap() >= 15);
        assert!(meta["pack"]["max_format"].as_i64().unwrap() >= meta["pack"]["pack_format"].as_i64().unwrap());
        let description = meta["pack"]["description"].as_str().unwrap_or_default();
        assert!(description.contains("Zorunlu texture pack"), "mcmeta: {meta}");
    }

    #[test]
    fn branding_pack_ships_menu_assets() {
        let bytes = build_menu_pack("1.21.11").unwrap();
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).unwrap();
        for name in [
            "pack.png",
            "assets/minecraft/lang/tr_tr.json",
            "assets/minecraft/lang/en_us.json",
            "assets/minecraft/textures/gui/sprites/widget/button.png",
            "assets/minecraft/textures/gui/sprites/widget/button_highlighted.png",
            "assets/minecraft/textures/gui/sprites/widget/button_disabled.png",
            "assets/minecraft/textures/gui/sprites/widget/button.png.mcmeta",
            "assets/minecraft/textures/gui/inworld_menu_background.png",
            "assets/minecraft/textures/gui/title/mojangstudios.png",
            "assets/minecraft/textures/gui/title/minecraft.png",
            "assets/minecraft/textures/gui/title/background/panorama_0.png",
            "assets/minecraft/textures/gui/container/inventory.png",
        ] {
            assert!(zip.by_name(name).is_ok(), "eksik: {name}");
        }
        let mut text = String::new();
        zip.by_name("assets/minecraft/lang/en_us.json").unwrap().read_to_string(&mut text).unwrap();
        let lang: Value = serde_json::from_str(&text).unwrap();
        assert_eq!(lang["menu.game"], "AtemingoLauncher Menü");
    }

    #[test]
    fn branding_pack_is_forced_and_legacy_removed() {
        let base = std::env::temp_dir().join(format!("atemingo-branding-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(base.join("resourcepacks")).unwrap();
        fs::write(base.join("resourcepacks").join(LEGACY_BRANDING_PACK_FILE), b"old").unwrap();
        fs::write(base.join("resourcepacks").join(OLD_MENU_PACK_FILE), b"old2").unwrap();
        fs::write(
            base.join("options.txt"),
            "fov:0.0\nresourcePacks:[\"vanilla\",\"file/atemingo-branding.zip\",\"file/atemingo-menu.zip\",\"file/other.zip\"]\n",
        )
        .unwrap();

        ensure_branding(&base, "1.21.11").unwrap();

        assert!(!base.join("resourcepacks").join(LEGACY_BRANDING_PACK_FILE).exists());
        assert!(!base.join("resourcepacks").join(OLD_MENU_PACK_FILE).exists());
        assert_eq!(
            fs::read(base.join("resourcepacks").join(BRANDING_PACK_FILE)).unwrap(),
            build_menu_pack("1.21.11").unwrap()
        );
        let options = fs::read_to_string(base.join("options.txt")).unwrap();
        assert!(
            options.contains("resourcePacks:[\"vanilla\",\"file/other.zip\",\"file/AtemingoLauncher.zip\"]"),
            "{options}"
        );
        let _ = fs::remove_dir_all(&base);
    }
}

#[cfg(test)]
mod crosshair_tests {
    use super::*;

    #[test]
    fn crosshair_era_splits_modern_legacy_and_unsupported() {
        assert_eq!(crosshair_era("1.21.11"), CrosshairEra::Modern);
        assert_eq!(crosshair_era("1.20.2"), CrosshairEra::Modern);
        assert_eq!(crosshair_era("1.20.1"), CrosshairEra::Unsupported);
        assert_eq!(crosshair_era("1.8.9"), CrosshairEra::Legacy);
        assert_eq!(crosshair_era("1.8"), CrosshairEra::Legacy);
        assert_eq!(crosshair_era("1.9.4"), CrosshairEra::Unsupported);
    }

    #[test]
    fn menu_era_follows_texture_layout_changes() {
        assert_eq!(menu_era("26.1.2"), MenuEra::Sprites);
        assert_eq!(menu_era("1.21.11"), MenuEra::Sprites);
        assert_eq!(menu_era("1.20.2"), MenuEra::Sprites);
        assert_eq!(menu_era("1.20.1"), MenuEra::ModernLogo);
        assert_eq!(menu_era("1.20"), MenuEra::ModernLogo);
        assert_eq!(menu_era("1.19.4"), MenuEra::Legacy);
        assert_eq!(menu_era("1.13"), MenuEra::Legacy);
        assert_eq!(menu_era("1.12.2"), MenuEra::Old);
        assert_eq!(menu_era("1.8.9"), MenuEra::Old);
    }

    #[test]
    fn menu_pack_meta_uses_exact_format_on_old_versions() {
        assert!(menu_pack_meta("1.8.9").contains("\"pack_format\":1,"));
        assert!(menu_pack_meta("1.12.2").contains("\"pack_format\":3,"));
        assert!(menu_pack_meta("1.16.5").contains("\"pack_format\":6,"));
        assert!(menu_pack_meta("1.16.1").contains("\"pack_format\":5,"));
        assert!(menu_pack_meta("1.19.4").contains("\"pack_format\":13,"));
        assert!(menu_pack_meta("1.20.1").contains("\"pack_format\":15,"));
        assert!(menu_pack_meta("1.21.11").contains("supported_formats"));
        assert!(menu_pack_meta("26.1").contains("supported_formats"));
        for v in ["1.8.9", "1.16.5", "1.21.11"] {
            assert!(serde_json::from_str::<serde_json::Value>(&menu_pack_meta(v)).is_ok());
        }
    }

    #[test]
    fn menu_pack_contains_version_specific_files() {
        let names = |v: &str| {
            let bytes = build_menu_pack(v).unwrap();
            let archive = zip::ZipArchive::new(std::io::Cursor::new(bytes)).unwrap();
            archive.file_names().map(str::to_string).collect::<Vec<_>>()
        };
        let modern = names("1.21.11");
        assert!(modern.iter().any(|n| n == "assets/minecraft/textures/gui/sprites/widget/button.png.mcmeta"));
        assert!(modern.iter().any(|n| n == "assets/minecraft/textures/gui/title/background/panorama_5.png"));
        let old = names("1.8.9");
        assert!(!old.iter().any(|n| n.contains("sprites/")));
        assert!(!old.iter().any(|n| n.ends_with("edition.png")));
        assert!(old.iter().any(|n| n == "assets/minecraft/textures/gui/title/minecraft.png"));
    }

    #[test]
    fn menu_pack_entry_is_added_last_and_removed_cleanly() {
        let dir = std::env::temp_dir().join(format!("atemingo-menu-test-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("options.txt"), "lang:tr_tr\nresourcePacks:[\"vanilla\",\"file/AtemingoLauncher.zip\"]\n").unwrap();
        edit_pack_entry(&dir, "file/atemingo-menu.zip", true).unwrap();
        edit_pack_entry(&dir, "file/atemingo-menu.zip", true).unwrap();
        let text = fs::read_to_string(dir.join("options.txt")).unwrap();
        assert!(text.contains("resourcePacks:[\"vanilla\",\"file/AtemingoLauncher.zip\",\"file/atemingo-menu.zip\"]"));
        edit_pack_entry(&dir, "file/atemingo-menu.zip", false).unwrap();
        let text = fs::read_to_string(dir.join("options.txt")).unwrap();
        assert!(text.contains("resourcePacks:[\"vanilla\",\"file/AtemingoLauncher.zip\"]"));
        assert!(text.contains("lang:tr_tr"));
        let _ = fs::remove_dir_all(&dir);
    }
}

#[cfg(test)]
mod rpc_tests {
    use super::*;

    #[test]
    fn activity_buttons_carry_download_and_discord_links() {
        let activity = Activity::new()
            .details("ATEMINGO LAUNCHER")
            .state("Launcher'da")
            .buttons(activity_buttons());
        let json = serde_json::to_value(&activity).unwrap();
        let buttons = json["buttons"].as_array().unwrap();
        assert_eq!(buttons.len(), 2);
        assert_eq!(buttons[0]["label"], "Launcher'ı indir");
        assert_eq!(buttons[0]["url"], DOWNLOAD_URL);
        assert_eq!(buttons[1]["label"], "Discord'a katıl");
        assert_eq!(buttons[1]["url"], DISCORD_INVITE);
    }
}

#[cfg(test)]
mod share_tests {
    use super::*;

    #[test]
    fn share_codes_use_the_at_prefix_and_four_plus_four_chars() {
        assert!(valid_share_code("AT-7K3M-2QXP"));
        assert!(valid_share_code("AT-ABCD-2345"));
        assert!(!valid_share_code("AT-7K3M-2QX"));
        assert!(!valid_share_code("at-7k3m-2qxp"));
        assert!(!valid_share_code("AN-7K3M-2QXP"));
        assert!(!valid_share_code("AT-7K3M-2QX0"));
        assert!(!valid_share_code("AT7K3M2QXP"));
        assert!(!valid_share_code(""));
    }
}

#[cfg(test)]
mod security_tests {
    use super::*;

    #[test]
    fn friend_server_urls_must_use_https_outside_private_networks() {
        assert!(check_server_url("https://share.example.com").is_ok());
        assert!(check_server_url("https://share.example.com:8443/base").is_ok());
        assert!(check_server_url("http://localhost:3001").is_ok());
        assert!(check_server_url("http://127.0.0.1:3001").is_ok());
        assert!(check_server_url("http://192.168.1.4:3001").is_ok());
        assert!(check_server_url("http://share.example.com").is_err());
        assert!(check_server_url("ftp://share.example.com").is_err());
        assert!(check_server_url("https://user:pass@share.example.com").is_err());
        assert!(check_server_url("bu bir adres değil").is_err());
    }

    #[test]
    fn system_folders_are_off_limits_for_the_launcher() {
        assert!(is_protected_path(Path::new(r"C:\Windows")));
        assert!(is_protected_path(Path::new(r"C:\Windows\System32\drivers")));
        assert!(is_protected_path(Path::new(r"C:/Windows/Temp")));
        assert!(is_protected_path(Path::new(r"C:\")));
        assert!(!is_protected_path(&std::env::temp_dir().join("atemingo-minecraft")));
    }

    #[test]
    fn only_known_sites_open_in_the_browser() {
        assert!(check_link_url("https://discord.gg/jknhMGrrVG").is_ok());
        assert!(check_link_url("https://atemingo.github.io/AtemingoLauncher/").is_ok());
        assert!(check_link_url("https://namemc.com/profile/abc").is_ok());
        assert!(check_link_url("https://modrinth.com/mod/sodium").is_ok());
        assert!(check_link_url("http://discord.gg/jknhMGrrVG").is_err());
        assert!(check_link_url("https://evil.example.com").is_err());
        assert!(check_link_url("https://discord.gg.evil.example.com").is_err());
        assert!(check_link_url("https://user:pass@discord.gg/x").is_err());
        assert!(check_link_url("file:///C:/Windows/System32/calc.exe").is_err());
        assert!(check_link_url("").is_err());
    }

    #[test]
    fn world_names_stay_inside_the_saves_folder() {
        assert!(safe_world("Dunyam").is_ok());
        assert!(safe_world("Dunyam 2").is_ok());
        assert!(safe_world(".").is_err());
        assert!(safe_world("..").is_err());
        assert!(safe_world(".gizli").is_err());
        assert!(safe_world("a/b").is_err());
        assert!(safe_world(r"a\b").is_err());
        assert!(safe_world("a:b").is_err());
        assert!(safe_world("").is_err());
    }

    #[test]
    fn file_names_cannot_escape_the_target_folder() {
        assert!(safe_file("mod.jar").is_ok());
        assert!(safe_file("pelerin (1).png").is_ok());
        assert!(safe_file("..\\evil.jar").is_err());
        assert!(safe_file("a/b.jar").is_err());
        assert!(safe_file("C:evil.jar").is_err());
        assert!(safe_file("name:stream").is_err());
        assert!(safe_file("bad\u{7}name.jar").is_err());
        assert!(safe_file("trailing.").is_err());
        assert!(safe_file(" padded.jar").is_err());
        assert!(safe_file("con.txt").is_err());
        assert!(safe_file("LPT1.log").is_err());
        assert!(safe_file("").is_err());
    }

    #[test]
    fn relative_paths_stay_inside_the_runtime_folder() {
        assert!(safe_rel_path("bin/java.exe"));
        assert!(safe_rel_path("lib\\modules\\file"));
        assert!(!safe_rel_path("../escape"));
        assert!(!safe_rel_path("a/../../b"));
        assert!(!safe_rel_path("/absolute"));
        assert!(!safe_rel_path("C:\\Windows"));
        assert!(!safe_rel_path("a//b"));
        assert!(!safe_rel_path("."));
        assert!(!safe_rel_path(""));
    }

    #[test]
    fn version_ids_used_as_folder_names_are_validated() {
        assert!(safe_version_id("1.21.11"));
        assert!(safe_version_id("fabric-loader-0.16.9-1.21.1"));
        assert!(safe_version_id("neoforge-21.1.72"));
        assert!(!safe_version_id("..\\evil"));
        assert!(!safe_version_id("a/b"));
        assert!(!safe_version_id(""));
    }

    #[cfg(windows)]
    #[test]
    fn dpapi_roundtrip_uses_application_entropy() {
        let plain = b"atemingo gizli veri";
        let enc = encrypt_bytes(plain).unwrap();
        assert!(!enc.windows(plain.len()).any(|w| w == plain));
        assert_eq!(decrypt_bytes(&enc).unwrap(), plain);
        assert_eq!(decrypt_any(&enc).unwrap().0, plain);
    }

    #[cfg(windows)]
    #[test]
    fn session_store_roundtrip_is_encrypted() {
        let dir = std::env::temp_dir().join(format!("atemingo-sessions-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("sessions.dat");
        let mut store = SessionStore::default();
        let key = session_key("https://example.com", "uuid-1");
        store.tokens.insert(key.clone(), "AT-SESS-abc".into());
        save_sessions_to(&path, &store).unwrap();
        let raw = fs::read(&path).unwrap();
        assert!(!String::from_utf8_lossy(&raw).contains("AT-SESS-abc"));
        let loaded = load_sessions_from(&path);
        assert_eq!(loaded.tokens.get(&key).map(String::as_str), Some("AT-SESS-abc"));
        let _ = fs::remove_dir_all(&dir);
    }

    // Unix'te kasa AES-256-GCM ile şifrelenir: düz metin dosyada görünmez,
    // yanlış anahtar ve kurcalanmış kayıt reddedilir.
    #[cfg(unix)]
    #[test]
    fn unix_vault_is_authenticated_encryption() {
        let key = [7u8; 32];
        let plain = b"atemingo gizli veri";
        let enc = aes_seal(&key, plain).unwrap();
        assert_eq!(&enc[..4], b"ATM1");
        assert!(!enc.windows(plain.len()).any(|w| w == plain));
        assert_eq!(aes_open(&key, &enc).unwrap(), plain);
        let again = aes_seal(&key, plain).unwrap();
        assert_ne!(enc[4..16], again[4..16]);
        assert!(aes_open(&[8u8; 32], &enc).is_err());
        let mut tampered = enc.clone();
        let last = tampered.len() - 1;
        tampered[last] ^= 0x01;
        assert!(aes_open(&key, &tampered).is_err());
        assert!(aes_open(&key, b"kisa").is_err());
    }

    // Platform paritesi nöbetçisi: her veri korumasının hem Windows hem Unix dalı
    // bulunmak zorunda. Yeni sürümde bir dal yanlışlıkla silinirse bu test yakalar.
    #[test]
    fn data_protection_exists_on_every_platform() {
        let src = include_str!("main.rs");
        for (name, needle) in [
            ("Windows DPAPI kasası", "windows_dpapi::encrypt_data"),
            ("Unix AES kasası", "fn aes_seal("),
            ("Unix gizli dosya izni", "fn lock_down_file"),
            ("Unix gizli dosya yazımı", "fn write_secret"),
            ("İzinsiz platformda derleme durdurma", "compile_error!"),
            ("Unix anahtar dosyası 0600", "mode(0o600)"),
            ("Windows kasa konumu", "LOCALAPPDATA"),
            ("Unix sistem dizinleri", "\"/system\""),
        ] {
            assert!(src.contains(needle), "{name} eksik: {needle}");
        }
    }

    // Gizli dosya 0600, gizli klasör 0700 olmalı: aynı makinedeki diğer
    // kullanıcılar kasa dosyasını okuyamasın. write_secret izni ilk bayttan uygular.
    #[cfg(unix)]
    #[test]
    fn secret_files_are_owner_only() {
        use std::os::unix::fs::PermissionsExt;
        let dir = std::env::temp_dir().join(format!("atemingo-perm-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("vault.dat");
        write_secret(&file, b"x").unwrap();
        lock_down_dir(&dir);
        assert_eq!(fs::metadata(&file).unwrap().permissions().mode() & 0o777, 0o600);
        assert_eq!(fs::metadata(&dir).unwrap().permissions().mode() & 0o777, 0o700);
        let _ = fs::remove_dir_all(&dir);
    }

    // Linux ve macOS sistem dizinleri oyun klasörü olarak seçilememeli; benzer adlı
    // kullanıcı klasörleri (ör. /opt2) engellenmemeli.
    #[cfg(unix)]
    #[test]
    fn unix_system_folders_are_off_limits() {
        for p in ["/", "/usr/lib", "/etc", "/bin", "/System/Library", "/Library/Application Support", "/applications/x", "/private/tmp", "/cores"] {
            assert!(is_protected_path(Path::new(p)), "{p} korunmalı");
        }
        for p in ["/home/atemingo/.local/share/minecraft", "/opt2/games", "/srv/mc"] {
            assert!(!is_protected_path(Path::new(p)), "{p} serbest olmalı");
        }
    }
}

#[cfg(test)]
mod security_layer_tests {
    use super::*;

    #[test]
    fn player_names_match_minecraft_rules() {
        assert!(valid_player_name("Atemingo"));
        assert!(valid_player_name("abc_123"));
        assert!(!valid_player_name("ab"));
        assert!(!valid_player_name("ab-c"));
        assert!(!valid_player_name("abcdefghijklmnopq"));
        assert!(!valid_player_name("ümit"));
        assert!(!valid_player_name(""));
    }

    #[test]
    fn server_names_and_addresses_are_validated() {
        assert!(valid_server_name("Atemingo SMP"));
        assert!(!valid_server_name("<script>"));
        assert!(!valid_server_name("   "));
        assert!(valid_server_addr("play.ornek.com"));
        assert!(valid_server_addr("play.ornek.com:25565"));
        assert!(valid_server_addr("127.0.0.1:3001"));
        assert!(!valid_server_addr("play.ornek.com:0"));
        assert!(!valid_server_addr("play.ornek.com:99999"));
        assert!(!valid_server_addr("bad host"));
        assert!(!valid_server_addr("http://ornek.com"));
        assert!(!valid_server_addr("play.ornek.com:abc"));
    }

    #[test]
    fn chat_text_is_cleaned_and_length_limited() {
        assert_eq!(clean_chat_text("  merhaba\n\tdunya  ").unwrap(), "merhaba dunya");
        assert!(clean_chat_text("   \n ").is_err());
        assert!(clean_chat_text(&"a".repeat(501)).is_err());
        assert_eq!(clean_chat_text(&"a".repeat(500)).unwrap().len(), 500);
    }

    #[test]
    fn archive_files_need_a_zip_signature() {
        assert!(has_zip_magic(b"PK\x03\x04rest"));
        assert!(has_zip_magic(b"PK\x05\x06"));
        assert!(!has_zip_magic(b"MZ\x90\x00"));
        assert!(!has_zip_magic(b"PK"));
        assert!(!has_zip_magic(b""));
    }

    #[test]
    fn rate_limiter_blocks_after_the_limit() {
        let key = format!("test-{}-{}", std::process::id(), now_secs());
        for _ in 0..3 {
            assert!(rate_ok(&key, 3, Duration::from_secs(60)));
        }
        assert!(!rate_ok(&key, 3, Duration::from_secs(60)));
        // Farklı anahtar etkilenmez.
        assert!(rate_ok(&format!("{key}-other"), 3, Duration::from_secs(60)));
    }

    #[test]
    fn audit_text_cannot_break_jsonl_lines() {
        assert_eq!(clip_text("a\nb\tc", 10), "abc");
        assert_eq!(clip_text("\u{0}\u{7}", 10), "-");
        assert_eq!(clip_text("abcdef", 3), "abc");
    }

    // Nöbetçi: güvenlik katmanının parçaları yanlışlıkla silinirse test kırılır.
    #[test]
    fn security_layer_is_wired_on_every_platform() {
        let src = include_str!("main.rs");
        for (name, needle) in [
            ("Denetim kaydı", "fn audit("),
            ("Denetim dosyası", "audit.jsonl"),
            ("Panik yakalama", "fn install_panic_hook("),
            ("Oran sınırı", "fn rate_ok("),
            ("ZIP imzası", "fn has_zip_magic("),
            ("Arşiv doğrulama", "fn validate_zip_file("),
            ("Sohbet temizliği", "fn clean_chat_text("),
            ("Sunucu adresi doğrulama", "fn valid_server_addr("),
        ] {
            assert!(src.contains(needle), "{name} eksik: {needle}");
        }
    }
}

#[cfg(test)]
mod crash_suspect_tests {
    use super::*;

    #[test]
    fn mixin_configs_and_mod_ids_are_named() {
        let text = concat!(
            "Mixin apply failed sodium.mixins.json:Something\n",
            "\t- Mixin config: sodium.mixins.json\n",
            "- Mixin config mixins.zoom.json\n",
            "Mod 'Iris' (iris) 1.8.0 requires any version of mod 'fabric-api'"
        );
        let found = crash_suspects(text);
        assert!(found.contains(&"sodium".to_string()), "{found:?}");
        assert!(found.contains(&"iris".to_string()), "{found:?}");
        assert!(found.contains(&"zoom".to_string()), "{found:?}");
        assert!(found.contains(&"fabric-api".to_string()), "{found:?}");
    }

    #[test]
    fn versions_and_generic_words_are_ignored() {
        let found = crash_suspects(
            "Minecraft 1.21.1 crashed with mixin error, loaded sodium-fabric-0.6.0+mc1.21.1.jar and my-mod-1.9.0.jar",
        );
        assert!(!found.iter().any(|v| v == "1.21.1" || v == "mc1.21.1" || v == "minecraft" || v == "jar"), "{found:?}");
        assert!(found.contains(&"sodium-fabric-0.6.0+mc1.21.1".to_string()), "{found:?}");
        assert!(found.contains(&"my-mod-1.9.0".to_string()), "{found:?}");
    }
}

#[cfg(test)]
mod crash_required_tests {
    use super::*;

    #[test]
    fn missing_dependency_is_installed_by_id() {
        let text = concat!(
            "Incompatible mods found!\n",
            "A potential solution has been determined, this may resolve your problem:\n",
            "\t - Install 'Fabric API' (fabric-api), version 0.135.0+1.21.1 or later.\n",
            "\t - Mod 'Iris' (iris) 1.8.0 requires any version of 'Sodium' (sodium), which is missing!"
        );
        let list = crash_required(text);
        let ids: Vec<&str> = list.iter().filter_map(|item| item.get("id").and_then(|v| v.as_str())).collect();
        assert!(ids.contains(&"sodium"), "{ids:?}");
        // Fabric API ayrı kurulum akışında ele alınır.
        assert!(!ids.contains(&"fabric-api"), "{ids:?}");
        let version = list
            .iter()
            .find(|item| item.get("id").and_then(|v| v.as_str()) == Some("sodium"))
            .and_then(|item| item.get("version"))
            .and_then(|v| v.as_str());
        assert!(version.is_none(), "{version:?}");
    }

    #[test]
    fn minecraft_version_mismatch_is_not_a_mod() {
        let text = "Mod 'Sodium' (sodium) 0.5.11 requires version 1.21.1 of minecraft, which is missing!";
        assert!(crash_required(text).is_empty());
    }

    #[test]
    fn install_hint_carries_version() {
        let text = "\t - Install 'Fabric API' (fabric-api), version 0.135.0+1.21.1 or later.";
        let list = crash_required(text);
        assert!(list.is_empty(), "{list:?}");
    }

    #[test]
    fn unquoted_missing_dependency_is_parsed() {
        let text = concat!(
            "A potential solution has been determined, this may resolve your problem:\n",
            "\t - Install yet_another_config_lib_v3 version 3.8.2 or later.\n",
            "More details:\n",
            "\t - Mod 'Custom Block Highlight' (custom-block-highlight) 2.95+1.21.11 requires version 3.8.2 or later of yet_another_config_lib_v3, which is missing!"
        );
        let list = crash_required(text);
        let ids: Vec<&str> = list.iter().filter_map(|item| item.get("id").and_then(|v| v.as_str())).collect();
        assert!(ids.contains(&"yet_another_config_lib_v3"), "{ids:?}");
        assert!(!ids.contains(&"custom-block-highlight"), "{ids:?}");
    }
}
