package com.atemingo.brand.client.mixin;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.LoadingOverlay;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.resources.ResourceLocation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

import java.util.function.Function;

@Mixin(LoadingOverlay.class)
public abstract class LoadingOverlaySplashMixin {
	private static final int ART_WIDTH = 958;
	private static final int ART_HEIGHT = 255;

	@Redirect(
		method = "render",
		at = @At(
			value = "INVOKE",
			target = "Lnet/minecraft/client/gui/GuiGraphics;blit(Ljava/util/function/Function;Lnet/minecraft/resources/ResourceLocation;IIFFIIIIIII)V",
			ordinal = 0
		)
	)
	private void atemingo$renderLogo(GuiGraphics graphics, Function<ResourceLocation, RenderType> renderType,
			ResourceLocation texture,
			int x, int y, float u, float v, int width, int height, int textureWidth, int textureHeight,
			int regionWidth, int regionHeight, int color) {
		int logoWidth = Math.min(width * 2, Math.round(height * (float) ART_WIDTH / ART_HEIGHT));
		int logoHeight = Math.round(logoWidth * (float) ART_HEIGHT / ART_WIDTH);
		int logoX = x + (width * 2 - logoWidth) / 2;
		int logoY = y + (height - logoHeight) / 2;
		graphics.blit(renderType, texture, logoX, logoY, 0.0F, 0.0F, logoWidth, logoHeight,
			ART_WIDTH, ART_HEIGHT, ART_WIDTH, ART_HEIGHT, color);
	}

	@Redirect(
		method = "render",
		at = @At(
			value = "INVOKE",
			target = "Lnet/minecraft/client/gui/GuiGraphics;blit(Ljava/util/function/Function;Lnet/minecraft/resources/ResourceLocation;IIFFIIIIIII)V",
			ordinal = 1
		)
	)
	private void atemingo$skipSecondLogoHalf(GuiGraphics graphics,
			Function<ResourceLocation, RenderType> renderType, ResourceLocation texture,
			int x, int y, float u, float v, int width, int height, int textureWidth, int textureHeight,
			int regionWidth, int regionHeight, int color) {
	}
}
