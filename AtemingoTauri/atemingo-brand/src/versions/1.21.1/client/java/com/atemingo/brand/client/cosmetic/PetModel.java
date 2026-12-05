package com.atemingo.brand.client.cosmetic;

import net.minecraft.client.model.EntityModel;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.RenderType;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import net.minecraft.util.Mth;

// Pet geometrisi stil başında bir kez kurulur; animasyon yürüyüş hızına,
// yaşa ve uçuşa göre her karede yeniden hesaplanır.
public final class PetModel extends EntityModel<AbstractClientPlayer> {
	private final String style;
	private final ModelPart body;
	private final ModelPart head;
	private final ModelPart tail;
	private final ModelPart wingL;
	private final ModelPart wingR;
	private final ModelPart leg1;
	private final ModelPart leg2;
	private final ModelPart leg3;
	private final ModelPart leg4;
	private final float bodyY;
	private final ModelPart root;

	PetModel(ModelPart root, String style) {
		super(RenderType::entityCutout);
		this.root = root;
		this.style = style;
		this.body = root.getChild("body");
		this.bodyY = body == null ? 0 : body.y;
		this.head = child(root, "head");
		this.tail = child(root, "tail");
		this.wingL = child(root, "wingL");
		this.wingR = child(root, "wingR");
		this.leg1 = child(root, "leg1");
		this.leg2 = child(root, "leg2");
		this.leg3 = child(root, "leg3");
		this.leg4 = child(root, "leg4");
	}

	private static ModelPart child(ModelPart root, String name) {
		return root.hasChild(name) ? root.getChild(name) : null;
	}

	@Override
	public void setupAnim(AbstractClientPlayer player, float limbSwing, float limbSwingAmount,
			float ageInTicks, float netHeadYaw, float headPitch) {
		animate(ageInTicks, player.walkAnimation.speed() * 4f, player.walkAnimation.position());
	}

	void animate(float ticks, float rawSpeed, float walkPosition) {
		float speed = Mth.clamp(rawSpeed, 0f, 1f);
		float phase = walkPosition * 0.6662f;
		float swing = Mth.cos(phase) * 0.9f * speed;
		if (leg1 != null) leg1.xRot = swing;
		if (leg2 != null) leg2.xRot = -swing;
		if (leg3 != null) leg3.xRot = -swing;
		if (leg4 != null) leg4.xRot = swing;
		if (head != null) head.yRot = Mth.sin(ticks * 0.06f) * 0.14f;
		if (tail != null) tail.zRot = Mth.sin(ticks * 0.15f) * 0.28f;
		if (!"slime".equals(style)) {
			float flapSpeed = switch (style) {
				case "bee", "dragon" -> 0.85f;
				case "parrot", "duck", "penguin" -> 0.35f;
				default -> 0.18f;
			};
			float amount = wingL == null ? 0f : (speed > 0.05f ? 0.55f : 0.28f);
			float flap = Mth.sin(ticks * flapSpeed) * amount;
			if (wingL != null) wingL.zRot = -flap;
			if (wingR != null) wingR.zRot = flap;
			if (body != null) body.y = bodyY + Mth.sin(ticks * 0.08f) * 0.15f;
		} else if (body != null) {
			float squash = Mth.sin(ticks * 0.25f) * 0.06f;
			body.xScale = 1f + squash;
			body.zScale = 1f + squash;
			body.yScale = 1f - squash;
			body.y = bodyY + Math.abs(Mth.sin(ticks * 0.25f)) * 0.6f;
		}
	}

	@Override
	public void renderToBuffer(PoseStack pose, VertexConsumer consumer, int light, int overlay, int color) {
		root.render(pose, consumer, light, overlay, color);
	}

	static final class StaticModel extends EntityModel<AbstractClientPlayer> {
		private final ModelPart root;

		StaticModel(ModelPart root) {
			super(RenderType::entityCutout);
			this.root = root;
		}

		@Override
		public void setupAnim(AbstractClientPlayer player, float limbSwing, float limbSwingAmount,
				float ageInTicks, float netHeadYaw, float headPitch) {
		}

		@Override
		public void renderToBuffer(PoseStack pose, VertexConsumer consumer, int light, int overlay, int color) {
			root.render(pose, consumer, light, overlay, color);
		}
	}
}
