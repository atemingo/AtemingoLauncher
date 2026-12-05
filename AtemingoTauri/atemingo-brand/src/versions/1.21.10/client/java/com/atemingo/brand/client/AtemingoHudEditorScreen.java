package com.atemingo.brand.client;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;

public final class AtemingoHudEditorScreen extends Screen {
	private final Screen parent;
	private DragTarget dragTarget = DragTarget.NONE;
	private int dragOffsetX;
	private int dragOffsetY;

	public AtemingoHudEditorScreen(Screen parent) {
		super(Component.literal("HUD konumlarını düzenle"));
		this.parent = parent;
	}

	@Override
	protected void init() {
		int buttonWidth = 120;
		int gap = 8;
		int left = (width - buttonWidth * 2 - gap) / 2;
		int top = height - 34;
		addRenderableWidget(Button.builder(Component.literal("Sıfırla"), button -> resetPositions())
			.bounds(left, top, buttonWidth, 20).build());
		addRenderableWidget(Button.builder(Component.literal("Bitti"), button -> onClose())
			.bounds(left + buttonWidth + gap, top, buttonWidth, 20).build());
		int sizeRowWidth = 136;
		int sizeLeft = (width - sizeRowWidth) / 2;
		int sizeTop = top - 27;
		addRenderableWidget(Button.builder(Component.literal("−"), button -> changeSize(-0.1))
			.bounds(sizeLeft, sizeTop, 30, 20).build());
		addRenderableWidget(Button.builder(Component.literal("+"), button -> changeSize(0.1))
			.bounds(sizeLeft + 106, sizeTop, 30, 20).build());
	}

	@Override
	public void render(GuiGraphics graphics, int mouseX, int mouseY, float partialTick) {
		graphics.fill(0, 0, width, height, 0xCC060812);
		graphics.drawCenteredString(font, title, width / 2, 16, 0xFFFFFFFF);
		graphics.drawCenteredString(font, "Taşımak istediğin göstergenin üstüne basılı tutup sürükle.",
			width / 2, 32, 0xFFCFD2E8);

		int keysWidth = AtemingoBrandClient.keystrokesWidth();
		int keysHeight = AtemingoBrandClient.keystrokesHeight();
		int keysX = AtemingoConfig.keystrokesX(width, keysWidth);
		int keysY = AtemingoConfig.keystrokesY(height, keysHeight);
		AtemingoBrandClient.renderKeystrokes(graphics, Minecraft.getInstance(), keysX, keysY, false);
		graphics.drawCenteredString(font, "Boyut: " + Math.round(AtemingoConfig.keystrokesScale() * 100) + "%",
			width / 2, height - 56, 0xFFFFFFFF);

		String fps = "120 FPS";
		int fpsWidth = font.width(fps);
		int fpsHeight = font.lineHeight;
		int fpsX = AtemingoConfig.fpsX(width, fpsWidth);
		int fpsY = AtemingoConfig.fpsY(height, fpsHeight);
		graphics.drawString(font, fps, fpsX, fpsY, 0xFFFFFFFF, true);

		int armorWidth = AtemingoBrandClient.armorWidth();
		int armorHeight = AtemingoBrandClient.armorHeight();
		AtemingoBrandClient.renderArmor(graphics, Minecraft.getInstance(),
			AtemingoConfig.armorX(width, armorWidth),
			AtemingoConfig.armorY(height, armorHeight), true);

		super.render(graphics, mouseX, mouseY, partialTick);
	}

	@Override
	public boolean mouseClicked(MouseButtonEvent event, boolean doubleClick) {
		if (super.mouseClicked(event, doubleClick)) return true;
		if (event.button() != 0) return false;

		int mouseX = (int) event.x();
		int mouseY = (int) event.y();
		int keysWidth = AtemingoBrandClient.keystrokesWidth();
		int keysHeight = AtemingoBrandClient.keystrokesHeight();
		int keysX = AtemingoConfig.keystrokesX(width, keysWidth);
		int keysY = AtemingoConfig.keystrokesY(height, keysHeight);
		if (inside(mouseX, mouseY, keysX, keysY, keysWidth, keysHeight)) {
			dragTarget = DragTarget.KEYSTROKES;
			dragOffsetX = mouseX - keysX;
			dragOffsetY = mouseY - keysY;
			return true;
		}

		int fpsWidth = font.width("120 FPS");
		int fpsHeight = font.lineHeight;
		int fpsX = AtemingoConfig.fpsX(width, fpsWidth);
		int fpsY = AtemingoConfig.fpsY(height, fpsHeight);
		if (inside(mouseX, mouseY, fpsX, fpsY, fpsWidth, fpsHeight)) {
			dragTarget = DragTarget.FPS;
			dragOffsetX = mouseX - fpsX;
			dragOffsetY = mouseY - fpsY;
			return true;
		}

		int armorWidth = AtemingoBrandClient.armorWidth();
		int armorHeight = AtemingoBrandClient.armorHeight();
		int armorX = AtemingoConfig.armorX(width, armorWidth);
		int armorY = AtemingoConfig.armorY(height, armorHeight);
		if (inside(mouseX, mouseY, armorX, armorY, armorWidth, armorHeight)) {
			dragTarget = DragTarget.ARMOR;
			dragOffsetX = mouseX - armorX;
			dragOffsetY = mouseY - armorY;
			return true;
		}
		return false;
	}

	@Override
	public boolean mouseDragged(MouseButtonEvent event, double dragX, double dragY) {
		if (dragTarget == DragTarget.NONE) return super.mouseDragged(event, dragX, dragY);

		int x = (int) event.x() - dragOffsetX;
		int y = (int) event.y() - dragOffsetY;
		if (dragTarget == DragTarget.KEYSTROKES) {
			int keysWidth = AtemingoBrandClient.keystrokesWidth();
			int keysHeight = AtemingoBrandClient.keystrokesHeight();
			AtemingoConfig.setKeystrokesPosition(x, y, width, height,
				keysWidth, keysHeight);
		} else if (dragTarget == DragTarget.FPS) {
			int fpsWidth = font.width("120 FPS");
			AtemingoConfig.setFpsPosition(x, y, width, height, fpsWidth, font.lineHeight);
		} else {
			AtemingoConfig.setArmorPosition(x, y, width, height,
				AtemingoBrandClient.armorWidth(), AtemingoBrandClient.armorHeight());
		}
		return true;
	}

	@Override
	public boolean mouseReleased(MouseButtonEvent event) {
		boolean handled = super.mouseReleased(event);
		if (dragTarget != DragTarget.NONE) {
			dragTarget = DragTarget.NONE;
			AtemingoConfig.save();
			return true;
		}
		return handled;
	}

	private void resetPositions() {
		int keysWidth = AtemingoBrandClient.keystrokesWidth();
		int keysHeight = AtemingoBrandClient.keystrokesHeight();
		AtemingoConfig.setKeystrokesPosition((width - keysWidth) / 2,
			height - keysHeight - 10, width, height, keysWidth, keysHeight);
		int fpsWidth = font.width("120 FPS");
		AtemingoConfig.setFpsPosition(width - fpsWidth - 8, 0, width, height, fpsWidth, font.lineHeight);
		AtemingoConfig.setArmorPosition(2, (height - AtemingoBrandClient.armorHeight()) / 2,
			width, height, AtemingoBrandClient.armorWidth(), AtemingoBrandClient.armorHeight());
		AtemingoConfig.save();
	}

	private void changeSize(double amount) {
		AtemingoConfig.changeKeystrokesScale(amount);
		int keysWidth = AtemingoBrandClient.keystrokesWidth();
		int keysHeight = AtemingoBrandClient.keystrokesHeight();
		AtemingoConfig.setKeystrokesPosition(
			AtemingoConfig.keystrokesX(width, keysWidth),
			AtemingoConfig.keystrokesY(height, keysHeight),
			width, height, keysWidth, keysHeight);
		AtemingoConfig.save();
	}

	private static boolean inside(int x, int y, int left, int top, int widgetWidth, int widgetHeight) {
		return x >= left && x <= left + widgetWidth && y >= top && y <= top + widgetHeight;
	}

	@Override
	public void onClose() {
		AtemingoConfig.save();
		minecraft.setScreen(parent);
	}

	private enum DragTarget {
		NONE,
		KEYSTROKES,
		FPS,
		ARMOR
	}
}
