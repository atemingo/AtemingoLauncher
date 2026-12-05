package com.atemingo.brand.client.mixin;

import com.atemingo.brand.client.CosmeticClient;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.world.entity.player.PlayerSkin;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(AbstractClientPlayer.class)
public abstract class PlayerCosmeticMixin {
	@Inject(method = "getSkin", at = @At("TAIL"), cancellable = true)
	private void atemingo$customCosmetics(CallbackInfoReturnable<PlayerSkin> cir) {
		AbstractClientPlayer player = (AbstractClientPlayer) (Object) this;
		PlayerSkin skin = cir.getReturnValue();
		if (skin != null) {
			cir.setReturnValue(CosmeticClient.apply(player.getName().getString(), skin));
		}
	}
}
