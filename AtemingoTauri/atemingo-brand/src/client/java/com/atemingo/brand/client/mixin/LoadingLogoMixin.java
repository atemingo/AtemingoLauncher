package com.atemingo.brand.client.mixin;

import com.mojang.blaze3d.platform.NativeImage;
import net.minecraft.client.renderer.texture.MipmapStrategy;
import net.minecraft.client.renderer.texture.TextureContents;
import net.minecraft.client.resources.metadata.texture.TextureMetadataSection;
import net.minecraft.server.packs.resources.ResourceManager;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

import java.io.IOException;
import java.io.InputStream;

@Mixin(targets = "net.minecraft.client.gui.screens.LoadingOverlay$LogoTexture")
public abstract class LoadingLogoMixin {
	@Inject(method = "loadContents", at = @At("HEAD"), cancellable = true)
	private void atemingo$loadLogo(ResourceManager manager, CallbackInfoReturnable<TextureContents> cir) {
		try (InputStream input = LoadingLogoMixin.class.getResourceAsStream(
			"/assets/atemingo/textures/gui/title/atemingo-studios.png")) {
			if (input == null) {
				System.err.println("[AtemingoLauncher] ATEMINGO açılış logosu mod içinde bulunamadı.");
				return;
			}
			NativeImage image = NativeImage.read(input);
			TextureMetadataSection metadata = new TextureMetadataSection(
				true, true, MipmapStrategy.MEAN, 0.0F
			);
			cir.setReturnValue(new TextureContents(image, metadata));
		} catch (IOException e) {
			System.err.println("[AtemingoLauncher] ATEMINGO açılış logosu yüklenemedi: " + e.getMessage());
		}
	}
}
