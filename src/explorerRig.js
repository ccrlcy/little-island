import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { EMOTE_ICONS, createNametagSprite, createSpeechBubbleSprite } from "./avatar.js";

// ─────────────────────────────────────────────────────────────────────────────
// LITTLE ISLAND explorer — rigged GLB avatar (Tripo H3.5 · Mixamo skeleton).
//
// `assets/models/characters/little-island-explorer.glb` is a 65-joint Mixamo
// skeleton (mixamorig:*) with skin weights but NO baked animation clips.
// Instead of sliding a frozen A-pose statue around, MixamoPuppet re-poses a
// handful of bones every frame by aiming each bone's segment (bone → child)
// at a target direction in model space (+X = character's left, +Y = up,
// +Z = front). Because targets are directions rather than Euler angles, the
// exact rest axes of the exported skeleton do not matter.
//
// The rig keeps the same public surface as the procedural avatar in avatar.js
// (root, visualRoot, limbs, rightArm, setShirtColor, setNickname,
// showSpeechBubble, showEmote, animatePose, dispose) so main.js, multiplayer.js,
// fishing.js and activities.js can drive either avatar unchanged.
// ─────────────────────────────────────────────────────────────────────────────

export const EXPLORER_MODEL_URL = "assets/models/characters/little-island-explorer.glb";
// The GLB is 0.98 m tall (chibi proportions). ×2.0 → 1.96 m on the island,
// matching the previous 2.5-head avatar's height (≈1.89 m body / 2.23 m with hat)
// and the camera look-at (+1.25), nametag and interaction radii built around it.
export const EXPLORER_SCALE = 2.0;
const DRACO_DECODER_PATH =
  "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/libs/draco/gltf/";

// fishing.js attaches its rod at `rightArm` with this local offset; the mount
// compensates for it so the rod grip lands in the explorer's right palm.
const ROD_GRIP_OFFSET = new THREE.Vector3(0, -0.34, 0.08);

// bone → child that defines the bone's segment direction
const SEG_CHILD = {
  Spine: "Spine1",
  Spine1: "Spine2",
  Spine2: "Neck",
  Neck: "Head",
  Head: "HeadTop_End",
  LeftArm: "LeftForeArm",
  LeftForeArm: "LeftHand",
  RightArm: "RightForeArm",
  RightForeArm: "RightHand",
  LeftUpLeg: "LeftLeg",
  LeftLeg: "LeftFoot",
  LeftFoot: "LeftToeBase",
  RightUpLeg: "RightLeg",
  RightLeg: "RightFoot",
  RightFoot: "RightToeBase"
};

// top-down order so parent poses resolve before their children
const BONE_ORDER = [
  "Spine",
  "Spine1",
  "Spine2",
  "Neck",
  "Head",
  "LeftArm",
  "LeftForeArm",
  "RightArm",
  "RightForeArm",
  "LeftUpLeg",
  "LeftLeg",
  "LeftFoot",
  "RightUpLeg",
  "RightLeg",
  "RightFoot"
];

function shortBoneName(raw) {
  const colon = raw.lastIndexOf(":");
  if (colon >= 0) return raw.slice(colon + 1);
  return raw.startsWith("mixamorig") ? raw.slice("mixamorig".length) : raw;
}

const _parentQ = new THREE.Quaternion();
const _w = new THREE.Quaternion();
const _dq = new THREE.Quaternion();
const _newW = new THREE.Quaternion();
const _invP = new THREE.Quaternion();
const _cur = new THREE.Vector3();
const _tgt = new THREE.Vector3();
const _blend = new THREE.Vector3();

class MixamoPuppet {
  constructor(model) {
    this.model = model;
    this.byShort = new Map();
    let jointCount = 0;
    model.traverse((obj) => {
      if (obj.isBone) jointCount += 1;
      if (!obj.name) return;
      const short = shortBoneName(obj.name);
      if (!this.byShort.has(short)) this.byShort.set(short, obj);
    });
    this.jointCount = jointCount;

    this.entries = new Map();
    this.targets = new Map();
    for (const name of BONE_ORDER) {
      const bone = this.byShort.get(name);
      const child = this.byShort.get(SEG_CHILD[name]);
      if (!bone || !child) continue;
      this.entries.set(name, {
        bone,
        segDir: child.position.clone(),
        restQuat: bone.quaternion.clone()
      });
      this.targets.set(name, new THREE.Vector3());
    }
    this.worldQCache = new Map();
    // palm centre (base of the middle finger) is where the fishing rod grip sits
    this.gripBone =
      this.byShort.get("RightHandMiddle1") || this.byShort.get("RightHand") || null;
  }

  get controlledBoneCount() {
    return this.entries.size;
  }

  worldQuat(node) {
    const cached = this.worldQCache.get(node);
    if (cached) return cached;
    let q;
    if (node === this.model || !node.parent) {
      q = new THREE.Quaternion();
    } else {
      q = this.worldQuat(node.parent).clone().multiply(node.quaternion);
    }
    this.worldQCache.set(node, q);
    return q;
  }

  aim(name) {
    const entry = this.entries.get(name);
    const target = this.targets.get(name);
    if (!entry || !target) return;
    const bone = entry.bone;
    if (bone.parent) _parentQ.copy(this.worldQuat(bone.parent));
    else _parentQ.identity();
    _w.copy(_parentQ).multiply(bone.quaternion);
    _cur.copy(entry.segDir).applyQuaternion(_w);
    if (_cur.lengthSq() < 1e-12) return;
    _cur.normalize();
    _tgt.copy(target).normalize();
    _dq.setFromUnitVectors(_cur, _tgt);
    _newW.copy(_dq).multiply(_w);
    _invP.copy(_parentQ).invert();
    bone.quaternion.copy(_invP).multiply(_newW);
    this.worldQCache.set(bone, _newW.clone());
  }

  set(name, x, y, z) {
    const t = this.targets.get(name);
    if (t) t.set(x, y, z).normalize();
  }

  blend(name, x, y, z, w) {
    if (w <= 0) return;
    const t = this.targets.get(name);
    if (!t) return;
    _blend.set(x, y, z).normalize();
    if (w >= 1) t.copy(_blend);
    else t.lerp(_blend, Math.min(1, w)).normalize();
  }

  pose({ elapsed = 0, phase = 0, moving = false, waving = false, sit = null, armLockAngle = null } = {}) {
    for (const entry of this.entries.values()) {
      entry.bone.quaternion.copy(entry.restQuat);
    }
    this.worldQCache.clear();

    // Inverse kinematics helper on bone directions: see file header.
    const breath = Math.sin(elapsed * 2.2 + phase);
    const armOut = 0.34;

    // ── idle baseline: relaxed arms at the sides, breathing spine ──────────
    this.set("Spine", 0, 1, 0);
    this.set("Spine1", 0, 1, 0.01);
    this.set("Spine2", 0, 1, 0.03 + breath * 0.014);
    this.set("Neck", 0, 1, -0.02 - breath * 0.008);
    this.set("Head", 0, 1, 0.02);
    this.set("LeftArm", armOut + breath * 0.012, -0.93, 0.03);
    this.set("LeftForeArm", 0.28, -0.95, 0.09);
    this.set("RightArm", -armOut - breath * 0.012, -0.93, 0.03);
    this.set("RightForeArm", -0.28, -0.95, 0.09);
    this.set("LeftUpLeg", 0.02, -1, 0);
    this.set("LeftLeg", 0, -1, 0);
    this.set("LeftFoot", 0, -0.48, 0.88);
    this.set("RightUpLeg", -0.02, -1, 0);
    this.set("RightLeg", 0, -1, 0);
    this.set("RightFoot", 0, -0.48, 0.88);

    if (sit) {
      // Seated on the tea bench / reflection bench / rowboat cushion
      const w = 1;
      this.blend("LeftUpLeg", 0.08, -0.28, 0.96, w);
      this.blend("LeftLeg", 0.02, -0.92, 0.39, w);
      this.blend("LeftFoot", 0, -0.45, 0.89, w);
      this.blend("RightUpLeg", -0.08, -0.28, 0.96, w);
      this.blend("RightLeg", -0.02, -0.92, 0.39, w);
      this.blend("RightFoot", 0, -0.45, 0.89, w);

      if (sit === "tea") {
        const sip = Math.sin(elapsed * 1.3 + phase);
        this.blend("Spine2", 0, 0.99, 0.12, 1);
        this.blend("Neck", 0, 1, 0.05, 1);
        this.blend("Head", 0, 0.99, 0.1 + sip * 0.015, 1);
        this.blend("LeftArm", armOut + 0.06, -0.86, 0.36, 1);
        this.blend("LeftForeArm", 0.24, -0.8, 0.55, 1);
        this.blend("RightArm", -0.34, -0.66, 0.66, 1);
        this.blend("RightForeArm", 0.4, 0.26 + sip * 0.05, 0.88, 1);
      } else if (sit === "row") {
        const stroke = Math.sin(elapsed * 3.4 + phase);
        this.blend("Spine2", 0, 0.985, 0.17 - stroke * 0.06, 1);
        this.blend("LeftArm", 0.26, -0.56, 0.79, 1);
        this.blend("LeftForeArm", 0.08, -0.5 + stroke * 0.12, 0.86, 1);
        this.blend("RightArm", -0.26, -0.56, 0.79, 1);
        this.blend("RightForeArm", -0.08, -0.5 + stroke * 0.12, 0.86, 1);
      } else {
        // reflection: hands resting, gazing at the horizon
        const sway = Math.sin(elapsed * 0.9 + phase) * 0.012;
        this.blend("Spine2", 0, 1, 0.05 + sway, 1);
        this.blend("Head", 0, 1, 0.06, 1);
        this.blend("LeftArm", armOut + 0.04, -0.86, 0.4, 1);
        this.blend("LeftForeArm", 0.24, -0.8, 0.55, 1);
        this.blend("RightArm", -armOut - 0.04, -0.86, 0.4, 1);
        this.blend("RightForeArm", -0.24, -0.8, 0.55, 1);
      }
    } else if (moving) {
      // walk cycle
      const s = Math.sin(elapsed * 11.5 + phase);
      const aL = 0.42 * s;
      const kbL = 0.18 + 0.5 * Math.max(0, -s);
      const sR = -s;
      const aR = 0.42 * sR;
      const kbR = 0.18 + 0.5 * Math.max(0, -sR);
      this.blend("Spine2", 0, 0.995, 0.08, 1);
      this.blend("LeftUpLeg", 0.02, -Math.cos(aL), Math.sin(aL), 1);
      this.blend("LeftLeg", 0, -Math.cos(aL - kbL), Math.sin(aL - kbL), 1);
      this.blend("RightUpLeg", -0.02, -Math.cos(aR), Math.sin(aR), 1);
      this.blend("RightLeg", 0, -Math.cos(aR - kbR), Math.sin(aR - kbR), 1);
      this.blend("LeftArm", armOut, -0.93, -0.34 * s, 1);
      this.blend("LeftForeArm", 0.26, -0.9, 0.14 + 0.3 * Math.max(0, -s), 1);
      this.blend("RightArm", -armOut, -0.93, 0.34 * s, 1);
      this.blend("RightForeArm", -0.26, -0.9, 0.14 + 0.3 * Math.max(0, s), 1);
    }

    // ── idle wave (emote) : raised right arm swinging side to side ─────────
    if (waving && !sit) {
      const wv = Math.sin(elapsed * 13 + phase * 0.37);
      this.blend("Spine2", 0.03, 1, 0.02, 1);
      this.blend("Head", 0.05, 1, 0.03, 1);
      this.blend("RightArm", -0.92, 0.42, 0.06, 1);
      this.blend("RightForeArm", -0.52 + wv * 0.3, 0.86, 0.12, 1);
    }

    // ── fishing: fishing.js drives rightArm.rotation.x → raise right arm ───
    if (armLockAngle !== null && !sit) {
      const a = Math.min(1.9, Math.max(0, armLockAngle));
      const dirY = -Math.cos(a);
      const dirZ = Math.sin(a);
      this.blend("RightArm", -0.2, dirY, dirZ, 1);
      this.blend("RightForeArm", -0.14, dirY, dirZ, 1);
    }

    for (const name of BONE_ORDER) this.aim(name);
  }
}

function tuneExplorerModel(model) {
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    // skinned bounds are computed from the rest pose; the puppet stays inside it
    // but disable culling so grounding offsets never pop the character out
    node.frustumCulled = false;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat) continue;
      // sharper texture sampling at grazing angles (hat brim, boots) on desktop GPUs
      for (const key of ["map", "normalMap", "roughnessMap", "metalnessMap"]) {
        if (mat[key]) mat[key].anisotropy = Math.max(mat[key].anisotropy || 1, 4);
      }
    }
  });
}

/**
 * Loads the rigged explorer GLB once. Returns a prototype record used to clone
 * a fresh skeleton per avatar, or null when the model cannot be loaded (the
 * caller then keeps the procedural avatar from avatar.js).
 */
export async function loadExplorerPrototype() {
  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_DECODER_PATH);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  try {
    const gltf = await loader.loadAsync(EXPLORER_MODEL_URL);
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const rawHeight = box.max.y - box.min.y;
    if (!Number.isFinite(rawHeight) || rawHeight < 0.2) {
      throw new Error(`unexpected explorer bounds (height ${rawHeight})`);
    }
    tuneExplorerModel(scene);
    let skinnedVerts = 0;
    scene.traverse((node) => {
      if (node.isSkinnedMesh) skinnedVerts += node.geometry?.attributes?.position?.count || 0;
    });
    return {
      scene,
      rawHeight,
      // lift so the soles rest exactly on local y = 0 whatever the export bounds
      groundOffset: -box.min.y,
      skinnedVerts,
      bounds: box
    };
  } catch (err) {
    console.warn(
      "[little-island] Explorer character GLB failed to load; keeping the procedural avatar.",
      err?.message || err
    );
    return null;
  } finally {
    try {
      draco.dispose();
    } catch {
      // ignore decoder teardown issues
    }
  }
}

/**
 * Creates one explorer avatar rig from the loaded prototype.
 * Accepts the same options object as createAvatarRig() in avatar.js.
 */
export function createExplorerAvatarRig(prototype, { shirtColor = "#e9f1d5", nickname = "", showNametag = false } = {}) {
  const root = new THREE.Group();
  const visualRoot = new THREE.Group();
  visualRoot.scale.setScalar(EXPLORER_SCALE);
  root.add(visualRoot);

  const model = cloneSkinned(prototype.scene);
  model.position.y += prototype.groundOffset;
  visualRoot.add(model);

  const puppet = new MixamoPuppet(model);
  const height = prototype.rawHeight * EXPLORER_SCALE;

  let nametag = null;
  if (showNametag) {
    nametag = createNametagSprite(nickname);
    nametag.sprite.position.y = height + 0.34;
    root.add(nametag.sprite);
  }
  const bubble = createSpeechBubbleSprite(showNametag ? height + 1.1 : height + 0.62);
  root.add(bubble.sprite);

  // Fishing rod mount. fishing.js parents the rod to `rightArm` and swings
  // `rightArm.rotation.x`; we keep the mount glued to the right palm.
  const rightArm = new THREE.Group();
  rightArm.name = "rightArmMount";
  root.add(rightArm);

  // Proxy limbs mirroring the procedural rig's [leg, arm] objects. Phase D
  // activities (tea / reflection / rowing) write their seated pose into these
  // rotations; animatePose() consumes them once and turns them into real bone
  // poses, then zeroes them so no stale pose leaks back into normal play.
  const limbs = [-1, 1].map((side) => ({
    side,
    leg: new THREE.Object3D(),
    arm: new THREE.Object3D()
  }));

  function consumeSitVariant() {
    let sitting = false;
    for (const limb of limbs) {
      if (limb.leg.rotation.x < -0.3) sitting = true;
    }
    let variant = null;
    if (sitting) {
      const left = limbs.find((l) => l.side === -1) || limbs[0];
      const right = limbs.find((l) => l.side === 1) || limbs[1];
      const lx = left.arm.rotation.x;
      const rx = right.arm.rotation.x;
      if (Math.abs(rx - lx) > 0.25) variant = "tea";
      else if (lx < -0.9 && rx < -0.9) variant = "row";
      else variant = "reflect";
    }
    for (const limb of limbs) {
      limb.leg.rotation.x = 0;
      limb.arm.rotation.x = 0;
      limb.arm.rotation.z = 0;
    }
    return variant;
  }

  let emoteMotionUntil = 0;
  const phase = Math.random() * Math.PI * 2;
  const _grip = new THREE.Vector3();
  const _rodoff = new THREE.Vector3();

  function setShirtColor(color) {
    // The explorer's outfit is a baked 2K texture; shirt colour only applies to
    // the procedural fallback avatar. Kept as a no-op so callers stay uniform.
    shirtColor = color;
  }

  function setNickname(name) {
    if (nametag) nametag.setLabel(name);
  }

  function showSpeechBubble(text) {
    if (!text) return;
    bubble.drawBubble(text, false);
  }

  function showEmote(emoteId) {
    const icon = EMOTE_ICONS[emoteId] || "✨";
    bubble.drawBubble(icon, true);
    emoteMotionUntil = performance.now() + 1400;
  }

  function animatePose(time, { moving = false, onGround = true, waving = false, lockRightArm = false } = {}) {
    bubble.update();
    const emoteReacting = performance.now() < emoteMotionUntil;
    const sit = consumeSitVariant();
    const isWave = (waving || emoteReacting) && !sit && !lockRightArm;
    const armLockAngle = lockRightArm ? -rightArm.rotation.x : null;

    puppet.pose({
      elapsed: time,
      phase,
      moving: moving && onGround && !sit,
      waving: isWave,
      sit,
      armLockAngle
    });

    // World-unit bounce (visualRoot is scaled, but its position is in root units)
    const bob =
      moving && onGround && !sit
        ? Math.abs(Math.sin(time * 11)) * 0.05
        : emoteReacting && !sit
          ? Math.abs(Math.sin(time * 10)) * 0.06
          : 0;
    visualRoot.position.y = bob;

    if (!lockRightArm) rightArm.rotation.set(0, 0, 0);

    // Keep the rod mount at the right palm so fishing.js's rod follows the arm
    root.updateMatrixWorld(true);
    if (puppet.gripBone) {
      puppet.gripBone.getWorldPosition(_grip);
      root.worldToLocal(_grip);
      _rodoff.copy(ROD_GRIP_OFFSET).applyEuler(rightArm.rotation);
      rightArm.position.copy(_grip).sub(_rodoff);
    }
  }

  function dispose() {
    if (nametag) {
      nametag.texture.dispose();
      nametag.material.dispose();
    }
    bubble.texture.dispose();
    bubble.material.dispose();
  }

  return {
    kind: "explorer",
    root,
    visualRoot,
    limbs,
    rightArm,
    // Seated root lifts for the explorer's leg proportions (bench seat top
    // minus pelvis-bottom height); activities.js reads these before its legacy
    // procedural defaults.
    seatLift: { tea: -0.19, reflect: -0.17, row: -0.26 },
    model,
    puppet,
    setShirtColor,
    setNickname,
    showSpeechBubble,
    showEmote,
    animatePose,
    dispose,
    info() {
      // Diagnostics: where the soles and hat top sit relative to the avatar root (y = ground)
      root.updateMatrixWorld(true);
      const rootY = new THREE.Vector3();
      root.getWorldPosition(rootY);
      let soleY = Infinity;
      let topY = -Infinity;
      for (const name of ["LeftToeBase", "RightToeBase", "LeftFoot", "RightFoot"]) {
        const bone = puppet.byShort.get(name);
        if (!bone) continue;
        bone.getWorldPosition(_grip);
        soleY = Math.min(soleY, _grip.y - rootY.y);
      }
      const topBone = puppet.byShort.get("HeadTop_End");
      if (topBone) {
        topBone.getWorldPosition(_grip);
        topY = _grip.y - rootY.y;
      }
      return {
        kind: "explorer",
        scale: EXPLORER_SCALE,
        height: Number(height.toFixed(3)),
        joints: puppet.jointCount,
        controlledBones: puppet.controlledBoneCount,
        skinnedVerts: prototype.skinnedVerts,
        soleOffset: Number.isFinite(soleY) ? Number(soleY.toFixed(3)) : null,
        topOffset: Number.isFinite(topY) ? Number(topY.toFixed(3)) : null
      };
    }
  };
}
