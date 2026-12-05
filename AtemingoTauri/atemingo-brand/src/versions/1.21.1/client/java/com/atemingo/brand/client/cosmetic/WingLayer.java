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
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.item.Items;

// Kanatlar: 1.21.11'de elytra dokusu yalnızca sırt eşyası takılıyken çizilir.
// Bu katman kanat dokusunu elytra modeliyle her zaman oyuncunun sırtına çizer.
// Dokudaki saydam boşluklar entitySolid ile siyah çiziliyordu; cutout ile kesiliyor.
public final class WingLayer extends RenderLayer<AbstractClientPlayer, PlayerModel<AbstractClientPlayer>> {
	private final ElytraModel<AbstractClientPlayer> model;

	public WingLayer(RenderLayerParent<AbstractClientPlayer, PlayerModel<AbstractClientPlayer>> parent) {
		super(parent);
		this.model = new ElytraModel(Minecraft.getInstance().getEntityModels().bakeLayer(ModelLayers.ELYTRA));
	}

	@Override
	public void render(PoseStack pose, MultiBufferSource buffers, int light, AbstractClientPlayer player,
			float limbSwing, float limbSwingAmount, float partialTick, float ageInTicks,
			float netHeadYaw, float headPitch) {
		if (player.isInvisible() || player.isSpectator()) return;
		// Gerçek elytra takan oyuncuda çift kanat çizilmesin.
		if (player.getItemBySlot(net.minecraft.world.entity.EquipmentSlot.CHEST).is(Items.ELYTRA)) return;
		ResourceLocation wing = CosmeticClient.wingOf(player.getName().getString());
		if (wing == null) return;
		pose.pushPose();
		pose.translate(0f, 0f, 0.125f);
		model.setupAnim(player, limbSwing, limbSwingAmount, ageInTicks, netHeadYaw, headPitch);
		model.renderToBuffer(pose, buffers.getBuffer(RenderType.entityCutoutNoCull(wing)), light,
			OverlayTexture.NO_OVERLAY, -1);
		pose.popPose();
	}
}
