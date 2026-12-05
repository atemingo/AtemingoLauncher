package com.atemingo.brand.client.cosmetic;

import com.atemingo.brand.client.CosmeticClient;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.HeadedModel;
import net.minecraft.client.model.Model;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.Entity;

// Şapka, ayakkabı ve çanta: oyuncu modelinin katmanı olarak çizilir,
// böylece gövde animasyonlarını ve ışığı paylaşır.
public final class AccessoryLayer extends RenderLayer<AvatarRenderState, PlayerModel> {
	public AccessoryLayer(RenderLayerParent<AvatarRenderState, PlayerModel> parent) {
		super(parent);
	}

	@Override
	public void submit(PoseStack pose, SubmitNodeCollector collector, int light, AvatarRenderState state,
			float yRot, float xRot) {
		Minecraft client = Minecraft.getInstance();
		if (client.level == null) return;
		Entity entity = client.level.getEntity(state.id);
		if (!(entity instanceof AbstractClientPlayer player)) return;
		CosmeticClient.Outfit outfit = CosmeticClient.outfitOf(player.getName().getString());
		if (outfit == null) return;
		if (outfit.hat != null) {
			CosmeticClient.Piece hat = outfit.hat;
			Model<AvatarRenderState> model = CosmeticModels.accessory("hat", hat.style);
			ResourceLocation texture = CosmeticModels.texture("hat", hat.base, hat.alt, hat.trim);
			// Vanilla CustomHeadLayer gibi kafaya bağlanır: kafa dönüşleri
			// (yRot/xRot) mutlak olduğu için elle açı eklemek kaymaya yol açıyordu.
			PlayerModel parent = getParentModel();
			pose.pushPose();
			parent.root().translateAndRotate(pose);
			((HeadedModel) parent).translateToHead(pose);
			pose.translate(0f, state.isCrouching ? -0.34f : -0.5f, 0f);
			collector.submitModel(model, state, pose, RenderType.entityCutout(texture), light,
				OverlayTexture.NO_OVERLAY, -1, null, 0, null);
			pose.popPose();
		}
		if (outfit.shoe != null) {
			CosmeticClient.Piece shoe = outfit.shoe;
			Model<AvatarRenderState> model = CosmeticModels.accessory("shoe", shoe.style);
			ResourceLocation texture = CosmeticModels.texture("shoe", shoe.base, shoe.alt, shoe.trim);
			collector.submitModel(model, state, pose, RenderType.entityCutout(texture), light,
				OverlayTexture.NO_OVERLAY, -1, null, 0, null);
		}
		if (outfit.bag != null && !CosmeticClient.hasCape(player.getName().getString())) {
			CosmeticClient.Piece bag = outfit.bag;
			Model<AvatarRenderState> model = CosmeticModels.accessory("bag", bag.style);
			ResourceLocation texture = CosmeticModels.texture("bag", bag.base, bag.alt, bag.trim);
			collector.submitModel(model, state, pose, RenderType.entityCutout(texture), light,
				OverlayTexture.NO_OVERLAY, -1, null, 0, null);
		}
	}
}
