package com.atemingo.brand.client;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.CharacterEvent;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import org.lwjgl.glfw.GLFW;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.BooleanSupplier;

public final class AtemingoMenuScreen extends Screen {
	private static final int HEADER_H = 38;
	private static final int SIDEBAR_W = 156;
	private static final int SIDEBAR_GAP = 14;
	private static final int PAD = 12;
	private static final int CARD_H = 92;
	private static final int CARD_GAP = 10;
	private static final int CHIP_H = 22;

	private static final int BACKDROP = 0xFF06050C;
	private static final int HEADER_BG = 0xFF0A0913;
	private static final int HAIRLINE = 0xFF1B1729;
	private static final int SURFACE = 0xFF100E1A;
	private static final int SURFACE_HOVER = 0xFF171327;
	private static final int BORDER = 0xFF221D33;
	private static final int BORDER_HOVER = 0xFF3B3160;
	private static final int ACCENT = 0xFF7C6BFF;
	private static final int ACCENT_SOFT = 0xFFB7A9FF;
	private static final int ACCENT_DEEP = 0xFF2A2350;
	private static final int ACCENT_DEEP_HOVER = 0xFF3A3068;
	private static final int TEXT = 0xFFFFFFFF;
	private static final int TEXT_DIM = 0xFFA5A1BD;
	private static final int TEXT_FAINT = 0xFF6B6880;
	private static final int ON_TRACK = 0xFF3FA86B;
	private static final int ON_TRACK_HOVER = 0xFF4CC07D;
	private static final int TRACK_OFF = 0xFF2A2538;
	private static final int TRACK_OFF_HOVER = 0xFF3A3450;
	private static final int ON_TEXT = 0xFF7ADBA6;
	private static final int DANGER = 0xFFFF8FA3;
	private static final int DANGER_BG = 0xFF33161F;
	private static final int DANGER_BG_HOVER = 0xFF4A1F2B;

	private static final ResourceLocation LOGO = ResourceLocation.fromNamespaceAndPath("atemingo", "textures/gui/title/logo.png");
	private static final int LOGO_TEX = 512;
	private static final int LOGO_U = 104;
	private static final int LOGO_V = 120;
	private static final int LOGO_SRC = 304;
	private static final int LOGO_SIZE = 24;

	private static final String[] CATEGORIES = {"TÜMÜ", "HUD", "KONUM", "YENİ"};
	private static final String PLACEHOLDER = "Ara...";

	private final Screen parent;
	private Tab tab = Tab.MODS;
	private String category = "TÜMÜ";
	private String search = "";
	private boolean searchFocused;
	private double scroll;

	public AtemingoMenuScreen(Screen parent) {
		super(Component.literal("AtemingoLauncher"));
		this.parent = parent;
	}

	private enum Tab { MODS, SETTINGS }

	private enum Icon { BARS, GRID, SHIELD, MOVE }

	private record Card(String name, String detail, Set<String> tags, Icon icon, BooleanSupplier enabled,
			Runnable primary, String actionLabel) {
		boolean isAction() {
			return enabled == null;
		}

		boolean isOn() {
			return enabled != null && enabled.getAsBoolean();
		}
	}

	private record Rect(int x, int y, int w, int h) {
		boolean contains(double mouseX, double mouseY) {
			return mouseX >= x && mouseX < x + w && mouseY >= y && mouseY < y + h;
		}
	}

	@Override
	protected void init() {
	}

	@Override
	public void render(GuiGraphics graphics, int mouseX, int mouseY, float partialTick) {
		graphics.fill(0, 0, width, height, BACKDROP);
		graphics.fillGradient(0, 0, width, HEADER_H + 200, 0x1A3C2F6E, 0x00000000);
		drawHeader(graphics, mouseX, mouseY);
		if (sidebarVisible()) {
			drawSidebar(graphics, mouseX, mouseY);
		}
		if (tab == Tab.MODS) {
			drawMods(graphics, mouseX, mouseY);
		} else {
			drawSettings(graphics, mouseX, mouseY);
		}
	}

	private void drawHeader(GuiGraphics graphics, int mouseX, int mouseY) {
		graphics.fill(0, 0, width, HEADER_H, HEADER_BG);
		graphics.fill(0, HEADER_H - 1, width, HEADER_H, HAIRLINE);

		graphics.blit(RenderPipelines.GUI_TEXTURED, LOGO, PAD, (HEADER_H - LOGO_SIZE) / 2,
			LOGO_U, LOGO_V, LOGO_SIZE, LOGO_SIZE, LOGO_SRC, LOGO_SRC, LOGO_TEX, LOGO_TEX, 0xFFFFFFFF);

		int wordX = PAD + LOGO_SIZE + 10;
		graphics.drawString(font, "ATEMINGO", wordX, 9, TEXT, true);
		graphics.drawString(font, "LAUNCHER", wordX, 21, TEXT_FAINT, false);

		for (Tab candidate : Tab.values()) {
			Rect rect = tabRect(candidate);
			boolean active = candidate == tab;
			boolean hover = rect.contains(mouseX, mouseY);
			graphics.drawString(font, tabLabel(candidate), rect.x() + 8, 15,
				active ? TEXT : (hover ? TEXT_DIM : 0xFF827F98), true);
			if (active) {
				graphics.fill(rect.x() + 8, HEADER_H - 2, rect.x() + rect.w() - 8, HEADER_H, ACCENT);
			}
		}

		String version = "v2.0.0";
		graphics.drawString(font, version, closeRect().x() - 12 - font.width(version), 15, TEXT_FAINT, false);

		Rect close = closeRect();
		boolean closeHover = close.contains(mouseX, mouseY);
		if (closeHover) {
			AtemingoBrandClient.fillRounded(graphics, close.x(), close.y(), close.w(), close.h(), 4, 0xFF33161F);
		}
		graphics.drawCenteredString(font, "X", close.x() + close.w() / 2, close.y() + (close.h() - 8) / 2,
			closeHover ? DANGER : TEXT_FAINT);
	}

	private void drawSidebar(GuiGraphics graphics, int mouseX, int mouseY) {
		int x = PAD;
		int y = HEADER_H + PAD;
		int h = sidebarH();
		AtemingoBrandClient.fillRounded(graphics, x, y, SIDEBAR_W, h, 5, BORDER);
		AtemingoBrandClient.fillRounded(graphics, x + 1, y + 1, SIDEBAR_W - 2, h - 2, 4, SURFACE);
		graphics.drawString(font, "PROFİLLER", x + 14, y + 12, TEXT_FAINT, false);

		for (int i = 0; i < AtemingoConfig.PROFILES.length; i++) {
			String name = AtemingoConfig.PROFILES[i];
			Rect row = profileRect(i);
			boolean active = name.equals(AtemingoConfig.profile());
			boolean hover = row.contains(mouseX, mouseY);
			if (active) {
				AtemingoBrandClient.fillRounded(graphics, row.x(), row.y(), row.w(), row.h(), 4, 0xFF1B1636);
				graphics.fill(row.x(), row.y() + 5, row.x() + 2, row.y() + row.h() - 5, ACCENT);
			} else if (hover) {
				AtemingoBrandClient.fillRounded(graphics, row.x(), row.y(), row.w(), row.h(), 4, 0xFF171325);
			}
			int avatarX = row.x() + 10;
			int avatarY = row.y() + 5;
			AtemingoBrandClient.fillRounded(graphics, avatarX, avatarY, 14, 14, 7,
				active ? ACCENT_DEEP : 0xFF1D1930);
			graphics.drawCenteredString(font, name.substring(0, 1).toUpperCase(Locale.ROOT),
				avatarX + 7, avatarY + 3, active ? ACCENT_SOFT : TEXT_DIM);
			graphics.drawString(font, name, avatarX + 22, row.y() + 8, active ? TEXT : TEXT_DIM, true);
		}

		int footerY = y + h - 26;
		graphics.fill(x + 12, footerY, x + SIDEBAR_W - 12, footerY + 1, HAIRLINE);
		graphics.drawString(font, "AtemingoLauncher", x + 14, footerY + 8, TEXT_FAINT, false);
	}

	private void drawMods(GuiGraphics graphics, int mouseX, int mouseY) {
		drawToolbar(graphics, mouseX, mouseY);

		List<Card> cards = visibleCards();
		int cols = columns();
		int cardW = cardWidth(cols);
		int rows = (cards.size() + cols - 1) / cols;
		int contentH = rows * CARD_H + Math.max(0, rows - 1) * CARD_GAP;
		int viewH = gridBottom() - gridTop();
		double maxScroll = Math.max(0, contentH - viewH);
		scroll = Math.max(0, Math.min(maxScroll, scroll));

		if (cards.isEmpty()) {
			graphics.drawCenteredString(font, "Sonuç bulunamadı",
				contentX() + contentW() / 2, gridTop() + 32, TEXT_DIM);
			graphics.drawCenteredString(font, "Aramayı temizleyip tekrar dene",
				contentX() + contentW() / 2, gridTop() + 46, TEXT_FAINT);
			return;
		}
		if (viewH <= 0) return;

		graphics.enableScissor(contentX(), gridTop(), contentX() + contentW(), gridBottom());
		for (int i = 0; i < cards.size(); i++) {
			int x = contentX() + (i % cols) * (cardW + CARD_GAP);
			int y = gridTop() + (i / cols) * (CARD_H + CARD_GAP) - (int) scroll;
			if (y + CARD_H <= gridTop() || y >= gridBottom()) continue;
			drawCard(graphics, cards.get(i), x, y, cardW, mouseX, mouseY);
		}
		graphics.disableScissor();
	}

	private void drawToolbar(GuiGraphics graphics, int mouseX, int mouseY) {
		int chipX = contentX();
		for (String label : CATEGORIES) {
			int w = font.width(label) + 24;
			if (chipX + w > searchRect().x() - 10) break;
			Rect chip = new Rect(chipX, toolbarY(), w, CHIP_H);
			boolean active = label.equals(category);
			boolean hover = chip.contains(mouseX, mouseY);
			AtemingoBrandClient.fillRounded(graphics, chip.x(), chip.y(), chip.w(), chip.h(), 4,
				active ? 0xFF4B3F9E : (hover ? BORDER_HOVER : BORDER));
			AtemingoBrandClient.fillRounded(graphics, chip.x() + 1, chip.y() + 1, chip.w() - 2, chip.h() - 2, 3,
				active ? 0xFF241E44 : (hover ? 0xFF171325 : 0xFF100E1A));
			graphics.drawCenteredString(font, label, chip.x() + chip.w() / 2, chip.y() + 7,
				active ? TEXT : TEXT_DIM);
			chipX += w + 8;
		}

		Rect box = searchRect();
		boolean focused = searchFocused;
		AtemingoBrandClient.fillRounded(graphics, box.x(), box.y(), box.w(), box.h(), 4,
			focused ? ACCENT : BORDER);
		AtemingoBrandClient.fillRounded(graphics, box.x() + 1, box.y() + 1, box.w() - 2, box.h() - 2, 3, SURFACE);
		boolean empty = search.isEmpty();
		String shown = empty && !focused ? PLACEHOLDER : search;
		graphics.drawString(font, shown, box.x() + 9, box.y() + 7, empty ? TEXT_FAINT : TEXT, false);
		if (focused && (System.currentTimeMillis() / 500) % 2 == 0) {
			int cursorX = box.x() + 9 + font.width(search);
			graphics.fill(cursorX, box.y() + 6, cursorX + 1, box.y() + 16, ACCENT_SOFT);
		}
	}

	private void drawCard(GuiGraphics graphics, Card card, int x, int y, int w, int mouseX, int mouseY) {
		Rect area = new Rect(x, y, w, CARD_H);
		boolean hover = area.contains(mouseX, mouseY);
		boolean on = card.isOn();

		AtemingoBrandClient.fillRounded(graphics, x, y, w, CARD_H, 5, hover ? BORDER_HOVER : BORDER);
		AtemingoBrandClient.fillRounded(graphics, x + 1, y + 1, w - 2, CARD_H - 2, 4,
			hover ? SURFACE_HOVER : SURFACE);

		int tile = 32;
		int tileX = x + 12;
		int tileY = y + 13;
		int tileBg = hover ? 0xFF241E44 : 0xFF191527;
		AtemingoBrandClient.fillRounded(graphics, tileX, tileY, tile, tile, 5, tileBg);
		drawIcon(graphics, card.icon(), tileX + tile / 2, tileY + tile / 2,
			on || card.isAction() ? ACCENT_SOFT : 0xFFCFC9E8, tileBg);

		int textX = tileX + tile + 12;
		graphics.drawString(font, card.name(), textX, y + 16, TEXT, true);
		if (card.tags().contains("YENİ")) {
			int badgeX = textX + font.width(card.name()) + 7;
			AtemingoBrandClient.fillRounded(graphics, badgeX, y + 14, 28, 11, 3, ACCENT_DEEP);
			graphics.drawString(font, "YENİ", badgeX + 4, y + 16, ACCENT_SOFT, false);
		}
		int detailW = x + w - 14 - textX;
		graphics.drawString(font, font.plainSubstrByWidth(card.detail(), detailW), textX, y + 30, TEXT_FAINT, false);

		graphics.fill(x + 12, y + 55, x + w - 12, y + 56, 0xFF1C1829);

		if (card.isAction()) {
			graphics.drawString(font, "Sürükle bırak", x + 12, y + 67, TEXT_FAINT, false);
			drawFlatButton(graphics, new Rect(x + w - 12 - 66, y + 62, 66, 20), "Düzenle",
				mouseX, mouseY, ACCENT_DEEP, ACCENT_DEEP_HOVER, TEXT);
		} else {
			graphics.drawString(font, on ? "Açık" : "Kapalı", x + 12, y + 67,
				on ? ON_TEXT : TEXT_FAINT, false);
			drawSwitch(graphics, x + w - 12 - 32, y + 62, on, hover);
		}
	}

	private void drawSwitch(GuiGraphics graphics, int x, int y, boolean on, boolean hover) {
		int w = 32;
		int h = 16;
		int track = on ? (hover ? ON_TRACK_HOVER : ON_TRACK) : (hover ? TRACK_OFF_HOVER : TRACK_OFF);
		AtemingoBrandClient.fillRounded(graphics, x, y, w, h, 8, track);
		int knobX = on ? x + w - 2 - 12 : x + 2;
		AtemingoBrandClient.fillRounded(graphics, knobX, y + 2, 12, 12, 6, on ? TEXT : 0xFFB0ACC6);
	}

	private void drawSettings(GuiGraphics graphics, int mouseX, int mouseY) {
		int x = settingsX();
		int y = settingsY();
		int w = settingsW();
		int h = settingsH();

		AtemingoBrandClient.fillRounded(graphics, x, y, w, h, 5, BORDER);
		AtemingoBrandClient.fillRounded(graphics, x + 1, y + 1, w - 2, h - 2, 4, 0xFF0D0B16);

		graphics.drawString(font, "Profil · " + AtemingoConfig.profile(), x + 18, y + 14, TEXT_FAINT, false);

		sectionLabel(graphics, "GÖRÜNÜM", x + 18, y + 32);
		graphics.fill(x + 18, y + 47, x + w - 18, y + 48, HAIRLINE);

		int row0 = settingsRowTop(0);
		graphics.drawString(font, "Tuş göstergesi boyutu", x + 18, row0 + 11, TEXT_DIM, false);
		drawStepper(graphics, mouseX, mouseY);

		sectionLabel(graphics, "YERLEŞİM", x + 18, y + 80);
		graphics.fill(x + 18, y + 95, x + w - 18, y + 96, HAIRLINE);

		int row1 = settingsRowTop(1);
		graphics.drawString(font, "HUD konumları", x + 18, row1 + 10, TEXT, true);
		graphics.drawString(font, "Öğeleri fareyle taşıyarak yerleştir", x + 18, row1 + 24, TEXT_FAINT, false);
		drawFlatButton(graphics, editLayoutRect(), "Düzenle", mouseX, mouseY, ACCENT_DEEP, ACCENT_DEEP_HOVER, TEXT);

		int row2 = settingsRowTop(2);
		graphics.drawString(font, "Konumları sıfırla", x + 18, row2 + 13, TEXT_DIM, false);
		drawFlatButton(graphics, resetLayoutRect(), "Sıfırla", mouseX, mouseY, 0xFF1B1728, 0xFF262035, TEXT);

		sectionLabel(graphics, "PROFİL", x + 18, y + 184);
		graphics.fill(x + 18, y + 199, x + w - 18, y + 200, HAIRLINE);

		int row3 = settingsRowTop(3);
		graphics.drawString(font, "Profili sıfırla", x + 18, row3 + 10, TEXT, true);
		graphics.drawString(font, "Bu profildeki tüm HUD ayarları geri alınır", x + 18, row3 + 24, TEXT_FAINT, false);
		drawFlatButton(graphics, resetProfileRect(), "Sıfırla", mouseX, mouseY, DANGER_BG, DANGER_BG_HOVER, DANGER);

		graphics.drawString(font, "Değişiklikler otomatik kaydedilir", x + 18, y + h - 20, TEXT_FAINT, false);
	}

	private void sectionLabel(GuiGraphics graphics, String label, int x, int y) {
		graphics.drawString(font, label, x, y, TEXT_FAINT, false);
	}

	private void drawStepper(GuiGraphics graphics, int mouseX, int mouseY) {
		Rect box = stepperRect();
		AtemingoBrandClient.fillRounded(graphics, box.x(), box.y(), box.w(), box.h(), 4, BORDER);
		AtemingoBrandClient.fillRounded(graphics, box.x() + 1, box.y() + 1, box.w() - 2, box.h() - 2, 3, 0xFF14111F);

		Rect minus = minusRect();
		Rect plus = plusRect();
		if (minus.contains(mouseX, mouseY)) {
			AtemingoBrandClient.fillRounded(graphics, minus.x() + 1, minus.y() + 1, minus.w() - 2, minus.h() - 2, 3, 0xFF221C38);
		}
		if (plus.contains(mouseX, mouseY)) {
			AtemingoBrandClient.fillRounded(graphics, plus.x(), plus.y() + 1, plus.w() - 1, plus.h() - 2, 3, 0xFF221C38);
		}
		graphics.drawCenteredString(font, "−", minus.x() + minus.w() / 2, minus.y() + 7, TEXT_DIM);
		graphics.drawCenteredString(font, "+", plus.x() + plus.w() / 2, plus.y() + 7, TEXT_DIM);

		String value = Math.round(AtemingoConfig.keystrokesScale() * 100) + "%";
		graphics.drawCenteredString(font, value, (minus.x() + minus.w() + plus.x()) / 2, box.y() + 7, TEXT);
	}

	private void drawFlatButton(GuiGraphics graphics, Rect rect, String label,
			int mouseX, int mouseY, int base, int hover, int color) {
		int bg = rect.contains(mouseX, mouseY) ? hover : base;
		AtemingoBrandClient.fillRounded(graphics, rect.x(), rect.y(), rect.w(), rect.h(), 4, bg);
		graphics.drawCenteredString(font, label, rect.x() + rect.w() / 2,
			rect.y() + (rect.h() - 8) / 2, color);
	}

	private void drawIcon(GuiGraphics graphics, Icon icon, int cx, int cy, int color, int bg) {
		switch (icon) {
			case BARS -> {
				graphics.fill(cx - 9, cy + 2, cx - 5, cy + 9, color);
				graphics.fill(cx - 2, cy - 2, cx + 2, cy + 9, color);
				graphics.fill(cx + 5, cy - 6, cx + 9, cy + 9, color);
			}
			case GRID -> {
				for (int row = 0; row < 2; row++) {
					for (int col = 0; col < 3; col++) {
						int keyX = cx - 11 + col * 8;
						int keyY = cy - 5 + row * 7;
						graphics.fill(keyX, keyY, keyX + 6, keyY + 5, color);
					}
				}
			}
			case SHIELD -> {
				AtemingoBrandClient.fillRounded(graphics, cx - 8, cy - 9, 16, 18, 5, color);
				AtemingoBrandClient.fillRounded(graphics, cx - 5, cy - 6, 10, 10, 3, bg);
				graphics.fill(cx - 2, cy + 1, cx + 2, cy + 5, color);
			}
			case MOVE -> {
				graphics.fill(cx - 1, cy - 9, cx + 1, cy + 9, color);
				graphics.fill(cx - 9, cy - 1, cx + 9, cy + 1, color);
			}
		}
	}

	@Override
	public boolean mouseClicked(MouseButtonEvent event, boolean doubleClick) {
		if (event.button() != 0) return super.mouseClicked(event, doubleClick);
		int mouseX = (int) event.x();
		int mouseY = (int) event.y();

		if (closeRect().contains(mouseX, mouseY)) {
			onClose();
			return true;
		}
		for (Tab candidate : Tab.values()) {
			if (tabRect(candidate).contains(mouseX, mouseY)) {
				tab = candidate;
				searchFocused = false;
				return true;
			}
		}
		if (sidebarVisible()) {
			for (int i = 0; i < AtemingoConfig.PROFILES.length; i++) {
				if (profileRect(i).contains(mouseX, mouseY)) {
					AtemingoConfig.switchProfile(AtemingoConfig.PROFILES[i]);
					return true;
				}
			}
		}
		if (tab == Tab.MODS) {
			if (searchRect().contains(mouseX, mouseY)) {
				searchFocused = true;
				return true;
			}
			searchFocused = false;
			int chipX = contentX();
			for (String label : CATEGORIES) {
				int w = font.width(label) + 24;
				if (chipX + w > searchRect().x() - 10) break;
				if (new Rect(chipX, toolbarY(), w, CHIP_H).contains(mouseX, mouseY)) {
					category = label;
					scroll = 0;
					return true;
				}
				chipX += w + 8;
			}
			if (mouseY >= gridTop() && mouseY < gridBottom()) {
				List<Card> cards = visibleCards();
				int cols = columns();
				int cardW = cardWidth(cols);
				for (int i = 0; i < cards.size(); i++) {
					int x = contentX() + (i % cols) * (cardW + CARD_GAP);
					int y = gridTop() + (i / cols) * (CARD_H + CARD_GAP) - (int) scroll;
					if (new Rect(x, y, cardW, CARD_H).contains(mouseX, mouseY)) {
						cards.get(i).primary().run();
						return true;
					}
				}
			}
			return true;
		}
		if (minusRect().contains(mouseX, mouseY)) {
			AtemingoConfig.changeKeystrokesScale(-0.1);
			return true;
		}
		if (plusRect().contains(mouseX, mouseY)) {
			AtemingoConfig.changeKeystrokesScale(0.1);
			return true;
		}
		if (editLayoutRect().contains(mouseX, mouseY)) {
			openEditor();
			return true;
		}
		if (resetLayoutRect().contains(mouseX, mouseY)) {
			AtemingoConfig.resetHudLayout();
			return true;
		}
		if (resetProfileRect().contains(mouseX, mouseY)) {
			AtemingoConfig.resetProfile();
			return true;
		}
		return true;
	}

	@Override
	public boolean mouseScrolled(double mouseX, double mouseY, double scrollX, double scrollY) {
		if (tab == Tab.MODS) {
			int cols = columns();
			int rows = (visibleCards().size() + cols - 1) / cols;
			int contentH = rows * CARD_H + Math.max(0, rows - 1) * CARD_GAP;
			double maxScroll = Math.max(0, contentH - (gridBottom() - gridTop()));
			if (maxScroll > 0) {
				scroll = Math.max(0, Math.min(maxScroll, scroll - scrollY * 24));
				return true;
			}
		}
		return super.mouseScrolled(mouseX, mouseY, scrollX, scrollY);
	}

	@Override
	public boolean keyPressed(KeyEvent event) {
		if (searchFocused) {
			int key = event.key();
			if (key == GLFW.GLFW_KEY_ESCAPE || key == GLFW.GLFW_KEY_ENTER) {
				searchFocused = false;
				return true;
			}
			if (key == GLFW.GLFW_KEY_BACKSPACE) {
				if (!search.isEmpty()) {
					search = search.substring(0, search.length() - 1);
				}
				return true;
			}
		}
		return super.keyPressed(event);
	}

	@Override
	public boolean charTyped(CharacterEvent event) {
		if (!searchFocused) return false;
		String typed = event.codepointAsString();
		if (typed.length() == 1 && search.length() < 24 && event.isAllowedChatCharacter()) {
			search += typed;
			return true;
		}
		return false;
	}

	@Override
	public void onClose() {
		minecraft.setScreen(parent);
	}

	private void openEditor() {
		minecraft.setScreen(new AtemingoHudEditorScreen(this));
	}

	private List<Card> visibleCards() {
		String query = search.trim().toLowerCase(Locale.ROOT);
		List<Card> result = new ArrayList<>();
		for (Card card : buildCards()) {
			if (!category.equals("TÜMÜ") && !card.tags().contains(category)) continue;
			if (!query.isEmpty() && !card.name().toLowerCase(Locale.ROOT).contains(query)) continue;
			result.add(card);
		}
		return result;
	}

	private List<Card> buildCards() {
		List<Card> cards = new ArrayList<>();
		cards.add(new Card("FPS Göstergesi", "Kare hızını ekranın köşesinde tutar", Set.of("HUD"),
			Icon.BARS, AtemingoConfig::showFps, AtemingoConfig::toggleFps, null));
		cards.add(new Card("Tuş Göstergesi", "WASD ve fare tuşlarını gösterir", Set.of("HUD"),
			Icon.GRID, AtemingoConfig::showKeystrokes, AtemingoConfig::toggleKeystrokes, null));
		cards.add(new Card("ArmorHud", "Zırh ve dayanıklılık durumu", Set.of("HUD", "YENİ"),
			Icon.SHIELD, AtemingoConfig::showArmor, AtemingoConfig::toggleArmor, null));
		cards.add(new Card("FPS Optimizasyonu", "Uzaktaki varlıkları ve blok varlıklarını çizmez", Set.of("YENİ"),
			Icon.SHIELD, AtemingoConfig::fpsBoost, AtemingoConfig::toggleFpsBoost, null));
		cards.add(new Card("HUD Konumları", "Her öğeyi serbestçe yerleştir", Set.of("KONUM"),
			Icon.MOVE, null, this::openEditor, "Düzenle"));
		return cards;
	}

	private boolean sidebarVisible() {
		return width >= 640;
	}

	private int sidebarH() {
		return 28 + AtemingoConfig.PROFILES.length * 26 + 30;
	}

	private int contentX() {
		return PAD + (sidebarVisible() ? SIDEBAR_W + SIDEBAR_GAP : 0);
	}

	private int contentW() {
		return Math.max(160, width - contentX() - PAD);
	}

	private int toolbarY() {
		return HEADER_H + PAD;
	}

	private int gridTop() {
		return toolbarY() + CHIP_H + 12;
	}

	private int gridBottom() {
		return height - PAD;
	}

	private int columns() {
		int fit = (contentW() + CARD_GAP) / (300 + CARD_GAP);
		return Math.max(1, Math.min(4, fit));
	}

	private int cardWidth(int cols) {
		return (contentW() - (cols - 1) * CARD_GAP) / cols;
	}

	private int settingsX() {
		return contentX() + Math.max(0, (contentW() - settingsW()) / 2);
	}

	private int settingsY() {
		return HEADER_H + PAD;
	}

	private int settingsW() {
		return Math.min(contentW(), 620);
	}

	private int settingsH() {
		return 268;
	}

	private int settingsRowTop(int index) {
		int y = settingsY();
		return switch (index) {
			case 0 -> y + 34;
			case 1 -> y + 98;
			case 2 -> y + 138;
			case 3 -> y + 202;
			default -> y;
		};
	}

	private Rect searchRect() {
		return new Rect(contentX() + contentW() - 168, toolbarY(), 168, CHIP_H);
	}

	private Rect closeRect() {
		return new Rect(width - PAD - 22, 8, 22, 22);
	}

	private String tabLabel(Tab candidate) {
		return candidate == Tab.MODS ? "MODLAR" : "AYARLAR";
	}

	private Rect tabRect(Tab candidate) {
		int x = tabStart();
		for (Tab t : Tab.values()) {
			int w = font.width(tabLabel(t)) + 16;
			if (t == candidate) return new Rect(x, 0, w, HEADER_H);
			x += w + 18;
		}
		return new Rect(0, 0, 0, 0);
	}

	private int tabStart() {
		int logoEnd = PAD + LOGO_SIZE + 10 + Math.max(font.width("ATEMINGO"), font.width("LAUNCHER"));
		return Math.max(logoEnd + 34, width / 3);
	}

	private Rect profileRect(int index) {
		return new Rect(PAD + 8, HEADER_H + PAD + 28 + index * 26, SIDEBAR_W - 16, 24);
	}

	private Rect stepperRect() {
		return new Rect(settingsX() + settingsW() - 18 - 108, settingsRowTop(0) + 7, 108, 22);
	}

	private Rect minusRect() {
		Rect box = stepperRect();
		return new Rect(box.x(), box.y(), 30, box.h());
	}

	private Rect plusRect() {
		Rect box = stepperRect();
		return new Rect(box.x() + 78, box.y(), 30, box.h());
	}

	private Rect editLayoutRect() {
		return new Rect(settingsX() + settingsW() - 18 - 84, settingsRowTop(1) + 9, 84, 22);
	}

	private Rect resetLayoutRect() {
		return new Rect(settingsX() + settingsW() - 18 - 84, settingsRowTop(2) + 8, 84, 22);
	}

	private Rect resetProfileRect() {
		return new Rect(settingsX() + settingsW() - 18 - 84, settingsRowTop(3) + 9, 84, 22);
	}
}
