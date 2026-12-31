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
  // Waterline ellipse of the sand dome at waterLevel (used by the ocean shader)
  shoreline: [27.75, 22.85],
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
  cottage: {
    x: -6.0,
    z: -3.6,
    baseYOffset: -0.16,
    scale: 1.9,
    frontZ: 2.52,
    doorX: 0
  },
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

// ─────────────────────────────────────────────────────────────────────────────
// Procedural canvas textures (rich sunny palette)
// ─────────────────────────────────────────────────────────────────────────────
function createSurfaceTexture({
  baseHex,
  speckColors,
  repeat = 8,
  seed = 101,
  count = 2200,
  blotches = 0,
  blotchColors = null,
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

  // Large soft colour patches for organic, hand-painted mottling
  if (blotches > 0) {
    const palette = blotchColors || speckColors;
    for (let i = 0; i < blotches; i++) {
      const bx = rng() * size;
      const by = rng() * size;
      const br = 18 + rng() * 46;
      const grad = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      const col = palette[Math.floor(rng() * palette.length)];
      grad.addColorStop(0, col);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = 0.1 + rng() * 0.14;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (let i = 0; i < count; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const color = speckColors[Math.floor(rng() * speckColors.length)];
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.14 + rng() * 0.22;
    if (streak) {
      const w = 1.2 + rng() * 1.6;
      const h = 3.5 + rng() * 5.0;
      ctx.fillRect(x, y, w, h);
    } else {
      const r = 0.8 + rng() * 2.0;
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

// ─────────────────────────────────────────────────────────────────────────────
// World builder
// ─────────────────────────────────────────────────────────────────────────────
export function buildIslandWorld(scene, assets = null) {
  const rng = createRng(20261230);
  const solidCircles = [];
  const swayTargets = [];
  const mat = (color, roughness = 0.92, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  const hasModel = (key) => Boolean(assets && assets.has(key));

  // ── Sky dome (zenith azure → soft horizon haze, with gentle sun bloom) ─────
  const sunDir = new THREE.Vector3(-32, 36, 24).normalize();
  const skyGeo = new THREE.SphereGeometry(190, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color("#3d9ce4") },
      uMidColor: { value: new THREE.Color("#8cd3f2") },
      uHorizonColor: { value: new THREE.Color("#fdf2dc") },
      uSunDir: { value: sunDir.clone() }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.2, h));
        col = mix(col, uTopColor, smoothstep(0.14, 0.72, h));
        float sunAmt = pow(max(dot(dir, uSunDir), 0.0), 10.0);
        col += vec3(1.0, 0.86, 0.62) * sunAmt * 0.26;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // ── Custom Shader Ocean ───────────────────────────────────────────────────
  // Vivid emerald-turquoise shallow glow hugging the sand shoreline, richer
  // cobalt/cerulean deep water, multi-directional organic ripples, animated
  // shoreline foam, caustics shimmer, Fresnel sky reflection and sun sparkles.
  const [SHX, SHZ] = ISLAND_CONFIG.shoreline;
  const waterMat = new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      uTime: { value: 0 },
      uShallowGlow: { value: new THREE.Color("#3af292") },
      uShallow: { value: new THREE.Color("#16e89a") },
      uMid: { value: new THREE.Color("#10c8b8") },
      uDeep: { value: new THREE.Color("#0b8ad6") },
      uAbyss: { value: new THREE.Color("#073f96") },
      uSkyHorizon: { value: new THREE.Color("#bfe8ff") },
      uSkyZenith: { value: new THREE.Color("#2f90e6") },
      uSunDir: { value: sunDir.clone() },
      uFogColor: { value: new THREE.Color("#a9dcf4") },
      uFogDensity: { value: 0.0024 },
      uShore: { value: new THREE.Vector2(SHX, SHZ) }
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float dist = length(wp.xz);
        float swell = sin(wp.x * 0.11 + uTime * 0.8) * cos(wp.z * 0.13 - uTime * 0.62);
        swell += 0.5 * sin(wp.x * 0.23 - wp.z * 0.19 + uTime * 1.05);
        wp.y += swell * 0.11 * smoothstep(25.0, 48.0, dist);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallowGlow;
      uniform vec3 uShallow;
      uniform vec3 uMid;
      uniform vec3 uDeep;
      uniform vec3 uAbyss;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec2 uShore;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.55;
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(17.1, -9.2);
          a *= 0.5;
        }
        return v;
      }
      float waveH(vec2 p, float t) {
        float h = 0.0;
        h += sin(dot(p, vec2(0.34, 0.21)) + t * 1.05) * 0.55;
        h += sin(dot(p, vec2(-0.26, 0.43)) - t * 0.9 + 1.7) * 0.45;
        h += sin(dot(p, vec2(0.74, -0.48)) + t * 1.45 + 0.4) * 0.26;
        h += sin(dot(p, vec2(-0.95, -0.71)) - t * 1.75 + 2.3) * 0.17;
        h += (fbm(p * 0.55 + vec2(t * 0.13, -t * 0.09)) - 0.5) * 1.5;
        h += (noise(p * 1.5 - vec2(t * 0.22, t * 0.16)) - 0.5) * 0.55;
        return h;
      }
      vec3 waveNormal(vec2 p, float t) {
        float eps = 0.2;
        float h0 = waveH(p, t);
        float hx = waveH(p + vec2(eps, 0.0), t);
        float hz = waveH(p + vec2(0.0, eps), t);
        // primary swell normal + finer chop for crisp sun glints
        vec3 n = vec3((h0 - hx) * 0.86, 1.0, (h0 - hz) * 0.86);
        float c0 = noise(p * 1.9 + vec2(t * 0.31, -t * 0.24));
        float cx = noise((p + vec2(0.13, 0.0)) * 1.9 + vec2(t * 0.31, -t * 0.24));
        float cz = noise((p + vec2(0.0, 0.13)) * 1.9 + vec2(t * 0.31, -t * 0.24));
        n.x += (c0 - cx) * 0.55;
        n.z += (c0 - cz) * 0.55;
        return normalize(n);
      }

      void main() {
        vec2 sp = vWorldPos.xz;

        // Organic wobbled elliptical shoreline distance (0 = waterline)
        float wob = (fbm(sp * 0.13 + 5.0) - 0.5) * 0.075 + (noise(sp * 0.42 + 9.0) - 0.5) * 0.022;
        float ang = atan(sp.y, sp.x);
        wob += sin(ang * 7.0 + 1.3) * 0.012;
        float e = length(sp / uShore) + wob;
        float depth = max(e - 1.0, 0.0);

        // Depth colour bands: bright emerald glow → emerald-turquoise ring → cerulean → cobalt
        vec3 base = mix(uShallowGlow, uShallow, smoothstep(0.0, 0.05, depth));
        base = mix(base, uMid, smoothstep(0.14, 0.42, depth));
        base = mix(base, uDeep, smoothstep(0.4, 1.05, depth));
        base = mix(base, uAbyss, smoothstep(1.0, 2.5, depth));

        // Sunlit emerald glow ribbon hugging the beach
        float glowBand = 1.0 - smoothstep(0.0, 0.2, depth);
        base += uShallowGlow * glowBand * 0.1;

        // Caustics shimmer in the shallows
        float caust = noise(sp * 1.7 + vec2(uTime * 0.33, -uTime * 0.21));
        caust *= noise(sp * 2.6 - vec2(uTime * 0.26, uTime * 0.3));
        float caustBand = (1.0 - smoothstep(0.1, 0.36, depth)) * (1.0 - smoothstep(0.0, 0.015, depth) * 0.5);
        base += vec3(0.32, 1.0, 0.66) * smoothstep(0.28, 0.62, caust) * caustBand * 0.34;

        // Ripple normal + Fresnel sky reflection
        vec3 n = waveNormal(sp, uTime);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(n, viewDir), 0.0);
        float fresnel = 0.008 + pow(1.0 - ndv, 4.0) * 0.22;
        vec3 refl = reflect(-viewDir, n);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(refl.y * 1.5, 0.0, 1.0));
        vec3 col = base + skyRefl * fresnel * 0.3;

        // Sun specular sparkles
        vec3 hv = normalize(uSunDir + viewDir);
        float ndh = max(dot(n, hv), 0.0);
        float spec = pow(ndh, 110.0) * 1.5;
        float sparkNoise = noise(sp * 3.9 + uTime * 0.6) * noise(sp * 6.8 - uTime * 0.5);
        float sparkle = smoothstep(0.5, 0.84, sparkNoise) * pow(ndh, 22.0) * 2.0;
        col += vec3(1.0, 0.96, 0.82) * (spec + sparkle);

        // Crisp animated shoreline foam + soft lapping breaker lines
        float foamN = fbm(sp * 0.55 + vec2(uTime * 0.22, -uTime * 0.18));
        float foamCore = 1.0 - smoothstep(0.0, 0.016 + 0.012 * foamN, depth);
        float pulse = sin(depth * 104.0 - uTime * 2.1 + foamN * 7.0) * 0.5 + 0.5;
        float foamLace = smoothstep(0.6, 0.94, pulse) * (1.0 - smoothstep(0.01, 0.06, depth));
        float breaker = sin(depth * 36.0 - uTime * 1.8 + foamN * 5.0) * 0.5 + 0.5;
        float breakerBand = smoothstep(0.88, 1.0, breaker) * (1.0 - smoothstep(0.04, 0.11, depth)) * 0.26;
        float foam = clamp(foamCore * 0.98 + foamLace * 0.55, 0.0, 1.0);
        foam = max(foam, breakerBand);
        foam *= smoothstep(0.0, 0.008, depth + 0.008);
        col = mix(col, vec3(0.97, 1.0, 0.99), foam * 0.92);

        // Exponential distance fog to match scene.fog
        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const waterGeo = new THREE.CircleGeometry(165, 128);
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = ISLAND_CONFIG.waterLevel;
  scene.add(water);

  // ── Procedural textures ───────────────────────────────────────────────────
  const sandTex = createSurfaceTexture({
    baseHex: "#eecb83",
    speckColors: ["#e3bd74", "#f9e3b0", "#d9b16a"],
    blotchColors: ["#f7d998", "#e0b972"],
    blotches: 16,
    repeat: 9,
    seed: 404,
    count: 2400
  });
  const grassTex = createSurfaceTexture({
    baseHex: "#63a939",
    speckColors: ["#76bc46", "#559a30", "#88cb54", "#4a8a29"],
    blotchColors: ["#80c64f", "#4c8e2b", "#6eb540"],
    blotches: 34,
    repeat: 8,
    seed: 707,
    count: 3600
  });
  const stoneTex = createSurfaceTexture({
    baseHex: "#e2d6ba",
    speckColors: ["#cfc1a0", "#f0e6cf", "#bfb08e"],
    blotches: 10,
    blotchColors: ["#f3ead6", "#c9ba98"],
    repeat: 2,
    seed: 909,
    count: 900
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

  // ── Island terrain domes (sand + lush vertex-tinted grass) ────────────────
  const island = new THREE.Group();
  scene.add(island);

  function buildDome(scaleVec, yPos, texture, shadeHex, lightHex, seed) {
    const geo = applyPlanarTopUVs(new THREE.SphereGeometry(1, 80, 40));
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const shade = new THREE.Color(shadeHex);
    const light = new THREE.Color(lightHex);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = 0.5 + 0.5 * Math.sin(vx * 6.3 + seed) * Math.cos(vz * 5.1 + vy * 2.2 + seed * 1.7);
      const n2 = 0.5 + 0.5 * Math.sin(vx * 13.7 - vz * 11.3 + seed * 2.3);
      const elev = THREE.MathUtils.smoothstep(vy, 0.15, 0.95);
      const mixAmt = THREE.MathUtils.clamp(n * 0.55 + n2 * 0.2 + elev * 0.45, 0, 1);
      tmp.copy(shade).lerp(light, mixAmt);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ map: texture, vertexColors: true, roughness: 0.95 })
    );
    mesh.scale.set(...scaleVec);
    mesh.position.y = yPos;
    mesh.receiveShadow = true;
    island.add(mesh);
    return mesh;
  }

  buildDome(ISLAND_CONFIG.sandScale, ISLAND_CONFIG.sandY, sandTex, "#f3e2bd", "#ffffff", 1.3);
  buildDome(ISLAND_CONFIG.grassScale, ISLAND_CONFIG.grassY, grassTex, "#d9ecb9", "#ffffff", 2.7);

  function box(parent, size, position, material, cast = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // ── Footpath: beveled stone slabs + wooden porch steps at the cottage ─────
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.88 });
  const pathPoints = [
    [-5.4, 0.25],
    [-3.8, 0.9],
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
      new THREE.CylinderGeometry(0.72 + (i % 2) * 0.12, 0.88, 0.12, 12),
      stoneMat
    );
    stone.position.set(px, py + 0.015, pz);
    stone.scale.set(1.12, 1, 0.86);
    stone.rotation.y = i * 0.45;
    stone.castShadow = false;
    stone.receiveShadow = true;
    island.add(stone);
  }

  // Warm timber + terracotta palette shared by procedural props
  const trimWood = mat("#7a4f30", 0.9);
  const warmWood = mat("#b9855a", 0.86);
  const warmWoodLight = mat("#d8ab77", 0.84);

  // ── Cottage (Quaternius House_1 · recolored terracotta shingle roof) ──────
  const cottageAnchor = WORLD_ANCHORS.cottage;
  const cottageX = cottageAnchor.x;
  const cottageZ = cottageAnchor.z;
  const cottageS = cottageAnchor.scale;
  const cottageBaseY = getIslandTerrainHeight(cottageX, cottageZ) + cottageAnchor.baseYOffset;
  const cottage = new THREE.Group();
  cottage.position.set(cottageX, cottageBaseY, cottageZ);
  scene.add(cottage);
  solidCircles.push({ x: cottageX, z: cottageZ, r: 3.1, label: "cottage" });

  const cottageFrontZ = cottageAnchor.frontZ; // local, already scaled to island units
  const cottageDoorX = cottageAnchor.doorX;

  if (hasModel("cottage_house_1")) {
    const house = assets.instantiate("cottage_house_1", {
      scale: cottageS,
      x: 0,
      y: 0,
      z: 0,
      anchorBottom: true,
      tint: {
        RoofTiles: "#d8583a",
        Plaster: "#f9ecd2",
        Wood: "#6f4529",
        Wood_Light: "#8d5c39",
        Wood_Side: "#7b4e31",
        Windows: "#ffe6a8",
        Stone_Light: "#b8b3a6",
        Stone_Dark: "#8b8d86",
        Stone: "#96968c"
      },
      emissive: {
        Windows: { color: "#ffc775", intensity: 0.85 }
      }
    });
    cottage.add(house);
  } else {
    // Procedural fallback cottage if the GLB is unavailable
    const wallMat = mat("#f5e6c8", 0.88);
    box(cottage, [4.8, 3.0, 4.6], [0, 1.6, 0], wallMat);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.15, 2.5, 4), mat("#d8583a", 0.86));
    roof.position.y = 4.3;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    cottage.add(roof);
    box(cottage, [1.05, 2.0, 0.14], [0, 1.1, 2.34], trimWood);
    box(cottage, [0.86, 1.84, 0.16], [0, 1.08, 2.38], mat("#8a5f46", 0.86));
  }

  // Cozy porch: small shingled awning over the arched door, timber brackets, lantern & flower pot
  const porchGroup = new THREE.Group();
  cottage.add(porchGroup);
  const portalY = 2.28;
  const portalZ = cottageFrontZ + 0.26;
  box(porchGroup, [0.1, 0.1, 0.72], [-0.86, portalY + 0.22, portalZ + 0.12], trimWood).rotation.x = 0.42;
  box(porchGroup, [0.1, 0.1, 0.72], [0.86, portalY + 0.22, portalZ + 0.12], trimWood).rotation.x = 0.42;
  const awning = box(porchGroup, [1.68, 0.085, 0.62], [0, portalY + 0.42, portalZ + 0.19], mat("#c54e2f", 0.86));
  awning.rotation.x = 0.34;
  box(porchGroup, [1.68, 0.08, 0.09], [0, portalY + 0.28, portalZ + 0.48], warmWoodLight);
  for (const sx of [-0.8, 0.8]) {
    box(porchGroup, [0.1, 0.1, 0.56], [sx, portalY + 0.18, portalZ + 0.11], trimWood).rotation.x = 0.34;
  }
  // Stone door stoop + step
  const stoop = box(porchGroup, [1.5, 0.16, 0.86], [0, 0.14, cottageFrontZ + 0.42], mat("#cfc4aa", 0.9), false);
  stoop.receiveShadow = true;
  box(porchGroup, [1.7, 0.12, 0.42], [0, 0.02, cottageFrontZ + 0.95], mat("#c3b79c", 0.9), false);

  // Warm glowing porch lantern (emissive only — no extra PointLight)
  const porchLantern = new THREE.Group();
  porchLantern.position.set(0.98, 1.86, cottageFrontZ + 0.12);
  porchGroup.add(porchLantern);
  box(porchLantern, [0.26, 0.05, 0.05], [-0.14, 0.28, 0], trimWood);
  box(porchLantern, [0.04, 0.26, 0.04], [0, 0.16, 0], trimWood);
  const pCap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.1, 8), mat("#3d4a4c", 0.7));
  pCap.position.y = 0.02;
  porchLantern.add(pCap);
  const pGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 12, 10),
    mat("#ffe4a8", 0.3, { emissive: "#ffb84d", emissiveIntensity: 1.35 })
  );
  pGlass.position.y = -0.12;
  pGlass.scale.y = 1.12;
  porchLantern.add(pGlass);
  const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.03, 8), mat("#3d4a4c", 0.7));
  pBase.position.y = -0.26;
  porchLantern.add(pBase);

  // Terracotta flower pot beside the door
  const potGroup = new THREE.Group();
  potGroup.position.set(-1.28, 0.05, cottageFrontZ + 0.42);
  porchGroup.add(potGroup);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.34, 12), mat("#c96842", 0.86));
  pot.position.y = 0.17;
  pot.castShadow = true;
  potGroup.add(pot);
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.035, 6, 16), mat("#d47a52", 0.86));
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.34;
  potGroup.add(potRim);
  const potLeaves = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), mat("#5aa844", 0.88));
  potLeaves.position.y = 0.47;
  potLeaves.scale.set(1.1, 0.75, 1.1);
  potLeaves.castShadow = true;
  potGroup.add(potLeaves);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat(i % 2 ? "#ff8fb0" : "#ffd54a", 0.7));
    bloom.position.set(Math.cos(a) * 0.14, 0.58 + (i % 2) * 0.04, Math.sin(a) * 0.14);
    potGroup.add(bloom);
  }

  // ── Cozy wooden bench outside the cottage (tea terrace seat) ───────────────
  const bench = new THREE.Group();
  const benchX = WORLD_ANCHORS.teaBench.x;
  const benchZ = WORLD_ANCHORS.teaBench.z;
  bench.position.set(benchX, getIslandTerrainHeight(benchX, benchZ), benchZ);
  bench.rotation.y = WORLD_ANCHORS.teaBench.rotY;
  scene.add(bench);
  box(bench, [1.55, 0.12, 0.52], [0, 0.44, 0], warmWood);
  box(bench, [1.55, 0.44, 0.1], [0, 0.72, -0.22], warmWood);
  box(bench, [1.55, 0.09, 0.13], [0, 0.95, -0.235], warmWoodLight);
  box(bench, [0.12, 0.44, 0.46], [-0.62, 0.22, 0], trimWood);
  box(bench, [0.12, 0.44, 0.46], [0.62, 0.22, 0], trimWood);
  solidCircles.push({ x: benchX, z: benchZ, r: 0.72, label: "bench" });

  // ── Wooden Fishing Pier (Quaternius Dock_Long planks + pilings + rope) ─────
  const { pier } = ISLAND_CONFIG;
  const pierGroup = new THREE.Group();
  pierGroup.position.set(pier.x, pier.deckY, pier.startZ);
  scene.add(pierGroup);

  if (hasModel("dock_long")) {
    // Dock_Long world metrics: width 9.2, length 21.7, deck top ≈ 3.80 units
    const dockScale = 0.472;
    const dockDeckTop = 3.8;
    const dock = assets.instantiate("dock_long", {
      scale: dockScale,
      x: 0.02,
      y: -dockDeckTop * dockScale + 0.05,
      z: 5.1 - 0.095 * dockScale,
      anchorBottom: false,
      tint: { Wood: "#b47a4a", LightWood: "#cf9961", String: "#e9d8b0" }
    });
    pierGroup.add(dock);
  } else {
    const beamMat = mat("#74523a", 0.94);
    for (const bx of [-1.55, 0, 1.55]) box(pierGroup, [0.22, 0.2, 10.2], [bx, -0.22, 5.1], beamMat);
    for (let i = 0; i < 14; i++) {
      box(pierGroup, [pier.halfWidth * 2, 0.15, 0.61], [0, -0.075, 0.35 + i * 0.73], warmWood);
    }
    for (const px of [-1.9, 1.9]) {
      for (const pz of [0.5, 3.8, 7.1, 9.75]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 2.35, 8), mat("#835e42", 0.9));
        post.position.set(px, -0.72, pz);
        post.castShadow = true;
        pierGroup.add(post);
      }
    }
  }

  // Pier lantern post + glowing lantern + 1 soft warm PointLight
  const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.25, 8), trimWood);
  lanternPost.position.set(-1.66, 1.1, 9.95);
  lanternPost.castShadow = true;
  pierGroup.add(lanternPost);
  box(pierGroup, [0.52, 0.09, 0.09], [-1.44, 2.16, 9.95], trimWood);
  box(pierGroup, [0.3, 0.08, 0.3], [-1.24, 2.06, 9.95], mat("#3d4a4c", 0.7));
  const lanternLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 12, 10),
    mat("#fff2c2", 0.25, { emissive: "#ffd16e", emissiveIntensity: 1.5 })
  );
  lanternLamp.position.set(-1.24, 1.86, 9.95);
  lanternLamp.scale.y = 1.12;
  pierGroup.add(lanternLamp);
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 8), mat("#3d4a4c", 0.7));
  lanternCap.position.set(-1.24, 2.07, 9.95);
  pierGroup.add(lanternCap);

  const pierLight = new THREE.PointLight("#ffd68a", 2.2, 10.5, 1.6);
  pierLight.position.set(-1.24, 1.8, 9.95);
  pierGroup.add(pierLight);

  // Tackle crate + deck rope coil
  box(pierGroup, [0.68, 0.44, 0.5], [1.55, 0.24, 9.3], mat("#a57850", 0.9));
  const deckRope = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 7, 16), mat("#e3d2aa", 0.9));
  deckRope.rotation.x = Math.PI / 2;
  deckRope.position.set(1.42, 0.06, 8.65);
  pierGroup.add(deckRope);

  // ── Hillside Lighthouse Landmark (northeast rocky rise) ───────────────────
  const lhX = WORLD_ANCHORS.lighthouse.x;
  const lhZ = WORLD_ANCHORS.lighthouse.z;
  const lhBaseY = getIslandTerrainHeight(lhX, lhZ) - 0.16;
  const lighthouse = new THREE.Group();
  lighthouse.position.set(lhX, lhBaseY, lhZ);
  scene.add(lighthouse);
  solidCircles.push({ x: lhX, z: lhZ, r: 2.1, label: "lighthouse" });

  // Stone cliff outcrop under the tower (CC0 rocks tinted cool grey-green)
  const cliffRocks = [
    ["rock_2", -1.25, 0.05, 0.85, 2.3, 0.6, "#8f9994"],
    ["rock_3", 1.2, 0.0, -0.55, 2.2, 1.9, "#a7aea5"],
    ["rock_1", 0.75, 0.05, 1.15, 2.0, 3.3, "#939d97"],
    ["rock_2", -0.85, 0.0, -1.0, 2.1, 4.4, "#a0a8a0"],
    ["rock_3", 0.05, 0.0, 0.1, 2.35, 2.7, "#98a19b"]
  ];
  for (const [key, rx, ry, rz, rScale, rot, color] of cliffRocks) {
    if (hasModel(key)) {
      const rock = assets.instantiate(key, {
        scale: rScale,
        x: rx,
        y: ry,
        z: rz,
        rotY: rot,
        tint: { Rock: color }
      });
      rock.scale.y = rScale * 0.72;
      lighthouse.add(rock);
    } else {
      const rMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 0), mat(color, 0.94));
      rMesh.position.set(rx, ry + 0.2, rz);
      rMesh.scale.y = 0.6;
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      lighthouse.add(rMesh);
    }
  }

  // Round stone plinth
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.38, 1.58, 0.95, 18),
    new THREE.MeshStandardMaterial({ map: stoneTex, color: "#d8d2c2", roughness: 0.9 })
  );
  plinth.position.y = 0.78;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  lighthouse.add(plinth);

  // Alternating cream & coral-red striped tapered tower
  const lhStripes = [
    { y: 1.85, h: 1.5, rb: 1.04, rt: 0.93, color: "#fbf4e4" },
    { y: 3.35, h: 1.5, rb: 0.93, rt: 0.81, color: "#e25640" },
    { y: 4.85, h: 1.5, rb: 0.81, rt: 0.7, color: "#fbf4e4" },
    { y: 6.2, h: 1.25, rb: 0.7, rt: 0.6, color: "#e25640" }
  ];
  for (const st of lhStripes) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(st.rt, st.rb, st.h, 18), mat(st.color, 0.86));
    cyl.position.y = st.y;
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    lighthouse.add(cyl);
  }

  // Gallery deck + railing posts + top rail ring
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.76, 0.22, 18), mat("#3b4a4d", 0.75));
  gallery.position.y = 6.9;
  gallery.castShadow = true;
  lighthouse.add(gallery);

  for (let p = 0; p < 10; p++) {
    const pa = (p / 10) * Math.PI * 2;
    const railPost = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.46, 6), mat("#2e3b3d", 0.8));
    railPost.position.set(Math.cos(pa) * 0.84, 7.2, Math.sin(pa) * 0.84);
    lighthouse.add(railPost);
  }
  const railRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.032, 6, 28), mat("#2e3b3d", 0.8));
  railRing.rotation.x = Math.PI / 2;
  railRing.position.y = 7.42;
  lighthouse.add(railRing);

  // Glowing lantern room + 1 soft beacon PointLight + red cap roof
  const lanternRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.5, 0.88, 14),
    mat("#fff0ba", 0.2, { emissive: "#ffe088", emissiveIntensity: 1.3 })
  );
  lanternRoom.position.y = 7.44;
  lighthouse.add(lanternRoom);

  const lhLight = new THREE.PointLight("#ffe49e", 2.0, 14, 1.5);
  lhLight.position.set(0, 7.46, 0);
  lighthouse.add(lhLight);

  const lhCap = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.9, 16), mat("#d24e3b", 0.78));
  lhCap.position.y = 8.28;
  lhCap.castShadow = true;
  lighthouse.add(lhCap);
  const lhFinial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), mat("#e7c05c", 0.5));
  lhFinial.position.y = 8.78;
  lighthouse.add(lhFinial);

  // ── Trees (CC0 Quaternius nature models · lush leaf-cluster canopy) ────────
  const leafTints = {
    tree_common_1: { Wood: "#7d4c30", Green: "#6dbb52" },
    tree_common_2: { Wood: "#7d4c30", Green: "#69b84f" },
    tree_common_3: { Wood: "#7d4c30", Green: "#74c058", DarkGreen: "#529f43" },
    tree_birch_1: { White: "#f3ecd9", Black: "#4b3f37", DarkGreen: "#499b42", Green: "#72c558" },
    tree_willow_1: { Wood: "#7d4c30", DarkGreen: "#5db14e" }
  };

  function addFallbackTree(x, z, scale) {
    const root = new THREE.Group();
    root.position.set(x, getIslandTerrainHeight(x, z) - 0.06, z);
    root.scale.setScalar(scale);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.3, 8), mat("#7d4c30", 0.92));
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    root.add(trunk);
    const crown = new THREE.Group();
    crown.position.y = 2.6;
    root.add(crown);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const puff = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.05 - (i % 2) * 0.18, 1),
        mat(i % 2 ? "#5aa845" : "#6cbb55", 0.88)
      );
      puff.position.set(Math.cos(a) * 0.62, (i === 0 ? 0.75 : 0.1) + (i % 2) * 0.3, Math.sin(a) * 0.62);
      puff.scale.y = 0.82;
      puff.castShadow = true;
      crown.add(puff);
    }
    scene.add(root);
    swayTargets.push({ group: crown, phase: x * 0.35 - z * 0.25, amp: 0.022 });
  }

  function addBroadleafTree(key, x, z, scale, rotY = 0) {
    solidCircles.push({ x, z, r: 0.82 * scale, label: "tree" });
    const groundY = getIslandTerrainHeight(x, z) - 0.06;
    if (hasModel(key)) {
      const tree = assets.instantiate(key, {
        scale,
        x,
        y: groundY,
        z,
        rotY,
        tint: leafTints[key] || { Green: "#63b34d", DarkGreen: "#4c9c40" }
      });
      scene.add(tree);
      swayTargets.push({ group: tree, phase: x * 0.35 - z * 0.25, amp: 0.012 });
    } else {
      addFallbackTree(x, z, scale);
    }
  }

  // Inland broadleaf trees (expanded grove for a lush layered skyline)
  [
    ["tree_common_1", -15.6, -8.6, 1.92, 0.4],
    ["tree_common_2", -11.8, -13.2, 1.7, 1.8],
    ["tree_birch_1", -18.8, -2.4, 1.75, 2.6],
    ["tree_common_3", -8.4, -14.4, 1.78, 0.9],
    ["tree_willow_1", 10.4, -13.4, 1.7, 2.2],
    ["tree_common_2", 19.6, -7.6, 1.45, 4.0],
    ["tree_common_1", -19.6, -8.0, 1.52, 3.1],
    ["tree_common_3", -3.6, -14.6, 1.6, 5.2],
    ["tree_willow_1", 7.2, -16.0, 1.5, 1.1],
    ["tree_birch_1", 2.0, -17.2, 1.45, 2.9]
  ].forEach(([key, x, z, s, ry]) => addBroadleafTree(key, x, z, s, ry));

  // Coastal palms (curved trunks + fronds)
  const palmTints = {
    palm_1: { Wood: "#a06e45", Green: "#55bb4c", DarkGreen: "#32964a" },
    palm_2: { Wood: "#a06e45", Green: "#5ec050", DarkGreen: "#379c4c" },
    palm_3: { Wood: "#a06e45", Green: "#55bb4c", DarkGreen: "#32964a", Coconuts: "#6d4527" }
  };

  function addPalmTree(key, x, z, scale, rotY = 0) {
    solidCircles.push({ x, z, r: 0.55 * scale, label: "palm" });
    const groundY = getIslandTerrainHeight(x, z) - 0.05;
    if (hasModel(key)) {
      const palm = assets.instantiate(key, {
        scale,
        x,
        y: groundY,
        z,
        rotY,
        tint: palmTints[key] || { Wood: "#a06e45", Green: "#55bb4c", DarkGreen: "#32964a" }
      });
      scene.add(palm);
      swayTargets.push({ group: palm, phase: x * 0.4 + z * 0.3, amp: 0.014 });
    } else {
      const root = new THREE.Group();
      root.position.set(x, groundY, z);
      root.scale.setScalar(scale);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 4.2, 8), mat("#9a6a45", 0.9));
      trunk.position.y = 2.1;
      trunk.castShadow = true;
      root.add(trunk);
      for (let f = 0; f < 7; f++) {
        const a = (f / 7) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 2.0), mat("#55bb4c", 0.85));
        frond.position.set(Math.cos(a) * 0.7, 4.2, Math.sin(a) * 0.7);
        frond.rotation.y = -a;
        frond.rotation.x = 0.3;
        frond.castShadow = true;
        root.add(frond);
      }
      scene.add(root);
    }
  }

  [
    ["palm_1", -18.2, 7.5, 1.08, 1.1],
    ["palm_2", -13.5, 12.2, 0.95, 0.55],
    ["palm_3", 18.2, 2.8, 1.06, -1.35],
    ["palm_1", 13.8, 11.4, 0.98, -0.55],
    ["palm_2", -4.5, 14.2, 0.9, 0.2],
    ["palm_3", 21.6, 7.8, 0.95, 2.2],
    ["palm_1", -20.6, 2.2, 0.92, -0.4]
  ].forEach(([key, x, z, s, ry]) => addPalmTree(key, x, z, s, ry));

  // ── Bushes & ferns hugging cottage, lighthouse, paths (CC0 GLBs) ──────────
  const bushTints = {
    bush_1: { Green: "#63b74f" },
    bush_2: { Green: "#6cc057" },
    bush_berries_1: { Green: "#60b34d", Berry: "#e64850" },
    fern: { Green: "#54ab4a" }
  };
  const bushList = [
    // Cottage foreground & sides
    ["bush_1", -8.9, -0.2, 1.25, 0.6, true],
    ["bush_2", -3.1, -1.2, 1.15, 1.9, true],
    ["bush_berries_1", -9.4, -4.6, 1.2, 2.4, false],
    ["bush_1", -3.0, -4.4, 1.3, 0.2, false],
    ["bush_2", -7.6, -6.9, 1.15, 3.1, false],
    ["bush_1", -4.1, -6.7, 1.05, 1.2, false],
    // Path edges
    ["bush_2", -1.0, 1.3, 0.95, 2.0, false],
    ["bush_1", 0.4, 7.6, 1.0, 0.4, false],
    ["bush_berries_1", 3.4, 4.0, 1.05, 1.3, false],
    ["bush_2", 2.8, 10.4, 0.95, 2.7, false],
    // Garden & lavender hill
    ["bush_2", 12.6, 7.4, 1.1, 0.9, false],
    ["bush_1", 10.2, 3.2, 1.15, 2.2, false],
    ["bush_berries_1", 10.6, -5.2, 1.15, 0.8, false],
    ["bush_1", 8.2, -8.6, 1.05, 1.4, false],
    // Lighthouse rise
    ["bush_1", 13.4, -11.4, 1.25, 2.5, true],
    ["bush_2", 17.9, -12.9, 1.2, 0.7, true],
    ["bush_berries_1", 16.4, -9.9, 1.05, 1.6, false],
    ["bush_2", 18.3, -10.2, 1.05, 2.9, false],
    // Forest edge
    ["bush_1", -13.4, -10.4, 1.35, 0.5, true],
    ["bush_2", -16.6, -5.6, 1.25, 1.8, false],
    ["bush_1", -7.2, -12.6, 1.25, 2.1, false],
    ["bush_berries_1", -15.0, 0.8, 1.15, 0.3, false],
    ["bush_2", -11.4, 8.6, 1.1, 1.0, false],
    ["bush_1", 6.2, -11.8, 1.2, 2.4, false],
    ["bush_2", 1.2, -12.4, 1.2, 0.2, false],
    ["bush_1", 20.0, 0.4, 1.15, 1.1, false],
    ["bush_2", -19.4, 10.4, 1.1, 2.0, false],
    ["bush_berries_1", 15.6, 8.6, 1.05, 1.7, false]
  ];
  for (const [key, bx, bz, bs, brot, solid] of bushList) {
    const eff = bs * 0.72;
    const by = getIslandTerrainHeight(bx, bz) - 0.04;
    if (hasModel(key)) {
      const bush = assets.instantiate(key, {
        scale: eff,
        x: bx,
        y: by,
        z: bz,
        rotY: brot,
        tint: bushTints[key]
      });
      scene.add(bush);
    } else {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6 * eff, 1), mat("#63b74f", 0.9));
      puff.position.set(bx, by + 0.4 * eff, bz);
      puff.scale.y = 0.8;
      puff.castShadow = true;
      scene.add(puff);
    }
    if (solid) solidCircles.push({ x: bx, z: bz, r: 0.55 * eff, label: "bush" });
  }

  // Ferns tucked around tree roots and rocks
  if (hasModel("fern")) {
    const fernSpots = [
      [-14.2, -7.3, 1.5, 0.4], [-17.4, -1.2, 1.4, 2.2], [-9.9, -13.0, 1.5, 1.1],
      [-7.0, -13.8, 1.4, 3.0], [11.8, -12.2, 1.4, 0.8], [12.6, -14.4, 1.5, 2.5],
      [18.3, -6.6, 1.35, 1.6], [4.4, -15.6, 1.5, 0.2], [-2.2, -13.5, 1.45, 2.9],
      [8.2, -14.8, 1.35, 1.9], [-12.4, -11.8, 1.3, 0.5], [20.2, -6.4, 1.3, 2.3]
    ];
    for (const [fx, fz, fs, fr] of fernSpots) {
      const fern = assets.instantiate("fern", {
        scale: fs,
        x: fx,
        y: getIslandTerrainHeight(fx, fz) - 0.02,
        z: fz,
        rotY: fr,
        tint: { Green: "#4da545" }
      });
      scene.add(fern);
    }
  }

  // ── Coastal & hillside terracotta rocks ────────────────────────────────────
  const rockTints = ["#e07a55", "#d06a4a", "#c25c40", "#b89a80", "#e58862"];
  function addRock(key, x, z, scale, rotY, colorHex, { water = false, solid = false, squash = 0.82 } = {}) {
    const baseY = water
      ? ISLAND_CONFIG.waterLevel - 0.3 * scale
      : getIslandTerrainHeight(x, z) - 0.08 * scale;
    if (hasModel(key)) {
      const rock = assets.instantiate(key, {
        scale,
        x,
        y: baseY,
        z,
        rotY,
        tint: { Rock: colorHex }
      });
      rock.scale.y = scale * squash;
      scene.add(rock);
    } else {
      const rMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 * scale, 0), mat(colorHex, 0.94));
      rMesh.position.set(x, baseY + 0.3 * scale, z);
      rMesh.scale.y = 0.68;
      rMesh.rotation.y = rotY;
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      scene.add(rMesh);
    }
    if (solid) solidCircles.push({ x, z, r: 0.36 * scale, label: "rock" });
  }

  // Shoreline boulders sitting partially in the emerald shallows
  const shoreRocks = [
    // [key, angleDeg, radialFactor, scale, colorIdx]
    ["rock_1", 16, 1.08, 3.6, 0],
    ["rock_3", 30, 1.16, 2.4, 1],
    ["rock_2", 44, 1.05, 1.7, 2],
    ["rock_1", 118, 1.11, 3.2, 0],
    ["rock_2", 132, 1.19, 2.1, 3],
    ["rock_3", 146, 1.07, 3.4, 1],
    ["rock_1", 158, 1.18, 2.8, 4],
    ["rock_2", 172, 1.07, 1.9, 2],
    ["rock_3", 188, 1.14, 2.5, 0],
    ["rock_1", 204, 1.07, 3.8, 3],
    ["rock_2", 222, 1.12, 2.6, 1],
    ["rock_3", 238, 1.2, 1.8, 4],
    ["rock_1", 252, 1.08, 2.4, 2],
    ["rock_2", 266, 1.15, 2.0, 0],
    ["rock_3", 282, 1.06, 2.0, 1],
    ["rock_1", 296, 1.14, 3.5, 4],
    ["rock_2", 318, 1.08, 2.3, 3],
    ["rock_3", 340, 1.16, 2.6, 0],
    ["rock_1", 356, 1.06, 2.6, 1]
  ];
  for (const [key, deg, rf, sc, ci] of shoreRocks) {
    const a = (deg * Math.PI) / 180;
    let x = Math.cos(a) * SHX * rf;
    let z = Math.sin(a) * SHZ * rf;
    // keep the pier approach & beach shell shore open
    if (z > 15 && Math.abs(x - pier.x) < 4.5) continue;
    if (Math.hypot(x - -8.6, z - 16.2) < 3.4) continue;
    if (Math.hypot(x - -13.5, z - 12.2) < 2.2) continue;
    addRock(key, x, z, sc, a * 2.1, rockTints[ci], { water: true, solid: false });
  }
  // A few larger boulders on the dry beach edge (with collision)
  [
    ["rock_1", -21.0, 9.6, 2.6, 0.7, 1],
    ["rock_3", -17.6, 12.8, 2.2, 2.1, 2],
    ["rock_2", 20.4, 8.8, 2.4, 1.4, 0],
    ["rock_1", 15.4, 14.6, 2.0, 3.0, 4],
    ["rock_3", 23.0, 1.0, 2.3, 0.3, 1],
    ["rock_2", -22.8, -2.6, 2.2, 1.9, 3],
    ["rock_1", -18.0, 13.8, 1.7, 2.6, 0]
  ].forEach(([key, x, z, s, r, ci]) => addRock(key, x, z, s, r, rockTints[ci], { solid: true, squash: 0.7 }));

  // Inland rocks (forest & lighthouse surroundings)
  [
    ["rock_2", -16.8, -6.0, 1.9, 0.4, 3],
    ["rock_3", -10.2, -8.4, 1.5, 1.7, 4],
    ["rock_1", 8.6, -10.6, 1.8, 2.6, 1],
    ["rock_2", 18.6, -13.4, 2.1, 0.9, 0],
    ["rock_3", 12.4, -15.4, 1.7, 2.2, 2]
  ].forEach(([key, x, z, s, r, ci]) => addRock(key, x, z, s, r, rockTints[ci], { solid: true, squash: 0.75 }));

  // Lily pads drifting near the warm south-east shallows
  if (hasModel("lilypad")) {
    const padSpots = [
      [-11.4, 20.6, 1.7, 0.4], [-9.9, 21.6, 1.35, 2.1], [16.6, 15.6, 1.55, 1.2],
      [18.2, 14.2, 1.3, 2.8], [1.8, 23.4, 1.4, 0.9]
    ];
    for (const [px, pz, ps, pr] of padSpots) {
      const pad = assets.instantiate("lilypad", {
        scale: ps,
        x: px,
        y: ISLAND_CONFIG.waterLevel + 0.035,
        z: pz,
        rotY: pr,
        tint: { Green: "#52b45a", Pink: "#ff8fbd" }
      });
      pad.traverse((n) => {
        if (n.isMesh) n.castShadow = false;
      });
      scene.add(pad);
    }
  }

  // ── Meadow helper: keep scatter clear of props, paths & interaction spots ─
  const clearZones = [
    { x: cottageX, z: cottageZ, r: 3.55 },
    { x: benchX, z: benchZ, r: 1.15 },
    { x: WORLD_ANCHORS.reflectBench.x, z: WORLD_ANCHORS.reflectBench.z, r: 1.3 },
    { x: WORLD_ANCHORS.farmBed.x, z: WORLD_ANCHORS.farmBed.z, r: 2.15 },
    { x: 11.8, z: 5.0, r: 1.1 },
    { x: -8.6, z: 16.2, r: 1.0 },
    { x: 9.2, z: -7.4, r: 1.0 },
    { x: -12.4, z: -5.4, r: 1.0 },
    { x: 2.65, z: 16.4, r: 0.85 },
    { x: 13.3, z: 3.9, r: 0.7 },
    { x: -3.2, z: 0.1, r: 1.0 }
  ];
  function nearPath(x, z, margin = 0.75) {
    for (let i = 0; i < pathPoints.length - 1; i++) {
      const [ax, az] = pathPoints[i];
      const [bx, bz] = pathPoints[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      if (Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < margin) return true;
    }
    return false;
  }
  function inClearZone(x, z, extra = 0) {
    if (Math.abs(x - pier.x) < 2.75 + extra && z > 14.2) return true;
    for (const c of clearZones) {
      if (Math.hypot(x - c.x, z - c.z) < c.r * 0.75 + extra * 0.5) return true;
    }
    return false;
  }
  function onGrassDome(x, z, limit = 0.95) {
    return (x / (ISLAND_CONFIG.grassScale[0] * limit)) ** 2 + (z / (ISLAND_CONFIG.grassScale[2] * limit)) ** 2 < 1;
  }

  // ── Instanced lush grass tufts (hundreds of CC0 Grass_Short blades) ───────
  function buildInstancedGrass() {
    const key = "grass_short";
    if (!hasModel(key)) return;
    const parts = assets.getInstancedParts(key, { tint: { Green: "#ffffff" } });
    if (!parts.length) return;
    const COUNT = 400;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const greens = ["#9ad96b", "#8ed160", "#a6df77", "#84ca57", "#9fdc70", "#90d363"];
    for (const part of parts) {
      const material = part.material.clone();
      material.color.set("#ffffff");
      material.roughness = 0.92;
      const inst = new THREE.InstancedMesh(part.geometry, material, COUNT);
      inst.castShadow = false;
      inst.receiveShadow = true;
      let placed = 0;
      let guard = 0;
      while (placed < COUNT && guard < COUNT * 14) {
        guard++;
        const x = (rng() - 0.5) * 44;
        const z = (rng() - 0.5) * 35;
        if (!onGrassDome(x, z, 0.94)) continue;
        if (inClearZone(x, z, 0.1)) continue;
        if (nearPath(x, z, 0.7)) continue;
        // avoid placing inside trunks / big bushes (solidCircles with labels)
        let blocked = false;
        for (const c of solidCircles) {
          if (Math.hypot(x - c.x, z - c.z) < c.r + 0.12) { blocked = true; break; }
        }
        if (blocked) continue;
        const y = getIslandTerrainHeight(x, z);
        const s = 0.58 + rng() * 0.56;
        dummy.position.set(x, y - 0.01, z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(s, s * (0.72 + rng() * 0.26), s);
        dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix);
        color.set(greens[Math.floor(rng() * greens.length)]);
        inst.setColorAt(placed, color);
        placed++;
      }
      inst.count = placed;
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    }
  }
  buildInstancedGrass();

  // Taller wide grass blades around the meadow & tree skirts
  if (hasModel("grass_blade")) {
    const parts = assets.getInstancedParts("grass_blade", { tint: { Green: "#ffffff" } });
    const COUNT = 70;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const greens = ["#9ad96b", "#8bcf5c", "#a3dd72", "#86cb58"];
    for (const part of parts) {
      const material = part.material.clone();
      material.color.set("#ffffff");
      material.roughness = 0.92;
      const inst = new THREE.InstancedMesh(part.geometry, material, COUNT);
      inst.castShadow = false;
      inst.receiveShadow = true;
      let placed = 0;
      let guard = 0;
      while (placed < COUNT && guard < COUNT * 18) {
        guard++;
        const x = (rng() - 0.5) * 40;
        const z = (rng() - 0.5) * 30;
        if (!onGrassDome(x, z, 0.86)) continue;
        if (inClearZone(x, z, 0.15)) continue;
        if (nearPath(x, z, 0.9)) continue;
        // cluster near a few tree bases for natural tufts
        const y = getIslandTerrainHeight(x, z);
        const s = 0.26 + rng() * 0.24;
        dummy.position.set(x, y - 0.01, z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(s, s * (0.8 + rng() * 0.35), s);
        dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix);
        color.set(greens[Math.floor(rng() * greens.length)]);
        inst.setColorAt(placed, color);
        placed++;
      }
      inst.count = placed;
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    }
  }

  // ── Instanced clustered wildflowers (CC0 Flowers · pink/yellow/lilac/cream) ─
  const flowerClusterCenters = [
    [11.8, 5.0, 2.3, 26],
    [2.6, 5.6, 1.25, 12],
    [-4.1, -0.9, 1.0, 8],
    [-8.3, -0.5, 1.0, 8],
    [6.8, 9.2, 1.7, 14],
    [-9.4, 3.4, 1.7, 12],
    [0.6, -6.4, 1.6, 11],
    [14.4, 1.8, 1.5, 10],
    [-13.8, 6.6, 1.6, 11],
    [16.8, -4.2, 1.4, 9]
  ];
  function buildWildflowers() {
    const key = "wildflowers";
    if (!hasModel(key)) return;
    const parts = assets.getInstancedParts(key, { tint: { Green: "#ffffff", Cyan: "#ffffff", Yellow: "#ffffff" } });
    if (!parts.length) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const leafGreens = ["#4fa83e", "#5cb548", "#46983a", "#63bd4f"];
    const petalColors = ["#ff8fb5", "#ffa07f", "#ffd54a", "#c9a0ff", "#fff5e6", "#ff7a9c"];
    // Build flower placements (same matrices for every part)
    const placements = [];
    for (const [cx, cz, cr, count] of flowerClusterCenters) {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard < count * 20) {
        guard++;
        const ra = rng() * Math.PI * 2;
        const rr = Math.sqrt(rng()) * cr;
        const x = cx + Math.cos(ra) * rr;
        const z = cz + Math.sin(ra) * rr;
        if (!onGrassDome(x, z, 0.96)) continue;
        if (inClearZone(x, z, 0.05) && !(Math.hypot(x - cx, z - cz) < cr * 0.4)) continue;
        if (nearPath(x, z, 0.55)) continue;
        placements.push({
          x,
          y: getIslandTerrainHeight(x, z) - 0.01,
          z,
          rot: rng() * Math.PI * 2,
          s: 0.8 + rng() * 0.52,
          petal: petalColors[Math.floor(rng() * petalColors.length)],
          leaf: leafGreens[Math.floor(rng() * leafGreens.length)]
        });
        placed++;
      }
    }
    for (const part of parts) {
      const isPetal = part.name === "Cyan" || part.name === "Yellow";
      const material = part.material.clone();
      material.color.set("#ffffff");
      material.roughness = 0.72;
      if (isPetal) {
        material.emissive = new THREE.Color("#331a22");
        material.emissiveIntensity = 0.1;
      }
      const inst = new THREE.InstancedMesh(part.geometry, material, placements.length);
      inst.castShadow = false;
      inst.receiveShadow = true;
      for (let i = 0; i < placements.length; i++) {
        const p = placements[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.set(p.s, p.s * (0.9 + ((i * 37) % 10) * 0.02), p.s);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        color.set(isPetal ? p.petal : p.leaf);
        inst.setColorAt(i, color);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    }
  }
  buildWildflowers();

  // Wildflower Garden signpost
  const gardenX = 11.8;
  const gardenZ = 5.0;
  const gardenSign = new THREE.Group();
  gardenSign.position.set(gardenX + 1.5, getIslandTerrainHeight(gardenX + 1.5, gardenZ - 1.1), gardenZ - 1.1);
  gardenSign.rotation.y = -0.5;
  scene.add(gardenSign);
  box(gardenSign, [0.12, 1.05, 0.12], [0, 0.52, 0], trimWood);
  box(gardenSign, [0.85, 0.42, 0.1], [0, 0.92, 0.05], mat("#f0dfbe", 0.86));
  box(gardenSign, [0.66, 0.08, 0.11], [0, 0.92, 0.055], mat("#8c6547", 0.86), false);
  box(gardenSign, [0.44, 0.08, 0.11], [0, 1.02, 0.055], mat("#8c6547", 0.86), false);

  // ── Stage 3: 3D Respawnable Foraging Nodes across the island ───────────────
  function buildForageVisual(kind) {
    const group = new THREE.Group();
    if (kind === "sunpetal_flower") {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.34;
        const ox = Math.cos(a) * r;
        const oz = Math.sin(a) * r;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.44, 6), mat("#4f8754"));
        stem.position.set(ox, 0.22, oz);
        group.add(stem);
        const blossom = new THREE.Mesh(
          new THREE.SphereGeometry(0.17, 10, 8),
          mat(i % 2 === 0 ? "#ffd966" : "#ff9eb5", 0.5, { emissive: "#ffd26a", emissiveIntensity: 0.24 })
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
          mat(i === 1 ? "#ffd5cc" : "#fff1e6", 0.45, { emissive: "#ffc4b8", emissiveIntensity: 0.18 })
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
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.52, 6), mat("#568259"));
        stalk.position.set(ox, 0.25, oz);
        group.add(stalk);
        const spike = new THREE.Mesh(
          new THREE.ConeGeometry(0.12, 0.34, 7),
          mat("#b998e8", 0.55, { emissive: "#a882e0", emissiveIntensity: 0.2 })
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
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * sc, 0.1 * sc, 0.32 * sc, 8), mat("#f5ead6"));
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
    { id: "forage_garden", name: "the flower garden", x: gardenX, z: gardenZ, radius: 3.0, itemId: "sunpetal_flower", respawnSec: 12, promptLabel: "GATHER" },
    { id: "forage_beach_shells", name: "the seashell shore", x: -8.6, z: 16.2, radius: 2.9, itemId: "coral_seashell", respawnSec: 14, promptLabel: "GATHER" },
    { id: "forage_lavender_hill", name: "the lavender hillside", x: 9.2, z: -7.4, radius: 2.9, itemId: "breeze_lavender", respawnSec: 14, promptLabel: "GATHER" },
    { id: "forage_forest_mushroom", name: "the shady pine grove", x: -12.4, z: -5.4, radius: 2.9, itemId: "pine_mushroom", respawnSec: 16, promptLabel: "GATHER" }
  ];

  const forageNodes = new Map();
  const interactionSpots = [
    { id: "cottage", name: "the cottage tea bench", x: -3.2, z: 0.1, radius: 3.1, action: "tea", promptLabel: "TEA" },
    { id: "pier", name: "the fishing pier", x: pier.x, z: 25.4, radius: 3.0, action: "fish", promptLabel: "FISH" }
  ];

  const spotRings = [];
  for (const spot of interactionSpots) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 24),
      new THREE.MeshBasicMaterial({
        color: spot.action === "fish" ? "#fff3c4" : "#ffd9a8",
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
      new THREE.MeshBasicMaterial({ color: "#eaffd0", side: THREE.DoubleSide, transparent: true, opacity: 0.5 })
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
    forageNodes.set(def.id, { ...def, groundY, meshGroup, ring, cooldown: 0 });
  }

  // ── 5. Cozy Island Cat (rounded ginger/calico near the pier entrance) ──────
  function createCatBubbleSprite() {
    const canvas = document.createElement("canvas");
    canvas.width = 192;
    canvas.height = 76;
    const ctx = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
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

  const catX = WORLD_ANCHORS.cat.x;
  const catZ = WORLD_ANCHORS.cat.z;
  const catGroup = new THREE.Group();
  catGroup.position.set(catX, getGroundHeight(catX, catZ), catZ);
  catGroup.rotation.y = WORLD_ANCHORS.cat.rotY;
  scene.add(catGroup);
  solidCircles.push({ x: catX, z: catZ, r: 0.45, label: "cat" });

  const catBodyGroup = new THREE.Group();
  catGroup.add(catBodyGroup);

  const gingerMat = mat("#e89a5c", 0.88);
  const creamMat = mat("#fff4e3", 0.9);
  const cocoaPatchMat = mat("#6e4b3a", 0.9);

  const catTorso = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), gingerMat);
  catTorso.position.set(0, 0.25, 0);
  catTorso.scale.set(0.95, 1.05, 1.15);
  catTorso.castShadow = true;
  catBodyGroup.add(catTorso);

  const catChest = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), creamMat);
  catChest.position.set(0, 0.27, 0.17);
  catChest.scale.set(0.9, 1.0, 0.65);
  catBodyGroup.add(catChest);

  const catPatch = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), cocoaPatchMat);
  catPatch.position.set(0.12, 0.34, -0.06);
  catPatch.scale.set(0.85, 0.7, 1.0);
  catBodyGroup.add(catPatch);

  for (const sx of [-0.1, 0.1]) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), creamMat);
    paw.position.set(sx, 0.06, 0.24);
    paw.scale.set(0.95, 0.65, 1.25);
    paw.castShadow = true;
    catGroup.add(paw);
  }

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
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.14, 6), side === -1 ? cocoaPatchMat : gingerMat);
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

  // ── 6. Circling Seagulls high above the island & lighthouse ────────────────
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
      height: 8.8 + (i % 3) * 1.7,
      speed: 0.24 + (i % 3) * 0.05,
      phase: i * 1.57
    });
  }

  // ── 7. Three fluttering butterflies over the meadow/garden ─────────────────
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
    const wMat = new THREE.MeshBasicMaterial({ color: bfColors[i], side: THREE.DoubleSide });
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

  // ── 8. Towering soft fluffy cumulus clouds (InstancedMesh lobes) ──────────
  const cloudGeo = new THREE.SphereGeometry(1, 26, 20);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 1.0,
    emissive: "#e4f1fd",
    emissiveIntensity: 0.42
  });
  const clouds = [];
  const cloudDefs = [
    { x: -38, y: 22, z: -62, s: 3.2, tall: 2.1, seed: 11 },
    { x: 2, y: 25, z: -74, s: 3.9, tall: 2.4, seed: 23 },
    { x: 40, y: 20, z: -58, s: 2.9, tall: 1.9, seed: 37 },
    { x: -14, y: 17, z: -66, s: 3.4, tall: 2.1, seed: 43 },
    { x: 26, y: 16.5, z: -60, s: 3.0, tall: 1.9, seed: 47 },
    { x: -66, y: 20, z: -38, s: 2.4, tall: 1.5, seed: 41 },
    { x: 68, y: 19, z: -34, s: 2.6, tall: 1.6, seed: 53 },
    { x: -30, y: 24, z: 58, s: 3.1, tall: 2.0, seed: 61 },
    { x: 16, y: 27, z: 68, s: 3.7, tall: 2.3, seed: 67 },
    { x: 54, y: 22, z: 48, s: 2.7, tall: 1.8, seed: 71 },
    { x: -62, y: 21, z: 40, s: 2.6, tall: 1.7, seed: 83 },
    { x: -76, y: 19, z: 6, s: 2.4, tall: 1.5, seed: 89 },
    { x: 78, y: 22, z: 10, s: 2.5, tall: 1.6, seed: 97 }
  ];
  for (const def of cloudDefs) {
    const rnd = createRng(def.seed);
    const lobes = [];
    // Heavily overlapping base row so the cluster reads as one billowy mass
    const baseX = [-1.95, -0.68, 0.62, 1.9];
    const baseR = [1.62, 1.92, 1.86, 1.52];
    for (let i = 0; i < 4; i++) {
      lobes.push({
        x: baseX[i] + (rnd() - 0.5) * 0.16,
        y: 0.66 * (0.9 + rnd() * 0.12),
        z: (rnd() - 0.5) * 0.55,
        sx: baseR[i] * (1.04 + rnd() * 0.08),
        sy: baseR[i] * 0.74,
        sz: baseR[i] * 0.92
      });
    }
    // middle puffs
    const midX = [-1.28, 0.08, 1.36];
    const midR = [1.56, 1.84, 1.46];
    for (let i = 0; i < 3; i++) {
      lobes.push({
        x: midX[i] + (rnd() - 0.5) * 0.2,
        y: 1.32 + (rnd() - 0.5) * 0.16,
        z: (rnd() - 0.5) * 0.4,
        sx: midR[i],
        sy: midR[i] * 0.88,
        sz: midR[i] * 0.88
      });
    }
    // crown puffs (taller for towering cumulus)
    lobes.push({ x: -0.35, y: 2.22, z: 0, sx: 1.32, sy: 1.1, sz: 1.18 });
    lobes.push({ x: 0.52, y: 2.42 + (def.tall - 1) * 0.24, z: 0.08, sx: 1.12, sy: 0.98, sz: 1.02 });
    if (def.tall > 1.7) {
      lobes.push({ x: 0.02, y: 3.12 + (def.tall - 1.7) * 0.42, z: 0.0, sx: 1.04, sy: 0.95, sz: 0.95 });
    }
    if (def.tall > 2.0) {
      lobes.push({ x: -0.24, y: 3.78 + (def.tall - 2.0) * 0.4, z: 0.02, sx: 0.86, sy: 0.82, sz: 0.82 });
    }
    const inst = new THREE.InstancedMesh(cloudGeo, cloudMat, lobes.length);
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    for (let i = 0; i < lobes.length; i++) {
      const L = lobes[i];
      pos.set(L.x, L.y, L.z);
      scl.set(L.sx, L.sy, L.sz);
      m4.compose(pos, quat, scl);
      inst.setMatrixAt(i, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = false;
    inst.receiveShadow = false;
    inst.frustumCulled = false;
    const group = new THREE.Group();
    group.add(inst);
    group.position.set(def.x, def.y, def.z);
    group.scale.setScalar(def.s);
    scene.add(group);
    clouds.push({ group, baseY: def.y, speed: 0.2 + (def.seed % 5) * 0.035, phase: def.seed * 0.7 });
  }

  // ── Foraging helpers ───────────────────────────────────────────────────────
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

  // ── Per-frame animation ────────────────────────────────────────────────────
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

    // Animate island cat
    catBubble.update();
    const isCatHappy = performance.now() < catHappyUntil;
    catBodyGroup.scale.y = 1 + Math.sin(time * 2.6) * 0.025;
    tailPivot.rotation.y = Math.sin(time * (isCatHappy ? 8.5 : 3.1)) * (isCatHappy ? 0.55 : 0.28);
    const earTwitch = time % 4.5 > 4.25 ? Math.sin(time * 36) * 0.14 : 0;
    for (const e of catEars) {
      e.mesh.rotation.z = -e.side * 0.26 + earTwitch * e.side;
    }
    catHead.rotation.y = Math.sin(time * 0.8) * 0.14;

    catAutoCooldown = Math.max(0, catAutoCooldown - dt);
    if (playerPos && catAutoCooldown === 0) {
      const dist = Math.hypot(playerPos.x - catX, playerPos.z - catZ);
      if (dist < 2.2) petCat();
    }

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
      const c = clouds[i];
      c.group.position.x += dt * c.speed;
      c.group.position.y = c.baseY + Math.sin(time * 0.18 + c.phase) * 0.4;
      if (c.group.position.x > 98) c.group.position.x = -98;
    }

    waterMat.uniforms.uTime.value = time;

    // Emissive pulse on the porch lantern
    pGlass.material.emissiveIntensity = 1.25 + Math.sin(time * 2.1) * 0.18;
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
