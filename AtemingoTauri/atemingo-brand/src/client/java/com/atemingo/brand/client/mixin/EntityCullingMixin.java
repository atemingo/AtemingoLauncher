package com.atemingo.brand.client.mixin;

import com.atemingo.brand.client.AtemingoConfig;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.client.renderer.entity.EntityRenderDispatcher;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.boss.enderdragon.EnderDragon;
import net.minecraft.world.entity.boss.wither.WitherBoss;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

// FPS optimizasyonu: yakın olmayan varlıkları çizmez. Oyuncular ve boss'lar hariç;
// görüş mesafesi AtemingoConfig'ten (varsayılan 64 blok) okunur.
@Mixin(value = EntityRenderDispatcher.class, priority = 900)
public abstract class EntityCullingMixin {
	@Inject(method = "shouldRender", at = @At("HEAD"), cancellable = true, require = 0)
	private void atemingo$cullFarEntities(Entity entity, Frustum frustum, double camX, double camY, double camZ,
			CallbackInfoReturnable<Boolean> cir) {
		if (!AtemingoConfig.fpsBoost()) return;
		Minecraft client = Minecraft.getInstance();
		if (client.player == null) return;
		if (entity == null || entity == client.player || entity == client.getCameraEntity()) return;
		if (entity instanceof Player || entity instanceof EnderDragon || entity instanceof WitherBoss) return;

		double limit = AtemingoConfig.fpsEntityDistance();
		double dx = entity.getX() - camX;
		double dy = entity.getY() - camY;
		double dz = entity.getZ() - camZ;
		if (dx * dx + dy * dy + dz * dz > limit * limit) {
			cir.setReturnValue(false);
		}
	}
}
