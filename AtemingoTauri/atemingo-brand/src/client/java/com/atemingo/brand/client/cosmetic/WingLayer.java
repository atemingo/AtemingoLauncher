package com.atemingo.brand.client.cosmetic;

import com.atemingo.brand.client.CosmeticClient;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.geom.ModelLayers;
import net.minecraft.client.model.object.equipment.ElytraModel;
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.client.renderer.rendertype.RenderTypes;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.core.ClientAsset;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.item.Items;

// Kanatlar: 1.21.11'de elytra dokusu yalnızca sırt eşyası takılıyken çizilir.
// Bu katman kanat dokusunu elytra modeliyle her zaman oyuncunun sırtına çizer.
// Dokudaki saydam boşluklar entitySolid ile siyah çiziliyordu; cutout ile kesiliyor.
public final class WingLayer extends RenderLayer<AvatarRenderState, PlayerModel> {
	private final ElytraModel model;

	public WingLayer(RenderLayerParent<AvatarRenderState, PlayerModel> parent) {
		super(parent);
		this.model = new ElytraModel(Minecraft.getInstance().getEntityModels().bakeLayer(ModelLayers.ELYTRA));
	}

	@Override
	public void submit(PoseStack pose, SubmitNodeCollector collector, int light, AvatarRenderState state,
			float limbSwing, float limbSwingAmount) {
		if (state.isInvisible || !state.showCape) return;
		// Gerçek elytra takan oyuncuda çift kanat çizilmesin.
		if (state.chestEquipment.is(Items.ELYTRA)) return;
		Minecraft client = Minecraft.getInstance();
		if (client.level == null) return;
		Entity entity = client.level.getEntity(state.id);
		if (!(entity instanceof AbstractClientPlayer player)) return;
		ClientAsset.Texture wing = CosmeticClient.wingOf(player.getName().getString());
		if (wing == null) return;
		pose.pushPose();
		pose.translate(0f, 0f, 0.125f);
		collector.submitModel(model, state, pose, RenderTypes.entityCutoutNoCull(wing.texturePath()), light,
			OverlayTexture.NO_OVERLAY, -1, null);
		pose.popPose();
	}
}
