import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// ─────────────────────────────────────────────────────────────────────────────
// CC0 3D model library for LITTLE ISLAND.
// All .glb files are original Quaternius CC0-1.0 models (see CREDITS.md).
// Files live under assets/models/ and are served statically by Cloudflare Workers
// Assets. Loading is best-effort: if any model fails, the world builder falls back
// to its procedural prop for that key, so the island never breaks.
// ─────────────────────────────────────────────────────────────────────────────

export const MODEL_FILES = {
  tree_common_1: "assets/models/nature/tree_common_1.glb",
  tree_common_2: "assets/models/nature/tree_common_2.glb",
  tree_common_3: "assets/models/nature/tree_common_3.glb",
  tree_birch_1: "assets/models/nature/tree_birch_1.glb",
  tree_willow_1: "assets/models/nature/tree_willow_1.glb",
  palm_1: "assets/models/nature/palm_1.glb",
  palm_2: "assets/models/nature/palm_2.glb",
  palm_3: "assets/models/nature/palm_3.glb",
  bush_1: "assets/models/nature/bush_1.glb",
  bush_2: "assets/models/nature/bush_2.glb",
  bush_berries_1: "assets/models/nature/bush_berries_1.glb",
  rock_1: "assets/models/nature/rock_1.glb",
  rock_2: "assets/models/nature/rock_2.glb",
  rock_3: "assets/models/nature/rock_3.glb",
  grass_short: "assets/models/nature/grass_short.glb",
  grass_blade: "assets/models/nature/grass_blade.glb",
  wildflowers: "assets/models/nature/wildflowers.glb",
  fern: "assets/models/nature/fern.glb",
  lilypad: "assets/models/nature/lilypad.glb",
  cottage_house_1: "assets/models/village/cottage_house_1.glb",
  dock_long: "assets/models/pier/dock_long.glb",
  rowboat: "assets/models/boats/rowboat.glb"
};

export class AssetLibrary {
  constructor(prototypes) {
    this.protos = new Map();
    this.matCache = new Map();
    for (const [key, scene] of prototypes) {
      if (!scene) continue;
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      if (!Number.isFinite(box.min.x) || !Number.isFinite(box.max.x)) continue;
      this.protos.set(key, { scene, box });
    }
  }

  has(key) {
    return this.protos.has(key);
  }

  get count() {
    return this.protos.size;
  }

  get expected() {
    return Object.keys(MODEL_FILES).length;
  }

  metrics(key) {
    const p = this.protos.get(key);
    if (!p) return null;
    return {
      min: p.box.min.clone(),
      max: p.box.max.clone(),
      size: p.box.getSize(new THREE.Vector3()),
      center: p.box.getCenter(new THREE.Vector3())
    };
  }

  _resolveMaterial(mat, tint, emissive) {
    if (!mat) return mat;
    const tintHex = tint ? tint[mat.name] : null;
    const em = emissive ? emissive[mat.name] : null;
    if (!tintHex && !em) return mat;
    const key = `${mat.uuid}|${tintHex || ""}|${em ? `${em.color}|${em.intensity}` : ""}`;
    if (this.matCache.has(key)) return this.matCache.get(key);
    const m = mat.clone();
    if (tintHex) m.color.set(tintHex);
    if (em) {
      m.emissive = new THREE.Color(em.color || "#ffd27a");
      m.emissiveIntensity = em.intensity ?? 0.8;
    }
    this.matCache.set(key, m);
    return m;
  }

  _applyMaterialOverrides(model, tint, emissive) {
    if (!tint && !emissive) return;
    model.traverse((node) => {
      if (!node.isMesh) return;
      if (Array.isArray(node.material)) {
        node.material = node.material.map((m) => this._resolveMaterial(m, tint, emissive));
      } else {
        node.material = this._resolveMaterial(node.material, tint, emissive);
      }
    });
  }

  /**
   * Clone a loaded model as a Group whose local origin sits on the model's
   * bottom-centre (anchorBottom) or its original glTF origin.
   */
  instantiate(key, options = {}) {
    const proto = this.protos.get(key);
    if (!proto) return null;
    const {
      scale = 1,
      x = 0,
      y = 0,
      z = 0,
      rotX = 0,
      rotY = 0,
      rotZ = 0,
      anchorBottom = true,
      tint = null,
      emissive = null,
      castShadow = true,
      receiveShadow = true
    } = options;

    const root = new THREE.Group();
    const model = proto.scene.clone(true);
    this._applyMaterialOverrides(model, tint, emissive);
    model.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = castShadow;
        node.receiveShadow = receiveShadow;
      }
    });
    if (anchorBottom) model.position.y -= proto.box.min.y;
    root.add(model);
    root.position.set(x, y, z);
    root.rotation.set(rotX, rotY, rotZ);
    root.scale.setScalar(scale);
    root.userData.modelKey = key;
    return root;
  }

  /**
   * Extract baked (world-space) geometry parts for InstancedMesh rendering.
   * Returns [{ geometry, material, name }]. Caller owns the returned clones.
   */
  getInstancedParts(key, { tint = null, emissive = null } = {}) {
    const proto = this.protos.get(key);
    if (!proto) return [];
    const model = proto.scene.clone(true);
    model.updateMatrixWorld(true);
    const parts = [];
    model.traverse((node) => {
      if (!node.isMesh) return;
      const geo = node.geometry.clone();
      geo.applyMatrix4(node.matrixWorld);
      geo.computeBoundingSphere();
      const material = Array.isArray(node.material)
        ? this._resolveMaterial(node.material[0], tint, emissive)
        : this._resolveMaterial(node.material, tint, emissive);
      parts.push({ geometry: geo, material, name: node.material?.name || "mat" });
    });
    return parts;
  }
}

export async function loadIslandAssets() {
  const loader = new GLTFLoader();
  const entries = await Promise.all(
    Object.entries(MODEL_FILES).map(async ([key, url]) => {
      try {
        const gltf = await loader.loadAsync(url);
        return [key, gltf.scene];
      } catch (err) {
        console.warn(`[little-island] GLB load failed for ${key}; using fallback.`, err?.message || err);
        return [key, null];
      }
    })
  );
  return new AssetLibrary(new Map(entries));
}
