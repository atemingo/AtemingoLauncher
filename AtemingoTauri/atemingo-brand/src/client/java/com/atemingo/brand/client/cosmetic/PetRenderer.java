package com.atemingo.brand.client.cosmetic;

import com.atemingo.brand.client.CosmeticClient;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
import net.fabricmc.fabric.api.client.rendering.v1.world.WorldRenderContext;
import net.minecraft.client.Camera;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.LevelRenderer;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.client.renderer.rendertype.RenderTypes;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.core.BlockPos;
import net.minecraft.resources.Identifier;
import net.minecraft.util.Mth;
import net.minecraft.world.phys.Vec3;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

// Petler oyuncunun yanında, kendi yumuşatılmış konumu ve yönüyle dünya
// uzayında çizilir. Konum her karede kutupsal (yarıçap + açı) yumuşatılır:
// açı yay üzerinde döndüğü için hedef ne olursa olsun pet oyuncunun içinden
// geçmez ve kameranın önüne atlamaz. 20 tick/sn'lik ıska da yok — ara
// pozisyon her karede güncellenir (eski sürümdeki zıplama/ışınlanma).
public final class PetRenderer {
	private static final Map<Integer, Track> TRACKS = new HashMap<>();
	private static final double MAX_DISTANCE_SQ = 64.0 * 64.0;
	private static final double SNAP_DISTANCE_SQ = 20.0 * 20.0;
	private static final double FOLLOW_RATE = 12.0;
	private static final double TURN_RATE = 10.0;
	private static final double SIDE = 1.05;
	private static final double BACK = 0.25;

	private static long lastFrameNanos;

	private PetRenderer() {
	}

	public static void tick(Minecraft client) {
		ClientLevel level = client.level;
		if (level == null) {
			TRACKS.clear();
			lastFrameNanos = 0L;
			return;
		}
		Set<Integer> alive = new HashSet<>();
		for (AbstractClientPlayer player : level.players()) {
			String name = player.getName().getString();
			if (CosmeticClient.petOf(name) == null) continue;
			alive.add(player.getId());
			TRACKS.computeIfAbsent(player.getId(), id -> new Track());
		}
		TRACKS.keySet().retainAll(alive);
	}

	public static void render(WorldRenderContext context) {
		Minecraft client = Minecraft.getInstance();
		ClientLevel level = client.level;
		PoseStack pose = context.matrices();
		SubmitNodeCollector collector = context.commandQueue();
		if (level == null || pose == null || collector == null || TRACKS.isEmpty()) return;
		Camera camera = client.gameRenderer.getMainCamera();
		Vec3 cam = camera.position();
		long now = System.nanoTime();
		double dt = lastFrameNanos == 0L ? 0.05 : (now - lastFrameNanos) / 1.0e9;
		lastFrameNanos = now;
		dt = Mth.clamp(dt, 0.0, 0.1);
		float partial = client.getDeltaTracker().getGameTimeDeltaPartialTick(false);
		double follow = 1.0 - Math.exp(-dt * FOLLOW_RATE);
		float turn = (float) (1.0 - Math.exp(-dt * TURN_RATE));
		for (AbstractClientPlayer player : level.players()) {
			if (player.isInvisible() || player.isSpectator()) continue;
			Track track = TRACKS.get(player.getId());
			if (track == null || player.distanceToSqr(cam) > MAX_DISTANCE_SQ) continue;
			CosmeticClient.Pet pet = CosmeticClient.petOf(player.getName().getString());
			if (pet == null) continue;
			double px = Mth.lerp(partial, player.xOld, player.getX());
			double py = Mth.lerp(partial, player.yOld, player.getY());
			double pz = Mth.lerp(partial, player.zOld, player.getZ());
			float bodyYaw = Mth.rotLerp(partial, player.yBodyRotO, player.yBodyRot);
			double yawRad = Math.toRadians(bodyYaw);
			double fwdX = -Math.sin(yawRad);
			double fwdZ = Math.cos(yawRad);
			double targetX = px - fwdX * BACK + fwdZ * SIDE;
			double targetZ = pz - fwdZ * BACK - fwdX * SIDE;
			update(track, px, py, pz, targetX, targetZ, bodyYaw, follow, turn);
			PetModel model = CosmeticModels.pet(pet.style);
			Identifier texture = CosmeticModels.texture("pet", pet.base, pet.alt, pet.trim);
			AvatarRenderState state = new AvatarRenderState();
			state.ageInTicks = player.tickCount + partial;
			state.walkAnimationPos = player.walkAnimation.position(partial);
			state.walkAnimationSpeed = player.walkAnimation.speed(partial);
			state.yRot = track.yaw;
			state.bodyRot = track.yaw;
			int light = LevelRenderer.getLightColor(level,
				BlockPos.containing(track.x, track.y + 0.4, track.z));
			pose.pushPose();
			pose.translate(track.x - cam.x, track.y - cam.y, track.z - cam.z);
			pose.mulPose(Axis.YP.rotationDegrees(180f - track.yaw));
			pose.scale(-1f, -1f, 1f);
			collector.submitModel(model, state, pose, RenderTypes.entityCutout(texture), light,
				OverlayTexture.NO_OVERLAY, -1, null, 0, null);
			pose.popPose();
		}
	}

	private static void update(Track track, double px, double py, double pz,
			double targetX, double targetZ, float bodyYaw, double follow, float turn) {
		if (!track.ready || track.distanceSq(px, py, pz) > SNAP_DISTANCE_SQ) {
			track.x = targetX;
			track.y = py;
			track.z = targetZ;
			track.yaw = bodyYaw;
			track.ready = true;
			return;
		}
		double prevX = track.x;
		double prevZ = track.z;
		double offX = track.x - px;
		double offZ = track.z - pz;
		double radius = Math.sqrt(offX * offX + offZ * offZ);
		double targetOffX = targetX - px;
		double targetOffZ = targetZ - pz;
		double targetRadius = Math.sqrt(targetOffX * targetOffX + targetOffZ * targetOffZ);
		double angle = radius < 1.0e-4
			? Math.toDegrees(Math.atan2(targetOffX, targetOffZ))
			: Math.toDegrees(Math.atan2(offX, offZ));
		double targetAngle = Math.toDegrees(Math.atan2(targetOffX, targetOffZ));
		angle += Mth.wrapDegrees(targetAngle - angle) * turn;
		radius += (targetRadius - radius) * follow;
		double newX = px + Math.sin(Math.toRadians(angle)) * radius;
		double newZ = pz + Math.cos(Math.toRadians(angle)) * radius;
		float wish = Math.abs(newX - prevX) + Math.abs(newZ - prevZ) > 1.0e-4
			? (float) Math.toDegrees(Math.atan2(-(newX - prevX), newZ - prevZ))
			: bodyYaw;
		track.yaw += Mth.wrapDegrees(wish - track.yaw) * turn;
		track.x = newX;
		track.z = newZ;
		track.y += (py - track.y) * Math.min(1.0, follow * 1.5);
	}

	private static final class Track {
		private double x;
		private double y;
		private double z;
		private float yaw;
		private boolean ready;

		private double distanceSq(double px, double py, double pz) {
			double dx = x - px;
			double dy = y - py;
			double dz = z - pz;
			return dx * dx + dy * dy + dz * dz;
		}
	}
}
