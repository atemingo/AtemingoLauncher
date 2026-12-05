package com.atemingo.brand.client.mixin;

import com.atemingo.brand.client.AtemingoBrandClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.SplashRenderer;
import net.minecraft.client.gui.screens.TitleScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(TitleScreen.class)
public abstract class TitleScreenMixin {
	@Inject(method = "render", at = @At(value = "INVOKE",
		target = "Lnet/minecraft/client/gui/screens/Screen;render(Lnet/minecraft/client/gui/GuiGraphics;IIF)V",
		shift = At.Shift.BEFORE))
	private void atemingo$wash(GuiGraphics graphics, int mouseX, int mouseY, float partialTick, CallbackInfo ci) {
		Minecraft client = Minecraft.getInstance();
		AtemingoBrandClient.renderTitleWash(graphics,
			client.getWindow().getGuiScaledWidth(), client.getWindow().getGuiScaledHeight());
	}

	@Redirect(method = "render", at = @At(value = "INVOKE",
		target = "Lnet/minecraft/client/gui/components/SplashRenderer;render(Lnet/minecraft/client/gui/GuiGraphics;ILnet/minecraft/client/gui/Font;F)V"))
	private void atemingo$splash(SplashRenderer renderer, GuiGraphics graphics, int screenWidth, Font font, float fade) {
	}
}