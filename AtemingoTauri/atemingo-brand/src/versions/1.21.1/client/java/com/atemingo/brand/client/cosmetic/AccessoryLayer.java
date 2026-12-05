package com.atemingo.brand.client.cosmetic;

import com.atemingo.brand.client.CosmeticClient;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.EntityModel;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;

// Şapka, ayakkabı ve çanta: oyuncu modelinin katmanı olarak çizilir,
// böylece gövde animasyonlarını ve ışığı paylaşır.
public final class AccessoryLayer extends RenderLayer<AbstractClientPlayer, PlayerModel<AbstractClientPlayer>> {
	public AccessoryLayer(RenderLayerParent<AbstractClientPlayer, PlayerModel<AbstractClientPlayer>> parent) {
		super(parent);
	}

	@Override
	public void render(PoseStack pose, MultiBufferSource buffers, int light, AbstractClientPlayer player,
			float limbSwing, float limbSwingAmount, float partialTick, float ageInTicks,
			float netHeadYaw, float headPitch) {
		CosmeticClient.Outfit outfit = CosmeticClient.outfitOf(player.getName().getString());
		if (outfit == null) return;
		if (outfit.hat != null) {
			CosmeticClient.Piece hat = outfit.hat;
			EntityModel<AbstractClientPlayer> model = CosmeticModels.accessory("hat", hat.style);
			ResourceLocation texture = CosmeticModels.texture("hat", hat.base, hat.alt, hat.trim);
			// Vanilla CustomHeadLayer gibi kafaya bağlanır: kafa dönüşleri
			// (yRot/xRot) mutlak olduğu için elle açı eklemek kaymaya yol açıyordu.
			PlayerModel<AbstractClientPlayer> parent = getParentModel();
			pose.pushPose();
			parent.head.translateAndRotate(pose);
			pose.translate(0f, player.isCrouching() ? -0.34f : -0.5f, 0f);
			model.renderToBuffer(pose, buffers.getBuffer(RenderType.entityCutout(texture)), light,
				OverlayTexture.NO_OVERLAY, -1);
			pose.popPose();
		}
		if (outfit.shoe != null) {
			CosmeticClient.Piece shoe = outfit.shoe;
			EntityModel<AbstractClientPlayer> model = CosmeticModels.accessory("shoe", shoe.style);
			ResourceLocation texture = CosmeticModels.texture("shoe", shoe.base, shoe.alt, shoe.trim);
			model.renderToBuffer(pose, buffers.getBuffer(RenderType.entityCutout(texture)), light,
				OverlayTexture.NO_OVERLAY, -1);
		}
		if (outfit.bag != null && !CosmeticClient.hasCape(player.getName().getString())) {
			CosmeticClient.Piece bag = outfit.bag;
			EntityModel<AbstractClientPlayer> model = CosmeticModels.accessory("bag", bag.style);
			ResourceLocation texture = CosmeticModels.texture("bag", bag.base, bag.alt, bag.trim);
			model.renderToBuffer(pose, buffers.getBuffer(RenderType.entityCutout(texture)), light,
				OverlayTexture.NO_OVERLAY, -1);
		}
	}
}
