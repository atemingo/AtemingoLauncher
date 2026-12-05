package com.atemingo.brand.client.mixin;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Mutable;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

// title alanı Screen'de tanımlı olduğu için mixin Screen'e uygulanır, PauseScreen'e göre filtrelenir.
@Mixin(Screen.class)
public abstract class PauseScreenMixin {
	private static final Component ATEMINGO_TITLE = Component.literal("AtemingoLauncher Menü")
		.withStyle(style -> style.withColor(0xD8CCFF));

	@Shadow @Final @Mutable protected Component title;

	@Inject(method = "init", at = @At("HEAD"))
	private void atemingo$brandTitle(CallbackInfo ci) {
		if ((Object) this instanceof PauseScreen) {
			title = ATEMINGO_TITLE;
		}
	}

	@Inject(method = "renderBackground(Lnet/minecraft/client/gui/GuiGraphics;IIF)V", at = @At("TAIL"))
	private void atemingo$menuWash(GuiGraphics graphics, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
		if (!((Object) this instanceof PauseScreen)) {
			return;
		}
		int width = Minecraft.getInstance().getWindow().getGuiScaledWidth();
		int height = Minecraft.getInstance().getWindow().getGuiScaledHeight();
		graphics.fillGradient(0, 0, width, height, 0x2AA99BFF, 0x44000000);
	}
}
