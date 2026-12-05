package com.atemingo.brand.client;

import net.fabricmc.loader.api.FabricLoader;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Properties;

public final class AtemingoConfig {
	public static final String[] PROFILES = {"Default", "UHC", "PvP", "Survival"};
	private static final Path DIR = FabricLoader.getInstance().getConfigDir();
	private static final Path ACTIVE_FILE = DIR.resolve("atemingo-brand.active");
	private static String profile = "Default";
	private static boolean showFps = true;
	private static boolean showKeystrokes = true;
	private static boolean showArmor = true;
	private static double keystrokesX = 0.5;
	private static double keystrokesY = 0.98;
	private static double keystrokesScale = 0.7;
	private static double fpsX = 0.98;
	private static double fpsY = 0.0;
	private static double armorX = 0.01;
	private static double armorY = 0.5;
	private static boolean fpsBoost = true;
	private static double fpsEntityDistance = 64.0;
	private static double fpsBlockEntityDistance = 48.0;

	private AtemingoConfig() {
	}

	private static Path fileFor(String name) {
		String slug = slug(name);
		String fileName = "default".equals(slug)
			? "atemingo-brand.properties"
			: "atemingo-brand-" + slug + ".properties";
		return DIR.resolve(fileName);
	}

	private static String slug(String name) {
		StringBuilder builder = new StringBuilder();
		for (char c : name.toLowerCase(Locale.ROOT).toCharArray()) {
			builder.append((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') ? c : '-');
		}
		return builder.toString();
	}

	public static String profile() {
		return profile;
	}

	public static void load() {
		profile = readActiveProfile();
		apply(fileFor(profile));
	}

	private static String readActiveProfile() {
		try {
			if (Files.exists(ACTIVE_FILE)) {
				String name = Files.readString(ACTIVE_FILE).trim();
				for (String candidate : PROFILES) {
					if (candidate.equals(name)) return candidate;
				}
			}
		} catch (IOException e) {
			System.err.println("[AtemingoLauncher] Aktif profil okunamadı: " + e.getMessage());
		}
		return "Default";
	}

	private static void resetDefaults() {
		showFps = true;
		showKeystrokes = true;
		showArmor = true;
		keystrokesX = 0.5;
		keystrokesY = 0.98;
		keystrokesScale = 0.7;
		fpsX = 0.98;
		fpsY = 0.0;
		armorX = 0.01;
		armorY = 0.5;
		fpsBoost = true;
		fpsEntityDistance = 64.0;
		fpsBlockEntityDistance = 48.0;
	}

	private static void apply(Path file) {
		resetDefaults();
		if (!Files.exists(file)) return;
		Properties properties = new Properties();
		try (var reader = Files.newBufferedReader(file)) {
			properties.load(reader);
			showFps = Boolean.parseBoolean(properties.getProperty("showFps", "true"));
			showKeystrokes = Boolean.parseBoolean(properties.getProperty("showKeystrokes", "true"));
			showArmor = Boolean.parseBoolean(properties.getProperty("showArmor", "true"));
			keystrokesX = readPosition(properties, "keystrokesX", 0.5);
			keystrokesY = readPosition(properties, "keystrokesY", 0.98);
			keystrokesScale = readScale(properties.getProperty("keystrokesScale", "0.7"));
			fpsX = readPosition(properties, "fpsX", 0.98);
			fpsY = readPosition(properties, "fpsY", 0.0);
			armorX = readPosition(properties, "armorX", 0.01);
			armorY = readPosition(properties, "armorY", 0.5);
			fpsBoost = Boolean.parseBoolean(properties.getProperty("fpsBoost", "true"));
			fpsEntityDistance = readDistance(properties.getProperty("fpsEntityDistance", "64"), 64.0, 16.0, 256.0);
			fpsBlockEntityDistance = readDistance(properties.getProperty("fpsBlockEntityDistance", "48"), 48.0, 8.0, 256.0);
		} catch (IOException e) {
			System.err.println("[AtemingoLauncher] HUD ayarları okunamadı: " + e.getMessage());
		}
	}

	public static void switchProfile(String name) {
		if (name.equals(profile)) return;
		save();
		profile = name;
		apply(fileFor(name));
		save();
	}

	private static double readPosition(Properties properties, String key, double fallback) {
		try {
			return clamp(Double.parseDouble(properties.getProperty(key, Double.toString(fallback))));
		} catch (NumberFormatException e) {
			System.err.println("[AtemingoLauncher] HUD konumu geçersiz (" + key + "); varsayılan kullanılacak.");
			return fallback;
		}
	}

	private static double clamp(double value) {
		if (!Double.isFinite(value)) return 0.0;
		return Math.max(0.0, Math.min(1.0, value));
	}

	private static double readScale(String value) {
		try {
			return clampScale(Double.parseDouble(value));
		} catch (NumberFormatException e) {
			System.err.println("[AtemingoLauncher] Tuş göstergesi boyutu geçersiz; varsayılan kullanılacak.");
			return 0.7;
		}
	}

	private static double clampScale(double scale) {
		if (!Double.isFinite(scale)) return 0.7;
		return Math.max(0.4, Math.min(1.5, scale));
	}

	private static double readDistance(String value, double fallback, double min, double max) {
		try {
			double parsed = Double.parseDouble(value);
			return Math.max(min, Math.min(max, parsed));
		} catch (NumberFormatException e) {
			System.err.println("[AtemingoLauncher] Görüş mesafesi geçersiz; varsayılan kullanılacak.");
			return fallback;
		}
	}

	public static boolean fpsBoost() {
		return fpsBoost;
	}

	public static double fpsEntityDistance() {
		return fpsEntityDistance;
	}

	public static double fpsBlockEntityDistance() {
		return fpsBlockEntityDistance;
	}

	public static void toggleFpsBoost() {
		fpsBoost = !fpsBoost;
		save();
	}

	public static boolean showFps() {
		return showFps;
	}

	public static boolean showKeystrokes() {
		return showKeystrokes;
	}

	public static boolean showArmor() {
		return showArmor;
	}

	public static double keystrokesScale() {
		return keystrokesScale;
	}

	public static void changeKeystrokesScale(double amount) {
		keystrokesScale = clampScale(keystrokesScale + amount);
		save();
	}

	public static int keystrokesX(int screenWidth, int widgetWidth) {
		return (int) Math.round(clamp(keystrokesX) * Math.max(0, screenWidth - widgetWidth));
	}

	public static int keystrokesY(int screenHeight, int widgetHeight) {
		return (int) Math.round(clamp(keystrokesY) * Math.max(0, screenHeight - widgetHeight));
	}

	public static int fpsX(int screenWidth, int textWidth) {
		return (int) Math.round(clamp(fpsX) * Math.max(0, screenWidth - textWidth));
	}

	public static int fpsY(int screenHeight, int textHeight) {
		return (int) Math.round(clamp(fpsY) * Math.max(0, screenHeight - textHeight));
	}

	public static int armorX(int screenWidth, int widgetWidth) {
		return (int) Math.round(clamp(armorX) * Math.max(0, screenWidth - widgetWidth));
	}

	public static int armorY(int screenHeight, int widgetHeight) {
		return (int) Math.round(clamp(armorY) * Math.max(0, screenHeight - widgetHeight));
	}

	public static void setKeystrokesPosition(int x, int y, int screenWidth, int screenHeight, int widgetWidth, int widgetHeight) {
		keystrokesX = normalize(x, screenWidth - widgetWidth);
		keystrokesY = normalize(y, screenHeight - widgetHeight);
	}

	public static void setFpsPosition(int x, int y, int screenWidth, int screenHeight, int textWidth, int textHeight) {
		fpsX = normalize(x, screenWidth - textWidth);
		fpsY = normalize(y, screenHeight - textHeight);
	}

	public static void setArmorPosition(int x, int y, int screenWidth, int screenHeight, int widgetWidth, int widgetHeight) {
		armorX = normalize(x, screenWidth - widgetWidth);
		armorY = normalize(y, screenHeight - widgetHeight);
	}

	private static double normalize(int position, int availableSpace) {
		if (availableSpace <= 0) return 0.0;
		return clamp((double) position / availableSpace);
	}

	public static void toggleFps() {
		showFps = !showFps;
		save();
	}

	public static void toggleKeystrokes() {
		showKeystrokes = !showKeystrokes;
		save();
	}

	public static void toggleArmor() {
		showArmor = !showArmor;
		save();
	}

	public static void save() {
		Properties properties = new Properties();
		properties.setProperty("showFps", Boolean.toString(showFps));
		properties.setProperty("showKeystrokes", Boolean.toString(showKeystrokes));
		properties.setProperty("showArmor", Boolean.toString(showArmor));
		properties.setProperty("keystrokesX", Double.toString(keystrokesX));
		properties.setProperty("keystrokesY", Double.toString(keystrokesY));
		properties.setProperty("keystrokesScale", Double.toString(keystrokesScale));
		properties.setProperty("fpsX", Double.toString(fpsX));
		properties.setProperty("fpsY", Double.toString(fpsY));
		properties.setProperty("armorX", Double.toString(armorX));
		properties.setProperty("armorY", Double.toString(armorY));
		properties.setProperty("fpsBoost", Boolean.toString(fpsBoost));
		properties.setProperty("fpsEntityDistance", Double.toString(fpsEntityDistance));
		properties.setProperty("fpsBlockEntityDistance", Double.toString(fpsBlockEntityDistance));
		try {
			Files.createDirectories(DIR);
			try (var writer = Files.newBufferedWriter(fileFor(profile))) {
				properties.store(writer, "AtemingoLauncher HUD settings");
			}
			Files.writeString(ACTIVE_FILE, profile);
		} catch (IOException e) {
			System.err.println("[AtemingoLauncher] HUD ayarları kaydedilemedi: " + e.getMessage());
		}
	}

	public static void resetHudLayout() {
		keystrokesX = 0.5;
		keystrokesY = 0.98;
		keystrokesScale = 0.7;
		fpsX = 0.98;
		fpsY = 0.0;
		armorX = 0.01;
		armorY = 0.5;
		save();
	}

	public static void resetProfile() {
		resetDefaults();
		save();
	}
}
