import * as THREE from "three";
import { getGroundHeight, getIslandTerrainHeight, WORLD_ANCHORS } from "./world.js";

// Phase D cozy activities: Tea bench, Reflection vista, 6-plot Farm, Island Rowboat.
// Uses emissive/basic materials only — keeps total THREE.PointLight count at 2.

export const FARM_STORAGE_KEY = "little_island_farm_v1";
export const REFLECTION_NOTE_KEY = "little_island_reflection_note_v1";
export const FARM_GROW_MS = 30000;

export const CROPS = {
  strawberry: {
    id: "strawberry",
    name: "딸기",
    en: "Strawberry",
    icon: "🍓",
    itemId: "strawberry"
  },
  herb: {
    id: "herb",
    name: "허브",
    en: "Herb",
    icon: "🌿",
    itemId: "garden_herb"
  },
  sunflower: {
    id: "sunflower",
    name: "해바라기",
    en: "Sunflower",
    icon: "🌻",
    itemId: "sunflower"
  }
};
export const CROP_ORDER = ["strawberry", "herb", "sunflower"];

const WATER_Y = -0.25;
const ROW_RX = 27.9;
const ROW_RZ = 23.2;
const ROW_SPEED = 0.19; // rad/s -> ~33s full lap
const PLOT_COLS = [-0.94, 0, 0.94];
const PLOT_ROWS = [-0.47, 0.47];

function lerpAngle(current, target, factor) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

function makeSteamTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,0.92)");
  grad.addColorStop(0.45, "rgba(255,252,244,0.42)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createActivities({
  scene,
  camera,
  avatar,
  localRig,
  store,
  assets = null,
  onMessage,
  registerSpot,
  registerSolid
}) {
  const stdMat = (color, roughness = 0.9, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  function addBox(parent, size, position, material, cast = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const woodDark = stdMat("#8c6547", 0.92);
  const woodWarm = stdMat("#b9895f", 0.88);
  const woodLight = stdMat("#dfc39a", 0.86);
  const woodTrim = stdMat("#e7dbc2", 0.9);
  const leafDark = stdMat("#4f8f57", 0.86);
  const leafMid = stdMat("#62a566", 0.86);
  const leafLight = stdMat("#82c47c", 0.84);

  // ---------------------------------------------------------------------------
  // 1. 🍵 TEA TERRACE (cottage bench)
  // ---------------------------------------------------------------------------
  const tbAnchor = WORLD_ANCHORS.teaBench;
  const tbY = getIslandTerrainHeight(tbAnchor.x, tbAnchor.z);
  const teaGroup = new THREE.Group();
  teaGroup.position.set(tbAnchor.x, tbY, tbAnchor.z);
  teaGroup.rotation.y = tbAnchor.rotY;
  scene.add(teaGroup);

  // Lacquered wooden tray resting on the bench seat
  const tray = addBox(teaGroup, [0.68, 0.035, 0.36], [0.3, 0.535, 0.02], stdMat("#cf9f6d", 0.8));
  addBox(teaGroup, [0.68, 0.055, 0.03], [0.3, 0.55, -0.165], stdMat("#a9774b", 0.82), false);
  addBox(teaGroup, [0.68, 0.055, 0.03], [0.3, 0.55, 0.205], stdMat("#a9774b", 0.82), false);
  addBox(teaGroup, [0.03, 0.055, 0.36], [0.655, 0.55, 0.02], stdMat("#a9774b", 0.82), false);
  addBox(teaGroup, [0.03, 0.055, 0.36], [-0.055, 0.55, 0.02], stdMat("#a9774b", 0.82), false);

  // Porcelain teapot
  const porcelain = stdMat("#fbf6ea", 0.35, { emissive: "#fff3d8", emissiveIntensity: 0.08 });
  const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), porcelain);
  teapot.position.set(0.14, 0.64, 0.01);
  teapot.scale.set(1.05, 0.88, 1.05);
  teapot.castShadow = true;
  teaGroup.add(teapot);
  const potLid = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), stdMat("#d8b485", 0.6));
  potLid.position.set(0.14, 0.745, 0.01);
  teaGroup.add(potLid);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.038, 0.16, 8), porcelain);
  spout.position.set(0.275, 0.66, 0.01);
  spout.rotation.z = -0.95;
  teaGroup.add(spout);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.016, 6, 14, Math.PI * 1.2), porcelain);
  handle.position.set(0.02, 0.64, 0.01);
  handle.rotation.z = Math.PI * 0.42;
  teaGroup.add(handle);

  // Two steaming cups
  const cupMat = stdMat("#fffaf0", 0.4, { emissive: "#fff1d2", emissiveIntensity: 0.06 });
  const teaMat = stdMat("#b57a3d", 0.5);
  const cupPositions = [
    [0.47, -0.075],
    [0.5, 0.1]
  ];
  for (const [cx, cz] of cupPositions) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.075, 12), cupMat);
    cup.position.set(cx, 0.59, cz);
    cup.castShadow = true;
    teaGroup.add(cup);
    const teaSurface = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), teaMat);
    teaSurface.rotation.x = -Math.PI / 2;
    teaSurface.position.set(cx, 0.629, cz);
    teaGroup.add(teaSurface);
  }
  // A tiny folded linen napkin
  addBox(teaGroup, [0.16, 0.022, 0.13], [0.32, 0.565, 0.11], stdMat("#f3d9c4", 0.9), false);

  // Subtle rising steam sprites (visible during tea time)
  const steamTex = makeSteamTexture();
  const steamGroup = new THREE.Group();
  steamGroup.visible = false;
  teaGroup.add(steamGroup);
  const steamParticles = [];
  const steamSources = [
    [0.28, 0.72, 0.01],
    [0.47, 0.66, -0.075],
    [0.5, 0.66, 0.1],
    [0.14, 0.78, 0.01]
  ];
  for (let i = 0; i < 12; i++) {
    const src = steamSources[i % steamSources.length];
    const mat = new THREE.SpriteMaterial({
      map: steamTex,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(src[0], src[1], src[2]);
    steamGroup.add(sprite);
    steamParticles.push({
      sprite,
      baseX: src[0] + (i % 2 === 0 ? 0.02 : -0.02),
      baseY: src[1],
      baseZ: src[2],
      phase: i / 12,
      drift: 0.06 + (i % 3) * 0.02
    });
  }

  // ---------------------------------------------------------------------------
  // 2. 🌅 REFLECTION BENCH (lighthouse hill, overlooking the sea)
  // ---------------------------------------------------------------------------
  const rbAnchor = WORLD_ANCHORS.reflectBench;
  const rbY = getIslandTerrainHeight(rbAnchor.x, rbAnchor.z);
  const reflectGroup = new THREE.Group();
  reflectGroup.position.set(rbAnchor.x, rbY, rbAnchor.z);
  reflectGroup.rotation.y = rbAnchor.rotY;
  scene.add(reflectGroup);

  addBox(reflectGroup, [1.72, 0.12, 0.56], [0, 0.46, 0], woodWarm);
  addBox(reflectGroup, [1.72, 0.44, 0.1], [0, 0.8, -0.26], woodWarm).rotation.x = -0.12;
  addBox(reflectGroup, [1.6, 0.1, 0.06], [0, 0.98, -0.295], woodLight, false).rotation.x = -0.12;
  for (const sx of [-0.8, 0.8]) {
    addBox(reflectGroup, [0.1, 0.62, 0.56], [sx, 0.3, 0], woodDark);
    addBox(reflectGroup, [0.12, 0.08, 0.6], [sx, 0.64, 0], woodLight);
  }
  addBox(reflectGroup, [1.56, 0.14, 0.06], [0, 0.16, 0.24], woodDark, false);
  // Small folded throw blanket for coziness
  addBox(reflectGroup, [0.5, 0.07, 0.4], [-0.5, 0.55, 0.02], stdMat("#e9c7b8", 0.92), false);
  registerSolid?.({ x: rbAnchor.x, z: rbAnchor.z, r: 0.86, label: "bench" });
  registerSpot?.({
    id: "reflect_bench",
    name: "the lighthouse view bench",
    x: rbAnchor.x,
    z: rbAnchor.z,
    radius: 2.75,
    action: "reflect",
    promptLabel: "REST"
  });
  const reflectRing = new THREE.Mesh(
    new THREE.RingGeometry(0.98, 1.12, 32),
    new THREE.MeshBasicMaterial({
      color: "#ffe7c2",
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.44
    })
  );
  reflectRing.rotation.x = -Math.PI / 2;
  reflectRing.position.set(rbAnchor.x, rbY + 0.05, rbAnchor.z);
  scene.add(reflectRing);
  const pulseRings = [reflectRing];

  // ---------------------------------------------------------------------------
  // 3. 🌱 6-PLOT GARDEN BED (near cottage path)
  // ---------------------------------------------------------------------------
  const fbAnchor = WORLD_ANCHORS.farmBed;
  const fbY = getIslandTerrainHeight(fbAnchor.x, fbAnchor.z);
  const farmGroup = new THREE.Group();
  farmGroup.position.set(fbAnchor.x, fbY - 0.02, fbAnchor.z);
  farmGroup.rotation.y = fbAnchor.rotY;
  scene.add(farmGroup);

  const frameWood = stdMat("#a97c52", 0.9);
  const frameDark = stdMat("#86603f", 0.92);
  // Frame rails
  addBox(farmGroup, [3.12, 0.24, 0.14], [0, 0.1, -0.97], frameWood);
  addBox(farmGroup, [3.12, 0.24, 0.14], [0, 0.1, 0.97], frameWood);
  addBox(farmGroup, [0.14, 0.24, 2.08], [-1.49, 0.1, 0], frameDark);
  addBox(farmGroup, [0.14, 0.24, 2.08], [1.49, 0.1, 0], frameDark);
  // Corner posts + top caps
  for (const px of [-1.49, 1.49]) {
    for (const pz of [-0.97, 0.97]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.38, 8), frameDark);
      post.position.set(px, 0.18, pz);
      post.castShadow = true;
      farmGroup.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), woodLight);
      cap.position.set(px, 0.38, pz);
      cap.scale.y = 0.5;
      farmGroup.add(cap);
    }
  }
  // Tiny watering can on the front-right corner
  const canGroup = new THREE.Group();
  canGroup.position.set(1.78, 0.05, 0.9);
  const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 10), stdMat("#8fb6b0", 0.5));
  canBody.position.y = 0.1;
  canBody.castShadow = true;
  canGroup.add(canBody);
  const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.2, 7), stdMat("#8fb6b0", 0.5));
  canSpout.position.set(-0.14, 0.15, 0);
  canSpout.rotation.z = 0.9;
  canGroup.add(canSpout);
  const canHandle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.016, 6, 12, Math.PI), stdMat("#8fb6b0", 0.5));
  canHandle.position.set(0.02, 0.2, 0);
  canGroup.add(canHandle);
  farmGroup.add(canGroup);

  const soilMat = stdMat("#6f4d39", 0.98);
  const soilTopMat = stdMat("#835b42", 0.98);

  function buildSprout() {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.3, 6), leafMid);
    stem.position.y = 0.15;
    g.add(stem);
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), leafLight);
      leaf.scale.set(1.5, 0.32, 0.72);
      leaf.position.set(side * 0.085, 0.27, 0);
      leaf.rotation.z = side * 0.55;
      leaf.castShadow = true;
      g.add(leaf);
    }
    return g;
  }

  function buildStrawberryPlant() {
    const g = new THREE.Group();
    const bushPos = [
      [0, 0.16, 0, 0.17],
      [-0.14, 0.13, 0.06, 0.13],
      [0.15, 0.13, -0.05, 0.12],
      [0.02, 0.12, 0.15, 0.11]
    ];
    for (const [x, y, z, r] of bushPos) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafDark);
      bush.position.set(x, y, z);
      bush.scale.y = 0.8;
      bush.castShadow = true;
      g.add(bush);
    }
    const berryMat = stdMat("#e5485d", 0.55, { emissive: "#a51f33", emissiveIntensity: 0.12 });
    const berryPos = [
      [0.16, 0.1, 0.14],
      [-0.17, 0.09, -0.04],
      [0.04, 0.08, -0.17],
      [-0.03, 0.12, 0.19]
    ];
    for (const [x, y, z] of berryPos) {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 7), berryMat);
      berry.position.set(x, y, z);
      berry.scale.set(0.9, 1.15, 0.9);
      g.add(berry);
    }
    for (const [x, y, z] of [
      [-0.09, 0.28, 0.08],
      [0.12, 0.27, -0.09]
    ]) {
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), stdMat("#fff6e8", 0.5));
      bloom.position.set(x, y, z);
      g.add(bloom);
    }
    return g;
  }

  function buildHerbPlant() {
    const g = new THREE.Group();
    const stemMat = stdMat("#5f9a55", 0.86);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const r = 0.05 + (i % 2) * 0.07;
      const h = 0.3 + (i % 3) * 0.06;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, h, 6), stemMat);
      stem.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
      stem.rotation.z = Math.cos(a) * 0.16;
      stem.rotation.x = -Math.sin(a) * 0.16;
      g.add(stem);
      const tuft = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.085 + (i % 2) * 0.02, 1),
        i % 2 === 0 ? leafLight : leafMid
      );
      tuft.position.set(Math.cos(a) * (r + 0.04), h + 0.02, Math.sin(a) * (r + 0.04));
      tuft.scale.y = 0.85;
      tuft.castShadow = true;
      g.add(tuft);
    }
    return g;
  }

  function buildSunflowerPlant() {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, 0.64, 7), stdMat("#5f9a55", 0.86));
    stem.position.y = 0.32;
    stem.castShadow = true;
    g.add(stem);
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), leafMid);
      leaf.scale.set(1.5, 0.28, 0.8);
      leaf.position.set(side * 0.11, 0.3 + side * 0.05, 0.02);
      leaf.rotation.z = side * 0.5;
      g.add(leaf);
    }
    const head = new THREE.Group();
    head.position.set(0, 0.72, 0.03);
    head.rotation.x = 0.35;
    g.add(head);
    const center = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 9), stdMat("#6b4a2f", 0.85));
    center.scale.z = 0.42;
    center.castShadow = true;
    head.add(center);
    const petalMat = stdMat("#f6c945", 0.6, { emissive: "#d99a12", emissiveIntensity: 0.1 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.17, 5), petalMat);
      petal.position.set(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0);
      petal.rotation.z = a - Math.PI / 2;
      head.add(petal);
    }
    return g;
  }

  const farm = { plots: [null, null, null, null, null, null], seed: "strawberry" };
  const plotVisuals = [];

  function loadFarm() {
    try {
      const raw = window.localStorage.getItem(FARM_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.plots) && parsed.plots.length === 6) {
        farm.plots = parsed.plots.map((p) => {
          if (!p || typeof p.crop !== "string" || !CROPS[p.crop]) return null;
          if (!Number.isFinite(p.plantedAt)) return null;
          return { crop: p.crop, plantedAt: p.plantedAt };
        });
      }
      if (typeof parsed?.seed === "string" && CROPS[parsed.seed]) farm.seed = parsed.seed;
    } catch {
      // Ignore corrupted local farm state
    }
  }

  function saveFarm() {
    try {
      window.localStorage.setItem(
        FARM_STORAGE_KEY,
        JSON.stringify({ plots: farm.plots, seed: farm.seed })
      );
    } catch {
      // Ignore storage errors
    }
  }

  for (let i = 0; i < 6; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const lx = PLOT_COLS[col];
    const lz = PLOT_ROWS[row];
    const cosR = Math.cos(fbAnchor.rotY);
    const sinR = Math.sin(fbAnchor.rotY);
    const wx = fbAnchor.x + lx * cosR + lz * sinR;
    const wz = fbAnchor.z - lx * sinR + lz * cosR;
    const yOff = getIslandTerrainHeight(wx, wz) - fbY;

    const plotRoot = new THREE.Group();
    plotRoot.position.set(lx, yOff, lz);
    farmGroup.add(plotRoot);

    addBox(plotRoot, [0.86, 0.08, 0.86], [0, 0.04, 0], soilMat, false);
    addBox(plotRoot, [0.78, 0.022, 0.78], [0, 0.088, 0], soilTopMat, false);

    const plantRoot = new THREE.Group();
    plantRoot.position.set(0, 0.085, 0);
    plotRoot.add(plantRoot);

    const sprout = buildSprout();
    sprout.visible = false;
    plantRoot.add(sprout);
    const mature = {
      strawberry: buildStrawberryPlant(),
      herb: buildHerbPlant(),
      sunflower: buildSunflowerPlant()
    };
    for (const key of CROP_ORDER) {
      mature[key].visible = false;
      plantRoot.add(mature[key]);
    }
    plotVisuals.push({ sprout, mature });
  }
  registerSolid?.({ x: fbAnchor.x, z: fbAnchor.z, r: 1.45, label: "garden bed" });
  registerSpot?.({
    id: "farm_bed",
    name: "the cottage garden bed",
    x: fbAnchor.x,
    z: fbAnchor.z,
    radius: 3.3,
    action: "farm",
    promptLabel: "FARM"
  });
  loadFarm();

  // ---------------------------------------------------------------------------
  // 4. 🚣 ISLAND ROWBOAT (moored beside the pier, gentle perimeter cruise)
  // ---------------------------------------------------------------------------
  const moor = WORLD_ANCHORS.rowMooring;
  const boat = new THREE.Group();
  scene.add(boat);

  const hullMat = stdMat("#8c5c39", 0.9);
  const hullTrim = stdMat("#b68155", 0.86);
  const hasRowboatGlb = Boolean(assets && assets.has("rowboat"));
  if (hasRowboatGlb) {
    // CC0 Quaternius rowboat hull (recolored warm timber), seated so rim ≈ 0.48
    const hullModel = assets.instantiate("rowboat", {
      scale: 0.34,
      x: 0,
      y: -0.2,
      z: -0.04,
      anchorBottom: true,
      tint: { DarkWood: "#8a5a35", Wood: "#b47a4a" }
    });
    boat.add(hullModel);
  } else {
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.68, 2.7, 12), hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(1.06, 1, 0.56);
    hull.position.y = 0.14;
    hull.castShadow = true;
    hull.receiveShadow = true;
    boat.add(hull);

    const boatFloor = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 2.05), hullTrim);
    boatFloor.position.y = 0.24;
    boatFloor.receiveShadow = true;
    boat.add(boatFloor);
  }

  if (!hasRowboatGlb) {
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 2.32), woodTrim);
      rail.position.set(side * 0.72, 0.41, 0);
      rail.castShadow = true;
      boat.add(rail);
    }
  }
  // Cozy wooden bench seats across the hull
  for (const bz of [-0.42, 0.36]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.09, 0.34), woodTrim);
    seat.position.set(0, 0.385, bz);
    seat.castShadow = true;
    boat.add(seat);
  }
  // Bow post & emissive lantern (no extra PointLight)
  const bowPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.56, 7), hullMat);
  bowPost.position.set(0, 0.62, 1.2);
  boat.add(bowPost);
  const bowLantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 10, 8),
    stdMat("#fff1c1", 0.3, { emissive: "#ffc966", emissiveIntensity: 1.35 })
  );
  bowLantern.position.set(0, 0.94, 1.2);
  boat.add(bowLantern);
  // Tail stripe accent across the stern
  const sternBand = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.08, 0.06),
    stdMat("#d46653", 0.8, { emissive: "#8f2e21", emissiveIntensity: 0.14 })
  );
  sternBand.position.set(0, 0.42, -1.36);
  boat.add(sternBand);
  if (!hasRowboatGlb) {
    const sternBoard = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.46, 0.1), hullTrim);
    sternBoard.position.set(0, 0.3, -1.3);
    sternBoard.rotation.x = 0.12;
    sternBoard.castShadow = true;
    boat.add(sternBoard);
    addBox(sternBoard, [1.2, 0.09, 0.14], [0, 0.24, -0.02], woodTrim);
    const bowBoard = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.4, 0.1), hullTrim);
    bowBoard.position.set(0, 0.31, 1.3);
    bowBoard.rotation.x = -0.14;
    bowBoard.castShadow = true;
    boat.add(bowBoard);
  }

  const rowOars = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.7, 0.43, 0.02);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.45, 6), woodTrim);
    shaft.rotation.z = side * (Math.PI / 2 - 0.32);
    shaft.position.set(side * 0.52, -0.16, 0);
    shaft.castShadow = true;
    pivot.add(shaft);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.14), hullTrim);
    blade.rotation.z = side * (Math.PI / 2 - 0.32);
    blade.position.set(side * 1.15, -0.36, 0);
    pivot.add(blade);
    boat.add(pivot);
    rowOars.push({ pivot, side });
  }
  boat.position.set(moor.x, WATER_Y + 0.06, moor.z);
  boat.rotation.y = 0.4;

  registerSpot?.({
    id: "row_boat",
    name: "the rowboat at the pier",
    x: 6.2,
    z: 23.5,
    radius: 2.5,
    action: "row",
    promptLabel: "ROW"
  });
  const rowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.65, 24),
    new THREE.MeshBasicMaterial({
      color: "#bfeef0",
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.5
    })
  );
  rowRing.rotation.x = -Math.PI / 2;
  rowRing.position.set(6.2, WORLD_ANCHORS.pier.deckY + 0.045, 23.5);
  scene.add(rowRing);
  pulseRings.push(rowRing);

  // ---------------------------------------------------------------------------
  // State & DOM
  // ---------------------------------------------------------------------------
  let mode = null; // null | "tea" | "reflect" | "row"
  let farmOpen = false;
  const preMode = { x: 0, z: 0, rotY: 0 };

  const teaPanel = document.querySelector("#tea-panel");
  const teaTimerEl = document.querySelector("#tea-timer");
  const teaAmbientEl = document.querySelector("#tea-ambient");
  const teaStandBtn = document.querySelector("#tea-stand-btn");
  const teaDurBtns = Array.from(document.querySelectorAll(".tea-dur-btn"));

  const reflectBar = document.querySelector("#reflect-bar");
  const reflectInput = document.querySelector("#reflect-input");
  const reflectExitBtn = document.querySelector("#reflect-exit-btn");

  const farmPanel = document.querySelector("#farm-panel");
  const farmCloseBtn = document.querySelector("#farm-close-btn");
  const farmSeedsEl = document.querySelector("#farm-seeds");
  const farmPlotsEl = document.querySelector("#farm-plots");

  const rowBar = document.querySelector("#row-bar");
  const rowStopBtn = document.querySelector("#row-stop-btn");

  let tea = { durationMin: 5, remaining: 300, done: false };
  const row = {
    active: false,
    a: 0,
    traveled: 0,
    blend: 0
  };

  function savePreMode() {
    preMode.x = avatar.position.x;
    preMode.z = avatar.position.z;
    preMode.rotY = avatar.rotation.y;
  }

  function restorePreMode() {
    avatar.position.set(preMode.x, getGroundHeight(preMode.x, preMode.z), preMode.z);
    avatar.rotation.y = preMode.rotY;
  }

  function applySitPose(variant) {
    for (const limb of localRig.limbs) {
      limb.leg.rotation.x = -1.36;
      if (variant === "tea") {
        limb.arm.rotation.x = limb.side === 1 ? -1.02 : -0.56;
        limb.arm.rotation.z = 0.05 * limb.side;
      } else if (variant === "row") {
        limb.arm.rotation.x = -1.12 + Math.sin(performance.now() * 0.004 + limb.side) * 0.08;
        limb.arm.rotation.z = 0.08 * limb.side;
      } else {
        limb.arm.rotation.x = -0.52;
        limb.arm.rotation.z = 0.05 * limb.side;
      }
    }
  }

  // ---- Tea ----
  function formatClock(totalSec) {
    const s = Math.max(0, Math.ceil(totalSec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function syncTeaUi() {
    if (teaTimerEl) teaTimerEl.textContent = formatClock(tea.remaining);
    if (teaAmbientEl) {
      teaAmbientEl.textContent = tea.done
        ? "🍵 차가 다 식었어요. 마음은 따뜻해졌나요? 언제든 일어나요."
        : "따뜻한 차 한 잔, 바람 소리를 들으며 잠시 쉬어가요.";
    }
    for (const btn of teaDurBtns) {
      btn.classList.toggle("active", Number(btn.dataset.min) === tea.durationMin);
    }
  }

  function startTea() {
    if (mode) return;
    savePreMode();
    mode = "tea";
    document.body.classList.add("tea-mode");
    avatar.position.set(tbAnchor.x, tbY + (localRig.seatLift?.tea ?? 0.4), tbAnchor.z);
    avatar.rotation.y = tbAnchor.rotY;
    steamGroup.visible = true;
    tea = { durationMin: 5, remaining: 300, done: false };
    syncTeaUi();
    teaPanel?.classList.add("open");
  }

  function endTea() {
    if (mode !== "tea") return;
    mode = null;
    document.body.classList.remove("tea-mode");
    teaPanel?.classList.remove("open");
    steamGroup.visible = false;
    restorePreMode();
    onMessage?.("🍵 좋은 휴식이었어요. 다시 산책을 이어가요!", 2400);
  }

  for (const btn of teaDurBtns) {
    btn.addEventListener("click", () => {
      if (mode !== "tea") return;
      const mins = Number(btn.dataset.min) === 10 ? 10 : 5;
      tea = { durationMin: mins, remaining: mins * 60, done: false };
      syncTeaUi();
      onMessage?.(`🍵 ${mins}분 동안 천천히 차를 즐겨봐요.`, 2200);
    });
  }
  teaStandBtn?.addEventListener("click", endTea);

  // ---- Reflection ----
  function loadReflectionNote() {
    try {
      return window.localStorage.getItem(REFLECTION_NOTE_KEY) || "";
    } catch {
      return "";
    }
  }

  function saveReflectionNote(value) {
    try {
      window.localStorage.setItem(REFLECTION_NOTE_KEY, value);
    } catch {
      // Ignore storage errors
    }
  }

  reflectInput?.addEventListener("input", () => {
    const cleaned = reflectInput.value.replace(/[\r\n]+/g, " ").slice(0, 120);
    if (cleaned !== reflectInput.value) reflectInput.value = cleaned;
    saveReflectionNote(cleaned);
  });

  function startReflect() {
    if (mode) return;
    savePreMode();
    mode = "reflect";
    document.body.classList.add("contemplating");
    avatar.position.set(rbAnchor.x, rbY + (localRig.seatLift?.reflect ?? 0.44), rbAnchor.z);
    avatar.rotation.y = rbAnchor.rotY;
    if (reflectInput) reflectInput.value = loadReflectionNote();
    reflectBar?.classList.add("open");
  }

  function endReflect() {
    if (mode !== "reflect") return;
    mode = null;
    document.body.classList.remove("contemplating");
    reflectBar?.classList.remove("open");
    reflectInput?.blur();
    restorePreMode();
    onMessage?.("🌅 바다를 바라보는 시간이었어요.", 2400);
  }
  reflectExitBtn?.addEventListener("click", endReflect);

  // ---- Farm ----
  let farmUiTimer = 0;

  function plotStatus(i) {
    const p = farm.plots[i];
    if (!p || !p.crop || !CROPS[p.crop]) return { state: "empty" };
    const elapsed = Date.now() - p.plantedAt;
    if (elapsed >= FARM_GROW_MS) {
      return { state: "ready", crop: CROPS[p.crop], progress: 1 };
    }
    return {
      state: "growing",
      crop: CROPS[p.crop],
      progress: Math.max(0, elapsed / FARM_GROW_MS),
      remainingSec: Math.max(1, Math.ceil((FARM_GROW_MS - elapsed) / 1000))
    };
  }

  function buildFarmUi() {
    if (farmSeedsEl) {
      farmSeedsEl.innerHTML = "";
      for (const cropId of CROP_ORDER) {
        const c = CROPS[cropId];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "farm-seed-btn";
        btn.dataset.crop = cropId;
        btn.textContent = `${c.icon} ${c.name}`;
        btn.addEventListener("click", () => {
          farm.seed = cropId;
          saveFarm();
          renderFarmPanel();
        });
        farmSeedsEl.appendChild(btn);
      }
    }
    if (farmPlotsEl) {
      farmPlotsEl.innerHTML = "";
      for (let i = 0; i < 6; i++) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "farm-plot";
        btn.dataset.index = String(i);
        btn.innerHTML =
          '<span class="farm-plot-icon">🟫</span>' +
          '<span class="farm-plot-label">빈 밭</span>' +
          '<span class="farm-plot-bar"><i></i></span>';
        btn.addEventListener("click", () => handlePlotClick(i));
        farmPlotsEl.appendChild(btn);
      }
    }
  }

  function renderFarmPanel() {
    if (farmSeedsEl) {
      for (const btn of farmSeedsEl.querySelectorAll(".farm-seed-btn")) {
        btn.classList.toggle("active", btn.dataset.crop === farm.seed);
      }
    }
    if (!farmPlotsEl) return;
    const plotBtns = farmPlotsEl.querySelectorAll(".farm-plot");
    for (let i = 0; i < plotBtns.length; i++) {
      const btn = plotBtns[i];
      const st = plotStatus(i);
      const iconEl = btn.querySelector(".farm-plot-icon");
      const labelEl = btn.querySelector(".farm-plot-label");
      const barEl = btn.querySelector(".farm-plot-bar i");
      btn.classList.remove("empty", "growing", "ready");
      btn.classList.add(st.state);
      if (st.state === "empty") {
        iconEl.textContent = "🟫";
        labelEl.textContent = "빈 밭 · 심기";
        barEl.style.width = "0%";
      } else if (st.state === "growing") {
        iconEl.textContent = st.crop.icon;
        labelEl.textContent = `자라는 중 · ${st.remainingSec}s`;
        barEl.style.width = `${Math.round(st.progress * 100)}%`;
      } else {
        iconEl.textContent = st.crop.icon;
        labelEl.textContent = `${st.crop.name} · 수확!`;
        barEl.style.width = "100%";
      }
    }
  }

  function handlePlotClick(i) {
    const st = plotStatus(i);
    if (st.state === "empty") {
      farm.plots[i] = { crop: farm.seed, plantedAt: Date.now() };
      saveFarm();
      const c = CROPS[farm.seed];
      onMessage?.(`🌱 ${c.icon} ${c.name} 씨앗을 심었어요! 30초 뒤에 자라요.`, 2600);
    } else if (st.state === "growing") {
      onMessage?.(`${st.crop.icon} 아직 자라는 중이에요... ${st.remainingSec}초 남았어요.`, 2000);
    } else {
      const c = st.crop;
      const newQty = store.recordHarvest(c.itemId, 1);
      farm.plots[i] = null;
      saveFarm();
      onMessage?.(`${c.icon} ${c.name} 수확! 가방에 담았어요 (×${newQty})`, 2600);
    }
    renderFarmPanel();
  }

  function openFarm() {
    if (mode) return;
    farmOpen = true;
    document.body.classList.add("farm-open");
    farmPanel?.classList.add("open");
    renderFarmPanel();
  }

  function closeFarm() {
    if (!farmOpen) return;
    farmOpen = false;
    document.body.classList.remove("farm-open");
    farmPanel?.classList.remove("open");
  }

  farmCloseBtn?.addEventListener("click", closeFarm);

  // ---- Rowboat ----
  function startRow() {
    if (mode) return;
    savePreMode();
    mode = "row";
    document.body.classList.add("row-mode");
    row.active = true;
    row.traveled = 0;
    row.blend = 0;
    row.a = Math.atan2(moor.z / ROW_RZ, moor.x / ROW_RX);
    rowBar?.classList.add("open");
    onMessage?.("🚣 나룻배에 올랐어요! 섬 둘레를 천천히 한 바퀴 돌아요.", 2600);
  }

  function endRow(reason = "manual") {
    if (mode !== "row") return;
    mode = null;
    row.active = false;
    document.body.classList.remove("row-mode");
    rowBar?.classList.remove("open");
    boat.position.set(moor.x, WATER_Y + 0.06, moor.z);
    boat.rotation.set(0, 0.4, 0);
    const pierX = WORLD_ANCHORS.pier.x;
    const pierZ = 24.6;
    avatar.position.set(pierX, getGroundHeight(pierX, pierZ), pierZ);
    avatar.rotation.y = Math.PI;
    for (const limb of localRig.limbs) {
      limb.leg.rotation.x = 0;
      limb.arm.rotation.x = 0;
      limb.arm.rotation.z = 0.06 * limb.side;
    }
    if (reason === "lap") {
      onMessage?.("🚣 섬 한 바퀴 뱃놀이 완료! 부두에 안전하게 도착했어요.", 2800);
    } else {
      onMessage?.("⛵ 부두로 안전하게 돌아왔어요!", 2400);
    }
  }
  rowStopBtn?.addEventListener("click", () => endRow("manual"));

  buildFarmUi();
  renderFarmPanel();

  // ---------------------------------------------------------------------------
  // Public mode helpers
  // ---------------------------------------------------------------------------
  function startInteraction(action) {
    if (action === "tea") startTea();
    else if (action === "reflect") startReflect();
    else if (action === "farm") openFarm();
    else if (action === "row") startRow();
  }

  function handleActionKey(code) {
    if (!mode) return false;
    if (code === "KeyE" || code === "Escape") {
      if (mode === "tea") endTea();
      else if (mode === "reflect") endReflect();
      else if (mode === "row") endRow("manual");
      return true;
    }
    return false;
  }

  function forceExit() {
    if (mode === "tea") endTea();
    else if (mode === "reflect") endReflect();
    else if (mode === "row") endRow("manual");
    closeFarm();
  }

  // ---------------------------------------------------------------------------
  // Per-frame update (ambient props + focus-mode camera/avatar)
  // ---------------------------------------------------------------------------
  const tmpDesired = new THREE.Vector3();

  function updateSteam(time) {
    if (!steamGroup.visible) return;
    for (const p of steamParticles) {
      const life = (time * 0.34 + p.phase) % 1;
      const s = p.sprite;
      s.position.set(p.baseX + Math.sin(time * 1.3 + p.phase * 9) * p.drift * life, p.baseY + life * 0.52, p.baseZ);
      const scale = 0.1 + life * 0.24;
      s.scale.set(scale, scale, 1);
      s.material.opacity = Math.sin(life * Math.PI) * 0.62;
    }
  }

  function updateFarmVisuals(time) {
    for (let i = 0; i < plotVisuals.length; i++) {
      const pv = plotVisuals[i];
      const st = plotStatus(i);
      if (st.state === "empty") {
        pv.sprout.visible = false;
        for (const key of CROP_ORDER) pv.mature[key].visible = false;
        continue;
      }
      if (st.state === "growing") {
        pv.sprout.visible = true;
        for (const key of CROP_ORDER) pv.mature[key].visible = false;
        // ease-out growth so the sprout visibly rises over 30s
        const e = 1 - Math.pow(1 - st.progress, 2);
        const s = 0.2 + e * 1.05;
        pv.sprout.scale.setScalar(s);
        pv.sprout.rotation.z = Math.sin(time * 2.1 + i * 1.3) * 0.06;
        continue;
      }
      pv.sprout.visible = false;
      for (const key of CROP_ORDER) {
        const vis = key === st.crop.id;
        pv.mature[key].visible = vis;
        if (vis) {
          pv.mature[key].scale.setScalar(1.18 + Math.sin(time * 2.2 + i * 0.9) * 0.035);
        }
      }
    }
  }

  function updateOars(time, intensity = 0.4) {
    for (const oar of rowOars) {
      oar.pivot.rotation.y = Math.sin(time * 4.2) * intensity * oar.side;
      oar.pivot.rotation.x = Math.cos(time * 4.2) * intensity * 0.36;
    }
  }

  function update(dt, time) {
    updateSteam(time);
    updateFarmVisuals(time);

    for (let i = 0; i < pulseRings.length; i++) {
      const s = 1 + Math.sin(time * 2.4 + i) * 0.06;
      pulseRings[i].scale.set(s, s, 1);
    }

    if (farmOpen) {
      farmUiTimer += dt;
      if (farmUiTimer > 0.2) {
        farmUiTimer = 0;
        renderFarmPanel();
      }
    }

    if (mode === "tea") {
      if (!tea.done) {
        tea.remaining -= dt;
        if (tea.remaining <= 0) {
          tea.remaining = 0;
          tea.done = true;
          onMessage?.("🍵 차가 다 식었어요. 마음은 따뜻해졌나요?", 3200);
        }
        if (teaTimerEl) teaTimerEl.textContent = formatClock(tea.remaining);
      }
      applySitPose("tea");
      const dirX = Math.sin(tbAnchor.rotY);
      const dirZ = Math.cos(tbAnchor.rotY);
      tmpDesired.set(
        tbAnchor.x + dirX * 3.2 + dirZ * 2.6,
        tbY + 1.78,
        tbAnchor.z + dirZ * 3.2 - dirX * 2.6
      );
      camera.position.lerp(tmpDesired, 1 - Math.exp(-2.4 * dt));
      camera.lookAt(tbAnchor.x + dirX * 0.4, tbY + 0.95, tbAnchor.z + dirZ * 0.4);
      return;
    }

    if (mode === "reflect") {
      applySitPose("reflect");
      const dirX = Math.sin(rbAnchor.rotY);
      const dirZ = Math.cos(rbAnchor.rotY);
      const sideX = dirZ;
      const sideZ = -dirX;
      tmpDesired.set(
        rbAnchor.x - dirX * 9.5 + sideX * 2.2,
        rbY + 4.6,
        rbAnchor.z - dirZ * 9.5 + sideZ * 2.2
      );
      const floor = getIslandTerrainHeight(tmpDesired.x, tmpDesired.z) + 1.2;
      if (tmpDesired.y < floor) tmpDesired.y = floor;
      camera.position.lerp(tmpDesired, 1 - Math.exp(-1.7 * dt));
      camera.lookAt(rbAnchor.x + dirX * 26, rbY + 2.2, rbAnchor.z + dirZ * 26);
      return;
    }

    if (mode === "row" && row.active) {
      row.blend = Math.min(1, row.blend + dt / 1.25);
      if (row.blend >= 1) {
        row.a += ROW_SPEED * dt;
        row.traveled += ROW_SPEED * dt;
      }
      const ex = ROW_RX * Math.cos(row.a);
      const ez = ROW_RZ * Math.sin(row.a);
      const ease = row.blend * row.blend * (3 - 2 * row.blend);
      const bx = THREE.MathUtils.lerp(moor.x, ex, ease);
      const bz = THREE.MathUtils.lerp(moor.z, ez, ease);
      const tx = -ROW_RX * Math.sin(row.a);
      const tz = ROW_RZ * Math.cos(row.a);
      const heading = Math.atan2(tx, tz);
      const bob = Math.sin(time * 2.2) * 0.05;
      boat.position.set(bx, WATER_Y + 0.06 + bob, bz);
      boat.rotation.y = lerpAngle(boat.rotation.y, heading, 1 - Math.exp(-3 * dt));
      boat.rotation.z = Math.sin(time * 2.0) * 0.05;
      boat.rotation.x = Math.sin(time * 1.7) * 0.022;
      updateOars(time, 0.5);

      const sinH = Math.sin(boat.rotation.y);
      const cosH = Math.cos(boat.rotation.y);
      avatar.position.set(
        bx - sinH * 0.12,
        boat.position.y + (localRig.seatLift?.row ?? 0.16),
        bz - cosH * 0.12
      );
      avatar.rotation.y = boat.rotation.y;
      applySitPose("row");

      // 3/4 side-aft camera: shows the hull curve, oars and the island shoreline
      const sideX = cosH;
      const sideZ = -sinH;
      tmpDesired.set(
        bx - sinH * 4.2 + sideX * 2.5,
        boat.position.y + 2.7,
        bz - cosH * 4.2 + sideZ * 2.5
      );
      camera.position.lerp(tmpDesired, 1 - Math.exp(-3.0 * dt));
      camera.lookAt(bx + sinH * 3.2, boat.position.y + 0.85, bz + cosH * 3.2);

      if (row.traveled >= Math.PI * 2) {
        endRow("lap");
      }
      return;
    }

    // Moored rowboat gentle bobbing (when not riding)
    if (mode !== "row") {
      boat.position.set(moor.x, WATER_Y + 0.06 + Math.sin(time * 1.8) * 0.035, moor.z);
      boat.rotation.y = 0.4 + Math.sin(time * 0.5) * 0.03;
      boat.rotation.z = Math.sin(time * 1.5) * 0.035;
      boat.rotation.x = Math.cos(time * 1.7) * 0.022;
      updateOars(time, 0.08);
    }
  }

  return {
    startInteraction,
    handleActionKey,
    forceExit,
    update,
    hasFocusMode: () => mode !== null,
    getFocusMode: () => mode,
    isFarmOpen: () => farmOpen,
    closeFarm,
    getFarmState: () => farm,
    blocksMovement: () => mode !== null || farmOpen,
    getReflectionNote: loadReflectionNote
  };
}
