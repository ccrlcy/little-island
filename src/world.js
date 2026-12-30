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

export function buildIslandWorld(scene) {
  const rng = createRng(20261230);
  const solidCircles = [];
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

  // Procedural noise textures for natural sand, grass, and stepping stones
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
    speckColors: ["#68965d", "#8ebe7f", "#9dcc88", "#5d8755"],
    repeat: 9,
    seed: 707,
    count: 2800,
    streak: true
  });
  const stoneTex = createSurfaceTexture({
    baseHex: "#d7c8a5",
    speckColors: ["#c3b28e", "#e6dac0"],
    repeat: 2,
    seed: 909,
    count: 900,
    streak: false
  });

  // Island terrain domes (sand + grass)
  const island = new THREE.Group();
  scene.add(island);

  const sand = new THREE.Mesh(
    new THREE.SphereGeometry(1, 64, 32),
    new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.94 })
  );
  sand.scale.set(...ISLAND_CONFIG.sandScale);
  sand.position.y = ISLAND_CONFIG.sandY;
  sand.receiveShadow = true;
  island.add(sand);

  const grass = new THREE.Mesh(
    new THREE.SphereGeometry(1, 64, 32),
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

  // Pine trees placed directly on terrain surface
  function addTree(x, z, scale = 1) {
    solidCircles.push({ x, z, r: 0.92 * scale, label: "tree" });
    const g = new THREE.Group();
    g.position.set(x, getIslandTerrainHeight(x, z) - 0.08, z);
    g.scale.setScalar(scale);
    scene.add(g);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.34, 2.1, 8),
      mat("#8c6547")
    );
    trunk.position.y = 1.0;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    const colors = ["#477e61", "#5b9369", "#6da476"];
    for (let i = 0; i < 3; i++) {
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(1.55 - i * 0.2, 2.35, 8),
        mat(colors[i])
      );
      crown.position.y = 2.15 + i * 0.85;
      crown.rotation.y = i * 0.65;
      crown.castShadow = true;
      crown.receiveShadow = true;
      g.add(crown);
    }
  }

  [
    [-15, -8, 1.15],
    [-12, -13, 0.92],
    [-18, -2, 0.92],
    [-8.5, -14.2, 1.05],
    [-18.2, 7.5, 1.08],
    [-13.5, 12.2, 0.86],
    [11.5, -12.8, 1.05],
    [16.5, -7.8, 0.95],
    [18.2, 2.8, 1.08],
    [13.8, 11.4, 0.9],
    [-4.5, 14.2, 0.86]
  ].forEach(([x, z, s]) => addTree(x, z, s));

  // Cozy Cottage with grounded stone foundation & porch bench
  const cottageX = -6.0;
  const cottageZ = -3.2;
  const cottageBaseY = getIslandTerrainHeight(cottageX, cottageZ) - 0.14;
  const cottage = new THREE.Group();
  cottage.position.set(cottageX, cottageBaseY, cottageZ);
  scene.add(cottage);
  solidCircles.push({ x: cottageX, z: cottageZ, r: 3.25, label: "cottage" });

  box(cottage, [5.6, 0.7, 4.6], [0, -0.15, 0], mat("#a8b2ab"), false);
  box(cottage, [5.2, 3.3, 4.2], [0, 1.75, 0], mat("#f4e8cd"));

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.15, 2.45, 4), mat("#c97957"));
  roof.position.y = 4.55;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  cottage.add(roof);

  box(cottage, [0.65, 1.4, 0.65], [1.4, 4.7, -0.8], mat("#b06a4f"));
  box(cottage, [1.1, 2.1, 0.16], [0, 1.15, 2.14], mat("#7b5948"));
  box(cottage, [1.6, 0.24, 0.85], [0, 0.12, 2.55], mat("#cbbba0"), false);
  box(
    cottage,
    [0.85, 0.9, 0.12],
    [-1.45, 2.1, 2.16],
    mat("#ffe7a8", 0.4, { emissive: "#ffd27d", emissiveIntensity: 0.35 })
  );
  box(
    cottage,
    [0.85, 0.9, 0.12],
    [1.45, 2.1, 2.16],
    mat("#ffe7a8", 0.4, { emissive: "#ffd27d", emissiveIntensity: 0.35 })
  );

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

  // Wooden Fishing Pier extending cleanly from the beach out over the ocean
  const { pier } = ISLAND_CONFIG;
  const pierGroup = new THREE.Group();
  pierGroup.position.set(pier.x, pier.deckY, pier.startZ);
  scene.add(pierGroup);

  const plankCount = 9;
  const plankSpacing = 1.12;
  for (let i = 0; i < plankCount; i++) {
    box(
      pierGroup,
      [pier.halfWidth * 2, 0.18, 1.02],
      [0, -0.09, 0.5 + i * plankSpacing],
      mat(i % 2 ? "#b78b61" : "#c89d6f")
    );
  }
  for (const px of [-1.85, 1.85]) {
    for (const pz of [0.5, 3.8, 7.1, 9.6]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.16, 2.2, 8),
        mat("#876246")
      );
      post.position.set(px, -0.82, pz);
      post.castShadow = true;
      pierGroup.add(post);
    }
  }
  const lanternPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 1.75, 8),
    mat("#7d5a3f")
  );
  lanternPost.position.set(-1.82, 0.85, 9.55);
  lanternPost.castShadow = true;
  pierGroup.add(lanternPost);

  const lanternLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 10),
    mat("#fff0ba", 0.3, { emissive: "#ffcf70", emissiveIntensity: 0.7 })
  );
  lanternLamp.position.set(-1.82, 1.8, 9.55);
  pierGroup.add(lanternLamp);

  box(pierGroup, [0.65, 0.44, 0.5], [1.62, 0.22, 9.4], mat("#a57850"));

  // Coastal & hillside rocks
  const rockCoords = [
    [-21.0, -3.5, 1.15],
    [-19.6, 3.2, 0.92],
    [-16.8, 10.6, 1.05],
    [19.8, -3.0, 1.1],
    [15.6, -12.4, 0.88]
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
      name: "the cottage bench",
      x: -3.2,
      z: 0.1,
      radius: 3.1,
      action: "rest",
      promptLabel: "REST"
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
        color: spot.action === "fish" ? "#fff3c4" : "#ffffff",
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

  function updateWorldProps(dt, time) {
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
    updateWorldProps
  };
}
