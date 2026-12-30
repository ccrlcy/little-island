import * as THREE from "three";
import { FISH_CATALOG, RARITY_TIERS } from "./catalog.js";
import { createFishingSystem } from "./fishing.js";
import {
  ISLAND_CONFIG,
  buildIslandWorld,
  constrainToWalkableArea,
  getGroundHeight,
  getIslandTerrainHeight
} from "./world.js";

const scene = new THREE.Scene();
scene.background = new THREE.Color("#a9d9dc");
scene.fog = new THREE.Fog("#a9d9dc", 58, 132);

const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 240);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.prepend(renderer.domElement);

// Warm daylight & soft sky fill
scene.add(new THREE.HemisphereLight("#ecffff", "#587e64", 2.05));
const sun = new THREE.DirectionalLight("#fff2d6", 2.45);
sun.position.set(-28, 42, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -42;
sun.shadow.camera.right = 42;
sun.shadow.camera.top = 42;
sun.shadow.camera.bottom = -42;
sun.shadow.bias = -0.0005;
scene.add(sun);

const { water, clouds, solidCircles, interactionSpots, spotRings } = buildIslandWorld(scene);

// Cozy 3D Avatar (feet soles aligned precisely to local y = 0)
const mat = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
const avatar = new THREE.Group();
const visualRoot = new THREE.Group();
avatar.add(visualRoot);

const spawnX = 0;
const spawnZ = 1.5;
avatar.position.set(spawnX, getGroundHeight(spawnX, spawnZ), spawnZ);
scene.add(avatar);

const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.52, 6, 12), mat("#e9f1d5"));
torso.position.y = 1.03;
torso.castShadow = true;
torso.receiveShadow = true;
visualRoot.add(torso);

const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.2, 10), mat("#f0be93"));
neck.position.y = 1.48;
visualRoot.add(neck);

const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 14), mat("#f4c49a"));
head.position.y = 1.86;
head.castShadow = true;
visualRoot.add(head);

const hair = new THREE.Mesh(
  new THREE.SphereGeometry(0.46, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
  mat("#59483d")
);
hair.position.set(0, 1.9, -0.03);
hair.rotation.x = -0.12;
hair.castShadow = true;
visualRoot.add(hair);

const face = new THREE.Group();
face.position.set(0, 1.84, 0.4);
visualRoot.add(face);
for (const side of [-1, 1]) {
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mat("#42332d", 0.5));
  eye.position.set(side * 0.15, 0.02, 0.02);
  face.add(eye);

  const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mat("#f2a494", 0.85));
  cheek.position.set(side * 0.23, -0.07, -0.01);
  cheek.scale.z = 0.4;
  face.add(cheek);
}

const limbs = [];
let rightArmGroup = null;
for (const side of [-1, 1]) {
  const leg = new THREE.Group();
  leg.position.set(side * 0.2, 0.62, 0);
  visualRoot.add(leg);

  const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.36, 4, 8), mat("#5f877e"));
  legMesh.position.y = -0.31;
  legMesh.castShadow = true;
  leg.add(legMesh);

  const arm = new THREE.Group();
  arm.position.set(side * 0.48, 1.34, 0);
  visualRoot.add(arm);
  if (side === 1) rightArmGroup = arm;

  const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.36, 4, 8), mat("#f0be93"));
  armMesh.position.y = -0.23;
  armMesh.castShadow = true;
  arm.add(armMesh);

  limbs.push({ leg, arm, side });
}

// Initialize camera smoothly behind the avatar
let yaw = 0;
let pitch = 0.3;
let camDistance = 8.0;
camera.position.set(
  avatar.position.x - Math.sin(yaw) * camDistance,
  avatar.position.y + 2.2 + Math.sin(pitch) * camDistance,
  avatar.position.z - Math.cos(yaw) * camDistance
);
camera.lookAt(avatar.position.x, avatar.position.y + 1.2, avatar.position.z);

// Input & game state
const keys = new Set();
let gameEntered = false;
let moveX = 0;
let moveY = 0;
let lookPointerId = null;
let lastX = 0;
let lastY = 0;
let stickPointerId = null;
let velocityY = 0;
let onGround = true;
let waveTime = 0;
let fishCount = 0;
let activePrompt = null;
let actionCooldown = 0;

// Codex records: { [fishId]: { count: number, bestCm: number } }
const codexRecords = {};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const touchMedia = window.matchMedia("(pointer: coarse), (hover: none), (max-width: 820px)");
const stickBase = document.querySelector("#stick-base");
const stick = document.querySelector("#stick");
const lookHint = document.querySelector("#look-hint");
const desktopHint = document.querySelector("#desktop-hint");
const interactionButton = document.querySelector("#interact");
const fishLabel = document.querySelector("#fish-count");
const codexBtn = document.querySelector("#codex-btn");
const codexModal = document.querySelector("#codex-modal");
const codexCloseBtn = document.querySelector("#codex-close-btn");
const codexGrid = document.querySelector("#codex-grid");
const codexSummary = document.querySelector("#codex-summary");
const codexProgressBar = document.querySelector("#codex-progress-bar");
const introEl = document.querySelector("#intro");

function isTouchLayout() {
  return touchMedia.matches || document.body.classList.contains("touch-mode");
}

function showMessage(text, duration = 2600) {
  const el = document.querySelector("#message");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(showMessage.timer);
  showMessage.timer = setTimeout(() => el.classList.remove("show"), duration);
}

function updateHudCounters() {
  const discoveredCount = Object.keys(codexRecords).length;
  fishLabel.textContent = `🐟 FISH ${fishCount}`;
  codexBtn.textContent = `📖 CODEX ${discoveredCount}/${FISH_CATALOG.length}`;
}

function renderCodexModal() {
  const discoveredCount = Object.keys(codexRecords).length;
  const pct = Math.round((discoveredCount / FISH_CATALOG.length) * 100);
  codexSummary.textContent = `Discovered ${discoveredCount} / ${FISH_CATALOG.length} species · Total caught: ${fishCount}`;
  codexProgressBar.style.width = `${pct}%`;

  codexGrid.innerHTML = "";
  for (const fish of FISH_CATALOG) {
    const rec = codexRecords[fish.id];
    const tier = RARITY_TIERS[fish.rarity];
    const card = document.createElement("div");
    card.className = rec ? "codex-entry" : "codex-entry locked";

    const thumb = document.createElement("div");
    thumb.className = "codex-thumb";
    thumb.textContent = rec ? fish.icon : "❓";
    if (rec) thumb.style.background = tier.bg;

    const info = document.createElement("div");
    info.className = "codex-info";

    const badge = document.createElement("span");
    badge.className = "codex-rarity";
    badge.textContent = tier.label;
    badge.style.color = tier.color;
    badge.style.background = tier.bg;

    const title = document.createElement("div");
    title.className = "codex-title";
    title.textContent = rec ? fish.name : "???";

    const stats = document.createElement("div");
    stats.className = "codex-stats";
    stats.textContent = rec
      ? `Caught: ${rec.count} · Best: ${rec.bestCm.toFixed(1)} cm`
      : "Undiscovered species";

    const lore = document.createElement("div");
    lore.className = "codex-lore";
    lore.textContent = rec
      ? fish.description
      : "Cast your line at the fishing pier to discover.";

    info.append(badge, title, stats, lore);
    card.append(thumb, info);
    codexGrid.appendChild(card);
  }
}

function toggleCodex(forceOpen) {
  if (!gameEntered) return;
  const shouldOpen =
    forceOpen !== undefined ? forceOpen : !codexModal.classList.contains("open");
  if (shouldOpen) {
    renderCodexModal();
    codexModal.classList.add("open");
  } else {
    codexModal.classList.remove("open");
  }
}

codexBtn.addEventListener("click", () => toggleCodex());
codexCloseBtn.addEventListener("click", () => toggleCodex(false));
codexModal.addEventListener("click", (e) => {
  if (e.target === codexModal) toggleCodex(false);
});

const fishing = createFishingSystem({
  scene,
  avatar,
  rightArm: rightArmGroup,
  onMessage: showMessage,
  onCatch: ({ species, lengthCm }) => {
    fishCount++;
    const prev = codexRecords[species.id];
    const isNewSpecies = !prev;
    const isNewRecord = !prev || lengthCm > prev.bestCm;
    codexRecords[species.id] = {
      count: (prev?.count || 0) + 1,
      bestCm: prev ? Math.max(prev.bestCm, lengthCm) : lengthCm
    };
    updateHudCounters();
    return { isNewSpecies, isNewRecord };
  }
});

function isOverlayBlockingMovement() {
  return fishing.isActive() || codexModal.classList.contains("open");
}

function triggerJump() {
  if (!gameEntered || !onGround || isOverlayBlockingMovement()) return;
  velocityY = 5.6;
  onGround = false;
}

function triggerWave() {
  if (!gameEntered || isOverlayBlockingMovement()) return;
  waveTime = 1.4;
  showMessage("👋 Hello there! What a peaceful day on the island.", 2000);
}

document.querySelector("#enter").addEventListener("click", () => {
  gameEntered = true;
  introEl.classList.add("hidden");
  showMessage("You made it. Walk down the path or cast a line at the pier!");
});

document.querySelector("#jump-btn").addEventListener("click", triggerJump);
document.querySelector("#wave-btn").addEventListener("click", triggerWave);

window.addEventListener("keydown", (e) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
  }
  if (!gameEntered) {
    if (e.code === "Enter" || e.code === "Space") {
      document.querySelector("#enter").click();
    }
    return;
  }

  if (e.code === "Escape") {
    if (codexModal.classList.contains("open")) {
      toggleCodex(false);
      return;
    }
    if (fishing.isActive()) {
      fishing.cancel();
      showMessage("Put away your fishing rod.", 1600);
      return;
    }
  }

  if (e.code === "KeyC" && !e.repeat && !fishing.isMovementLocked()) {
    toggleCodex();
    return;
  }

  // While fishing mini-game is active, Space or E operates hook/reel or starts next cast
  if (fishing.isActive() && !e.repeat && (e.code === "Space" || e.code === "KeyE")) {
    if (fishing.getState() === "result") {
      if (!fishing.canDismissResult()) return;
      if (e.code === "KeyE") fishing.start();
      else fishing.cancel();
    } else {
      fishing.triggerAction();
    }
    return;
  }

  if (codexModal.classList.contains("open")) return;

  keys.add(e.code);
  if (e.code === "KeyE" && !e.repeat) interact();
  if (e.code === "KeyQ" && !e.repeat) triggerWave();
  if (e.code === "Space" && !e.repeat) triggerJump();
});

window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => {
  keys.clear();
  resetStick();
  lookPointerId = null;
});

// Multi-touch safe camera orbit drag on canvas
renderer.domElement.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "touch") document.body.classList.add("touch-mode");
  if (lookPointerId !== null || e.pointerId === stickPointerId) return;
  lookPointerId = e.pointerId;
  lastX = e.clientX;
  lastY = e.clientY;
  renderer.domElement.setPointerCapture?.(e.pointerId);
});

renderer.domElement.addEventListener("pointermove", (e) => {
  if (e.pointerId !== lookPointerId) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  if (Math.hypot(dx, dy) > 2) lookHint?.classList.add("dismissed");
  yaw -= dx * 0.0052;
  pitch = clamp(pitch + dy * 0.0042, -0.05, 1.05);
});

function endLookDrag(e) {
  if (e.pointerId === lookPointerId) {
    lookPointerId = null;
  }
}
window.addEventListener("pointerup", endLookDrag);
window.addEventListener("pointercancel", endLookDrag);

renderer.domElement.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    camDistance = clamp(camDistance + e.deltaY * 0.006, 4.8, 14.0);
  },
  { passive: false }
);

// Multi-touch safe virtual joystick
stickBase.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "touch") document.body.classList.add("touch-mode");
  if (stickPointerId !== null) return;
  stickPointerId = e.pointerId;
  stickBase.setPointerCapture?.(e.pointerId);
  updateStick(e);
});

stickBase.addEventListener("pointermove", (e) => {
  if (e.pointerId === stickPointerId) updateStick(e);
});

function updateStick(e) {
  const r = stickBase.getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width / 2);
  const dy = e.clientY - (r.top + r.height / 2);
  const len = Math.hypot(dx, dy);
  const max = Math.min(36, r.width * 0.34);
  const scale = len > max ? max / len : 1;
  const x = dx * scale;
  const y = dy * scale;
  stick.style.transform = `translate(${x}px, ${y}px)`;
  moveX = x / max;
  moveY = -y / max;
}

function resetStick(e) {
  if (e && e.pointerId !== undefined && e.pointerId !== stickPointerId) return;
  stickPointerId = null;
  moveX = 0;
  moveY = 0;
  stick.style.transform = "translate(0, 0)";
}
stickBase.addEventListener("pointerup", resetStick);
stickBase.addEventListener("pointercancel", resetStick);

function nearestSpot() {
  let nearest = null;
  let best = Infinity;
  for (const spot of interactionSpots) {
    const d = Math.hypot(avatar.position.x - spot.x, avatar.position.z - spot.z);
    if (d < spot.radius && d < best) {
      nearest = spot;
      best = d;
    }
  }
  return nearest;
}

function interact() {
  if (!gameEntered || codexModal.classList.contains("open")) return;
  if (fishing.isActive()) {
    fishing.triggerAction();
    return;
  }
  if (!activePrompt || actionCooldown > 0) return;
  actionCooldown = 0.5;
  if (activePrompt.action === "fish") {
    keys.clear();
    resetStick();
    fishing.start();
  } else if (activePrompt.action === "rest") {
    showMessage("☕ You take a quiet moment on the cottage bench.");
  } else {
    showMessage("🌼 You gathered fresh island wildflowers.");
  }
}
interactionButton.addEventListener("click", interact);

function lerpAngle(current, target, factor) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

const inputVec = new THREE.Vector2();
const forwardDir = new THREE.Vector3();
const rightDir = new THREE.Vector3();
const moveWorld = new THREE.Vector3();
const camTarget = new THREE.Vector3();

function update(dt, time) {
  const prevPos = avatar.position.clone();
  const canMove = gameEntered && !isOverlayBlockingMovement();

  const rawForward =
    (canMove && (keys.has("KeyW") || keys.has("ArrowUp")) ? 1 : 0) -
    (canMove && (keys.has("KeyS") || keys.has("ArrowDown")) ? 1 : 0) +
    (canMove ? moveY : 0);
  const rawStrafe =
    (canMove && (keys.has("KeyD") || keys.has("ArrowRight")) ? 1 : 0) -
    (canMove && (keys.has("KeyA") || keys.has("ArrowLeft")) ? 1 : 0) +
    (canMove ? moveX : 0);

  inputVec.set(rawStrafe, rawForward);
  if (inputVec.length() > 1) inputVec.normalize();

  forwardDir.set(Math.sin(yaw), 0, Math.cos(yaw));
  rightDir.set(-forwardDir.z, 0, forwardDir.x);

  const speed = 6.2;
  moveWorld
    .set(0, 0, 0)
    .addScaledVector(forwardDir, inputVec.y)
    .addScaledVector(rightDir, inputVec.x);

  avatar.position.addScaledVector(moveWorld, speed * dt);

  // Enforce elliptical shoreline + pier corridor
  constrainToWalkableArea(avatar.position, prevPos);

  // Horizontal circular obstacle collision
  const avatarRadius = 0.46;
  for (const obstacle of solidCircles) {
    const dx = avatar.position.x - obstacle.x;
    const dz = avatar.position.z - obstacle.z;
    const dist = Math.hypot(dx, dz);
    const minDist = obstacle.r + avatarRadius;
    if (dist < minDist) {
      if (dist > 0.0001) {
        avatar.position.x = obstacle.x + (dx / dist) * minDist;
        avatar.position.z = obstacle.z + (dz / dist) * minDist;
      } else {
        avatar.position.x = prevPos.x;
        avatar.position.z = prevPos.z;
      }
    }
  }
  constrainToWalkableArea(avatar.position, prevPos);

  // Vertical terrain & pier deck grounding + jump physics
  const groundY = getGroundHeight(avatar.position.x, avatar.position.z);
  if (!onGround) {
    velocityY -= 15.5 * dt;
    avatar.position.y += velocityY * dt;
    if (avatar.position.y <= groundY) {
      avatar.position.y = groundY;
      velocityY = 0;
      onGround = true;
    }
  } else {
    avatar.position.y = groundY;
  }

  // Smooth avatar facing rotation & walking stride animation
  const moving = moveWorld.lengthSq() > 0.008;
  if (moving) {
    const targetRot = Math.atan2(moveWorld.x, moveWorld.z);
    avatar.rotation.y = lerpAngle(avatar.rotation.y, targetRot, 1 - Math.exp(-14 * dt));
    visualRoot.position.y = onGround ? Math.abs(Math.sin(time * 11)) * 0.05 : 0;
  } else {
    visualRoot.position.y = 0;
  }

  waveTime = Math.max(0, waveTime - dt);
  const stride = moving && onGround ? Math.sin(time * 10.5) : 0;
  for (const limb of limbs) {
    limb.leg.rotation.x = stride * 0.62 * limb.side;
    if (fishing.isMovementLocked() && limb.side === 1) {
      // Right arm pose is controlled by fishing.update()
      continue;
    }
    if (waveTime > 0 && limb.side === 1) {
      limb.arm.rotation.x = -2.45;
      limb.arm.rotation.z = 0.45 + Math.sin(time * 14) * 0.32;
    } else {
      limb.arm.rotation.x = -stride * 0.48 * limb.side;
      limb.arm.rotation.z = 0;
    }
  }

  // Update 3D fishing bobber, line, and mini-game state
  fishing.update(dt, time);

  // Pulse spot rings softly
  for (let i = 0; i < spotRings.length; i++) {
    const s = 1 + Math.sin(time * 2.5 + i) * 0.07;
    spotRings[i].scale.set(s, s, 1);
  }

  // Drift clouds gently
  for (let i = 0; i < clouds.length; i++) {
    clouds[i].position.x += dt * (0.22 + (i % 3) * 0.08);
    if (clouds[i].position.x > 58) clouds[i].position.x = -58;
  }

  // Interaction detection & adaptive HUD labels
  actionCooldown = Math.max(0, actionCooldown - dt);
  activePrompt = fishing.isActive() ? null : nearestSpot();
  interactionButton.classList.toggle("visible", !!activePrompt);
  const touchUI = isTouchLayout();

  if (fishing.isMovementLocked()) {
    desktopHint.textContent = touchUI
      ? "WATCH BOBBER · TAP HOOK & REEL IN THE GREEN ZONE"
      : "FISHING · SPACE / E TO HOOK & REEL · ESC TO CANCEL";
  } else if (activePrompt) {
    interactionButton.textContent = touchUI
      ? activePrompt.promptLabel
      : `${activePrompt.promptLabel} · E`;
    desktopHint.textContent = touchUI
      ? `NEAR ${activePrompt.name.toUpperCase()} · TAP ${activePrompt.promptLabel}`
      : `NEAR ${activePrompt.name.toUpperCase()} · PRESS E TO ${activePrompt.promptLabel}`;
  } else {
    interactionButton.textContent = "INTERACT";
    desktopHint.textContent = touchUI
      ? "LEFT STICK TO WALK · DRAG SCREEN TO LOOK"
      : "WASD / ARROWS · DRAG LOOK · SPACE JUMP · E INTERACT · C CODEX";
  }

  // Third-person orbit camera with terrain clearance
  camTarget.set(
    avatar.position.x - Math.sin(yaw) * camDistance,
    avatar.position.y + 2.15 + Math.sin(pitch) * camDistance,
    avatar.position.z - Math.cos(yaw) * camDistance
  );
  const camTerrainFloor = getIslandTerrainHeight(camTarget.x, camTarget.z) + 0.7;
  if (camTarget.y < camTerrainFloor) camTarget.y = camTerrainFloor;

  camera.position.lerp(camTarget, 1 - Math.exp(-8 * dt));
  camera.lookAt(avatar.position.x, avatar.position.y + 1.25, avatar.position.z);

  water.position.y = ISLAND_CONFIG.waterLevel + Math.sin(time * 0.85) * 0.03;
}

updateHudCounters();

let last = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - last) / 1000, 0.04);
  last = now;
  update(dt, now / 1000);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
});

showMessage(
  isTouchLayout()
    ? "Use the left stick to walk. Cast a line at the pier!"
    : "Explore with WASD. Visit the pier to fish or press C for Codex."
);
