package com.atemingo.brand.client.mixin;

import com.atemingo.brand.client.AtemingoConfig;
import net.minecraft.client.renderer.blockentity.BlockEntityRenderDispatcher;
import net.minecraft.client.renderer.blockentity.state.BlockEntityRenderState;
import net.minecraft.client.renderer.feature.ModelFeatureRenderer;
import net.minecraft.world.level.block.entity.BeaconBlockEntity;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

// FPS optimizasyonu: uzaktaki sandık, tabela, fırın gibi blok varlıklarını çizmez.
// Beacon ışınları görünür kalsın diye hariç; varsayılan sınır 48 blok.
@Mixin(value = BlockEntityRenderDispatcher.class, priority = 900)
public abstract class BlockEntityCullingMixin {
	@Shadow private Vec3 cameraPos;

	@Inject(method = "tryExtractRenderState", at = @At("HEAD"), cancellable = true, require = 0)
	private void atemingo$cullFarBlockEntities(BlockEntity blockEntity, float partialTick,
			ModelFeatureRenderer.CrumblingOverlay crumblingOverlay,
			CallbackInfoReturnable<BlockEntityRenderState> cir) {
		if (!AtemingoConfig.fpsBoost()) return;
		Vec3 camera = cameraPos;
		if (blockEntity == null || camera == null) return;
		if (blockEntity instanceof BeaconBlockEntity) return;

		double limit = AtemingoConfig.fpsBlockEntityDistance();
		double dx = blockEntity.getBlockPos().getX() + 0.5 - camera.x;
		double dy = blockEntity.getBlockPos().getY() + 0.5 - camera.y;
		double dz = blockEntity.getBlockPos().getZ() + 0.5 - camera.z;
		if (dx * dx + dy * dy + dz * dz > limit * limit) {
			cir.setReturnValue(null);
		}
	}
}
