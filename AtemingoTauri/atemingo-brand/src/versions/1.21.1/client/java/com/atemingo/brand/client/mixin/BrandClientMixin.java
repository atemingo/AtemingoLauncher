package com.atemingo.brand.client.mixin;

import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

// Pencere başlığını "AtemingoLauncher" yapar.
// Hedef metot bulunamazsa oyun çökmez; yalnızca başlık değişmez.
@Mixin(value = Minecraft.class, priority = 500)
public abstract class BrandClientMixin {
	@Inject(method = "createTitle", at = @At("RETURN"), cancellable = true, require = 0)
	private void atemingo$title(CallbackInfoReturnable<String> cir) {
		cir.setReturnValue("AtemingoLauncher");
	}
}
