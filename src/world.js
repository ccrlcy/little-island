import * as THREE from "three";

// Deterministic PRNG so rocks, flowers, and props stay identical across reloads & players
export function createRng(seed = 20261230) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ISLAND_CONFIG = {
  waterLevel: -0.25,
  sandScale: [28, 2.1, 23],
  sandY: -0.55,
  grassScale: [23.5, 1.95, 19.0],
  grassY: -0.22,
  walkableEllipse: [26.2, 21.4],
  pier: {
    x: 5.0,
    halfWidth: 2.15,
    walkHalfWidth: 1.72,
    startZ: 17.4,
    endZ: 27.6,
    walkEndZ: 27.1,
    deckY: 0.74
  }
};

// Shared world anchor coordinates (used by world props, Phase D activities & Phase E decor)
export const WORLD_ANCHORS = {
  cottage: { x: -6.0, z: -3.2, baseYOffset: -0.14, doorLocalZ: 2.16 },
  teaBench: { x: -2.2, z: -0.6, rotY: -0.35 },
  reflectBench: { x: 13.2, z: -8.6, rotY: 2.15 },
  farmBed: { x: -2.4, z: 4.9, rotY: 0.22 },
  rowMooring: { x: 8.2, z: 23.6 },
  cat: { x: 2.65, z: 16.4, rotY: 0.55 },
  pier: { x: 5.0, z: 17.4, deckY: 0.74, length: 10.25, halfWidth: 2.15 },
  pathFlowers: { x: 2.6, z: 5.6 },
  lighthouse: { x: 15.6, z: -12.0 }
};

export function getIslandTerrainHeight(x, z) {
  const [sx, sy, sz] = ISLAND_CONFIG.sandScale;
  const us = (x / sx) ** 2 + (z / sz) ** 2;
  const ySand = us < 1 ? ISLAND_CONFIG.sandY + sy * Math.sqrt(1 - us) : ISLAND_CONFIG.sandY;

  const [gx, gy, gz] = ISLAND_CONFIG.grassScale;
  const ug = (x / gx) ** 2 + (z / gz) ** 2;
  const yGrass = ug < 1 ? ISLAND_CONFIG.grassY + gy * Math.sqrt(1 - ug) : ISLAND_CONFIG.grassY;

  return Math.max(ySand, yGrass);
}

export function isOnPier(x, z, margin = 0) {
  const { pier } = ISLAND_CONFIG;
  return (
    Math.abs(x - pier.x) <= pier.halfWidth + margin &&
    z >= pier.startZ - margin &&
    z <= pier.endZ + margin
  );
}

export function getGroundHeight(x, z) {
  const terrainY = getIslandTerrainHeight(x, z);
  const { pier } = ISLAND_CONFIG;
  if (Math.abs(x - pier.x) <= pier.halfWidth && z >= pier.startZ && z <= pier.endZ) {
    return Math.max(terrainY, pier.deckY);
  }
  return terrainY;
}

export function constrainToWalkableArea(position, prevPosition) {
  const { pier, walkableEllipse } = ISLAND_CONFIG;
  const [rx, rz] = walkableEllipse;

  const inPierCorridor =
    Math.abs(position.x - pier.x) <= pier.walkHalfWidth &&
    position.z >= pier.startZ - 0.8 &&
    position.z <= pier.walkEndZ;

  if (inPierCorridor) {
    position.x = THREE.MathUtils.clamp(
      position.x,
      pier.x - pier.walkHalfWidth,
      pier.x + pier.walkHalfWidth
    );
    position.z = Math.min(position.z, pier.walkEndZ);
    return;
  }

  const wasOutOnPier =
    Math.abs(prevPosition.x - pier.x) <= pier.walkHalfWidth + 0.15 &&
    prevPosition.z > 20.2;

  if (wasOutOnPier && position.z > 20.0) {
    position.x = THREE.MathUtils.clamp(
      position.x,
      pier.x - pier.walkHalfWidth,
      pier.x + pier.walkHalfWidth
    );
    position.z = Math.min(position.z, pier.walkEndZ);
    return;
  }

  // Elliptical shoreline boundary so diagonal corners cannot float over ocean
  const norm = Math.hypot(position.x / rx, position.z / rz);
  if (norm > 1) {
    position.x /= norm;
    position.z /= norm;
  }
}

function createSurfaceTexture({
  baseHex,
  speckColors,
  repeat = 8,
  seed = 101,
  count = 2200,
  streak = false
}) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = createRng(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < count; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const color = speckColors[Math.floor(rng() * speckColors.length)];
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.16 + rng() * 0.24;
    if (streak) {
      const w = 1.2 + rng() * 1.6;
      const h = 3.5 + rng() * 5.0;
      ctx.fillRect(x, y, w, h);
    } else {
      const r = 0.9 + rng() * 2.2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPlankTexture({
  baseHex,
  seamHex,
  grainHex,
  rows = 6,
  repeatX = 1,
  repeatY = 1,
  seed = 303
}) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = createRng(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.fillStyle = grainHex;
    ctx.globalAlpha = 0.08 + (r % 2) * 0.06;
    ctx.fillRect(0, y, size, rowH);

    // Subtle wood grain streaks
    ctx.globalAlpha = 0.14;
    for (let s = 0; s < 14; s++) {
      const gx = rng() * size;
      const gy = y + 3 + rng() * (rowH - 6);
      ctx.fillRect(gx, gy, 18 + rng() * 44, 1.5);
    }

    // Plank seam
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = seamHex;
    ctx.fillRect(0, y, size, 2.5);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildIslandWorld(scene) {
  const rng = createRng(20261230);
  const solidCircles = [];
  const swayTargets = [];
  const mat = (color, roughness = 0.92, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  // Procedural Sky Dome (zenith sky blue -> warm sunlit ivory/peach horizon)
  const skyGeo = new THREE.SphereGeometry(185, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color("#63b8e6") },
      uMidColor: { value: new THREE.Color("#a8dced") },
      uHorizonColor: { value: new THREE.Color("#f7edda") }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // Custom Shader Ocean (shallow turquoise -> deep teal + gentle ripples + sun sparkles)
  const waterMat = new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color("#6ad5d8") },
      uMidColor: { value: new THREE.Color("#369fb5") },
      uDeepColor: { value: new THREE.Color("#1d6a87") },
      uSunDir: { value: new THREE.Vector3(-28, 42, 18).normalize() },
      uFogColor: { value: new THREE.Color("#d9ece8") },
      uFogDensity: { value: 0.0068 }
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float dist = length(wp.xz);
        float swell = sin(wp.x * 0.22 + uTime * 1.15) * cos(wp.z * 0.19 + uTime * 0.95) * 0.045;
        wp.y += swell * smoothstep(22.0, 42.0, dist);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallowColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;

      void main() {
        float shoreDist = length(vWorldPos.xz / vec2(27.5, 22.5));
        vec3 baseCol = mix(uShallowColor, uMidColor, smoothstep(0.95, 1.75, shoreDist));
        baseCol = mix(baseCol, uDeepColor, smoothstep(1.65, 3.6, shoreDist));

        // Subtle dual-wave ripple normal
        float w1 = sin(vWorldPos.x * 0.72 + uTime * 1.4 + vWorldPos.z * 0.35);
        float w2 = cos(vWorldPos.z * 0.85 - uTime * 1.1 + vWorldPos.x * 0.25);
        vec3 n = normalize(vec3(w1 * 0.085, 1.0, w2 * 0.085));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 84.0);
        float shimmer = pow(max(dot(n, halfVec), 0.0), 18.0) * 0.14;

        // Subtle Fresnel sky reflection
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0) * 0.22;
        vec3 col = baseCol + vec3(0.88, 0.96, 1.0) * fresnel + vec3(1.0, 0.97, 0.84) * (spec * 0.85 + shimmer);

        // Exponential distance fog matching scene.fog
        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const waterGeo = new THREE.CircleGeometry(155, 96);
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = ISLAND_CONFIG.waterLevel;
  scene.add(water);

  // Two-layer breathing shoreline foam rings around the elliptical beach
  const foamRings = [];
  for (let i = 0; i < 2; i++) {
    const foamMat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const foam = new THREE.Mesh(new THREE.RingGeometry(0.955, 1.005, 72), foamMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.y = ISLAND_CONFIG.waterLevel + 0.03 + i * 0.005;
    foam.scale.set(27.2, 22.3, 1);
    scene.add(foam);
    foamRings.push({ mesh: foam, phase: i * Math.PI });
  }

  // Procedural noise & wood textures
  const sandTex = createSurfaceTexture({
    baseHex: "#edd8aa",
    speckColors: ["#e0c58e", "#f7e8c4", "#d6b984"],
    repeat: 10,
    seed: 404,
    count: 2600,
    streak: false
  });
  const grassTex = createSurfaceTexture({
    baseHex: "#7fad73",
    speckColors: ["#72a067", "#8bbb7d", "#99c686", "#6a9661"],
    repeat: 7,
    seed: 707,
    count: 3200,
    streak: false
  });
  const stoneTex = createSurfaceTexture({
    baseHex: "#d7c8a5",
    speckColors: ["#c3b28e", "#e6dac0"],
    repeat: 2,
    seed: 909,
    count: 900,
    streak: false
  });
  const barkTex = createSurfaceTexture({
    baseHex: "#825c41",
    speckColors: ["#674630", "#996f51", "#5c3d28"],
    repeat: 2,
    seed: 515,
    count: 1400,
    streak: true
  });
  const woodWallTex = createPlankTexture({
    baseHex: "#f3e5c8",
    seamHex: "#cbb48e",
    grainHex: "#dec9a4",
    rows: 8,
    repeatX: 2,
    repeatY: 1,
    seed: 616
  });
  const roofTex = createPlankTexture({
    baseHex: "#ca7552",
    seamHex: "#9e5134",
    grainHex: "#dc8a66",
    rows: 10,
    repeatX: 2,
    repeatY: 2,
    seed: 717
  });
  const pierWoodTex = createPlankTexture({
    baseHex: "#c49668",
    seamHex: "#8e6643",
    grainHex: "#ab7e54",
    rows: 4,
    repeatX: 1,
    repeatY: 1,
    seed: 818
  });

  // Planar top-down XZ UVs prevent radial pole pinching at the center of the island dome
  function applyPlanarTopUVs(geo) {
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 0.5 + 0.5, pos.getZ(i) * 0.5 + 0.5);
    }
    uv.needsUpdate = true;
    return geo;
  }

  // Island terrain domes (sand + grass)
  const island = new THREE.Group();
  scene.add(island);

  const sand = new THREE.Mesh(
    applyPlanarTopUVs(new THREE.SphereGeometry(1, 64, 32)),
    new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.94 })
  );
  sand.scale.set(...ISLAND_CONFIG.sandScale);
  sand.position.y = ISLAND_CONFIG.sandY;
  sand.receiveShadow = true;
  island.add(sand);

  const grass = new THREE.Mesh(
    applyPlanarTopUVs(new THREE.SphereGeometry(1, 64, 32)),
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92 })
  );
  grass.scale.set(...ISLAND_CONFIG.grassScale);
  grass.position.y = ISLAND_CONFIG.grassY;
  grass.receiveShadow = true;
  island.add(grass);

  // Stepping-stone footpath from cottage plaza toward the pier
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.88 });
  const pathPoints = [
    [-3.8, 0.8],
    [-2.1, 2.4],
    [-0.5, 4.2],
    [1.1, 6.3],
    [2.4, 8.6],
    [3.4, 11.0],
    [4.2, 13.4],
    [4.7, 15.6]
  ];
  for (let i = 0; i < pathPoints.length; i++) {
    const [px, pz] = pathPoints[i];
    const py = getIslandTerrainHeight(px, pz);
    const stone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75 + (i % 2) * 0.14, 0.88, 0.1, 10),
      stoneMat
    );
    stone.position.set(px, py + 0.02, pz);
    stone.scale.set(1.15, 1, 0.88);
    stone.rotation.y = i * 0.45;
    stone.receiveShadow = true;
    island.add(stone);
  }

  function box(parent, size, position, material, cast = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.94 });

  // 1-A. Coastal Palm Trees (curved segmented trunk + fan fronds + coconuts)
  function addPalmTree(x, z, scale = 1, leanAngle = 0) {
    solidCircles.push({ x, z, r: 0.78 * scale, label: "palm" });
    const root = new THREE.Group();
    root.position.set(x, getIslandTerrainHeight(x, z) - 0.08, z);
    root.scale.setScalar(scale);
    root.rotation.y = leanAngle;
    scene.add(root);

    let curY = 0;
    let curZ = 0;
    const segments = 5;
    for (let i = 0; i < segments; i++) {
      const rBottom = 0.25 - i * 0.026;
      const rTop = 0.22 - i * 0.026;
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBottom, 0.86, 8),
        barkMat
      );
      curY += 0.76;
      curZ += i * 0.11;
      seg.position.set(0, curY - 0.38, curZ);
      seg.rotation.x = 0.07 + i * 0.045;
      seg.castShadow = true;
      seg.receiveShadow = true;
      root.add(seg);
    }

    const crown = new THREE.Group();
    crown.position.set(0, curY + 0.05, curZ + 0.18);
    root.add(crown);
    swayTargets.push({ group: crown, phase: x * 0.4 + z * 0.3, amp: 0.038 });

    // Coconuts
    const cocoMat = mat("#6c4932", 0.85);
    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2 + 0.4;
      const coco = new THREE.Mesh(new THREE.SphereGeometry(0.17, 9, 8), cocoMat);
      coco.position.set(Math.cos(ca) * 0.24, -0.14, Math.sin(ca) * 0.24);
      coco.castShadow = true;
      crown.add(coco);
    }

    // Arching palm fronds
    const frondColors = ["#589b5e", "#69ab6c", "#4b8a53"];
    const frondCount = 7;
    for (let f = 0; f < frondCount; f++) {
      const angle = (f / frondCount) * Math.PI * 2;
      const frondGroup = new THREE.Group();
      frondGroup.rotation.y = angle;
      crown.add(frondGroup);

      const fMat = mat(frondColors[f % frondColors.length], 0.82);
      // Inner blade
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 1.25), fMat);
      b1.position.set(0, 0.14, 0.68);
      b1.rotation.x = -0.14;
      b1.castShadow = true;
      frondGroup.add(b1);

      // Outer drooping tip
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 1.15), fMat);
      b2.position.set(0, -0.02, 1.65);
      b2.rotation.x = 0.28;
      b2.castShadow = true;
      frondGroup.add(b2);
    }
  }

  // 1-B. Rounded Multi-cluster Broadleaf Trees
  function addBroadleafTree(x, z, scale = 1) {
    solidCircles.push({ x, z, r: 0.92 * scale, label: "tree" });
    const root = new THREE.Group();
    root.position.set(x, getIslandTerrainHeight(x, z) - 0.08, z);
    root.scale.setScalar(scale);
    scene.add(root);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.36, 2.25, 8),
      barkMat
    );
    trunk.position.y = 1.05;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    root.add(trunk);

    // Subtle side branches
    for (const [bx, by, bz, rz] of [
      [-0.36, 1.85, 0.08, 0.55],
      [0.34, 1.95, -0.1, -0.5]
    ]) {
      const branch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.13, 0.95, 6),
        barkMat
      );
      branch.position.set(bx, by, bz);
      branch.rotation.z = rz;
      branch.castShadow = true;
      root.add(branch);
    }

    const crown = new THREE.Group();
    crown.position.y = 2.65;
    root.add(crown);
    swayTargets.push({ group: crown, phase: x * 0.35 - z * 0.25, amp: 0.022 });

    const leafPalette = ["#538f5e", "#66a36c", "#74b175", "#488154"];
    const clusters = [
      [0, 0.65, 0, 1.25],
      [-0.78, 0.12, 0.42, 0.98],
      [0.82, 0.16, 0.35, 0.95],
      [-0.3, 0.18, -0.78, 0.96],
      [0.42, 0.28, -0.65, 0.92],
      [0, 1.28, 0.1, 0.88]
    ];
    clusters.forEach(([cx, cy, cz, cr], idx) => {
      const puff = new THREE.Mesh(
        new THREE.DodecahedronGeometry(cr, 1),
        mat(leafPalette[idx % leafPalette.length], 0.88)
      );
      puff.position.set(cx, cy, cz);
      puff.scale.y = 0.86;
      puff.castShadow = true;
      puff.receiveShadow = true;
      crown.add(puff);
    });
  }

  // Inland broadleaf trees
  [
    [-15, -8, 1.12],
    [-12, -13, 0.94],
    [-18, -2, 0.94],
    [-8.5, -14.2, 1.05],
    [11.2, -12.6, 1.02],
    [16.8, -7.2, 0.92]
  ].forEach(([x, z, s]) => addBroadleafTree(x, z, s));

  // Coastal palm trees facing the shore
  [
    [-18.2, 7.5, 1.05, 1.1],
    [-13.5, 12.2, 0.92, 0.55],
    [18.2, 2.8, 1.04, -1.35],
    [13.8, 11.4, 0.95, -0.55],
    [-4.5, 14.2, 0.9, 0.2]
  ].forEach(([x, z, s, lean]) => addPalmTree(x, z, s, lean));

  // 2. Remodeled Cozy Cottage + Timber Trim + Lattice Windows + Porch & Props
  const cottageX = -6.0;
  const cottageZ = -3.2;
  const cottageBaseY = getIslandTerrainHeight(cottageX, cottageZ) - 0.14;
  const cottage = new THREE.Group();
  cottage.position.set(cottageX, cottageBaseY, cottageZ);
  scene.add(cottage);
  solidCircles.push({ x: cottageX, z: cottageZ, r: 3.25, label: "cottage" });

  // Stone foundation plinth
  box(cottage, [5.7, 0.72, 4.7], [0, -0.14, 0], mat("#9aa59e", 0.95), false);
  // Wood plank walls
  const wallMat = new THREE.MeshStandardMaterial({ map: woodWallTex, roughness: 0.88 });
  box(cottage, [5.2, 3.3, 4.2], [0, 1.75, 0], wallMat);

  // Corner timber beams
  const trimMat = mat("#7b5740", 0.9);
  for (const tx of [-2.58, 2.58]) {
    for (const tz of [-2.08, 2.08]) {
      box(cottage, [0.22, 3.35, 0.22], [tx, 1.76, tz], trimMat);
    }
  }

  // Terracotta-shingle roof with overhanging eaves
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.86 });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.35, 2.55, 4), roofMat);
  roof.position.y = 4.6;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  roof.receiveShadow = true;
  cottage.add(roof);

  // Chimney with stone cap
  box(cottage, [0.68, 1.55, 0.68], [1.45, 4.72, -0.82], mat("#b0684d"));
  box(cottage, [0.84, 0.18, 0.84], [1.45, 5.52, -0.82], mat("#8d948f"));

  // Wooden front door + frame + brass knob + two-step porch
  box(cottage, [1.28, 2.22, 0.18], [0, 1.2, 2.12], trimMat);
  box(cottage, [1.04, 2.08, 0.18], [0, 1.14, 2.16], mat("#8a5f46"));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), mat("#e5be67", 0.35));
  knob.position.set(0.36, 1.12, 2.28);
  cottage.add(knob);
  box(cottage, [1.85, 0.22, 0.95], [0, 0.1, 2.58], mat("#c5b498"), false);
  box(cottage, [1.55, 0.18, 0.52], [0, 0.28, 2.36], mat("#d3c4a9"), false);

  // Glowing lattice windows & flower window-boxes
  const glassMat = mat("#ffe8ad", 0.35, { emissive: "#ffd27a", emissiveIntensity: 0.42 });
  for (const wx of [-1.48, 1.48]) {
    box(cottage, [0.98, 1.02, 0.14], [wx, 2.1, 2.14], trimMat);
    box(cottage, [0.82, 0.86, 0.16], [wx, 2.1, 2.16], glassMat, false);
    // Cross lattice bars
    box(cottage, [0.06, 0.88, 0.18], [wx, 2.1, 2.18], trimMat, false);
    box(cottage, [0.84, 0.06, 0.18], [wx, 2.1, 2.18], trimMat, false);
    // Window flower box
    box(cottage, [0.94, 0.22, 0.28], [wx, 1.48, 2.26], mat("#8c6244"));
    box(cottage, [0.84, 0.14, 0.2], [wx, 1.62, 2.26], mat("#659b5e"), false);
  }

  // Small picket fence along the cottage's side garden + barrel + mailbox (all kept within cottage collision)
  for (let i = 0; i < 4; i++) {
    const fz = -1.6 + i * 0.72;
    box(cottage, [0.1, 0.75, 0.12], [-2.95, 0.55, fz], mat("#e7dbc2"));
  }
  box(cottage, [0.08, 0.08, 2.35], [-2.95, 0.72, -0.52], mat("#e7dbc2"));

  // Cozy wooden barrel beside cottage corner
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.32, 0.78, 10),
    mat("#9e724d")
  );
  barrel.position.set(2.92, 0.58, 1.45);
  barrel.castShadow = true;
  cottage.add(barrel);
  const hoop = new THREE.Mesh(
    new THREE.TorusGeometry(0.35, 0.025, 6, 14),
    mat("#525c5e", 0.6)
  );
  hoop.rotation.x = Math.PI / 2;
  hoop.position.set(2.92, 0.76, 1.45);
  cottage.add(hoop);

  // Cute cottage mailbox
  box(cottage, [0.1, 0.88, 0.1], [2.15, 0.56, 2.48], trimMat);
  box(cottage, [0.36, 0.28, 0.5], [2.15, 1.08, 2.48], mat("#d46653"));

  // Cozy wooden bench outside the cottage
  const bench = new THREE.Group();
  const benchX = -2.2;
  const benchZ = -0.6;
  bench.position.set(benchX, getIslandTerrainHeight(benchX, benchZ), benchZ);
  bench.rotation.y = -0.35;
  scene.add(bench);
  box(bench, [1.55, 0.12, 0.52], [0, 0.44, 0], mat("#b9895f"));
  box(bench, [1.55, 0.44, 0.1], [0, 0.72, -0.22], mat("#b9895f"));
  box(bench, [0.12, 0.44, 0.46], [-0.62, 0.22, 0], mat("#8c6547"));
  box(bench, [0.12, 0.44, 0.46], [0.62, 0.22, 0], mat("#8c6547"));
  solidCircles.push({ x: benchX, z: benchZ, r: 0.72, label: "bench" });

  // 3. Remodeled Wooden Fishing Pier (plank gaps, under-beams, rope-wrapped posts, warm lantern)
  const { pier } = ISLAND_CONFIG;
  const pierGroup = new THREE.Group();
  pierGroup.position.set(pier.x, pier.deckY, pier.startZ);
  scene.add(pierGroup);

  const pierPlankMat = new THREE.MeshStandardMaterial({ map: pierWoodTex, roughness: 0.88 });
  const beamMat = mat("#74523a", 0.94);

  // Longitudinal under-beams visible through plank gaps
  for (const bx of [-1.55, 0, 1.55]) {
    box(pierGroup, [0.22, 0.2, 10.2], [bx, -0.22, 5.1], beamMat);
  }

  // Individual spaced wooden planks
  const plankCount = 14;
  const plankSpacing = 0.73;
  for (let i = 0; i < plankCount; i++) {
    box(
      pierGroup,
      [pier.halfWidth * 2, 0.15, 0.61],
      [0, -0.075, 0.35 + i * plankSpacing],
      pierPlankMat
    );
  }

  // Support posts with coiled rope rings
  const ropeMat = mat("#dfd0aa", 0.9);
  for (const px of [-1.9, 1.9]) {
    for (const pz of [0.5, 3.8, 7.1, 9.75]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.17, 2.35, 8),
        mat("#835e42")
      );
      post.position.set(px, -0.72, pz);
      post.castShadow = true;
      pierGroup.add(post);

      // Rope coils around upper post
      for (let r = 0; r < 2; r++) {
        const rope = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.032, 6, 14), ropeMat);
        rope.rotation.x = Math.PI / 2;
        rope.position.set(px, 0.28 + r * 0.07, pz);
        pierGroup.add(rope);
      }
    }
  }

  // Pier lantern post + bracket + glowing lantern + 1 soft warm PointLight
  const lanternPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 2.05, 8),
    mat("#735139")
  );
  lanternPost.position.set(-1.9, 0.95, 9.75);
  lanternPost.castShadow = true;
  pierGroup.add(lanternPost);

  box(pierGroup, [0.48, 0.09, 0.09], [-1.68, 1.92, 9.75], mat("#735139"));
  box(pierGroup, [0.28, 0.08, 0.28], [-1.5, 1.82, 9.75], mat("#3d4a4c"));
  const lanternLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 12, 10),
    mat("#fff2c2", 0.25, { emissive: "#ffd16e", emissiveIntensity: 0.95 })
  );
  lanternLamp.position.set(-1.5, 1.66, 9.75);
  pierGroup.add(lanternLamp);

  const pierLight = new THREE.PointLight("#ffd68a", 2.0, 9.5, 1.6);
  pierLight.position.set(-1.5, 1.62, 9.75);
  pierGroup.add(pierLight);

  // Tackle crate + deck rope coil
  box(pierGroup, [0.68, 0.44, 0.5], [1.55, 0.22, 9.4], mat("#a57850"));
  const deckRope = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 7, 16), ropeMat);
  deckRope.rotation.x = Math.PI / 2;
  deckRope.position.set(1.52, 0.05, 8.75);
  pierGroup.add(deckRope);

  // 4. Hillside Red-and-White Lighthouse Landmark (northeast rocky rise)
  const lhX = 15.6;
  const lhZ = -12.0;
  const lhBaseY = getIslandTerrainHeight(lhX, lhZ) - 0.16;
  const lighthouse = new THREE.Group();
  lighthouse.position.set(lhX, lhBaseY, lhZ);
  scene.add(lighthouse);
  solidCircles.push({ x: lhX, z: lhZ, r: 2.05, label: "lighthouse" });

  // Coastal rocky plinth under lighthouse
  const lhRockOffsets = [
    [0, 0.25, 0, 1.9, 0.55],
    [-1.15, 0.12, 0.75, 1.05, 0.6],
    [1.15, 0.12, -0.65, 1.0, 0.58],
    [0.6, 0.1, 1.1, 0.9, 0.5]
  ];
  for (const [rx, ry, rz, rr, rsy] of lhRockOffsets) {
    const rMesh = new THREE.Mesh(
      new THREE.DodecahedronGeometry(rr, 0),
      mat("#8b9f99", 0.94)
    );
    rMesh.position.set(rx, ry, rz);
    rMesh.scale.y = rsy;
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    lighthouse.add(rMesh);
  }

  // Alternating white & red striped tapered tower
  const lhStripes = [
    { y: 1.15, h: 1.5, rb: 1.08, rt: 0.94, color: "#f6f2e8" },
    { y: 2.65, h: 1.5, rb: 0.94, rt: 0.80, color: "#d85b4b" },
    { y: 4.15, h: 1.5, rb: 0.80, rt: 0.68, color: "#f6f2e8" },
    { y: 5.55, h: 1.3, rb: 0.68, rt: 0.58, color: "#d85b4b" }
  ];
  for (const st of lhStripes) {
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(st.rt, st.rb, st.h, 14),
      mat(st.color, 0.86)
    );
    cyl.position.y = st.y;
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    lighthouse.add(cyl);
  }

  // Gallery deck + dark railing posts
  const gallery = new THREE.Mesh(
    new THREE.CylinderGeometry(0.84, 0.72, 0.22, 14),
    mat("#3b4a4d", 0.75)
  );
  gallery.position.y = 6.28;
  gallery.castShadow = true;
  lighthouse.add(gallery);

  for (let p = 0; p < 8; p++) {
    const pa = (p / 8) * Math.PI * 2;
    const railPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6),
      mat("#2e3b3d")
    );
    railPost.position.set(Math.cos(pa) * 0.78, 6.56, Math.sin(pa) * 0.78);
    lighthouse.add(railPost);
  }

  // Glowing lantern room + 1 soft beacon PointLight + red cap roof
  const lanternRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.48, 0.86, 12),
    mat("#fff0ba", 0.2, { emissive: "#ffe088", emissiveIntensity: 0.95 })
  );
  lanternRoom.position.y = 6.82;
  lighthouse.add(lanternRoom);

  const lhLight = new THREE.PointLight("#ffe49e", 1.8, 13, 1.5);
  lhLight.position.set(0, 6.85, 0);
  lighthouse.add(lhLight);

  const lhCap = new THREE.Mesh(
    new THREE.ConeGeometry(0.68, 0.85, 14),
    mat("#c94c3d", 0.78)
  );
  lhCap.position.y = 7.62;
  lhCap.castShadow = true;
  lighthouse.add(lhCap);

  // Coastal & hillside rocks (excluding lighthouse outcrop)
  const rockCoords = [
    [-21.0, -3.5, 1.15],
    [-19.6, 3.2, 0.92],
    [-16.8, 10.6, 1.05],
    [19.8, -3.0, 1.1]
  ];
  for (const [rx, rz, rScale] of rockCoords) {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.95 * rScale, 0),
      mat("#8fa8a0", 0.95)
    );
    rock.position.set(rx, getIslandTerrainHeight(rx, rz) + 0.22 * rScale, rz);
    rock.scale.y = 0.68;
    rock.rotation.y = rng() * Math.PI;
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
    solidCircles.push({ x: rx, z: rz, r: 0.82 * rScale, label: "rock" });
  }

  // Wildflower Garden signpost & decorative background blooms
  const gardenX = 11.8;
  const gardenZ = 5.0;
  const gardenSign = new THREE.Group();
  gardenSign.position.set(
    gardenX + 1.5,
    getIslandTerrainHeight(gardenX + 1.5, gardenZ - 1.1),
    gardenZ - 1.1
  );
  gardenSign.rotation.y = -0.5;
  scene.add(gardenSign);
  box(gardenSign, [0.12, 1.05, 0.12], [0, 0.52, 0], mat("#8c6547"));
  box(gardenSign, [0.85, 0.42, 0.1], [0, 0.92, 0.05], mat("#e8d6b3"));

  const flowerPalette = ["#f2b7b0", "#f3d77c", "#d9c4ef", "#ffb997"];
  for (let i = 0; i < 40; i++) {
    let fx, fz;
    if (i < 14) {
      const angle = (i / 14) * Math.PI * 2 + rng() * 0.35;
      const dist = 0.9 + rng() * 1.9;
      fx = gardenX + Math.cos(angle) * dist;
      fz = gardenZ + Math.sin(angle) * dist;
    } else {
      fx = (rng() - 0.5) * 34;
      fz = (rng() - 0.5) * 26;
    }
    if ((fx / 20.5) ** 2 + (fz / 16.2) ** 2 > 1) continue;
    if (Math.hypot(fx - cottageX, fz - cottageZ) < 4.3) continue;
    if (Math.abs(fx - pier.x) < 2.8 && fz > 13.5) continue;

    const fy = getIslandTerrainHeight(fx, fz);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.03, 0.32, 5),
      mat("#588a5b")
    );
    stem.position.set(fx, fy + 0.15, fz);
    scene.add(stem);

    const bloom = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 8, 6),
      mat(flowerPalette[i % flowerPalette.length], 0.75)
    );
    bloom.position.set(fx, fy + 0.33, fz);
    scene.add(bloom);
  }

  // Stage 3: 3D Respawnable Foraging Nodes across the island
  function buildForageVisual(kind) {
    const group = new THREE.Group();
    if (kind === "sunpetal_flower") {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.34;
        const ox = Math.cos(a) * r;
        const oz = Math.sin(a) * r;
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.035, 0.44, 6),
          mat("#4f8754")
        );
        stem.position.set(ox, 0.22, oz);
        group.add(stem);
        const blossom = new THREE.Mesh(
          new THREE.SphereGeometry(0.17, 10, 8),
          mat(i % 2 === 0 ? "#ffd966" : "#ff9eb5", 0.5, {
            emissive: "#ffd26a",
            emissiveIntensity: 0.2
          })
        );
        blossom.position.set(ox, 0.46, oz);
        blossom.castShadow = true;
        group.add(blossom);
      }
    } else if (kind === "coral_seashell") {
      for (let i = 0; i < 3; i++) {
        const ox = (i - 1) * 0.32;
        const oz = (i % 2) * 0.22 - 0.1;
        const shell = new THREE.Mesh(
          new THREE.SphereGeometry(0.2, 12, 8),
          mat(i === 1 ? "#ffd5cc" : "#fff1e6", 0.45, {
            emissive: "#ffc4b8",
            emissiveIntensity: 0.16
          })
        );
        shell.scale.set(1.15, 0.55, 0.95);
        shell.position.set(ox, 0.11, oz);
        shell.rotation.y = i * 0.8;
        shell.castShadow = true;
        group.add(shell);
      }
    } else if (kind === "breeze_lavender") {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const ox = Math.cos(a) * 0.28;
        const oz = Math.sin(a) * 0.28;
        const stalk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.025, 0.03, 0.52, 6),
          mat("#568259")
        );
        stalk.position.set(ox, 0.25, oz);
        group.add(stalk);
        const spike = new THREE.Mesh(
          new THREE.ConeGeometry(0.12, 0.34, 7),
          mat("#b998e8", 0.55, { emissive: "#a882e0", emissiveIntensity: 0.18 })
        );
        spike.position.set(ox, 0.55, oz);
        spike.castShadow = true;
        group.add(spike);
      }
    } else if (kind === "pine_mushroom") {
      const offsets = [
        [0, 0, 1.05],
        [-0.32, 0.2, 0.82],
        [0.3, -0.16, 0.75]
      ];
      for (const [ox, oz, sc] of offsets) {
        const stalk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08 * sc, 0.1 * sc, 0.32 * sc, 8),
          mat("#f5ead6")
        );
        stalk.position.set(ox, 0.16 * sc, oz);
        group.add(stalk);
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.23 * sc, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
          mat("#d96b52", 0.6)
        );
        cap.position.set(ox, 0.3 * sc, oz);
        cap.castShadow = true;
        group.add(cap);
      }
    }
    return group;
  }

  const forageDefinitions = [
    {
      id: "forage_garden",
      name: "the flower garden",
      x: gardenX,
      z: gardenZ,
      radius: 3.0,
      itemId: "sunpetal_flower",
      respawnSec: 12,
      promptLabel: "GATHER"
    },
    {
      id: "forage_beach_shells",
      name: "the seashell shore",
      x: -8.6,
      z: 16.2,
      radius: 2.9,
      itemId: "coral_seashell",
      respawnSec: 14,
      promptLabel: "GATHER"
    },
    {
      id: "forage_lavender_hill",
      name: "the lavender hillside",
      x: 9.2,
      z: -7.4,
      radius: 2.9,
      itemId: "breeze_lavender",
      respawnSec: 14,
      promptLabel: "GATHER"
    },
    {
      id: "forage_forest_mushroom",
      name: "the shady pine grove",
      x: -12.4,
      z: -5.4,
      radius: 2.9,
      itemId: "pine_mushroom",
      respawnSec: 16,
      promptLabel: "GATHER"
    }
  ];

  const forageNodes = new Map();
  const interactionSpots = [
    {
      id: "cottage",
      name: "the cottage tea bench",
      x: -3.2,
      z: 0.1,
      radius: 3.1,
      action: "tea",
      promptLabel: "TEA"
    },
    {
      id: "pier",
      name: "the fishing pier",
      x: pier.x,
      z: 25.4,
      radius: 3.0,
      action: "fish",
      promptLabel: "FISH"
    }
  ];

  const spotRings = [];
  for (const spot of interactionSpots) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 24),
      new THREE.MeshBasicMaterial({
        color: spot.action === "fish" ? "#fff3c4" : spot.action === "tea" ? "#ffd9a8" : "#ffffff",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.46
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(spot.x, getGroundHeight(spot.x, spot.z) + 0.04, spot.z);
    scene.add(ring);
    spotRings.push({ mesh: ring, spotId: spot.id });
  }

  for (const def of forageDefinitions) {
    const groundY = getGroundHeight(def.x, def.z);
    const meshGroup = buildForageVisual(def.itemId);
    meshGroup.position.set(def.x, groundY, def.z);
    scene.add(meshGroup);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.68, 24),
      new THREE.MeshBasicMaterial({
        color: "#eaffd0",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.5
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(def.x, groundY + 0.04, def.z);
    scene.add(ring);

    const spot = {
      id: def.id,
      name: def.name,
      x: def.x,
      z: def.z,
      radius: def.radius,
      action: "gather",
      itemId: def.itemId,
      promptLabel: def.promptLabel
    };
    interactionSpots.push(spot);
    spotRings.push({ mesh: ring, spotId: def.id });
    forageNodes.set(def.id, {
      ...def,
      groundY,
      meshGroup,
      ring,
      cooldown: 0
    });
  }

  // 5. Cozy Island Cat (rounded ginger/calico near the pier entrance)
  function createCatBubbleSprite() {
    const canvas = document.createElement("canvas");
    canvas.width = 192;
    canvas.height = 76;
    const ctx = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(0, 1.38, 0);
    sprite.scale.set(1.5, 0.6, 1);
    sprite.visible = false;

    let expiresAt = 0;
    function show(text) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
      ctx.beginPath();
      ctx.roundRect(14, 10, 164, 48, 22);
      ctx.fill();
      ctx.strokeStyle = "rgba(216, 132, 92, 0.45)";
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = "#4d3528";
      ctx.font = "700 24px Inter, system-ui, Apple Color Emoji, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 96, 35);
      texture.needsUpdate = true;

      expiresAt = performance.now() + 2800;
      material.opacity = 1;
      sprite.visible = true;
    }

    function update() {
      if (!sprite.visible) return;
      const rem = expiresAt - performance.now();
      if (rem <= 0) {
        sprite.visible = false;
        return;
      }
      material.opacity = rem < 600 ? rem / 600 : 1;
    }

    return { sprite, show, update };
  }

  const catX = 2.65;
  const catZ = 16.4;
  const catGroup = new THREE.Group();
  catGroup.position.set(catX, getGroundHeight(catX, catZ), catZ);
  catGroup.rotation.y = 0.55;
  scene.add(catGroup);
  solidCircles.push({ x: catX, z: catZ, r: 0.45, label: "cat" });

  const catBodyGroup = new THREE.Group();
  catGroup.add(catBodyGroup);

  const gingerMat = mat("#e89a5c", 0.88);
  const creamMat = mat("#fff4e3", 0.9);
  const cocoaPatchMat = mat("#6e4b3a", 0.9);

  // Rounded seated body
  const catTorso = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), gingerMat);
  catTorso.position.set(0, 0.25, 0);
  catTorso.scale.set(0.95, 1.05, 1.15);
  catTorso.castShadow = true;
  catBodyGroup.add(catTorso);

  // Soft cream chest & calico back patch
  const catChest = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), creamMat);
  catChest.position.set(0, 0.27, 0.17);
  catChest.scale.set(0.9, 1.0, 0.65);
  catBodyGroup.add(catChest);

  const catPatch = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), cocoaPatchMat);
  catPatch.position.set(0.12, 0.34, -0.06);
  catPatch.scale.set(0.85, 0.7, 1.0);
  catBodyGroup.add(catPatch);

  // Front paws
  for (const sx of [-0.1, 0.1]) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), creamMat);
    paw.position.set(sx, 0.06, 0.24);
    paw.scale.set(0.95, 0.65, 1.25);
    paw.castShadow = true;
    catGroup.add(paw);
  }

  // Head + twitching ears + cute face
  const catHead = new THREE.Group();
  catHead.position.set(0, 0.54, 0.16);
  catBodyGroup.add(catHead);

  const catSkull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), gingerMat);
  catSkull.scale.set(1.08, 0.94, 0.98);
  catSkull.castShadow = true;
  catHead.add(catSkull);

  const catMuzzle = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), creamMat);
  catMuzzle.position.set(0, -0.055, 0.16);
  catMuzzle.scale.set(1.15, 0.75, 0.65);
  catHead.add(catMuzzle);

  const catEars = [];
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(
      new THREE.ConeGeometry(0.078, 0.14, 6),
      side === -1 ? cocoaPatchMat : gingerMat
    );
    ear.position.set(side * 0.14, 0.18, 0.01);
    ear.rotation.z = -side * 0.26;
    ear.castShadow = true;
    catHead.add(ear);
    catEars.push({ mesh: ear, side });

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), mat("#2e241e", 0.3));
    eye.position.set(side * 0.085, 0.015, 0.195);
    catHead.add(eye);
  }

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), mat("#d97e74", 0.5));
  nose.position.set(0, -0.03, 0.22);
  catHead.add(nose);

  // Curved wagging tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.17, -0.25);
  catBodyGroup.add(tailPivot);

  const tailSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 0.36, 8), gingerMat);
  tailSeg1.position.set(0, 0.14, -0.1);
  tailSeg1.rotation.x = -0.58;
  tailSeg1.castShadow = true;
  tailPivot.add(tailSeg1);

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), creamMat);
  tailTip.position.set(0, 0.29, -0.2);
  tailPivot.add(tailTip);

  const catBubble = createCatBubbleSprite();
  catGroup.add(catBubble.sprite);

  interactionSpots.push({
    id: "island_cat",
    name: "the island cat",
    x: catX,
    z: catZ,
    radius: 2.35,
    action: "pet",
    promptLabel: "PET"
  });

  let catHappyUntil = 0;
  let catAutoCooldown = 0;
  let catToggle = false;
  function petCat() {
    catToggle = !catToggle;
    catBubble.show(catToggle ? "야옹 ♪" : "💖");
    catHappyUntil = performance.now() + 1800;
    catAutoCooldown = 12;
  }

  // 6. Circling Seagulls high above the island & lighthouse
  const seagulls = [];
  const gullWhite = mat("#fffdf8", 0.85);
  const gullTip = mat("#64767d", 0.85);
  for (let i = 0; i < 4; i++) {
    const gull = new THREE.Group();
    const gullBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.36, 4, 8), gullWhite);
    gullBody.rotation.x = Math.PI / 2;
    gull.add(gullBody);

    const wingPivotL = new THREE.Group();
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.04, 0.22), gullWhite);
    wingL.position.x = -0.36;
    wingPivotL.add(wingL);
    const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 0.16), gullTip);
    tipL.position.x = -0.8;
    wingPivotL.add(tipL);
    gull.add(wingPivotL);

    const wingPivotR = new THREE.Group();
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.04, 0.22), gullWhite);
    wingR.position.x = 0.36;
    wingPivotR.add(wingR);
    const tipR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 0.16), gullTip);
    tipR.position.x = 0.8;
    wingPivotR.add(tipR);
    gull.add(wingPivotR);

    gull.scale.setScalar(1.15 + (i % 2) * 0.22);
    scene.add(gull);
    seagulls.push({
      group: gull,
      wingL: wingPivotL,
      wingR: wingPivotR,
      cx: i < 2 ? 2 : 11,
      cz: i < 2 ? 3 : -8,
      rx: 8.5 + i * 2.0,
      rz: 7.2 + i * 1.6,
      height: 6.8 + (i % 3) * 1.65,
      speed: 0.24 + (i % 3) * 0.05,
      phase: i * 1.57
    });
  }

  // 7. Three fluttering butterflies over the meadow/garden
  const butterflies = [];
  const bfColors = ["#ffd24c", "#ff9eb8", "#84d9f0"];
  const bfSpots = [
    [gardenX, gardenZ],
    [-1.5, 4.2],
    [6.5, 9.2]
  ];
  const bfBodyMat = new THREE.MeshBasicMaterial({ color: "#4e3e35" });
  for (let i = 0; i < 3; i++) {
    const bf = new THREE.Group();
    const wMat = new THREE.MeshBasicMaterial({
      color: bfColors[i],
      side: THREE.DoubleSide
    });
    const wL = new THREE.Mesh(new THREE.CircleGeometry(0.155, 6), wMat);
    wL.position.x = -0.115;
    wL.rotation.x = Math.PI / 2;
    const wR = new THREE.Mesh(new THREE.CircleGeometry(0.155, 6), wMat);
    wR.position.x = 0.115;
    wR.rotation.x = Math.PI / 2;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), bfBodyMat);
    body.scale.z = 2.1;
    bf.add(wL, wR, body);
    scene.add(bf);
    butterflies.push({
      group: bf,
      wL,
      wR,
      cx: bfSpots[i][0],
      cz: bfSpots[i][1],
      baseY: getGroundHeight(bfSpots[i][0], bfSpots[i][1]) + 1.05,
      phase: i * 2.1
    });
  }

  function harvestForageNode(spotId) {
    const node = forageNodes.get(spotId);
    if (!node || node.cooldown > 0) return null;
    node.cooldown = node.respawnSec;
    node.meshGroup.visible = false;
    node.ring.material.opacity = 0.14;
    return { itemId: node.itemId, spotName: node.name };
  }

  function getForageCooldown(spotId) {
    const node = forageNodes.get(spotId);
    return node ? node.cooldown : 0;
  }

  function updateWorldProps(dt, time, playerPos = null) {
    for (let i = 0; i < spotRings.length; i++) {
      const { mesh, spotId } = spotRings[i];
      const node = forageNodes.get(spotId);
      if (node) {
        if (node.cooldown > 0) {
          node.cooldown = Math.max(0, node.cooldown - dt);
          if (node.cooldown === 0) {
            node.meshGroup.visible = true;
            node.meshGroup.scale.setScalar(0.2);
            node.ring.material.opacity = 0.5;
          }
        }
        if (node.meshGroup.visible) {
          const targetScale = 1 + Math.sin(time * 2.4 + i) * 0.04;
          const nextS = THREE.MathUtils.lerp(node.meshGroup.scale.x, targetScale, 1 - Math.exp(-8 * dt));
          node.meshGroup.scale.setScalar(nextS);
        }
      }
      const s = 1 + Math.sin(time * 2.5 + i) * 0.07;
      mesh.scale.set(s, s, 1);
    }

    // Animate island cat (breathing, wagging tail, ear twitch, proximity greeting)
    catBubble.update();
    const isCatHappy = performance.now() < catHappyUntil;
    catBodyGroup.scale.y = 1 + Math.sin(time * 2.6) * 0.025;
    tailPivot.rotation.y = Math.sin(time * (isCatHappy ? 8.5 : 3.1)) * (isCatHappy ? 0.55 : 0.28);
    const earTwitch = (time % 4.5) > 4.25 ? Math.sin(time * 36) * 0.14 : 0;
    for (const e of catEars) {
      e.mesh.rotation.z = -e.side * 0.26 + earTwitch * e.side;
    }
    catHead.rotation.y = Math.sin(time * 0.8) * 0.14;

    catAutoCooldown = Math.max(0, catAutoCooldown - dt);
    if (playerPos && catAutoCooldown === 0) {
      const dist = Math.hypot(playerPos.x - catX, playerPos.z - catZ);
      if (dist < 2.2) {
        petCat();
      }
    }

    // Animate circling seagulls
    for (const g of seagulls) {
      const a = time * g.speed + g.phase;
      const x = g.cx + Math.cos(a) * g.rx;
      const z = g.cz + Math.sin(a) * g.rz;
      const y = g.height + Math.sin(time * 0.9 + g.phase) * 0.55;
      g.group.position.set(x, y, z);
      g.group.rotation.y = -a;
      const flap = Math.sin(time * 4.6 + g.phase * 2.3) * 0.42;
      g.wingL.rotation.z = flap;
      g.wingR.rotation.z = -flap;
    }

    // Animate gentle fluttering butterflies
    for (const bf of butterflies) {
      const a = time * 0.75 + bf.phase;
      bf.group.position.set(
        bf.cx + Math.cos(a) * 1.35,
        bf.baseY + Math.sin(time * 2.2 + bf.phase) * 0.28,
        bf.cz + Math.sin(a * 1.3) * 1.1
      );
      bf.group.rotation.y = -a;
      const flap = Math.sin(time * 16 + bf.phase) * 0.85;
      bf.wL.rotation.y = flap;
      bf.wR.rotation.y = -flap;
    }

    for (const { group, phase, amp } of swayTargets) {
      group.rotation.z = Math.sin(time * 1.35 + phase) * amp;
      group.rotation.x = Math.cos(time * 1.05 + phase * 0.7) * amp * 0.7;
    }

    for (let i = 0; i < clouds.length; i++) {
      clouds[i].position.x += dt * (0.24 + (i % 3) * 0.08);
      if (clouds[i].position.x > 72) clouds[i].position.x = -72;
    }

    waterMat.uniforms.uTime.value = time;
    water.position.y = ISLAND_CONFIG.waterLevel + Math.sin(time * 0.85) * 0.02;

    for (const { mesh, phase } of foamRings) {
      const cycle = (Math.sin(time * 0.95 + phase) + 1) * 0.5;
      const sx = 27.1 + cycle * 1.15;
      const sz = 22.2 + cycle * 0.95;
      mesh.scale.set(sx, sz, 1);
      mesh.material.opacity = 0.08 + (1 - cycle) * 0.36;
    }
  }

  // Soft fluffy low-poly cloud clusters
  const clouds = [];
  const cloudMat = mat("#fffdf7", 0.95);
  for (let i = 0; i < 10; i++) {
    const cloud = new THREE.Group();
    cloud.position.set(-54 + i * 13.5, 21 + (i % 3) * 3.8, -42 - (i % 2) * 18);
    cloud.scale.setScalar(0.9 + (i % 3) * 0.16);
    scene.add(cloud);

    const puffs = [
      [-1.8, -0.1, 0.2, 1.75],
      [0, 0.45, 0, 2.35],
      [1.85, 0.05, -0.15, 1.9],
      [3.1, -0.25, 0.1, 1.45]
    ];
    for (const [px, py, pz, r] of puffs) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), cloudMat);
      puff.position.set(px, py, pz);
      puff.scale.y = 0.68;
      cloud.add(puff);
    }
    clouds.push(cloud);
  }

  return {
    water,
    clouds,
    solidCircles,
    interactionSpots,
    harvestForageNode,
    getForageCooldown,
    petCat,
    updateWorldProps
  };
}
