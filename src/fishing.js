import * as THREE from "three";
import { RARITY_TIERS, rollFishLengthCm, rollRandomFish } from "./catalog.js";
import { ISLAND_CONFIG } from "./world.js";

// Lightweight zero-asset WebAudio synth for cozy tactile fishing feedback
class CozyAudio {
  constructor() {
    this.ctx = null;
  }
  ensure() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }
  tone(freq, duration = 0.14, type = "sine", gainVal = 0.06, delay = 0) {
    try {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }
  cast() {
    this.tone(360, 0.11, "triangle", 0.05, 0);
    this.tone(520, 0.14, "sine", 0.045, 0.06);
  }
  bite() {
    this.tone(740, 0.1, "triangle", 0.07, 0);
    this.tone(980, 0.14, "triangle", 0.07, 0.09);
  }
  catch(isRare = false) {
    const notes = isRare ? [523, 659, 784, 1046] : [440, 554, 659];
    notes.forEach((n, idx) => this.tone(n, 0.18, "triangle", 0.065, idx * 0.08));
  }
  miss() {
    this.tone(300, 0.14, "sine", 0.05, 0);
    this.tone(220, 0.2, "sine", 0.045, 0.1);
  }
}

export function createFishingSystem({ scene, avatar, rightArm, onCatch, onMessage }) {
  const audio = new CozyAudio();

  // 3D Fishing Rod attached to avatar's right arm
  const rodGroup = new THREE.Group();
  rodGroup.visible = false;
  rodGroup.position.set(0, -0.34, 0.08);
  rodGroup.rotation.x = Math.PI * 0.34;
  rightArm.add(rodGroup);

  const rodMat = new THREE.MeshStandardMaterial({ color: "#8d6342", roughness: 0.85 });
  const rodShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.036, 1.95, 7), rodMat);
  rodShaft.position.set(0, 0.88, 0);
  rodShaft.castShadow = true;
  rodGroup.add(rodShaft);

  const rodTipAnchor = new THREE.Object3D();
  rodTipAnchor.position.set(0, 1.85, 0);
  rodGroup.add(rodTipAnchor);

  // 3D Floating Bobber & Water Ripple in world space
  const bobberGroup = new THREE.Group();
  bobberGroup.visible = false;
  scene.add(bobberGroup);

  const bobberBottom = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 12, 10),
    new THREE.MeshStandardMaterial({ color: "#fff8ee", roughness: 0.5 })
  );
  bobberGroup.add(bobberBottom);

  const bobberTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.135, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({ color: "#e45b49", roughness: 0.45 })
  );
  bobberTop.position.y = 0.01;
  bobberGroup.add(bobberTop);

  const bobberPin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.16, 6),
    new THREE.MeshStandardMaterial({ color: "#e45b49", roughness: 0.5 })
  );
  bobberPin.position.y = 0.16;
  bobberGroup.add(bobberPin);

  const ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.27, 24),
    new THREE.MeshBasicMaterial({
      color: "#ffffff",
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65
    })
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.visible = false;
  scene.add(ripple);

  // Curved fishing line (10 segments for natural slack curve)
  const LINE_POINTS = 10;
  const linePositions = new Float32Array(LINE_POINTS * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
  const fishingLine = new THREE.Line(
    lineGeo,
    new THREE.LineBasicMaterial({ color: "#f6fbff", transparent: true, opacity: 0.85 })
  );
  fishingLine.visible = false;
  fishingLine.frustumCulled = false;
  scene.add(fishingLine);

  // DOM Elements
  const panelEl = document.querySelector("#fishing-panel");
  const statusEl = document.querySelector("#fishing-status");
  const subtextEl = document.querySelector("#fishing-subtext");
  const alertBadgeEl = document.querySelector("#fishing-bite-badge");
  const trackWrapEl = document.querySelector("#fishing-track-wrap");
  const zoneEl = document.querySelector("#fishing-zone");
  const perfectEl = document.querySelector("#fishing-perfect");
  const markerEl = document.querySelector("#fishing-marker");
  const actionBtn = document.querySelector("#fishing-action-btn");
  const cancelBtn = document.querySelector("#fishing-cancel-btn");

  const catchCardEl = document.querySelector("#catch-card");
  const catchIconEl = document.querySelector("#catch-icon");
  const catchRarityEl = document.querySelector("#catch-rarity");
  const catchNameEl = document.querySelector("#catch-name");
  const catchMetaEl = document.querySelector("#catch-meta");
  const catchBadgesEl = document.querySelector("#catch-badges");
  const catchDescEl = document.querySelector("#catch-desc");
  const fishAgainBtn = document.querySelector("#catch-again-btn");
  const catchCloseBtn = document.querySelector("#catch-close-btn");

  // State machine: "idle" | "waiting" | "bite" | "reeling" | "result"
  let state = "idle";
  let timer = 0;
  let waitDuration = 1.8;
  let nibbleTriggered = false;
  let nibblePulse = 0;
  let rippleScale = 1;
  let hookedSpecies = null;
  let hookedTier = null;
  let zoneStart = 0.35;
  let zoneEnd = 0.65;
  let perfectStart = 0.46;
  let perfectEnd = 0.54;
  let markerPos = 0.1;
  let markerDir = 1;
  const bobberBase = new THREE.Vector3();
  const rodTipWorld = new THREE.Vector3();

  function syncDomState() {
    panelEl.dataset.fishingState = state;
    panelEl.dataset.markerPos = markerPos.toFixed(3);
    panelEl.dataset.zoneStart = zoneStart.toFixed(3);
    panelEl.dataset.zoneEnd = zoneEnd.toFixed(3);
  }

  function hideWorldVisuals() {
    rodGroup.visible = false;
    bobberGroup.visible = false;
    ripple.visible = false;
    fishingLine.visible = false;
  }

  function start() {
    if (state !== "idle" && state !== "result") return;
    catchCardEl.classList.remove("open");

    // Face slightly angled & cast farther + right-offset so bobber is clearly visible past avatar
    avatar.rotation.y = -0.14;
    const castX = THREE.MathUtils.clamp(
      avatar.position.x - 1.15,
      ISLAND_CONFIG.pier.x - 2.3,
      ISLAND_CONFIG.pier.x + 2.3
    );
    const castZ = Math.max(avatar.position.z + 4.8, ISLAND_CONFIG.pier.endZ + 3.4);
    bobberBase.set(castX, ISLAND_CONFIG.waterLevel + 0.04, castZ);
    bobberGroup.position.copy(bobberBase);

    rodGroup.visible = true;
    bobberGroup.visible = true;
    ripple.visible = true;
    fishingLine.visible = true;

    state = "waiting";
    timer = 0;
    waitDuration = 1.35 + Math.random() * 1.45;
    nibbleTriggered = false;
    nibblePulse = 0.35;
    rippleScale = 0.6;
    hookedSpecies = rollRandomFish();
    hookedTier = RARITY_TIERS[hookedSpecies.rarity];

    panelEl.classList.add("open");
    alertBadgeEl.classList.remove("show");
    trackWrapEl.classList.add("hidden");
    statusEl.textContent = "Waiting for a bite...";
    subtextEl.textContent = "Watch the red bobber on the water";
    actionBtn.textContent = "WAIT FOR BITE...";
    actionBtn.classList.remove("urgent", "reel");
    syncDomState();
    audio.cast();
  }

  function enterBitePhase() {
    state = "bite";
    timer = 0;
    nibblePulse = 1.0;
    rippleScale = 0.5;
    alertBadgeEl.classList.add("show");
    statusEl.textContent = "❗ BITE! HOOK IT NOW!";
    subtextEl.textContent = "Press SPACE / E or tap HOOK quickly!";
    actionBtn.textContent = "HOOK! · SPACE / E";
    actionBtn.classList.add("urgent");
    syncDomState();
    audio.bite();
  }

  function enterReelingPhase() {
    state = "reeling";
    timer = 0;
    alertBadgeEl.classList.remove("show");
    trackWrapEl.classList.remove("hidden");

    const width = hookedTier.zoneWidth;
    const pWidth = hookedTier.perfectWidth;
    zoneStart = 0.2 + Math.random() * (0.6 - width);
    zoneEnd = zoneStart + width;
    const center = (zoneStart + zoneEnd) * 0.5;
    perfectStart = center - pWidth * 0.5;
    perfectEnd = center + pWidth * 0.5;

    markerPos = zoneStart > 0.45 ? 0.06 : 0.94;
    markerDir = markerPos < 0.5 ? 1 : -1;

    zoneEl.style.left = `${zoneStart * 100}%`;
    zoneEl.style.width = `${width * 100}%`;
    perfectEl.style.left = `${perfectStart * 100}%`;
    perfectEl.style.width = `${pWidth * 100}%`;
    markerEl.style.left = `${markerPos * 100}%`;

    statusEl.textContent = "Reel in at the sweet spot!";
    subtextEl.textContent = "Stop the fish marker inside the green bar";
    actionBtn.textContent = "REEL IN! 🎣";
    actionBtn.classList.remove("urgent");
    actionBtn.classList.add("reel");
    syncDomState();
  }

  function finishEscape(reasonText) {
    state = "idle";
    panelEl.classList.remove("open");
    alertBadgeEl.classList.remove("show");
    hideWorldVisuals();
    syncDomState();
    audio.miss();
    onMessage?.(reasonText, 2600);
  }

  function finishCatch(isPerfect) {
    state = "result";
    timer = 0;
    panelEl.classList.remove("open");
    alertBadgeEl.classList.remove("show");
    hideWorldVisuals();

    const lengthCm = rollFishLengthCm(hookedSpecies, isPerfect);
    const outcome =
      onCatch?.({
        species: hookedSpecies,
        tier: hookedTier,
        lengthCm,
        isPerfect
      }) || {};

    // Populate Catch Result Card
    catchIconEl.textContent = hookedSpecies.icon;
    catchIconEl.style.background = hookedTier.bg;
    catchRarityEl.textContent = hookedTier.label;
    catchRarityEl.style.color = hookedTier.color;
    catchRarityEl.style.background = hookedTier.bg;
    catchNameEl.textContent = hookedSpecies.name;
    catchMetaEl.textContent = `Size: ${lengthCm.toFixed(1)} cm`;
    catchDescEl.textContent = hookedSpecies.description;

    catchBadgesEl.innerHTML = "";
    const badges = [];
    if (isPerfect) badges.push({ text: "★ PERFECT TIMING", bg: "#fff0c2", color: "#a86b08" });
    if (outcome.isNewSpecies) badges.push({ text: "✨ NEW IN CODEX!", bg: "#e0f5ea", color: "#216e4e" });
    else if (outcome.isNewRecord) badges.push({ text: "🏆 NEW SIZE RECORD!", bg: "#e5eefc", color: "#2b5aa8" });

    for (const b of badges) {
      const span = document.createElement("span");
      span.className = "catch-badge";
      span.textContent = b.text;
      span.style.background = b.bg;
      span.style.color = b.color;
      catchBadgesEl.appendChild(span);
    }

    catchCardEl.classList.add("open");
    syncDomState();
    audio.catch(hookedSpecies.rarity === "rare" || hookedSpecies.rarity === "legendary");
  }

  function triggerAction() {
    if (state === "waiting") {
      finishEscape("Too early! Wait until the bobber splashes with ❗");
      return true;
    }
    if (state === "bite") {
      enterReelingPhase();
      return true;
    }
    if (state === "reeling") {
      if (markerPos >= perfectStart && markerPos <= perfectEnd) {
        finishCatch(true);
      } else if (markerPos >= zoneStart && markerPos <= zoneEnd) {
        finishCatch(false);
      } else {
        finishEscape("Almost! The fish slipped off just outside the green zone.");
      }
      return true;
    }
    return false;
  }

  function cancel() {
    if (state === "idle") return;
    state = "idle";
    panelEl.classList.remove("open");
    catchCardEl.classList.remove("open");
    alertBadgeEl.classList.remove("show");
    hideWorldVisuals();
    syncDomState();
  }

  actionBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    triggerAction();
  });
  cancelBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    cancel();
    onMessage?.("Put away your fishing rod.", 1600);
  });
  fishAgainBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    start();
  });
  catchCloseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    cancel();
  });

  function update(dt, time) {
    if (state === "idle") return;
    if (state === "result") {
      timer += dt;
      return;
    }

    timer += dt;

    if (state === "waiting") {
      if (!nibbleTriggered && timer >= waitDuration * 0.52) {
        nibbleTriggered = true;
        nibblePulse = 0.45;
        rippleScale = 0.55;
      }
      if (timer >= waitDuration) {
        enterBitePhase();
      }
    } else if (state === "bite") {
      if (timer >= 1.55) {
        finishEscape("Oh! The fish nibbled and swam away.");
        return;
      }
    } else if (state === "reeling") {
      markerPos += markerDir * hookedTier.markerSpeed * dt;
      if (markerPos >= 1) {
        markerPos = 1;
        markerDir = -1;
      } else if (markerPos <= 0) {
        markerPos = 0;
        markerDir = 1;
      }
      markerEl.style.left = `${markerPos * 100}%`;
      panelEl.dataset.markerPos = markerPos.toFixed(3);

      if (timer >= 8.5) {
        finishEscape("The line lost tension and the fish got away.");
        return;
      }
    }

    // Animate 3D bobber, ripples, avatar rod arm, and curved fishing line
    nibblePulse = Math.max(0, nibblePulse - dt * 1.9);
    const waveY = ISLAND_CONFIG.waterLevel + Math.sin(time * 0.85) * 0.03;
    const dip =
      state === "bite"
        ? -0.16 + Math.sin(time * 28) * 0.05
        : state === "reeling"
          ? -0.09 + Math.sin(time * 22) * 0.06
          : Math.sin(time * 3.2) * 0.025 - nibblePulse * 0.11;

    bobberGroup.position.x =
      bobberBase.x + (state === "reeling" ? Math.sin(time * 9) * 0.35 : 0);
    bobberGroup.position.z =
      bobberBase.z + (state === "reeling" ? Math.cos(time * 7) * 0.22 : 0);
    bobberGroup.position.y = waveY + 0.03 + dip;

    rippleScale += dt * (state === "bite" || state === "reeling" ? 2.6 : 1.15);
    if (rippleScale > 2.4) rippleScale = 0.55;
    ripple.position.set(bobberGroup.position.x, waveY + 0.015, bobberGroup.position.z);
    ripple.scale.set(rippleScale, rippleScale, 1);
    ripple.material.opacity = Math.max(0.06, 0.72 * (1 - rippleScale / 2.5));

    // Pose right arm forward holding the fishing rod
    rightArm.rotation.x =
      state === "bite"
        ? -1.25 + Math.sin(time * 24) * 0.08
        : state === "reeling"
          ? -1.42 + Math.sin(time * 16) * 0.1
          : -1.05;
    rightArm.rotation.z = -0.08;

    // Update curved fishing line vertices from rodTipWorld to bobber top
    avatar.updateMatrixWorld(true);
    rodTipAnchor.getWorldPosition(rodTipWorld);
    const endX = bobberGroup.position.x;
    const endY = bobberGroup.position.y + 0.18;
    const endZ = bobberGroup.position.z;
    const slack = state === "reeling" ? 0.04 : 0.24;

    for (let i = 0; i < LINE_POINTS; i++) {
      const t = i / (LINE_POINTS - 1);
      const sag = Math.sin(t * Math.PI) * slack;
      linePositions[i * 3] = THREE.MathUtils.lerp(rodTipWorld.x, endX, t);
      linePositions[i * 3 + 1] = THREE.MathUtils.lerp(rodTipWorld.y, endY, t) - sag;
      linePositions[i * 3 + 2] = THREE.MathUtils.lerp(rodTipWorld.z, endZ, t);
    }
    lineGeo.attributes.position.needsUpdate = true;
  }

  return {
    start,
    cancel,
    triggerAction,
    update,
    getState: () => state,
    canDismissResult: () => state === "result" && timer > 0.35,
    isActive: () => state !== "idle",
    isMovementLocked: () => state === "waiting" || state === "bite" || state === "reeling"
  };
}
