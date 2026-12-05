package com.atemingo.brand.client.mixin;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.LoadingOverlay;
import net.minecraft.resources.ResourceLocation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

@Mixin(LoadingOverlay.class)
public abstract class LoadingOverlaySplashMixin {
	private static final int ART_WIDTH = 958;
	private static final int ART_HEIGHT = 255;

	@Redirect(
		method = "render",
		at = @At(
			value = "INVOKE",
			target = "Lnet/minecraft/client/gui/GuiGraphics;blit(Lnet/minecraft/resources/ResourceLocation;IIIIFFIIII)V",
			ordinal = 0
		)
	)
	private void atemingo$renderLogo(GuiGraphics graphics, ResourceLocation texture,
			int x, int y, int width, int height, float u, float v,
			int regionWidth, int regionHeight, int textureWidth, int textureHeight) {
		int logoWidth = Math.min(width * 2, Math.round(height * (float) ART_WIDTH / ART_HEIGHT));
		int logoHeight = Math.round(logoWidth * (float) ART_HEIGHT / ART_WIDTH);
		int logoX = x + (width * 2 - logoWidth) / 2;
		int logoY = y + (height - logoHeight) / 2;
		graphics.blit(texture, logoX, logoY, logoWidth, logoHeight, 0.0F, 0.0F,
			ART_WIDTH, ART_HEIGHT, ART_WIDTH, ART_HEIGHT);
	}

	@Redirect(
		method = "render",
		at = @At(
			value = "INVOKE",
			target = "Lnet/minecraft/client/gui/GuiGraphics;blit(Lnet/minecraft/resources/ResourceLocation;IIIIFFIIII)V",
			ordinal = 1
		)
	)
	private void atemingo$skipSecondLogoHalf(GuiGraphics graphics, ResourceLocation texture,
			int x, int y, int width, int height, float u, float v,
			int regionWidth, int regionHeight, int textureWidth, int textureHeight) {
	}
}
