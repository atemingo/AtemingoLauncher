package com.atemingo.brand.client.cosmetic;

import com.atemingo.brand.client.CosmeticClient;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.geom.ModelLayers;
import net.minecraft.client.model.ElytraModel;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.state.PlayerRenderState;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.item.Items;

// Kanatlar: 1.21.11'de elytra dokusu yalnızca sırt eşyası takılıyken çizilir.
// Bu katman kanat dokusunu elytra modeliyle her zaman oyuncunun sırtına çizer.
// Dokudaki saydam boşluklar entitySolid ile siyah çiziliyordu; cutout ile kesiliyor.
public final class WingLayer extends RenderLayer<PlayerRenderState, PlayerModel> {
	private final ElytraModel model;

	public WingLayer(RenderLayerParent<PlayerRenderState, PlayerModel> parent) {
		super(parent);
		this.model = new ElytraModel(Minecraft.getInstance().getEntityModels().bakeLayer(ModelLayers.ELYTRA));
	}

	@Override
	public void render(PoseStack pose, MultiBufferSource buffers, int light, PlayerRenderState state,
			float limbSwing, float limbSwingAmount) {
		if (state.isInvisible || !state.showCape) return;
		// Gerçek elytra takan oyuncuda çift kanat çizilmesin.
		if (state.chestEquipment.is(Items.ELYTRA)) return;
		Minecraft client = Minecraft.getInstance();
		if (client.level == null) return;
		Entity entity = client.level.getEntity(state.id);
		if (!(entity instanceof AbstractClientPlayer player)) return;
		ResourceLocation wing = CosmeticClient.wingOf(player.getName().getString());
		if (wing == null) return;
		pose.pushPose();
		pose.translate(0f, 0f, 0.125f);
		model.setupAnim(state);
		model.renderToBuffer(pose, buffers.getBuffer(RenderType.entityCutoutNoCull(wing)), light,
			OverlayTexture.NO_OVERLAY, -1);
		pose.popPose();
	}
}
