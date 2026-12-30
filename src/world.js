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

  // If the player was out on the pier over water and stepped sideways off the planks, keep them on the pier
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

export function buildIslandWorld(scene) {
  const rng = createRng(20261230);
  const solidCircles = [];
  const mat = (color, roughness = 0.92, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  // Ocean & shallow coastal ring
  const waterMat = new THREE.MeshStandardMaterial({
    color: "#52b6c2",
    roughness: 0.28,
    metalness: 0.08
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(120, 96), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = ISLAND_CONFIG.waterLevel;
  water.receiveShadow = true;
  scene.add(water);

  // Island terrain domes (sand + grass)
  const island = new THREE.Group();
  scene.add(island);

  const sand = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), mat("#ead6a7", 0.96));
  sand.scale.set(...ISLAND_CONFIG.sandScale);
  sand.position.y = ISLAND_CONFIG.sandY;
  sand.receiveShadow = true;
  island.add(sand);

  const grass = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), mat("#82ae76", 0.94));
  grass.scale.set(...ISLAND_CONFIG.grassScale);
  grass.position.y = ISLAND_CONFIG.grassY;
  grass.receiveShadow = true;
  island.add(grass);

  // Stepping-stone footpath from cottage plaza toward the pier
  const stoneMat = mat("#d7c8a5", 0.9);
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

  // Stone plinth foundation so corners never float on the slope
  box(cottage, [5.6, 0.7, 4.6], [0, -0.15, 0], mat("#a8b2ab"), false);
  box(cottage, [5.2, 3.3, 4.2], [0, 1.75, 0], mat("#f4e8cd"));

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.15, 2.45, 4), mat("#c97957"));
  roof.position.y = 4.55;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  cottage.add(roof);

  // Chimney, door, warm windows & front step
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

  // Cozy wooden bench outside the cottage (Rest spot landmark)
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
  // Support posts into sand & sea floor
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
  // Warm lantern post & tackle crate at pier tip (Fishing landmark)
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

  // Coastal & hillside rocks (deterministic + solid collision + grounded)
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

  // Wildflower Garden wooden signpost & flower patches properly on terrain surface
  const gardenX = 11.8;
  const gardenZ = 5.0;
  const gardenSign = new THREE.Group();
  gardenSign.position.set(gardenX + 1.5, getIslandTerrainHeight(gardenX + 1.5, gardenZ - 1.1), gardenZ - 1.1);
  gardenSign.rotation.y = -0.5;
  scene.add(gardenSign);
  box(gardenSign, [0.12, 1.05, 0.12], [0, 0.52, 0], mat("#8c6547"));
  box(gardenSign, [0.85, 0.42, 0.1], [0, 0.92, 0.05], mat("#e8d6b3"));

  const flowerPalette = ["#f2b7b0", "#f3d77c", "#d9c4ef", "#ffb997"];
  // Cluster lush flowers in the garden + scatter meadow blooms across grass
  for (let i = 0; i < 42; i++) {
    let fx, fz;
    if (i < 16) {
      const angle = (i / 16) * Math.PI * 2 + rng() * 0.35;
      const dist = 0.5 + rng() * 2.1;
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
    bloom.castShadow = false;
    scene.add(bloom);
  }

  // Soft drifting sky clouds
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const cloud = new THREE.Group();
    cloud.position.set(-40 + i * 10.5, 19 + (i % 3) * 3.5, -34 - (i % 2) * 16);
    scene.add(cloud);
    for (let j = 0; j < 4; j++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(2.2 + (j % 2) * 0.7, 10, 8),
        mat("#f6ffff", 1)
      );
      puff.position.set(j * 2.1, Math.sin(j) * 0.45, 0);
      puff.scale.y = 0.64;
      cloud.add(puff);
    }
    clouds.push(cloud);
  }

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
    },
    {
      id: "garden",
      name: "the flower garden",
      x: gardenX,
      z: gardenZ,
      radius: 3.0,
      action: "gather",
      promptLabel: "GATHER"
    }
  ];

  // Subtle glowing ground ring markers at interaction spots so players can spot activities easily
  const spotRings = [];
  for (const spot of interactionSpots) {
    const ringGeo = new THREE.RingGeometry(0.55, 0.72, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: spot.action === "fish" ? "#fff3c4" : "#ffffff",
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(spot.x, getGroundHeight(spot.x, spot.z) + 0.04, spot.z);
    scene.add(ring);
    spotRings.push(ring);
  }

  return {
    water,
    clouds,
    solidCircles,
    interactionSpots,
    spotRings
  };
}
