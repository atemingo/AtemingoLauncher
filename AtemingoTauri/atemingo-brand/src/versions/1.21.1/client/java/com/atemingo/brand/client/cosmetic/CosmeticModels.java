package com.atemingo.brand.client.cosmetic;

import com.mojang.blaze3d.platform.NativeImage;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.EntityModel;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.model.geom.PartPose;
import net.minecraft.client.model.geom.builders.CubeListBuilder;
import net.minecraft.client.model.geom.builders.LayerDefinition;
import net.minecraft.client.model.geom.builders.MeshDefinition;
import net.minecraft.client.model.geom.builders.PartDefinition;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.client.player.AbstractClientPlayer;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

// Pet ve kıyafet modelleri: geometri stil başına bir kez, doku palet başına
// bir kez üretilir. Doku 128x128; her renk bölgesi en büyük kutuya yetecek
// genişlikte, yoksa büyük küpler komşu bölgeden renk sızdırır (çift renkli
// şapka görünümü). Göz bölgeleri sabit: beyaz ve bebek siyahı.
public final class CosmeticModels {
	private static final int BASE = 0;
	private static final int ALT = 1;
	private static final int TRIM = 2;
	private static final int EYE = 3;
	private static final int PUPIL = 4;

	private static final int TEX_W = 128;
	private static final int TEX_H = 128;

	private static final Map<String, PetModel> PETS = new HashMap<>();
	private static final Map<String, EntityModel<AbstractClientPlayer>> ACCESSORIES = new HashMap<>();
	private static final Map<String, ResourceLocation> TEXTURES = new HashMap<>();

	private CosmeticModels() {
	}

	public static synchronized PetModel pet(String style) {
		String key = style == null ? "cat" : style;
		return PETS.computeIfAbsent(key, name ->
			new PetModel(LayerDefinition.create(petMesh(name), TEX_W, TEX_H).bakeRoot(), name));
	}

	public static synchronized EntityModel<AbstractClientPlayer> accessory(String slot, String style) {
		String key = slot + "/" + (style == null ? "" : style);
		return ACCESSORIES.computeIfAbsent(key, ignored ->
			new PetModel.StaticModel(LayerDefinition.create(accessoryMesh(slot, style), TEX_W, TEX_H).bakeRoot()));
	}

	public static synchronized ResourceLocation texture(String key, int base, int alt, int trim) {
		String id = key + "/" + Integer.toHexString(base) + Integer.toHexString(alt) + Integer.toHexString(trim);
		ResourceLocation cached = TEXTURES.get(id);
		if (cached != null) return cached;
		NativeImage image = new NativeImage(TEX_W, TEX_H, false);
		fill(image, 0, 0, 64, 32, base);
		fill(image, 0, 32, 64, 32, alt);
		fill(image, 0, 64, 64, 32, trim);
		fill(image, 64, 0, 32, 16, 0xFFFFFFFF);
		fill(image, 64, 16, 32, 16, 0xFF14161B);
		ResourceLocation texture = ResourceLocation.fromNamespaceAndPath("atemingo",
			"cosmetic/" + id.toLowerCase(Locale.ROOT));
		Minecraft.getInstance().getTextureManager().register(texture,
			new DynamicTexture(image));
		TEXTURES.put(id, texture);
		return texture;
	}

	private static void fill(NativeImage image, int x, int y, int width, int height, int color) {
		for (int px = x; px < x + width && px < image.getWidth(); px++) {
			for (int py = y; py < y + height && py < image.getHeight(); py++) {
				image.setPixelRGBA(px, py, color);
			}
		}
	}

	// ── Ortak yardımcılar ──
	private static PartDefinition add(PartDefinition parent, String name, float x, float y, float z, CubeListBuilder cubes) {
		return parent.addOrReplaceChild(name, cubes, PartPose.offset(x, y, z));
	}

	private static CubeListBuilder box(int region, float x, float y, float z, float w, float h, float d) {
		return boxes(region).addBox(x, y, z, w, h, d);
	}

	private static int regionU(int region) {
		return region == EYE || region == PUPIL ? 64 : 0;
	}

	private static int regionV(int region) {
		return switch (region) {
			case ALT -> 32;
			case TRIM -> 64;
			case PUPIL -> 16;
			default -> 0;
		};
	}

	private static CubeListBuilder boxes(int region) {
		return CubeListBuilder.create().texOffs(regionU(region), regionV(region));
	}

	// Gözler kafa ön yüzüne taşan kutu olarak çizilir: düz renkli dokuda
	// hayvanı tanınır kılan şey geometri.
	private static void eyes(PartDefinition head, float headH, float headD, float spread, float size) {
		float y = -headH * 0.68f;
		float front = -headD;
		add(head, "eyeL", 0, 0, 0, box(EYE, -spread - size / 2, y, front - 0.2f, size, size, 0.2f));
		add(head, "eyeR", 0, 0, 0, box(EYE, spread - size / 2, y, front - 0.2f, size, size, 0.2f));
		add(head, "pupilL", 0, 0, 0, box(PUPIL,
			-spread - size * 0.22f, y + size * 0.36f, front - 0.32f, size * 0.44f, size * 0.44f, 0.2f));
		add(head, "pupilR", 0, 0, 0, box(PUPIL,
			spread - size * 0.22f, y + size * 0.36f, front - 0.32f, size * 0.44f, size * 0.44f, 0.2f));
	}

	// ── Petler: ayaklar y=0, yukarısı negatif y, ön -z ──
	private static MeshDefinition petMesh(String style) {
		MeshDefinition mesh = new MeshDefinition();
		PartDefinition root = mesh.getRoot();
		switch (style) {
			case "dog" -> dog(root);
			case "parrot" -> parrot(root);
			case "slime" -> slime(root);
			case "duck" -> duck(root);
			case "bunny" -> bunny(root);
			case "fox" -> fox(root);
			case "dragon" -> dragon(root);
			case "frog" -> frog(root);
			case "panda" -> panda(root);
			case "penguin" -> penguin(root);
			case "bee" -> bee(root);
			default -> cat(root);
		}
		return mesh;
	}

	private static void quadruped(PartDefinition root, float bodyW, float bodyH, float bodyD, float legH,
			float headW, float headH, float headD) {
		add(root, "body", 0, 0, 0, box(BASE, -bodyW / 2, -legH - bodyH, -bodyD / 2, bodyW, bodyH, bodyD));
		add(root, "head", 0, -legH - bodyH + 1, -bodyD / 2,
			box(BASE, -headW / 2, -headH, -headD, headW, headH, headD));
		float legX = bodyW / 2 - 1;
		float legZ = bodyD / 2 - 1.5f;
		add(root, "leg1", -legX, -legH, -legZ, box(BASE, -1, 0, -1, 2, legH, 2));
		add(root, "leg2", legX, -legH, -legZ, box(BASE, -1, 0, -1, 2, legH, 2));
		add(root, "leg3", -legX, -legH, legZ, box(BASE, -1, 0, -1, 2, legH, 2));
		add(root, "leg4", legX, -legH, legZ, box(BASE, -1, 0, -1, 2, legH, 2));
	}

	private static void cat(PartDefinition root) {
		quadruped(root, 6, 5, 9, 4, 6, 5, 5);
		PartDefinition head = root.getChild("head");
		add(head, "earL", 0, 0, 0, box(ALT, -3, -7, -1, 2, 2, 1));
		add(head, "earR", 0, 0, 0, box(ALT, 1, -7, -1, 2, 2, 1));
		eyes(head, 5, 5, 1.6f, 1.6f);
		add(root, "tail", 0, -8, 4.5f, box(BASE, -1, -1, 0, 2, 6, 2));
	}

	private static void dog(PartDefinition root) {
		quadruped(root, 7, 5, 10, 4, 6, 5, 5);
		PartDefinition head = root.getChild("head");
		add(head, "earL", 0, 0, 0, box(ALT, -3.5f, -4, -2, 1, 4, 2));
		add(head, "earR", 0, 0, 0, box(ALT, 2.5f, -4, -2, 1, 4, 2));
		add(head, "snout", 0, 0, 0, box(TRIM, -1.5f, -2, -6, 3, 2, 1));
		eyes(head, 5, 5, 1.6f, 1.6f);
		add(root, "tail", 0, -8, 5, box(BASE, -1, -1, 0, 2, 5, 2));
	}

	private static void fox(PartDefinition root) {
		quadruped(root, 6, 5, 9, 4, 6, 5, 5);
		PartDefinition head = root.getChild("head");
		add(head, "earL", 0, 0, 0, box(BASE, -3, -8, -1, 2, 3, 1));
		add(head, "earR", 0, 0, 0, box(BASE, 1, -8, -1, 2, 3, 1));
		add(head, "snout", 0, 0, 0, box(TRIM, -1.5f, -2, -5.5f, 3, 2, 0.5f));
		eyes(head, 5, 5, 1.6f, 1.6f);
		add(root, "tail", 0, -8, 4.5f, boxes(BASE).addBox(-1.5f, -2, 0, 3, 7, 3));
	}

	private static void panda(PartDefinition root) {
		quadruped(root, 7, 5, 10, 4, 7, 5, 5);
		PartDefinition head = root.getChild("head");
		add(head, "earL", 0, 0, 0, box(ALT, -3.5f, -7, -1, 2, 2, 1));
		add(head, "earR", 0, 0, 0, box(ALT, 1.5f, -7, -1, 2, 2, 1));
		eyes(head, 5, 5, 1.8f, 1.7f);
	}

	private static void bunny(PartDefinition root) {
		quadruped(root, 6, 5, 7, 3, 5, 5, 5);
		PartDefinition head = root.getChild("head");
		add(head, "earL", 0, 0, 0, boxes(BASE).addBox(-2, -10, -1, 2, 5, 1));
		add(head, "earR", 0, 0, 0, boxes(BASE).addBox(0, -10, -1, 2, 5, 1));
		add(head, "earL2", 0, 0, 0, boxes(ALT).addBox(-1.5f, -9, -1.2f, 1, 3, 0.4f));
		eyes(head, 5, 5, 1.25f, 1.5f);
		add(root, "tail", 0, -5, 3.5f, box(TRIM, -1.5f, -1.5f, 0, 3, 3, 3));
	}

	private static void parrot(PartDefinition root) {
		add(root, "body", 0, 0, 0, box(BASE, -2.5f, -8, -3, 5, 5, 6));
		add(root, "leg1", -1, -3, 0, box(TRIM, -0.5f, 0, -0.5f, 1, 3, 1));
		add(root, "leg2", 1, -3, 0, box(TRIM, -0.5f, 0, -0.5f, 1, 3, 1));
		add(root, "head", 0, -8, -2.5f, box(ALT, -2.5f, -5, -3, 5, 5, 4));
		PartDefinition head = root.getChild("head");
		add(head, "beak", 0, 0, 0, box(TRIM, -1, -2, -5, 2, 2, 2));
		eyes(head, 5, 4, 1.25f, 1.4f);
		add(root, "wingL", -2.5f, -7, 0, box(ALT, -0.5f, 0, -2, 0.5f, 5, 5));
		add(root, "wingR", 2.5f, -7, 0, box(ALT, 0, 0, -2, 0.5f, 5, 5));
		add(root, "tail", 0, -4, 3, box(TRIM, -1, -1, 0, 2, 1, 6));
	}

	// Kare gövde, kısa patiler ve iri gözler: referans küp evcil hayvanı.
	private static void slime(PartDefinition root) {
		add(root, "body", 0, 0, 0, box(BASE, -4.5f, -7, -4.5f, 9, 5, 9));
		PartDefinition body = root.getChild("body");
		add(body, "eyeL", 0, 0, 0, box(EYE, -2.7f, -5.6f, -4.72f, 1.7f, 1.7f, 0.22f));
		add(body, "eyeR", 0, 0, 0, box(EYE, 1f, -5.6f, -4.72f, 1.7f, 1.7f, 0.22f));
		add(body, "pupilL", 0, 0, 0, box(PUPIL, -2.2f, -5.1f, -4.84f, 0.8f, 0.8f, 0.22f));
		add(body, "pupilR", 0, 0, 0, box(PUPIL, 1.5f, -5.1f, -4.84f, 0.8f, 0.8f, 0.22f));
		add(root, "leg1", -3, -2, -3, box(BASE, -1, 0, -1, 2, 2, 2));
		add(root, "leg2", 3, -2, -3, box(BASE, -1, 0, -1, 2, 2, 2));
		add(root, "leg3", -3, -2, 3, box(BASE, -1, 0, -1, 2, 2, 2));
		add(root, "leg4", 3, -2, 3, box(BASE, -1, 0, -1, 2, 2, 2));
	}

	private static void duck(PartDefinition root) {
		add(root, "body", 0, 0, 0, box(BASE, -3, -7, -3.5f, 6, 5, 7));
		add(root, "leg1", -1.5f, -2, 0, box(TRIM, -0.5f, 0, -0.5f, 1, 2, 1));
		add(root, "leg2", 1.5f, -2, 0, box(TRIM, -0.5f, 0, -0.5f, 1, 2, 1));
		add(root, "head", 0, -7, -2, box(BASE, -2.5f, -5, -3, 5, 5, 4));
		PartDefinition head = root.getChild("head");
		add(head, "beak", 0, 0, 0, box(TRIM, -1.5f, -2, -5, 3, 1.5f, 2));
		eyes(head, 5, 4, 1.25f, 1.4f);
		add(root, "wingL", -3, -6, 0, box(ALT, -0.5f, 0, -2.5f, 0.5f, 4, 5));
		add(root, "wingR", 3, -6, 0, box(ALT, 0, 0, -2.5f, 0.5f, 4, 5));
	}

	// Kurbağa: geniş basık gövde, kafanın üstünde kubbe gözler, geniş ağız
	// çizgisi ve arkada katlanmış uzun bacaklar.
	private static void frog(PartDefinition root) {
		add(root, "body", 0, 0, 0, box(BASE, -5, -5, -4.5f, 10, 5, 9));
		add(root, "head", 0, -5, -3.5f, box(BASE, -4.6f, -2.4f, -3.4f, 9.2f, 2.4f, 4));
		PartDefinition head = root.getChild("head");
		add(head, "eyeL", 0, 0, 0, box(EYE, -3.6f, -3.9f, -3.4f, 2.1f, 2.1f, 1.2f));
		add(head, "eyeR", 0, 0, 0, box(EYE, 1.5f, -3.9f, -3.4f, 2.1f, 2.1f, 1.2f));
		add(head, "pupilL", 0, 0, 0, box(PUPIL, -3.05f, -3.15f, -3.55f, 1, 1, 0.3f));
		add(head, "pupilR", 0, 0, 0, box(PUPIL, 2.05f, -3.15f, -3.55f, 1, 1, 0.3f));
		add(head, "mouth", 0, 0, 0, box(TRIM, -4.2f, -1.1f, -3.55f, 8.4f, 0.5f, 0.25f));
		add(root, "leg1", -3.6f, -2, -4, box(BASE, -0.9f, 0, -0.9f, 1.8f, 2, 1.8f));
		add(root, "leg2", 3.6f, -2, -4, box(BASE, -0.9f, 0, -0.9f, 1.8f, 2, 1.8f));
		add(root, "leg3", -3.2f, -3, 2.2f, box(BASE, -1, 0, -1.6f, 2, 3, 4.2f));
		add(root, "leg4", 3.2f, -3, 2.2f, box(BASE, -1, 0, -1.6f, 2, 3, 4.2f));
	}

	private static void penguin(PartDefinition root) {
		add(root, "body", 0, 0, 0, box(BASE, -3, -8, -3, 6, 8, 6));
		PartDefinition body = root.getChild("body");
		add(body, "belly", 0, 0, 0, box(ALT, -2, -7, -3.2f, 4, 6, 0.4f));
		add(root, "head", 0, -8, 0, box(BASE, -2.5f, -5, -2.5f, 5, 5, 5));
		PartDefinition head = root.getChild("head");
		add(head, "beak", 0, 0, 0, box(TRIM, -1, -2, -3.8f, 2, 1, 1.5f));
		eyes(head, 5, 5, 1.3f, 1.4f);
		add(root, "wingL", -3, -7, 0, box(ALT, -0.5f, 0, -1.5f, 0.5f, 6, 3));
		add(root, "wingR", 3, -7, 0, box(ALT, 0, 0, -1.5f, 0.5f, 6, 3));
		add(root, "leg1", -1.5f, 0, -1, box(TRIM, -1.5f, -1, -2, 3, 1, 4));
		add(root, "leg2", 1.5f, 0, -1, box(TRIM, -1.5f, -1, -2, 3, 1, 4));
	}

	private static void bee(PartDefinition root) {
		add(root, "body", 0, 0, 0, box(BASE, -3.5f, -6, -3.5f, 7, 6, 7));
		PartDefinition body = root.getChild("body");
		add(body, "stripe", 0, 0, 0, box(ALT, -3.6f, -4, -2, 7.2f, 1.5f, 4));
		add(body, "eyeL", 0, 0, 0, box(EYE, -2.6f, -5.4f, -3.72f, 1.6f, 1.6f, 0.22f));
		add(body, "eyeR", 0, 0, 0, box(EYE, 1f, -5.4f, -3.72f, 1.6f, 1.6f, 0.22f));
		add(body, "pupilL", 0, 0, 0, box(PUPIL, -2.1f, -4.9f, -3.84f, 0.7f, 0.7f, 0.22f));
		add(body, "pupilR", 0, 0, 0, box(PUPIL, 1.5f, -4.9f, -3.84f, 0.7f, 0.7f, 0.22f));
		add(root, "wingL", -2, -6, 0, box(TRIM, -2, 0, -2, 2, 0.5f, 5));
		add(root, "wingR", 2, -6, 0, box(TRIM, 0, 0, -2, 2, 0.5f, 5));
		add(root, "tail", 0, -3, 3.5f, box(TRIM, -0.5f, -0.5f, 0, 1, 1, 1.5f));
	}

	private static void dragon(PartDefinition root) {
		quadruped(root, 7, 5, 9, 4, 6, 5, 6);
		PartDefinition head = root.getChild("head");
		add(head, "hornL", 0, 0, 0, box(TRIM, -2.5f, -7, -1, 1, 2, 1));
		add(head, "hornR", 0, 0, 0, box(TRIM, 1.5f, -7, -1, 1, 2, 1));
		eyes(head, 5, 6, 1.6f, 1.6f);
		add(root, "wingL", -3.5f, -8, 0, box(TRIM, -0.5f, 0, -3, 0.5f, 7, 7));
		add(root, "wingR", 3.5f, -8, 0, box(TRIM, 0, 0, -3, 0.5f, 7, 7));
		add(root, "tail", 0, -6, 4.5f, box(ALT, -1.5f, -1, 0, 3, 7, 2));
	}

	// ── Kıyafetler: katman uzayı, göz hizası = 0, y aşağı pozitif ──
	private static MeshDefinition accessoryMesh(String slot, String style) {
		MeshDefinition mesh = new MeshDefinition();
		PartDefinition root = mesh.getRoot();
		String kind = style == null ? "" : style;
		if ("hat".equals(slot)) hat(root, kind);
		else if ("shoe".equals(slot)) shoe(root, kind);
		else bag(root, kind);
		return mesh;
	}

	private static void hat(PartDefinition root, String style) {
		switch (style) {
			case "beanie" -> {
				add(root, "crown", 0, 0, 0, box(BASE, -4.5f, -5, -4.5f, 9, 5, 9));
				add(root, "pom", 0, 0, 0, box(TRIM, -1.5f, -8, -1.5f, 3, 3, 3));
			}
			case "tophat" -> {
				add(root, "brim", 0, 0, 0, box(ALT, -6, 0, -6, 12, 1, 12));
				add(root, "crown", 0, 0, 0, box(BASE, -4, -9, -4, 8, 9, 8));
				add(root, "band", 0, 0, 0, box(TRIM, -4.2f, -6, -4.2f, 8.4f, 1.5f, 8.4f));
			}
			case "crown" -> {
				add(root, "band", 0, 0, 0, box(TRIM, -4.5f, -3, -4.5f, 9, 3, 9));
				add(root, "spike1", 0, 0, 0, box(BASE, -4, -6, -4, 2, 3, 2));
				add(root, "spike2", 0, 0, 0, box(BASE, 2, -6, -4, 2, 3, 2));
				add(root, "spike3", 0, 0, 0, box(BASE, -4, -6, 2, 2, 3, 2));
				add(root, "spike4", 0, 0, 0, box(BASE, 2, -6, 2, 2, 3, 2));
			}
			case "wizard" -> {
				add(root, "brim", 0, 0, 0, box(ALT, -6, 0, -6, 12, 1, 12));
				add(root, "body", 0, 0, 0, box(BASE, -4, -3, -4, 8, 3, 8));
				add(root, "tip1", 0, 0, 0, box(BASE, -3, -6, -3, 6, 3, 6));
				add(root, "tip2", 0, 0, 0, box(BASE, -2, -9, -2, 4, 3, 4));
				add(root, "tip3", 0, 0, 0, box(TRIM, -1, -10.5f, -1, 2, 1.5f, 2));
			}
			case "halo" -> {
				add(root, "ring1", 0, 0, 0, box(TRIM, -4, -6, -4, 8, 0.6f, 1));
				add(root, "ring2", 0, 0, 0, box(TRIM, -4, -6, 3, 8, 0.6f, 1));
				add(root, "ring3", 0, 0, 0, box(TRIM, -4, -6, -3, 1, 0.6f, 6));
				add(root, "ring4", 0, 0, 0, box(TRIM, 3, -6, -3, 1, 0.6f, 6));
			}
			case "horns" -> {
				add(root, "hornL", 0, 0, 0, box(BASE, -3.5f, -4, -1, 1.5f, 4, 1.5f));
				add(root, "hornR", 0, 0, 0, box(BASE, 2, -4, -1, 1.5f, 4, 1.5f));
				add(root, "tipL", 0, 0, 0, box(TRIM, -3.6f, -5, -1.1f, 1.7f, 1, 1.7f));
				add(root, "tipR", 0, 0, 0, box(TRIM, 1.9f, -5, -1.1f, 1.7f, 1, 1.7f));
			}
			case "bucket" -> {
				add(root, "crown", 0, 0, 0, box(BASE, -4.5f, -4, -4.5f, 9, 4, 9));
				add(root, "brim", 0, 0, 0, box(ALT, -6, -1, -6, 12, 1.5f, 12));
			}
			case "chef" -> {
				add(root, "band", 0, 0, 0, box(BASE, -4.5f, -2, -4.5f, 9, 2, 9));
				add(root, "puff", 0, 0, 0, box(TRIM, -5, -8, -5, 10, 6, 10));
			}
			case "samurai" -> {
				add(root, "dome", 0, 0, 0, box(BASE, -4.5f, -5, -4.5f, 9, 5, 9));
				add(root, "crest", 0, 0, 0, box(TRIM, -0.5f, -7, -1, 1, 2, 1));
				add(root, "guard", 0, 0, 0, box(ALT, -5, 0, 1, 10, 3, 1));
			}
			case "headphones" -> {
				add(root, "band", 0, 0, 0, box(ALT, -4.5f, -7, -0.5f, 9, 1.5f, 1));
				add(root, "cupL", 0, 0, 0, box(TRIM, -5.5f, -3, -2, 1.5f, 4, 4));
				add(root, "cupR", 0, 0, 0, box(TRIM, 4, -3, -2, 1.5f, 4, 4));
			}
			case "flower" -> {
				add(root, "petals", 0, 0, 0, box(TRIM, -1, -8, -1, 2, 2, 2));
				add(root, "core", 0, 0, 0, box(BASE, -0.5f, -7.5f, -0.5f, 1, 1, 1));
				add(root, "leaf", 0, 0, 0, box(ALT, 1, -6.5f, -0.5f, 2, 1, 1));
			}
			case "pirate" -> {
				add(root, "band", 0, 0, 0, box(BASE, -4.6f, -4, -4.6f, 9.2f, 3, 9.2f));
				add(root, "knot", 0, 0, 0, box(ALT, 4, -4.5f, -1, 1, 3, 2));
			}
			case "band" -> {
				add(root, "band", 0, 0, 0, box(BASE, -4.6f, -3, -4.6f, 9.2f, 2, 9.2f));
				add(root, "logo", 0, 0, 0, box(TRIM, -1.5f, -3, -4.8f, 3, 2, 0.4f));
			}
			default -> {
				add(root, "crown", 0, 0, 0, box(BASE, -4.5f, -4, -4.5f, 9, 4, 9));
				add(root, "brim", 0, 0, 0, box(ALT, -4.5f, -0.5f, -6, 9, 1, 2));
			}
		}
	}

	private static void shoe(PartDefinition root, String style) {
		float height = switch (style) {
			case "boot", "knight", "space", "cowboy" -> 6;
			case "slipper", "bunny" -> 2.5f;
			case "sandal" -> 1.5f;
			default -> 3.5f;
		};
		float top = 21 + (3 - height);
		add(root, "shoe1", 0, 0, 0, box(BASE, -4.3f, top, -3.5f, 4.6f, height, 7));
		add(root, "shoe2", 0, 0, 0, box(BASE, -0.3f, top, -3.5f, 4.6f, height, 7));
		add(root, "sole1", 0, 0, 0, box(ALT, -4.4f, 23.5f, -3.6f, 4.8f, 1, 7.2f));
		add(root, "sole2", 0, 0, 0, box(ALT, -0.4f, 23.5f, -3.6f, 4.8f, 1, 7.2f));
	}

	private static void bag(PartDefinition root, String style) {
		switch (style) {
			case "satchel" -> {
				add(root, "bag", 0, 0, 0, box(BASE, 2, 4, -3, 5, 6, 6));
				add(root, "strap", 0, 0, 0, box(ALT, -4, 0, -2.7f, 8, 1, 0.6f));
			}
			case "quiver" -> {
				add(root, "tube", 0, 0, 0, box(BASE, -1.5f, 0, 3, 3, 10, 3));
				add(root, "arrow1", 0, 0, 0, box(TRIM, -1, -4, 3.6f, 0.8f, 4, 0.8f));
				add(root, "arrow2", 0, 0, 0, box(TRIM, 0.4f, -3.5f, 3.6f, 0.8f, 3.5f, 0.8f));
			}
			case "jetpack" -> {
				add(root, "tankL", 0, 0, 0, box(ALT, -4.5f, 2, 3, 3, 7, 3));
				add(root, "tankR", 0, 0, 0, box(ALT, 1.5f, 2, 3, 3, 7, 3));
				add(root, "nozzleL", 0, 0, 0, box(TRIM, -4.2f, 9, 3.3f, 2.4f, 1.5f, 2.4f));
				add(root, "nozzleR", 0, 0, 0, box(TRIM, 1.8f, 9, 3.3f, 2.4f, 1.5f, 2.4f));
			}
			default -> {
				add(root, "bag", 0, 0, 0, box(BASE, -4, 1, 3, 8, 8, 4));
				add(root, "flap", 0, 0, 0, box(ALT, -3.5f, 1, 6.8f, 7, 3, 0.6f));
				add(root, "strapL", 0, 0, 0, box(ALT, -3, -4, -2.6f, 1, 6, 0.6f));
				add(root, "strapR", 0, 0, 0, box(ALT, 2, -4, -2.6f, 1, 6, 0.6f));
			}
		}
	}
}
