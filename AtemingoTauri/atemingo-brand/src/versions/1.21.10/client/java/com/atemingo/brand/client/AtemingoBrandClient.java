package com.atemingo.brand.client;

import com.atemingo.brand.client.cosmetic.AccessoryLayer;
import com.atemingo.brand.client.cosmetic.CapeLayer;
import com.atemingo.brand.client.cosmetic.PetRenderer;
import com.atemingo.brand.client.cosmetic.WingLayer;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.rendering.v1.LivingEntityFeatureRendererRegistrationCallback;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.world.WorldRenderEvents;
import net.fabricmc.fabric.api.client.screen.v1.ScreenEvents;
import net.fabricmc.fabric.api.client.screen.v1.Screens;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.player.AvatarRenderer;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public final class AtemingoBrandClient implements ClientModInitializer {
	@Override
	public void onInitializeClient() {
		AtemingoConfig.load();
		LivingEntityFeatureRendererRegistrationCallback.EVENT.register((entityType, renderer, helper, context) -> {
			if (entityType == EntityType.PLAYER && renderer instanceof AvatarRenderer<?>) {
				@SuppressWarnings("unchecked")
				RenderLayerParent<AvatarRenderState, PlayerModel> parent =
					(RenderLayerParent<AvatarRenderState, PlayerModel>) renderer;
				helper.register(new AccessoryLayer(parent));
				helper.register(new CapeLayer(parent));
				helper.register(new WingLayer(parent));
			}
		});
		ClientTickEvents.END_CLIENT_TICK.register(PetRenderer::tick);
		WorldRenderEvents.AFTER_ENTITIES.register(PetRenderer::render);
		HudElementRegistry.addLast(
			ResourceLocation.fromNamespaceAndPath("atemingo", "hud"),
			(graphics, tickCounter) -> {
				CosmeticClient.tick();
				Minecraft client = Minecraft.getInstance();
				// HUD (FPS/Keystrokes/Armor) ESC menü ile birlikte kaldırıldı.
				if (client.player != null && client.level != null && !client.options.hideGui) {
					renderChatToasts(graphics, client,
						client.getWindow().getGuiScaledWidth(),
						client.getWindow().getGuiScaledHeight());
				}
			}
		);
	}

	private static void renderHud(Minecraft client, GuiGraphics graphics) {
		if (client.player == null || client.level == null || client.options.hideGui) return;
		int screenWidth = client.getWindow().getGuiScaledWidth();
		int screenHeight = client.getWindow().getGuiScaledHeight();
		if (AtemingoConfig.showFps()) {
			String fps = client.getFps() + " FPS";
			int textWidth = client.font.width(fps);
			int textHeight = client.font.lineHeight;
			graphics.drawString(client.font, fps,
				AtemingoConfig.fpsX(screenWidth, textWidth),
				AtemingoConfig.fpsY(screenHeight, textHeight), 0xFFFFFFFF, true);
		}
		if (AtemingoConfig.showKeystrokes()) {
			int keysWidth = keystrokesWidth();
			int keysHeight = keystrokesHeight();
			renderKeystrokes(graphics, client,
				AtemingoConfig.keystrokesX(screenWidth, keysWidth),
				AtemingoConfig.keystrokesY(screenHeight, keysHeight),
				true);
		}
		if (AtemingoConfig.showArmor()) {
			renderArmor(graphics, client,
				AtemingoConfig.armorX(screenWidth, armorWidth()),
				AtemingoConfig.armorY(screenHeight, armorHeight()),
				false);
		}
	}

	private static final int KEYS_WIDTH = 162;
	private static final int KEYS_HEIGHT = 194;

	// Arkadaş mesajları: launcher chat-toast.json'a yazar, HUD sağ altta çizer.
	private static final long TOAST_LIFETIME = 6500L;
	private static final long TOAST_CHECK = 500L;

	// Toast süresi sunucunun "at" damgasıyla değil, dosyada ilk görüldüğü anla
	// ölçülür; bilgisayarın saati sunucudan kaysa da bildirim görünür.
	private record ChatToast(String id, String from, String text, long shownAt) {}

	private static final Set<String> seenToasts = new HashSet<>();
	private static List<ChatToast> chatToasts = List.of();
	private static long chatToastSig = Long.MIN_VALUE;
	private static long chatToastCheck = 0L;

	private static void refreshChatToasts() {
		long now = System.currentTimeMillis();
		List<ChatToast> alive = new ArrayList<>();
		for (ChatToast toast : chatToasts) {
			if (now - toast.shownAt() <= TOAST_LIFETIME) alive.add(toast);
		}
		Path dir = CosmeticClient.dataDirectory();
		if (dir == null) {
			chatToasts = List.of();
			return;
		}
		Path file = dir.resolve("chat-toast.json");
		try {
			if (!Files.exists(file)) {
				chatToasts = List.of();
				chatToastSig = Long.MIN_VALUE;
				return;
			}
			long signature = Files.getLastModifiedTime(file).toMillis() * 31 + Files.size(file);
			if (signature != chatToastSig) {
				chatToastSig = signature;
				JsonElement parsed = JsonParser.parseString(Files.readString(file));
				if (parsed.isJsonArray()) {
					for (JsonElement element : parsed.getAsJsonArray()) {
						if (!element.isJsonObject()) continue;
						JsonObject toast = element.getAsJsonObject();
						String from = toastText(toast, "from");
						String text = toastText(toast, "text");
						if (text.isEmpty()) continue;
						String id = toastText(toast, "id");
						String key = id.isEmpty() ? from + "|" + text : id;
						if (!seenToasts.add(key)) continue;
						alive.add(new ChatToast(key, from, text, now));
					}
				}
			}
			chatToasts = alive;
			if (seenToasts.size() > 500 && alive.isEmpty()) seenToasts.clear();
		} catch (IOException | RuntimeException e) {
			chatToasts = List.of();
		}
	}

	private static String toastText(JsonObject toast, String key) {
		if (!toast.has(key) || toast.get(key).isJsonNull()) return "";
		String value = toast.get(key).getAsString();
		return value.length() > 180 ? value.substring(0, 180) : value;
	}

	private static void renderChatToasts(GuiGraphics graphics, Minecraft client, int screenWidth, int screenHeight) {
		long now = System.currentTimeMillis();
		if (now - chatToastCheck > TOAST_CHECK) {
			chatToastCheck = now;
			refreshChatToasts();
		}
		if (chatToasts.isEmpty()) return;
		int width = Math.max(150, Math.min(228, screenWidth / 3));
		int index = 0;
		for (int i = chatToasts.size() - 1; i >= 0 && index < 3; i--) {
			ChatToast toast = chatToasts.get(i);
			long age = now - toast.shownAt();
			if (age < 0L || age > TOAST_LIFETIME) continue;
			String from = toast.from();
			String message = toast.text();
			if (message.isEmpty()) continue;
			int alpha = age < 200L
				? (int) (255L * age / 200L)
				: age > TOAST_LIFETIME - 600L ? (int) (255L * (TOAST_LIFETIME - age) / 600L) : 255;
			alpha = Math.max(0, Math.min(255, alpha));
			if (alpha < 6) continue;
			int x = screenWidth - width - 10;
			int y = screenHeight - 40 - index * 44;
			fillRounded(graphics, x, y, width, 36, 6, (alpha << 24) | 0x4AA8FF);
			fillRounded(graphics, x + 1, y + 1, width - 2, 34, 5, (Math.min(alpha, 235) << 24) | 0x0B0F18);
			graphics.fill(x + 6, y + 8, x + 8, y + 28, (alpha << 24) | 0x6BF0A0);
			graphics.drawString(client.font,
				client.font.plainSubstrByWidth(from.isEmpty() ? "Arkadas" : from, width - 26),
				x + 12, y + 6, (alpha << 24) | 0x8FE9C0, true);
			graphics.drawString(client.font,
				client.font.plainSubstrByWidth(message, width - 26),
				x + 12, y + 19, (alpha << 24) | 0xF2F6FF, true);
			index++;
		}
	}

	public static int keystrokesWidth() {
		return scaled(KEYS_WIDTH);
	}

	public static int keystrokesHeight() {
		return scaled(KEYS_HEIGHT);
	}

	public static void renderKeystrokes(GuiGraphics graphics, Minecraft client, int x, int y, boolean useInput) {
		drawKey(graphics, client, "W", x + scaled(56), y, scaled(50), scaled(48), useInput && client.options.keyUp.isDown());
		drawKey(graphics, client, "A", x, y + scaled(54), scaled(50), scaled(48), useInput && client.options.keyLeft.isDown());
		drawKey(graphics, client, "S", x + scaled(56), y + scaled(54), scaled(50), scaled(48), useInput && client.options.keyDown.isDown());
		drawKey(graphics, client, "D", x + scaled(112), y + scaled(54), scaled(50), scaled(48), useInput && client.options.keyRight.isDown());
		drawKey(graphics, client, "---", x, y + scaled(108), keystrokesWidth(), scaled(32), useInput && client.options.keyJump.isDown());
		drawKey(graphics, client, "LMB", x, y + scaled(146), scaled(78), scaled(48), useInput && client.mouseHandler.isLeftPressed());
		drawKey(graphics, client, "RMB", x + scaled(84), y + scaled(146), scaled(78), scaled(48), useInput && client.mouseHandler.isRightPressed());
	}

	private static int scaled(int value) {
		return Math.max(1, (int) Math.round(value * AtemingoConfig.keystrokesScale()));
	}

	private static final EquipmentSlot[] ARMOR_SLOTS = {
		EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET
	};
	private static final int ARMOR_ROW_HEIGHT = 18;
	private static final int ARMOR_TEXT_COLUMN = 28;
	private static final ItemStack[] SAMPLE_ARMOR = {
		sampleArmor(new ItemStack(Items.NETHERITE_HELMET), 107),
		sampleArmor(new ItemStack(Items.NETHERITE_CHESTPLATE), 0),
		sampleArmor(new ItemStack(Items.NETHERITE_LEGGINGS), 155),
		sampleArmor(new ItemStack(Items.NETHERITE_BOOTS), 0)
	};

	public static int armorWidth() {
		return ARMOR_TEXT_COLUMN + 18;
	}

	public static int armorHeight() {
		return ARMOR_SLOTS.length * ARMOR_ROW_HEIGHT - 2;
	}

	public static void renderArmor(GuiGraphics graphics, Minecraft client, int x, int y, boolean sample) {
		int rowY = y;
		for (int i = 0; i < ARMOR_SLOTS.length; i++) {
			ItemStack stack = sample
				? SAMPLE_ARMOR[i]
				: (client.player == null ? ItemStack.EMPTY : client.player.getItemBySlot(ARMOR_SLOTS[i]));
			if (stack.isEmpty()) continue;
			graphics.renderItem(stack, x + ARMOR_TEXT_COLUMN, rowY);
			if (stack.isDamageableItem()) {
				int remaining = stack.getMaxDamage() - stack.getDamageValue();
				String text = Integer.toString(remaining);
				int textColor = durabilityColor(remaining, stack.getMaxDamage());
				graphics.drawString(client.font, text,
					x + ARMOR_TEXT_COLUMN - 2 - client.font.width(text),
					rowY + 4, textColor, true);
			}
			rowY += ARMOR_ROW_HEIGHT;
		}
	}

	private static ItemStack sampleArmor(ItemStack stack, int damage) {
		stack.setDamageValue(damage);
		return stack;
	}

	private static int durabilityColor(int remaining, int max) {
		if (max <= 0) return 0xFFFFFFFF;
		double ratio = (double) remaining / max;
		if (ratio > 0.95) return 0xFF6BF0A0;
		if (ratio > 0.6) return 0xFFF2E96B;
		if (ratio > 0.3) return 0xFFFFA94D;
		return 0xFFFF5C5C;
	}

	public static void renderTitleWash(GuiGraphics graphics, int width, int height) {
		graphics.fill(0, 0, width, height, 0x4208121E);
		graphics.fillGradient(0, 0, width, height / 3, 0x33020408, 0x00000000);
		graphics.fillGradient(0, height / 2, width, height, 0x00000000, 0x99000000);
	}

	public static void renderTitleEmblem(GuiGraphics graphics, Font font, int width, int height, float fade) {
		int alpha = Math.round(255f * Math.max(0f, Math.min(1f, fade)));
		if (alpha <= 0) return;
		int wordColor = (alpha << 24) | 0xFFFFFF;
		int subColor = (alpha << 24) | 0x9C9AB4;

		int cx = width / 2;
		int top = Math.max(10, height / 4 - 26);

		var pose = graphics.pose();
		pose.pushMatrix();
		pose.translate(cx, top);
		pose.scale(3f, 3f);
		drawSpaced(graphics, font, "ATEMINGO", -spacedWidth(font, "ATEMINGO", 1) / 2, 0, wordColor, 1);
		pose.popMatrix();

		drawSpaced(graphics, font, "LAUNCHER", cx - spacedWidth(font, "LAUNCHER", 3) / 2, top + 34, subColor, 3);
	}

	private static int spacedWidth(Font font, String text, int spacing) {
		int width = 0;
		for (int i = 0; i < text.length(); i++) {
			width += font.width(String.valueOf(text.charAt(i)));
		}
		return width + spacing * Math.max(0, text.length() - 1);
	}

	private static void drawSpaced(GuiGraphics graphics, Font font, String text, int x, int y, int color, int spacing) {
		int cursor = x;
		for (int i = 0; i < text.length(); i++) {
			String glyph = String.valueOf(text.charAt(i));
			graphics.drawString(font, glyph, cursor, y, color, true);
			cursor += font.width(glyph) + spacing;
		}
	}

	private static void drawKey(GuiGraphics graphics, Minecraft client, String label,
			int x, int y, int width, int height, boolean pressed) {
		int radius = Math.max(2, Math.min(5, Math.round(5 * (float) AtemingoConfig.keystrokesScale())));
		int background = pressed ? 0xCC39465F : 0xC908090C;
		int border = pressed ? 0xE6FFFFFF : 0x80FFFFFF;
		fillRounded(graphics, x, y, width, height, radius, border);
		fillRounded(graphics, x + 1, y + 1, width - 2, height - 2, Math.max(1, radius - 1), background);
		graphics.drawCenteredString(client.font, label, x + width / 2,
			y + (height - client.font.lineHeight) / 2, 0xFFFFFFFF);
	}

	static void fillRounded(GuiGraphics graphics, int x, int y, int width, int height, int radius, int color) {
		if (width <= 0 || height <= 0) return;
		int r = Math.min(radius, Math.min(width / 2, height / 2));
		graphics.fill(x + r, y, x + width - r, y + height, color);
		graphics.fill(x, y + r, x + width, y + height - r, color);
		for (int offset = 0; offset < r; offset++) {
			int distanceFromCenter = r - offset;
			int inset = (int) Math.ceil(r - Math.sqrt(r * r - distanceFromCenter * distanceFromCenter));
			graphics.fill(x + inset, y + offset, x + width - inset, y + offset + 1, color);
			graphics.fill(x + inset, y + height - offset - 1, x + width - inset, y + height - offset, color);
		}
	}
}
