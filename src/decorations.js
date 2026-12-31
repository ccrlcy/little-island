import * as THREE from "three";
import { getIslandTerrainHeight, WORLD_ANCHORS } from "./world.js";

// Phase E: Free fixed-slot island decorations (synced per island via Durable Object SQLite).
// Each of the 6 fixed cozy slots has an "off" state plus 2 free variants. No payment.

export const DECOR_SLOTS = [
  {
    id: "porch_lantern",
    icon: "🏮",
    name: "현관 등불",
    options: [
      { id: "amber", label: "호박 등불" },
      { id: "seafoam", label: "바다빛 등불" }
    ]
  },
  {
    id: "path_flowers",
    icon: "🌷",
    name: "오솔길 꽃밭",
    options: [
      { id: "tulip", label: "튤립" },
      { id: "daisy", label: "데이지" }
    ]
  },
  {
    id: "pier_flag",
    icon: "🚩",
    name: "부두 깃발",
    options: [
      { id: "coral", label: "산호 깃발" },
      { id: "mint", label: "민트 깃발" }
    ]
  },
  {
    id: "cat_cushion",
    icon: "🧶",
    name: "고양이 방석",
    options: [
      { id: "sun", label: "햇살 방석" },
      { id: "knit", label: "니트 방석" }
    ]
  },
  {
    id: "garden_sign",
    icon: "🪧",
    name: "텃밭 팻말",
    options: [
      { id: "wood", label: "나무 팻말" },
      { id: "blossom", label: "꽃 팻말" }
    ]
  },
  {
    id: "cottage_wreath",
    icon: "🌿",
    name: "오두막 화환",
    options: [
      { id: "spring", label: "봄 화환" },
      { id: "berry", label: "열매 화환" }
    ]
  }
];

const SLOT_OPTION_IDS = Object.fromEntries(
  DECOR_SLOTS.map((slot) => [slot.id, new Set(slot.options.map((o) => o.id))])
);

export function sanitizeDecor(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const slot of DECOR_SLOTS) {
    const val = raw[slot.id];
    if (typeof val === "string" && SLOT_OPTION_IDS[slot.id].has(val)) {
      out[slot.id] = val;
    }
  }
  return out;
}

export function createDecorSystem({ scene }) {
  const stdMat = (color, roughness = 0.9, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  const slotGroups = {}; // slotId -> { [optionId]: Group }
  const animated = []; // { kind, pivot, phase }
  const allGroups = [];

  function registerGroup(slotId, optionId, group) {
    group.visible = false;
    scene.add(group);
    if (!slotGroups[slotId]) slotGroups[slotId] = {};
    slotGroups[slotId][optionId] = group;
    allGroups.push(group);
  }

  function box(parent, size, position, material, cast = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // 1. ── porch_lantern ────────────────────────────────────────────────────────
  {
    const c = WORLD_ANCHORS.cottage;
    const baseY = getIslandTerrainHeight(c.x, c.z) + c.baseYOffset;
    const px = c.x - 1.08;
    const py = baseY + 2.22;
    const pz = c.z + c.frontZ + 0.04;
    const variants = { amber: { glow: "#ffb347", glass: "#ffe2a8" }, seafoam: { glow: "#3fd6c0", glass: "#c8f6ee" } };
    for (const [optionId, v] of Object.entries(variants)) {
      const g = new THREE.Group();
      g.position.set(px, py, pz);
      // Wooden wall bracket
      box(g, [0.36, 0.055, 0.055], [0.12, 0, 0.04], stdMat("#735139", 0.9));
      box(g, [0.05, 0.18, 0.05], [0.0, -0.04, 0.04], stdMat("#735139", 0.9));
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), stdMat("#4c5a5c", 0.7));
      chain.position.set(0.27, -0.1, 0.04);
      g.add(chain);
      // Lantern cap + warm glowing glass (emissive only, no PointLight)
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.11, 8), stdMat("#3d4a4c", 0.7));
      cap.position.set(0.27, -0.16, 0.04);
      g.add(cap);
      const glass = new THREE.Mesh(
        new THREE.SphereGeometry(0.125, 12, 10),
        stdMat(v.glass, 0.25, { emissive: v.glow, emissiveIntensity: 0.95 })
      );
      glass.position.set(0.27, -0.29, 0.04);
      glass.scale.y = 1.15;
      g.add(glass);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.035, 8), stdMat("#3d4a4c", 0.7));
      base.position.set(0.27, -0.43, 0.04);
      g.add(base);
      registerGroup("porch_lantern", optionId, g);
      animated.push({ kind: "lantern", pivot: glass, phase: optionId === "amber" ? 0 : 1.7 });
    }
  }

  // 2. ── path_flowers ─────────────────────────────────────────────────────────
  {
    const a = WORLD_ANCHORS.pathFlowers;
    const baseY = getIslandTerrainHeight(a.x, a.z);
    const offsets = [
      [0, 0],
      [0.42, 0.16],
      [-0.36, 0.24],
      [0.2, -0.36],
      [-0.32, -0.28],
      [0.05, 0.46],
      [-0.55, -0.02],
      [0.56, -0.16]
    ];
    // tulip patch
    const tulipGroup = new THREE.Group();
    tulipGroup.position.set(a.x, baseY, a.z);
    const tulipColors = ["#f08a9b", "#f6c453", "#f4a261", "#e86a7c"];
    offsets.forEach(([ox, oz], i) => {
      const fy = getIslandTerrainHeight(a.x + ox, a.z + oz) - baseY;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.34, 6), stdMat("#5c9a5f", 0.86));
      stem.position.set(ox, fy + 0.17, oz);
      tulipGroup.add(stem);
      for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 5), stdMat("#74b378", 0.86));
        leaf.scale.set(0.55, 1.35, 0.4);
        leaf.position.set(ox + side * 0.055, fy + 0.14, oz);
        leaf.rotation.z = side * 0.5;
        tulipGroup.add(leaf);
      }
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.078, 0.04, 0.15, 7),
        stdMat(tulipColors[i % tulipColors.length], 0.6, { emissive: "#7a3a3a", emissiveIntensity: 0.08 })
      );
      cup.position.set(ox, fy + 0.4, oz);
      cup.castShadow = true;
      tulipGroup.add(cup);
    });
    registerGroup("path_flowers", "tulip", tulipGroup);

    // daisy patch
    const daisyGroup = new THREE.Group();
    daisyGroup.position.set(a.x, baseY, a.z);
    offsets.forEach(([ox, oz], i) => {
      const fy = getIslandTerrainHeight(a.x + ox, a.z + oz) - baseY;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.26, 6), stdMat("#5c9a5f", 0.86));
      stem.position.set(ox, fy + 0.13, oz);
      daisyGroup.add(stem);
      const head = new THREE.Group();
      head.position.set(ox, fy + 0.28, oz);
      head.rotation.x = -0.55 + (i % 3) * 0.12;
      head.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.18;
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), stdMat("#f6c945", 0.55));
      center.scale.z = 0.6;
      head.add(center);
      const petalMat = stdMat("#fffaf0", 0.6, { emissive: "#fff1cf", emissiveIntensity: 0.08 });
      for (let p = 0; p < 7; p++) {
        const ang = (p / 7) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), petalMat);
        petal.scale.set(1.35, 0.42, 0.55);
        petal.position.set(Math.cos(ang) * 0.085, Math.sin(ang) * 0.085, 0);
        petal.rotation.z = ang;
        head.add(petal);
      }
      daisyGroup.add(head);
    });
    registerGroup("path_flowers", "daisy", daisyGroup);
  }

  // 3. ── pier_flag ────────────────────────────────────────────────────────────
  {
    const pier = WORLD_ANCHORS.pier;
    const postX = pier.x - 1.9;
    const postZ = pier.z + 9.75;
    const topY = pier.deckY + 1.95;
    const colors = { coral: "#ef7a68", mint: "#7fd3ba" };
    for (const [optionId, color] of Object.entries(colors)) {
      const g = new THREE.Group();
      g.position.set(postX, topY, postZ);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.3, 7), stdMat("#e8d8b7", 0.85));
      pole.position.y = 0.65;
      pole.castShadow = true;
      g.add(pole);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), stdMat("#f6c945", 0.5));
      finial.position.y = 1.32;
      g.add(finial);
      const pivot = new THREE.Group();
      pivot.position.set(0.02, 1.2, 0);
      g.add(pivot);
      const flagGeo = new THREE.BufferGeometry();
      flagGeo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.36, 0, 0.68, -0.18, 0], 3)
      );
      flagGeo.setIndex([0, 1, 2]);
      flagGeo.computeVertexNormals();
      const flag = new THREE.Mesh(
        flagGeo,
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.75,
          side: THREE.DoubleSide,
          emissive: color,
          emissiveIntensity: 0.12
        })
      );
      flag.castShadow = true;
      pivot.add(flag);
      registerGroup("pier_flag", optionId, g);
      animated.push({ kind: "flag", pivot, phase: optionId === "coral" ? 0 : 1.1 });
    }
  }

  // 4. ── cat_cushion ──────────────────────────────────────────────────────────
  {
    const cat = WORLD_ANCHORS.cat;
    const fx = Math.sin(cat.rotY);
    const fz = Math.cos(cat.rotY);
    const rx = fx * 0.6 + fz * 0.32;
    const rz = fz * 0.6 - fx * 0.32;
    const cx = cat.x + rx;
    const cz = cat.z + rz;
    const cy = getIslandTerrainHeight(cx, cz);

    function buildCushion(baseColor, topColor, tasselColor, buttonColor) {
      const g = new THREE.Group();
      g.position.set(cx, cy + 0.015, cz);
      g.rotation.y = cat.rotY;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.1, 18), stdMat(baseColor, 0.92));
      base.position.y = 0.05;
      base.castShadow = true;
      base.receiveShadow = true;
      g.add(base);
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.41, 16, 10), stdMat(topColor, 0.92));
      top.scale.set(1, 0.3, 1);
      top.position.y = 0.1;
      top.castShadow = true;
      g.add(top);
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), stdMat(buttonColor, 0.8));
      button.scale.y = 0.4;
      button.position.y = 0.225;
      g.add(button);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const tassel = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), stdMat(tasselColor, 0.9));
        tassel.position.set(Math.cos(a) * 0.43, 0.045, Math.sin(a) * 0.43);
        tassel.scale.set(1, 1.15, 1);
        g.add(tassel);
      }
      return g;
    }
    registerGroup("cat_cushion", "sun", buildCushion("#eab84e", "#f8d885", "#fff1c9", "#e89a5c"));
    registerGroup("cat_cushion", "knit", buildCushion("#729ac0", "#a9c9e0", "#f6efe0", "#f2e6cf"));
  }

  // 5. ── garden_sign ──────────────────────────────────────────────────────────
  {
    const bed = WORLD_ANCHORS.farmBed;
    const lx = 2.1;
    const lz = 1.22;
    const cosR = Math.cos(bed.rotY);
    const sinR = Math.sin(bed.rotY);
    const wx = bed.x + lx * cosR + lz * sinR;
    const wz = bed.z - lx * sinR + lz * cosR;
    const wy = getIslandTerrainHeight(wx, wz);

    function buildSign(boardColor, trimColor, decorFn) {
      const g = new THREE.Group();
      g.position.set(wx, wy, wz);
      g.rotation.y = 0.18;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.05, 7), stdMat("#8c6547", 0.9));
      post.position.y = 0.52;
      post.castShadow = true;
      g.add(post);
      box(g, [0.76, 0.42, 0.06], [0, 0.95, 0.04], stdMat(trimColor, 0.9));
      box(g, [0.66, 0.32, 0.075], [0, 0.95, 0.045], stdMat(boardColor, 0.88), false);
      decorFn(g);
      return g;
    }
    registerGroup(
      "garden_sign",
      "wood",
      buildSign("#e8d6b3", "#8c6547", (g) => {
        const sprout = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), stdMat("#6aa86d", 0.8));
        sprout.scale.set(1.2, 0.45, 0.35);
        sprout.position.set(-0.08, 0.98, 0.09);
        sprout.rotation.z = 0.5;
        g.add(sprout);
        const sprout2 = sprout.clone();
        sprout2.position.set(0.08, 0.98, 0.09);
        sprout2.rotation.z = -0.5;
        g.add(sprout2);
        const soil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), stdMat("#7a563e", 0.9));
        soil.scale.set(1.4, 0.45, 0.35);
        soil.position.set(0, 0.87, 0.09);
        g.add(soil);
      })
    );
    registerGroup(
      "garden_sign",
      "blossom",
      buildSign("#f6d7dd", "#c97d8d", (g) => {
        const center = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), stdMat("#f6c945", 0.55));
        center.scale.z = 0.4;
        center.position.set(0, 0.96, 0.09);
        g.add(center);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), stdMat("#fff4f6", 0.6));
          petal.scale.set(1.2, 0.75, 0.35);
          petal.position.set(Math.cos(a) * 0.085, 0.96 + Math.sin(a) * 0.085, 0.09);
          g.add(petal);
        }
      })
    );
  }

  // 6. ── cottage_wreath ───────────────────────────────────────────────────────
  {
    const c = WORLD_ANCHORS.cottage;
    const baseY = getIslandTerrainHeight(c.x, c.z) + c.baseYOffset;
    const wx = c.x + c.doorX;
    const wy = baseY + 1.52;
    const wz = c.z + c.frontZ + 0.08;
    const ringMat = stdMat("#4f8f57", 0.86);

    function buildWreath(decorFn) {
      const g = new THREE.Group();
      g.position.set(wx, wy, wz);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.075, 8, 20), ringMat);
      ring.castShadow = true;
      g.add(ring);
      // A few leaf sprigs around the ring
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), stdMat(i % 2 ? "#62a566" : "#74b378", 0.86));
        leaf.scale.set(1.3, 0.45, 0.5);
        leaf.position.set(Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0.04);
        leaf.rotation.z = a + 0.6;
        g.add(leaf);
      }
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.028, 6, 12, Math.PI), stdMat("#d46653", 0.8));
      bow.position.set(0, -0.34, 0.06);
      bow.rotation.z = Math.PI;
      g.add(bow);
      decorFn(g);
      return g;
    }
    registerGroup(
      "cottage_wreath",
      "spring",
      buildWreath((g) => {
        const colors = ["#f7a8b8", "#f8d56b", "#fff6e8", "#f7a8b8"];
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.052, 7, 6), stdMat(colors[i % colors.length], 0.6));
          blossom.scale.z = 0.7;
          blossom.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.075);
          g.add(blossom);
        }
      })
    );
    registerGroup(
      "cottage_wreath",
      "berry",
      buildWreath((g) => {
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + 0.35;
          const berry = new THREE.Mesh(
            new THREE.SphereGeometry(0.05, 7, 6),
            stdMat("#e5485d", 0.55, { emissive: "#a51f33", emissiveIntensity: 0.12 })
          );
          berry.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.078);
          g.add(berry);
        }
      })
    );
  }

  let current = {};

  function apply(rawDecor) {
    current = sanitizeDecor(rawDecor);
    for (const slot of DECOR_SLOTS) {
      const active = current[slot.id] || null;
      const groups = slotGroups[slot.id] || {};
      for (const [optionId, group] of Object.entries(groups)) {
        group.visible = active === optionId;
      }
    }
    return current;
  }

  function update(dt, time) {
    for (const a of animated) {
      if (a.kind === "flag") {
        a.pivot.rotation.y = Math.sin(time * 2.6 + a.phase) * 0.42;
        a.pivot.rotation.z = Math.sin(time * 3.4 + a.phase) * 0.06;
      } else if (a.kind === "lantern") {
        // tiny gentle glow pulse via emissive intensity on the shared glass material
        const k = 0.9 + Math.sin(time * 1.8 + a.phase) * 0.14;
        if (a.pivot.material) a.pivot.material.emissiveIntensity = k;
      }
    }
  }

  function getActive() {
    return { ...current };
  }

  function getCount() {
    return allGroups.length;
  }

  return { apply, update, getActive, getCount };
}
