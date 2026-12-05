package com.atemingo.brand.client;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.mojang.blaze3d.platform.NativeImage;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.core.ClientAsset;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.player.PlayerSkin;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Base64;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class CosmeticClient {
	private static final Pattern PLAYER_NAME = Pattern.compile("[A-Za-z0-9_]{3,16}");
	private static final Pattern STYLE = Pattern.compile("[a-z]{2,16}");
	private static final ConcurrentMap<String, Wardrobe> CACHE = new ConcurrentHashMap<>();
	private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
	private static final long REMOTE_INTERVAL = 30_000L;
	private static final long CONFIG_INTERVAL = 2_000L;

	private static volatile String serverUrl = "";
	private static volatile String dataDir = "";
	private static volatile long lastConfigCheck = 0;

	private CosmeticClient() {
	}

	public static PlayerSkin apply(String playerName, PlayerSkin original) {
		if (!PLAYER_NAME.matcher(playerName).matches()) return original;
		Wardrobe wardrobe = wardrobe(playerName);
		if (isLocal(playerName)) ensureLocal(wardrobe);
		if (wardrobe.skin == null && wardrobe.cape == null && wardrobe.elytra == null) {
			requestRemote(wardrobe, playerName);
			if (wardrobe.skin == null && wardrobe.cape == null && wardrobe.elytra == null) return original;
		}
		// Kozmetik pelerin bilerek skin'e yazılmaz: kendi CapeLayer'ımız çizer.
		// Böylece dokudaki saydam yerler siyah kutu olarak görünmez; vanilla
		// pelerin ise alttan çizilmesin diye kapatılır.
		var effectiveCape = wardrobe.elytra != null ? null : (wardrobe.cape != null ? wardrobe.cape : original.cape());
		return new PlayerSkin(
			wardrobe.skin == null ? original.body() : wardrobe.skin,
			effectiveCape,
			original.elytra(),
			original.model(),
			false
		);
	}

	// Pelerin dokusu: kanat takılıysa pelerin çizilmez, ikisi aynı bölgeyi kaplar.
	public static ClientAsset.Texture capeOf(String playerName) {
		if (!PLAYER_NAME.matcher(playerName).matches()) return null;
		Wardrobe wardrobe = wardrobe(playerName);
		if (isLocal(playerName)) ensureLocal(wardrobe);
		if (wardrobe.elytra != null) return null;
		return wardrobe.cape;
	}

	// Kanat dokusu: WingLayer elytra modeliyle her zaman çizer, pelerin ise örtülür.
	public static ClientAsset.Texture wingOf(String playerName) {
		if (!PLAYER_NAME.matcher(playerName).matches()) return null;
		Wardrobe wardrobe = wardrobe(playerName);
		if (isLocal(playerName)) ensureLocal(wardrobe);
		return wardrobe.elytra;
	}

	// Pelerin takılıysa çanta artık görünmez: ikisi de sırt bölgesini kaplar.
	public static boolean hasCape(String playerName) {
		if (!PLAYER_NAME.matcher(playerName).matches()) return false;
		Wardrobe wardrobe = wardrobe(playerName);
		if (isLocal(playerName)) ensureLocal(wardrobe);
		return wardrobe.cape != null && wardrobe.elytra == null;
	}

	// Oyun içi canlı yenileme: launcher veri klasörünü ve diğer oyuncuların
	// kozmetiklerini düzenli aralıklarla yeniden okur.
	public static void tick() {
		Minecraft client = Minecraft.getInstance();
		long now = System.currentTimeMillis();
		if (now - lastConfigCheck > CONFIG_INTERVAL) {
			lastConfigCheck = now;
			refreshConfig();
		}
		String localName = client.getUser() == null ? "" : client.getUser().getName();
		if (!localName.isEmpty()) {
			Wardrobe wardrobe = wardrobe(localName);
			ensureLocal(wardrobe);
		}
		if (client.level == null) return;
		for (AbstractClientPlayer player : client.level.players()) {
			requestRemote(wardrobe(player.getName().getString()), player.getName().getString());
		}
	}

	// Pet seçimi: yerel oyuncuda launcher'ın pet.json dosyası, diğerlerinde sunucu verisi.
	public static Pet petOf(String playerName) {
		if (!PLAYER_NAME.matcher(playerName).matches()) return null;
		Wardrobe wardrobe = CACHE.get(playerName.toLowerCase(Locale.ROOT));
		if (wardrobe == null) return null;
		if (isLocal(playerName)) {
			ensureLocal(wardrobe);
			return wardrobe.pet;
		}
		return wardrobe.remotePet;
	}

	// Şapka/ayakkabı/çanta seçimi: yerelde outfit.json, diğerlerinde sunucu verisi.
	public static Outfit outfitOf(String playerName) {
		if (!PLAYER_NAME.matcher(playerName).matches()) return null;
		Wardrobe wardrobe = CACHE.get(playerName.toLowerCase(Locale.ROOT));
		if (wardrobe == null) return null;
		if (isLocal(playerName)) {
			ensureLocal(wardrobe);
			// Yerel dosya tek doğru kaynak: bir parça çıkarılınca sunucudaki
			// eski seçim geri gelmemeli.
			return wardrobe.outfit;
		}
		return wardrobe.remoteOutfit;
	}

	public static Path dataDirectory() {
		return dataPath();
	}

	private static boolean isLocal(String playerName) {
		Minecraft client = Minecraft.getInstance();
		String localName = client.getUser() == null ? "" : client.getUser().getName();
		return playerName.equalsIgnoreCase(localName);
	}

	private static Wardrobe wardrobe(String playerName) {
		return CACHE.computeIfAbsent(playerName.toLowerCase(Locale.ROOT), Wardrobe::new);
	}

	private static void refreshConfig() {
		Path gameDir = FabricLoader.getInstance().getGameDir();
		Path pointer = gameDir.resolve("atemingo-data.txt");
		String dir = "";
		try {
			if (Files.exists(pointer)) {
				String value = Files.readString(pointer).trim();
				if (!value.isEmpty()) dir = value;
			}
		} catch (IOException e) {
			System.err.println("[AtemingoLauncher] Veri klasörü okunamadı: " + e.getMessage());
		}
		dataDir = dir;
		serverUrl = readServerUrl(gameDir);
	}

	private static Path dataPath() {
		String dir = dataDir;
		return dir.isEmpty() ? null : Path.of(dir);
	}

	private static void ensureLocal(Wardrobe wardrobe) {
		Path dir = dataPath();
		if (dir == null) return;
		checkTexture(wardrobe, "skin", dir.resolve("skins").resolve("active.png"));
		checkTexture(wardrobe, "cape", dir.resolve("capes").resolve("active.png"));
		checkTexture(wardrobe, "elytra", dir.resolve("elytra").resolve("active.png"));
		checkPet(wardrobe, dir.resolve("pet.json"));
		checkOutfit(wardrobe, dir.resolve("outfit.json"));
	}

	private static void checkTexture(Wardrobe wardrobe, String kind, Path file) {
		long signature = signature(file);
		long previous = kind.equals("skin") ? wardrobe.skinSig : kind.equals("cape") ? wardrobe.capeSig : wardrobe.elytraSig;
		if (signature == previous) return;
		if (kind.equals("skin")) wardrobe.skinSig = signature;
		else if (kind.equals("cape")) wardrobe.capeSig = signature;
		else wardrobe.elytraSig = signature;
		if (signature < 0) {
			setTexture(wardrobe, kind, null);
			return;
		}
		try {
			if (Files.size(file) <= 512 * 1024) {
				loadTexture(wardrobe, kind, Files.readAllBytes(file));
			}
		} catch (IOException e) {
			System.err.println("[AtemingoLauncher] Yerel " + kind + " okunamadı: " + e.getMessage());
		}
	}

	private static void checkPet(Wardrobe wardrobe, Path file) {
		long signature = signature(file);
		if (signature == wardrobe.petSig) return;
		wardrobe.petSig = signature;
		if (signature < 0) {
			wardrobe.pet = null;
			return;
		}
		try {
			wardrobe.pet = Pet.parse(JsonParser.parseString(Files.readString(file)).getAsJsonObject());
		} catch (IOException | RuntimeException e) {
			wardrobe.pet = null;
		}
	}

	private static void checkOutfit(Wardrobe wardrobe, Path file) {
		long signature = signature(file);
		if (signature == wardrobe.outfitSig) return;
		wardrobe.outfitSig = signature;
		if (signature < 0) {
			wardrobe.outfit = null;
			return;
		}
		try {
			wardrobe.outfit = Outfit.parse(JsonParser.parseString(Files.readString(file)).getAsJsonObject());
		} catch (IOException | RuntimeException e) {
			wardrobe.outfit = null;
		}
	}

	private static long signature(Path file) {		try {
			if (!Files.exists(file)) return -1;
			return Files.getLastModifiedTime(file).toMillis() * 31 + Files.size(file);
		} catch (IOException e) {
			return -1;
		}
	}

	private static void requestRemote(Wardrobe wardrobe, String playerName) {
		String base = serverUrl;
		if (base.isEmpty() || !PLAYER_NAME.matcher(playerName).matches()) return;
		// Yerel veri klasörü varsa kendi oyuncumuzun görünümü oradan okunur;
		// sunucudaki eski kayıt yerel silmeyi geri getirmemeli.
		if (isLocal(playerName) && dataPath() != null) return;
		long now = System.currentTimeMillis();
		if (now - wardrobe.lastRemote < REMOTE_INTERVAL) return;
		wardrobe.lastRemote = now;
		try {
			URI uri = URI.create(base + "/cosmetics/" + playerName);
			HttpRequest request = HttpRequest.newBuilder(uri)
				.timeout(Duration.ofSeconds(6))
				.header("Accept", "application/json")
				.GET()
				.build();
			HTTP.sendAsync(request, HttpResponse.BodyHandlers.ofString())
				.thenAccept(response -> {
					if (response.statusCode() != 200) return;
					try {
						JsonObject json = JsonParser.parseString(response.body()).getAsJsonObject();
						String skin = text(json, "skin");
						String cape = text(json, "cape");
						String elytra = text(json, "elytra");
						Pet pet = json.has("pet") && json.get("pet").isJsonObject()
							? Pet.parse(json.getAsJsonObject("pet"))
							: null;
						Outfit outfit = json.has("outfit") && json.get("outfit").isJsonObject()
							? Outfit.parse(json.getAsJsonObject("outfit"))
							: null;
						Minecraft.getInstance().execute(() -> {
							// Sunucu "yok" dediyse eski doku da kaldırılır; aksi halde
							// birinin çıkardığı pelerin/kanat diğerlerinde asılı kalıyordu.
							if (!wardrobe.localSkin) {
								if (skin != null) applyRemote(wardrobe, "skin", skin);
								else setTexture(wardrobe, "skin", null);
							}
							if (!wardrobe.localCape) {
								if (cape != null) applyRemote(wardrobe, "cape", cape);
								else setTexture(wardrobe, "cape", null);
							}
							if (!wardrobe.localElytra) {
								if (elytra != null) applyRemote(wardrobe, "elytra", elytra);
								else setTexture(wardrobe, "elytra", null);
							}
							wardrobe.remotePet = pet;
							wardrobe.remoteOutfit = outfit;
						});
					} catch (RuntimeException e) {
						System.err.println("[AtemingoLauncher] Kozmetik yanıtı okunamadı: " + e.getMessage());
					}
				})
				.exceptionally(error -> null);
		} catch (IllegalArgumentException e) {
			System.err.println("[AtemingoLauncher] Kozmetik sunucu adresi geçersiz.");
		}
	}

	private static String text(JsonObject json, String key) {
		if (!json.has(key) || json.get(key).isJsonNull()) return null;
		String value = json.get(key).getAsString();
		return value.isEmpty() ? null : value;
	}

	private static void applyRemote(Wardrobe wardrobe, String kind, String base64) {
		byte[] bytes = decode(base64);
		if (bytes == null) return;
		loadTexture(wardrobe, kind, bytes);
	}

	private static byte[] decode(String image) {
		try {
			byte[] bytes = Base64.getDecoder().decode(image);
			return bytes.length <= 512 * 1024 ? bytes : null;
		} catch (IllegalArgumentException e) {
			System.err.println("[AtemingoLauncher] Sunucudan geçersiz görsel verisi alındı.");
			return null;
		}
	}

	private static void loadTexture(Wardrobe wardrobe, String kind, byte[] bytes) {
		if (bytes == null || bytes.length == 0) {
			setTexture(wardrobe, kind, null);
			return;
		}
		try (ByteArrayInputStream input = new ByteArrayInputStream(bytes)) {
			NativeImage image = NativeImage.read(input);
			boolean valid = kind.equals("skin")
				? image.getWidth() == 64 && (image.getHeight() == 64 || image.getHeight() == 32)
				: image.getWidth() == 64 && image.getHeight() == 32;
			if (!valid) {
				image.close();
				System.err.println("[AtemingoLauncher] " + kind + " görselinin boyutu desteklenmiyor.");
				return;
			}
			ResourceLocation id = ResourceLocation.fromNamespaceAndPath("atemingo", kind + "/" + wardrobe.key);
			var textures = Minecraft.getInstance().getTextureManager();
			textures.release(id);
			textures.register(id, new DynamicTexture(() -> "atemingo " + kind, image));
			ClientAsset.Texture asset = new ClientAsset.ResourceTexture(id, id);
			if (kind.equals("skin")) {
				wardrobe.skin = asset;
				if (isLocal(wardrobe.key)) wardrobe.localSkin = true;
			} else if (kind.equals("cape")) {
				wardrobe.cape = asset;
				if (isLocal(wardrobe.key)) wardrobe.localCape = true;
			} else {
				wardrobe.elytra = asset;
				if (isLocal(wardrobe.key)) wardrobe.localElytra = true;
			}
		} catch (IOException | RuntimeException e) {
			System.err.println("[AtemingoLauncher] " + kind + " görseli yüklenemedi: " + e.getMessage());
		}
	}

	private static void setTexture(Wardrobe wardrobe, String kind, ClientAsset.Texture asset) {
		if (kind.equals("skin")) {
			wardrobe.skin = asset;
			wardrobe.localSkin = asset != null && isLocal(wardrobe.key);
		} else if (kind.equals("cape")) {
			wardrobe.cape = asset;
			wardrobe.localCape = asset != null && isLocal(wardrobe.key);
		} else {
			wardrobe.elytra = asset;
			wardrobe.localElytra = asset != null && isLocal(wardrobe.key);
		}
	}

	private static String readServerUrl(Path gameDir) {
		Path config = gameDir.resolve("atemingo-server.txt");
		if (!Files.exists(config)) return "";
		try {
			String value = Files.readString(config).trim();
			if (value.startsWith("http://") || value.startsWith("https://")) {
				return value.replaceAll("/+$", "");
			}
		} catch (IOException e) {
			System.err.println("[AtemingoLauncher] Kozmetik sunucu ayarı okunamadı: " + e.getMessage());
		}
		return "";
	}

	// ── Sunucu verisiyle gelen pet seçimi (launcher gardırobuyla aynı palet) ──
	public static final class Pet {
		public final String id;
		public final String style;
		public final int base;
		public final int alt;
		public final int trim;

		private Pet(String id, String style, int base, int alt, int trim) {
			this.id = id;
			this.style = style;
			this.base = base;
			this.alt = alt;
			this.trim = trim;
		}

		static Pet parse(JsonObject json) {
			if (json == null) return null;
			String id = json.has("id") ? json.get("id").getAsString() : "";
			String style = json.has("style") ? json.get("style").getAsString() : "";
			Matcher matcher = STYLE.matcher(style);
			if (!id.startsWith("pet-") || id.length() > 32 || !matcher.matches()) return null;
			JsonObject pal = json.has("pal") && json.get("pal").isJsonObject() ? json.getAsJsonObject("pal") : null;
			if (pal == null) return null;
			return new Pet(id, style, color(pal, "base"), color(pal, "alt"), color(pal, "trim"));
		}

		private static int color(JsonObject pal, String key) {
			int fallback = key.equals("trim") ? 0xFFFFFFFF : 0xFF9E9E9E;
			if (!pal.has(key) || pal.get(key).isJsonNull()) return fallback;
			String value = pal.get(key).getAsString();
			if (value.length() != 7 || value.charAt(0) != '#') return fallback;
			try {
				return 0xFF000000 | (Integer.parseInt(value.substring(1), 16) & 0xFFFFFF);
			} catch (NumberFormatException e) {
				return fallback;
			}
		}
	}

	// ── 3D kıyafet parçaları (şapka/ayakkabı/çanta) ──
	public static final class Outfit {
		public final Piece hat;
		public final Piece shoe;
		public final Piece bag;

		private Outfit(Piece hat, Piece shoe, Piece bag) {
			this.hat = hat;
			this.shoe = shoe;
			this.bag = bag;
		}

		static Outfit parse(JsonObject json) {
			if (json == null) return null;
			Piece hat = piece(json, "hat");
			Piece shoe = piece(json, "shoe");
			Piece bag = piece(json, "bag");
			if (hat == null && shoe == null && bag == null) return null;
			return new Outfit(hat, shoe, bag);
		}

		private static Piece piece(JsonObject json, String slot) {
			if (!json.has(slot) || !json.get(slot).isJsonObject()) return null;
			JsonObject piece = json.getAsJsonObject(slot);
			String id = piece.has("id") ? piece.get("id").getAsString() : "";
			String style = piece.has("style") ? piece.get("style").getAsString() : "";
			if (!id.startsWith(slot + "-") || id.length() > 32 || !STYLE.matcher(style).matches()) return null;
			JsonObject pal = piece.has("pal") && piece.get("pal").isJsonObject() ? piece.getAsJsonObject("pal") : null;
			if (pal == null) return null;
			return new Piece(id, style, Pet.color(pal, "base"), Pet.color(pal, "alt"), Pet.color(pal, "trim"));
		}
	}

	public static final class Piece {
		public final String id;
		public final String style;
		public final int base;
		public final int alt;
		public final int trim;

		private Piece(String id, String style, int base, int alt, int trim) {
			this.id = id;
			this.style = style;
			this.base = base;
			this.alt = alt;
			this.trim = trim;
		}
	}

	private static final class Wardrobe {
		private final String key;
		private volatile ClientAsset.Texture skin;
		private volatile ClientAsset.Texture cape;
		private volatile ClientAsset.Texture elytra;
		private volatile boolean localSkin;
		private volatile boolean localCape;
		private volatile boolean localElytra;
		private volatile long skinSig = Long.MIN_VALUE;
		private volatile long capeSig = Long.MIN_VALUE;
		private volatile long elytraSig = Long.MIN_VALUE;
		private volatile long petSig = Long.MIN_VALUE;
		private volatile long outfitSig = Long.MIN_VALUE;
		private volatile long lastRemote = 0;
		private volatile Pet pet;
		private volatile Pet remotePet;
		private volatile Outfit outfit;
		private volatile Outfit remoteOutfit;

		private Wardrobe(String key) {
			this.key = key;
		}
	}
}
