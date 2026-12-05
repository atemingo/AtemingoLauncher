package com.atemingo.brand.client.cosmetic;

import com.atemingo.brand.client.CosmeticClient;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.item.Items;

// Pelerin: vanilla katmanı yalnızca PlayerSkin.cape() doluysa çiziyor ve
// entitySolid kullandığı için saydam pikseller siyah kutuya dönüşüyordu.
// Bu katman dokuyu doğrudan kendi atlasımızdan, entityCutout ile çizer.
public final class CapeLayer extends RenderLayer<AbstractClientPlayer, PlayerModel<AbstractClientPlayer>> {

	public CapeLayer(RenderLayerParent<AbstractClientPlayer, PlayerModel<AbstractClientPlayer>> parent) {
		super(parent);
	}

	@Override
	public void render(PoseStack pose, MultiBufferSource buffers, int light, AbstractClientPlayer player,
			float limbSwing, float limbSwingAmount, float partialTick, float ageInTicks,
			float netHeadYaw, float headPitch) {
		if (player.isInvisible() || player.isSpectator()) return;
		// Gerçek elytra takan oyuncuda pelerin çizilmesin.
		if (player.getItemBySlot(net.minecraft.world.entity.EquipmentSlot.CHEST).is(Items.ELYTRA)) return;
		ResourceLocation cape = CosmeticClient.capeOf(player.getName().getString());
		if (cape == null) return;
		pose.pushPose();
		getParentModel().renderCloak(pose, buffers.getBuffer(RenderType.entityCutout(cape)), light,
			OverlayTexture.NO_OVERLAY);
		pose.popPose();
	}
}
