package com.atemingo.brand.client.cosmetic;

import com.atemingo.brand.client.CosmeticClient;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.geom.ModelLayers;
import net.minecraft.client.model.player.PlayerCapeModel;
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

// Pelerin: vanilla katmanı yalnızca PlayerSkin.cape() doluysa çiziyor ve
// entitySolid kullandığı için saydam pikseller siyah kutuya dönüşüyordu.
// Bu katman dokuyu doğrudan kendi atlasımızdan, entityCutout ile çizer.
public final class CapeLayer extends RenderLayer<AvatarRenderState, PlayerModel> {
	private final PlayerCapeModel model;

	public CapeLayer(RenderLayerParent<AvatarRenderState, PlayerModel> parent) {
		super(parent);
		this.model = new PlayerCapeModel(Minecraft.getInstance().getEntityModels().bakeLayer(ModelLayers.PLAYER_CAPE));
	}

	@Override
	public void submit(PoseStack pose, SubmitNodeCollector collector, int light, AvatarRenderState state,
			float limbSwing, float limbSwingAmount) {
		if (true) return; // Vanilla CapeLayer pelerini PlayerSkin üzerinden fizikle çizer.
		// Gerçek elytra takan oyuncuda pelerin çizilmesin.
		if (state.chestEquipment.is(Items.ELYTRA)) return;
		Minecraft client = Minecraft.getInstance();
		if (client.level == null) return;
		Entity entity = client.level.getEntity(state.id);
		if (!(entity instanceof AbstractClientPlayer player)) return;
		ClientAsset.Texture cape = CosmeticClient.capeOf(player.getName().getString());
		if (cape == null) return;
		pose.pushPose();
		collector.submitModel(model, state, pose, RenderTypes.entityCutout(cape.texturePath()), light,
			OverlayTexture.NO_OVERLAY, -1, null);
		pose.popPose();
	}
}
