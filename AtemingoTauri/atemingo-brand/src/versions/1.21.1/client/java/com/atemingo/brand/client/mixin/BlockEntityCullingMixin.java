package com.atemingo.brand.client.mixin;

import com.atemingo.brand.client.AtemingoConfig;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Camera;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.blockentity.BlockEntityRenderDispatcher;
import net.minecraft.world.level.block.entity.BeaconBlockEntity;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

// FPS optimizasyonu: uzaktaki sandık, tabela, fırın gibi blok varlıklarını çizmez.
// Beacon ışınları görünür kalsın diye hariç; varsayılan sınır 48 blok.
@Mixin(value = BlockEntityRenderDispatcher.class, priority = 900)
public abstract class BlockEntityCullingMixin {
	@Shadow public Camera camera;

	@Inject(method = "render", at = @At("HEAD"), cancellable = true, require = 0)
	private void atemingo$cullFarBlockEntities(BlockEntity blockEntity, float partialTick,
			PoseStack pose, MultiBufferSource buffers, CallbackInfo ci) {
		if (!AtemingoConfig.fpsBoost()) return;
		if (blockEntity == null || camera == null) return;
		if (blockEntity instanceof BeaconBlockEntity) return;

		double limit = AtemingoConfig.fpsBlockEntityDistance();
		Vec3 cameraPos = camera.getPosition();
		double dx = blockEntity.getBlockPos().getX() + 0.5 - cameraPos.x;
		double dy = blockEntity.getBlockPos().getY() + 0.5 - cameraPos.y;
		double dz = blockEntity.getBlockPos().getZ() + 0.5 - cameraPos.z;
		if (dx * dx + dy * dy + dz * dz > limit * limit) {
			ci.cancel();
		}
	}
}
