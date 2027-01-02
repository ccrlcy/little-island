import * as THREE from "three";
import { createActivities } from "./activities.js";
import { loadIslandAssets } from "./assets.js";
import { createAmbientAudio } from "./audio.js";
import { EMOTE_ICONS, EMOTE_LIST, SHIRT_PALETTE } from "./avatar.js";
import { createAvatarRig, getCharacterInfo, initCharacter } from "./character.js";
import { FISH_CATALOG, ITEMS_BY_ID, RARITY_TIERS } from "./catalog.js";
import { DECOR_SLOTS, createDecorSystem, sanitizeDecor } from "./decorations.js";
import { createFishingSystem } from "./fishing.js";
import { createMultiplayerClient } from "./multiplayer.js";
import {
  QUICK_PHRASES,
  SUPPORTED_LANGS,
  detectPreferredLang,
  getQuickPhraseText,
  savePreferredLang
} from "./quickChat.js";
import {
  createGameStore,
  ensureMyIslandIdentity,
  sanitizeIslandId,
  saveMyIslandVisibility
} from "./storage.js";
import { createBoatTravelSystem } from "./travel.js";
import {
  buildIslandWorld,
  constrainToWalkableArea,
  getGroundHeight,
  getIslandTerrainHeight
} from "./world.js";

const store = createGameStore();
const ambientAudio = createAmbientAudio();
const myIsland = ensureMyIslandIdentity();
const startupParams = new URLSearchParams(window.location.search);
const requestedIsland = sanitizeIslandId(
  startupParams.get("isle") || startupParams.get("island") || ""
);
let activeIslandId = requestedIsland || myIsland.islandId;
let myIslandVisibility = myIsland.visibility;
let isVisitingFriend = activeIslandId !== myIsland.islandId;

if (requestedIsland && requestedIsland === myIsland.islandId) {
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete("isle");
  cleanUrl.searchParams.delete("island");
  window.history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
}

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2("#cfeaf2", 0.0048);

const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 260);
// QA-only static camera presets (?qaCam=wide|face|hero) used for visual regression captures
const qaCamMode = startupParams.get("qaCam");
if (qaCamMode === "face") {
  camera.fov = 40;
  camera.updateProjectionMatrix();
} else if (qaCamMode === "explorer") {
  camera.fov = 38;
  camera.updateProjectionMatrix();
} else if (qaCamMode === "wide") {
  camera.fov = 46;
  camera.updateProjectionMatrix();
}
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.body.prepend(renderer.domElement);

// Warm sunlit daylight & soft grass bounce fill
scene.add(new THREE.HemisphereLight("#e8f7ff", "#7f9a6a", 1.08));
const sun = new THREE.DirectionalLight("#ffeecb", 2.55);
sun.position.set(-32, 36, 24);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -42;
sun.shadow.camera.right = 42;
sun.shadow.camera.top = 42;
sun.shadow.camera.bottom = -42;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 140;
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.035;
scene.add(sun);
// Soft cool sky fill from the back so foliage & roof backs never go murky
const skyFill = new THREE.DirectionalLight("#bfe4ff", 0.42);
skyFill.position.set(24, 20, -28);
scene.add(skyFill);
// Gentle warm front bounce so faces under hat brims stay bright & friendly
const frontFill = new THREE.DirectionalLight("#fff4e2", 0.5);
frontFill.position.set(8, 12, 28);
scene.add(frontFill);

// CC0 stylized GLB library (Quaternius · see CREDITS.md). Top-level await so the
// world is built once with real models; individual failures fall back gracefully.
const islandAssets = await loadIslandAssets();
// Rigged explorer GLB avatar (falls back to the procedural avatar in avatar.js)
await initCharacter();

const {
  solidCircles,
  interactionSpots,
  harvestForageNode,
  getForageCooldown,
  petCat,
  updateWorldProps
} = buildIslandWorld(scene, islandAssets);
const decorSystem = createDecorSystem({ scene });
const decorModal = document.querySelector("#decor-modal");
const decorListEl = document.querySelector("#decor-list");
const decorNoteEl = document.querySelector("#decor-note");
const decorCloseBtn = document.querySelector("#decor-close-btn");
const decorBtn = document.querySelector("#decor-btn");
const DECOR_LOCAL_PREFIX = "little_island_decor_";
let currentDecor = {};
const decorMeshCount = decorSystem.getCount();

// Cozy 3D Avatar (feet soles aligned precisely to local y = 0)
const savedProfile = store.getState().player;
const localRig = createAvatarRig({
  shirtColor: savedProfile.shirtColor || "#e9f1d5",
  nickname: savedProfile.nickname || "Islander",
  showNametag: false
});
const avatar = localRig.root;
const rightArmGroup = localRig.rightArm;

const savedPos = savedProfile.position;
const initialX = savedPos ? savedPos.x : 0;
const initialZ = savedPos ? savedPos.z : 1.5;
avatar.position.set(initialX, getGroundHeight(initialX, initialZ), initialZ);
constrainToWalkableArea(avatar.position, avatar.position);
for (const obstacle of solidCircles) {
  const dx = avatar.position.x - obstacle.x;
  const dz = avatar.position.z - obstacle.z;
  const dist = Math.hypot(dx, dz);
  const minDist = obstacle.r + 0.48;
  if (dist < minDist && dist > 0.0001) {
    avatar.position.x = obstacle.x + (dx / dist) * minDist;
    avatar.position.z = obstacle.z + (dz / dist) * minDist;
  }
}
avatar.position.y = getGroundHeight(avatar.position.x, avatar.position.z);
scene.add(avatar);

// Initialize camera smoothly behind the avatar (new islanders face the cottage meadow)
let yaw = savedPos ? savedPos.yaw : Math.PI;
let pitch = 0.14;
let camDistance = 8.0;
camera.position.set(
  avatar.position.x - Math.sin(yaw) * camDistance,
  avatar.position.y + 2.2 + Math.sin(pitch) * camDistance,
  avatar.position.z - Math.cos(yaw) * camDistance
);
camera.lookAt(avatar.position.x, avatar.position.y + 1.2, avatar.position.z);

// Input & state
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
let activePrompt = null;
let actionCooldown = 0;
let activeBagTab = "all";
let resetConfirmArmed = false;
let resetConfirmTimer = null;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const touchMedia = window.matchMedia("(pointer: coarse), (hover: none), (max-width: 820px)");
const stickBase = document.querySelector("#stick-base");
const stick = document.querySelector("#stick");
const lookHint = document.querySelector("#look-hint");
const desktopHint = document.querySelector("#desktop-hint");
const interactionButton = document.querySelector("#interact");
const fishLabel = document.querySelector("#fish-count");
const bagBtn = document.querySelector("#bag-btn");
const codexBtn = document.querySelector("#codex-btn");

const codexModal = document.querySelector("#codex-modal");
const codexCloseBtn = document.querySelector("#codex-close-btn");
const codexGrid = document.querySelector("#codex-grid");
const codexSummary = document.querySelector("#codex-summary");
const codexProgressBar = document.querySelector("#codex-progress-bar");

const bagModal = document.querySelector("#inventory-modal");
const bagCloseBtn = document.querySelector("#bag-close-btn");
const bagGrid = document.querySelector("#bag-grid");
const bagSummary = document.querySelector("#bag-summary");
const bagTabBtns = document.querySelectorAll(".bag-tab");
const saveIndicator = document.querySelector("#save-indicator");
const resetSaveBtn = document.querySelector("#reset-save-btn");

const onlineBtn = document.querySelector("#online-btn");
const onlineModal = document.querySelector("#online-modal");
const onlineCloseBtn = document.querySelector("#online-close-btn");
const onlineList = document.querySelector("#online-list");
const onlineSummary = document.querySelector("#online-summary");
const onlineReconnectBtn = document.querySelector("#online-reconnect-btn");

const chatToggleBtn = document.querySelector("#chat-toggle-btn");
const chatUnreadBadge = document.querySelector("#chat-unread");
const chatDrawer = document.querySelector("#chat-drawer");
const chatModeNote = document.querySelector("#chat-mode-note");
const chatCloseBtn = document.querySelector("#chat-close-btn");
const chatMessagesEl = document.querySelector("#chat-messages");
const emoteBarEl = document.querySelector("#emote-bar");
const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");

const safetyModal = document.querySelector("#safety-modal");
const safetyCloseBtn = document.querySelector("#safety-close-btn");
const safetyTargetLabel = document.querySelector("#safety-target-label");
const safetyReasonInput = document.querySelector("#safety-reason");
const safetyBlockBtn = document.querySelector("#safety-block-btn");
const safetyReportBtn = document.querySelector("#safety-report-btn");

const nicknameInput = document.querySelector("#nickname-input");
const swatchRow = document.querySelector("#color-swatches");
const introEl = document.querySelector("#intro");
const saveRestoredNote = document.querySelector("#save-restored-note");

if (store.hasExistingSave()) {
  saveRestoredNote.classList.add("show");
}

let selectedShirtColor = savedProfile.shirtColor || SHIRT_PALETTE[0].color;
nicknameInput.value = savedProfile.nickname || "";

function renderColorSwatches() {
  swatchRow.innerHTML = "";
  for (const swatch of SHIRT_PALETTE) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "swatch-btn" + (swatch.color === selectedShirtColor ? " active" : "");
    btn.style.background = swatch.color;
    btn.title = swatch.label;
    btn.ariaLabel = `${swatch.label} shirt`;
    btn.addEventListener("click", () => {
      selectedShirtColor = swatch.color;
      localRig.setShirtColor(selectedShirtColor);
      renderColorSwatches();
    });
    swatchRow.appendChild(btn);
  }
}
renderColorSwatches();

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
  const state = store.getState();
  const discoveredCount = Object.keys(state.codex).length;
  const totalBagItems = store.getTotalItemCount("all");
  const fishInBag = store.getTotalItemCount("fish");
  fishLabel.textContent = `🐟 ${fishInBag}`;
  bagBtn.textContent = `🎒 BAG ${totalBagItems}`;
  codexBtn.textContent = `📖 CODEX ${discoveredCount}/${FISH_CATALOG.length}`;
  saveIndicator.textContent = `✓ Saved locally · ${state.player.guestId.slice(0, 14)}`;
}

function renderCodexModal() {
  const state = store.getState();
  const discoveredCount = Object.keys(state.codex).length;
  const pct = Math.round((discoveredCount / FISH_CATALOG.length) * 100);
  codexSummary.textContent = `Discovered ${discoveredCount} / ${FISH_CATALOG.length} species · Total caught: ${state.stats.totalFishCaught}`;
  codexProgressBar.style.width = `${pct}%`;

  codexGrid.innerHTML = "";
  for (const fish of FISH_CATALOG) {
    const rec = state.codex[fish.id];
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

function renderBagModal() {
  const state = store.getState();
  const totalAll = store.getTotalItemCount("all");
  const totalFish = store.getTotalItemCount("fish");
  const totalForage = store.getTotalItemCount("forage");
  const totalCrop = store.getTotalItemCount("crop");
  bagSummary.textContent = `${totalAll} items · ${totalFish} fish · ${totalForage} forage · ${totalCrop} crops`;

  for (const btn of bagTabBtns) {
    btn.classList.toggle("active", btn.dataset.bagTab === activeBagTab);
  }

  const entries = store.getInventoryEntries(activeBagTab);
  bagGrid.innerHTML = "";

  if (entries.length === 0) {
    const empty = document.createElement("div");
    empty.className = "bag-empty";
    empty.textContent =
      activeBagTab === "fish"
        ? "No fish in your bag yet. Cast your rod off the wooden pier!"
        : activeBagTab === "forage"
          ? "No foraged keepsakes yet. Explore the flower garden, beach shells, lavender hill, or pine grove!"
          : activeBagTab === "crop"
            ? "No crops yet. Visit the cottage garden bed and plant a seed!"
            : "Your island bag is empty. Catch fish at the pier, gather flowers, shells, herbs, and mushrooms, or harvest crops from the cottage garden!";
    bagGrid.appendChild(empty);
    return;
  }

  for (const { item, quantity } of entries) {
    const tier = RARITY_TIERS[item.rarity] || RARITY_TIERS.common;
    const card = document.createElement("div");
    card.className = "bag-card";
    card.dataset.itemId = item.id;

    const top = document.createElement("div");
    top.className = "bag-card-top";

    const thumb = document.createElement("div");
    thumb.className = "codex-thumb";
    thumb.textContent = item.icon;
    thumb.style.background = tier.bg;

    const info = document.createElement("div");
    info.className = "codex-info";

    const titleRow = document.createElement("div");
    titleRow.className = "bag-title-row";

    const badge = document.createElement("span");
    badge.className = "codex-rarity";
    badge.textContent = `${tier.label} · ${item.category === "fish" ? "FISH" : item.category === "crop" ? "CROP" : "FORAGE"}`;
    badge.style.color = tier.color;
    badge.style.background = tier.bg;

    const qtyPill = document.createElement("span");
    qtyPill.className = "bag-qty";
    qtyPill.textContent = `×${quantity}`;

    titleRow.append(badge, qtyPill);

    const title = document.createElement("div");
    title.className = "codex-title";
    title.textContent = item.name;

    const lore = document.createElement("div");
    lore.className = "codex-lore";
    const codexRec = state.codex[item.id];
    lore.textContent = codexRec
      ? `Best size: ${codexRec.bestCm.toFixed(1)} cm — ${item.description}`
      : item.description;

    info.append(titleRow, title, lore);
    top.append(thumb, info);

    const actions = document.createElement("div");
    actions.className = "bag-card-actions";
    const useBtn = document.createElement("button");
    useBtn.type = "button";
    useBtn.className = "bag-use-btn";
    useBtn.textContent = item.category === "fish" ? "Release 1" : item.category === "crop" ? "Enjoy 1" : "Use 1";
    useBtn.addEventListener("click", () => {
      if (store.removeItem(item.id, 1)) {
        showMessage(
          item.category === "fish"
            ? `🌊 Released 1 ${item.name} gently back into the sea.`
            : item.category === "crop"
              ? `😋 Enjoyed 1 ${item.name}. So fresh from the garden!`
              : `✨ Used 1 ${item.name}.`,
          2000
        );
      }
    });
    actions.appendChild(useBtn);

    card.append(top, actions);
    bagGrid.appendChild(card);
  }
}

store.subscribe(() => {
  updateHudCounters();
  if (bagModal.classList.contains("open")) renderBagModal();
  if (codexModal.classList.contains("open")) renderCodexModal();
});

function toggleCodex(forceOpen) {
  if (!gameEntered) return;
  const shouldOpen =
    forceOpen !== undefined ? forceOpen : !codexModal.classList.contains("open");
  if (shouldOpen) {
    bagModal.classList.remove("open");
    renderCodexModal();
    codexModal.classList.add("open");
  } else {
    codexModal.classList.remove("open");
  }
}

function toggleBag(forceOpen) {
  if (!gameEntered) return;
  const shouldOpen =
    forceOpen !== undefined ? forceOpen : !bagModal.classList.contains("open");
  if (shouldOpen) {
    codexModal.classList.remove("open");
    renderBagModal();
    bagModal.classList.add("open");
  } else {
    bagModal.classList.remove("open");
  }
}

codexBtn.addEventListener("click", () => toggleCodex());
codexCloseBtn.addEventListener("click", () => toggleCodex(false));
codexModal.addEventListener("click", (e) => {
  if (e.target === codexModal) toggleCodex(false);
});

bagBtn.addEventListener("click", () => toggleBag());
bagCloseBtn.addEventListener("click", () => toggleBag(false));
bagModal.addEventListener("click", (e) => {
  if (e.target === bagModal) toggleBag(false);
});
for (const btn of bagTabBtns) {
  btn.addEventListener("click", () => {
    activeBagTab = btn.dataset.bagTab;
    renderBagModal();
  });
}

resetSaveBtn.addEventListener("click", () => {
  if (!resetConfirmArmed) {
    resetConfirmArmed = true;
    resetSaveBtn.textContent = "Tap again to confirm";
    clearTimeout(resetConfirmTimer);
    resetConfirmTimer = setTimeout(() => {
      resetConfirmArmed = false;
      resetSaveBtn.textContent = "Reset Save";
    }, 3200);
    return;
  }
  resetConfirmArmed = false;
  clearTimeout(resetConfirmTimer);
  resetSaveBtn.textContent = "Reset Save";
  store.resetSave();
  showMessage("Cleared saved island data.", 2200);
});

const fishing = createFishingSystem({
  scene,
  avatar,
  rightArm: rightArmGroup,
  onMessage: showMessage,
  onCatch: ({ species, lengthCm }) => store.recordFishCatch(species.id, lengthCm)
});

const activities = createActivities({
  scene,
  camera,
  avatar,
  localRig,
  store,
  assets: islandAssets,
  onMessage: showMessage,
  registerSpot: (spot) => interactionSpots.push(spot),
  registerSolid: (circle) => solidCircles.push(circle)
});

let currentMoving = false;
let latestOnlineSnapshot = { status: "solo", onlineCount: 1, remotePlayers: [] };
const chatEntries = [];
let unreadChatCount = 0;
let safetyTarget = null;

function openSafetyModal(player) {
  if (!player?.id || player.id === store.getState().player.guestId) return;
  safetyTarget = player;
  safetyTargetLabel.textContent = `${player.nickname || "Islander"}`;
  safetyReasonInput.value = "";
  safetyBlockBtn.textContent = store.isBlocked(player.id) ? "Unblock" : "Block";
  safetyModal.classList.add("open");
}

function closeSafetyModal() {
  safetyModal.classList.remove("open");
  safetyTarget = null;
}

function renderChatMessages() {
  chatMessagesEl.innerHTML = "";
  const visible = chatEntries.filter((entry) => entry.system || !store.isBlocked(entry.id));
  if (visible.length === 0) {
    const empty = document.createElement("div");
    empty.className = "chat-empty";
    empty.textContent =
      latestOnlineSnapshot.status === "connected"
        ? "No messages yet. Say hello or send an emote!"
        : "Offline practice mode — chat & emotes show on your character!";
    chatMessagesEl.appendChild(empty);
    return;
  }

  const selfId = store.getState().player.guestId;
  for (const entry of visible) {
    const line = document.createElement("div");
    line.className = entry.system ? "chat-line system" : "chat-line";
    if (entry.system) {
      line.textContent = entry.text;
    } else {
      const author = document.createElement("span");
      author.className = "chat-author";
      author.textContent = entry.nickname || "Islander";
      const body = document.createElement("span");
      body.textContent = entry.phraseId
        ? getQuickPhraseText(entry.phraseId, chatLang)
        : entry.text;
      line.append(author, body);

      if (entry.id && entry.id !== selfId) {
        line.classList.add("clickable");
        line.title = "Tap to Block or Report";
        line.addEventListener("click", () =>
          openSafetyModal({ id: entry.id, nickname: entry.nickname })
        );
      }
    }
    chatMessagesEl.appendChild(line);
  }
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

const quickChatBarEl = document.querySelector("#quick-chat-bar");
const chatLangBtn = document.querySelector("#chat-lang-btn");
const privacyLinkEl = document.querySelector("#privacy-link");
const termsLinkEl = document.querySelector("#terms-link");
let chatLang = detectPreferredLang();

function syncLegalLinks() {
  if (privacyLinkEl) privacyLinkEl.href = `/privacy.html?lang=${chatLang}`;
  if (termsLinkEl) termsLinkEl.href = `/terms.html?lang=${chatLang}`;
}

function renderQuickChatBar() {
  if (chatLangBtn) chatLangBtn.textContent = chatLang.toUpperCase();
  syncLegalLinks();
  if (!quickChatBarEl) return;
  quickChatBarEl.innerHTML = "";
  for (const phrase of QUICK_PHRASES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "quick-chip";
    btn.dataset.phraseId = phrase.id;
    const label = getQuickPhraseText(phrase.id, chatLang);
    btn.textContent = label;
    btn.addEventListener("click", () => {
      if (!gameEntered) return;
      if (!multiplayer.sendQuickChat(phrase.id)) {
        localRig.showSpeechBubble(label);
        pushChatEntry({
          id: store.getState().player.guestId,
          nickname: store.getState().player.nickname || "Islander",
          phraseId: phrase.id,
          ts: Date.now()
        });
      }
    });
    quickChatBarEl.appendChild(btn);
  }
}

chatLangBtn?.addEventListener("click", () => {
  const idx = SUPPORTED_LANGS.indexOf(chatLang);
  chatLang = SUPPORTED_LANGS[(idx + 1) % SUPPORTED_LANGS.length];
  savePreferredLang(chatLang);
  renderQuickChatBar();
  renderChatMessages();
});

renderQuickChatBar();

function pushChatEntry(entry) {
  chatEntries.push(entry);
  if (chatEntries.length > 40) chatEntries.shift();
  if (!entry.system && !store.isBlocked(entry.id) && !chatDrawer.classList.contains("open")) {
    unreadChatCount += 1;
    chatUnreadBadge.textContent = unreadChatCount > 9 ? "9+" : String(unreadChatCount);
    chatUnreadBadge.classList.add("show");
  }
  renderChatMessages();
}

function setChatDrawerOpen(open) {
  chatDrawer.classList.toggle("open", open);
  chatToggleBtn.classList.toggle("hidden", open);
  document.body.classList.toggle("chat-open", open);
  if (open) {
    unreadChatCount = 0;
    chatUnreadBadge.classList.remove("show");
    renderChatMessages();
  }
}

chatToggleBtn.addEventListener("click", () => setChatDrawerOpen(true));
chatCloseBtn.addEventListener("click", () => setChatDrawerOpen(false));

// Populate 5 quick emote buttons
for (const em of EMOTE_LIST) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "emote-btn";
  btn.dataset.emote = em.id;
  btn.title = em.label;
  btn.ariaLabel = `Send ${em.label} emote`;
  btn.textContent = em.icon;
  btn.addEventListener("click", () => {
    if (!gameEntered) return;
    if (em.id === "wave") waveTime = 1.4;
    if (!multiplayer.sendEmote(em.id)) {
      localRig.showEmote(em.id);
      pushChatEntry({
        id: store.getState().player.guestId,
        nickname: store.getState().player.nickname || "Islander",
        text: `${em.icon} (${em.label})`,
        ts: Date.now()
      });
    }
  });
  emoteBarEl.appendChild(btn);
}

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!gameEntered) return;
  const raw = chatInput.value.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 120);
  if (!raw) return;
  chatInput.value = "";

  if (!multiplayer.sendChat(raw)) {
    localRig.showSpeechBubble(raw);
    pushChatEntry({
      id: store.getState().player.guestId,
      nickname: store.getState().player.nickname || "Islander",
      text: raw,
      ts: Date.now()
    });
  }
});

safetyCloseBtn.addEventListener("click", closeSafetyModal);
safetyModal.addEventListener("click", (e) => {
  if (e.target === safetyModal) closeSafetyModal();
});
safetyBlockBtn.addEventListener("click", () => {
  if (!safetyTarget) return;
  const target = safetyTarget;
  if (store.isBlocked(target.id)) {
    store.unblockGuest(target.id);
    showMessage(`Unblocked ${target.nickname || "player"}.`, 2000);
  } else {
    store.blockGuest(target.id);
    showMessage(`Blocked ${target.nickname || "player"} on your screen.`, 2200);
  }
  multiplayer.refreshBlockedVisibility();
  renderChatMessages();
  if (onlineModal.classList.contains("open")) renderOnlineModal();
  closeSafetyModal();
});
safetyReportBtn.addEventListener("click", () => {
  if (!safetyTarget) return;
  const target = safetyTarget;
  const reason = safetyReasonInput.value.trim() || "Inappropriate behavior";
  if (multiplayer.sendReport(target.id, reason)) {
    showMessage(`Submitting report for ${target.nickname || "player"}...`, 1800);
  } else {
    showMessage("Report can only be sent when connected to the island server.", 2400);
  }
  closeSafetyModal();
});

function renderOnlineModal() {
  const state = store.getState();
  const { status, onlineCount, remotePlayers } = latestOnlineSnapshot;
  onlineSummary.textContent =
    status === "connected"
      ? `${onlineCount} islander${onlineCount > 1 ? "s" : ""} on the island right now`
      : status === "reconnecting"
        ? "Reconnecting to island server..."
        : "Solo mode · Offline or local static server";

  onlineList.innerHTML = "";
  const allRows = [
    {
      id: state.player.guestId,
      nickname: state.player.nickname || "Islander",
      color: selectedShirtColor,
      isSelf: true
    },
    ...remotePlayers.map((p) => ({ ...p, isSelf: false }))
  ];

  for (const p of allRows) {
    const row = document.createElement("div");
    row.className = "online-player-row";
    const left = document.createElement("div");
    left.className = "online-player-left";
    const dot = document.createElement("span");
    dot.className = "online-dot";
    dot.style.background = p.color || "#e9f1d5";
    const name = document.createElement("span");
    name.className = "online-name";
    name.textContent = p.nickname || "Islander";
    left.append(dot, name);
    row.appendChild(left);
    if (p.isSelf) {
      const tag = document.createElement("span");
      tag.className = "online-tag";
      tag.textContent = "YOU";
      row.appendChild(tag);
    } else {
      const actions = document.createElement("div");
      actions.className = "online-player-actions";

      const blockBtn = document.createElement("button");
      blockBtn.type = "button";
      blockBtn.className = "safety-mini-btn";
      blockBtn.textContent = store.isBlocked(p.id) ? "Unblock" : "Block";
      blockBtn.addEventListener("click", () => {
        if (store.isBlocked(p.id)) store.unblockGuest(p.id);
        else store.blockGuest(p.id);
        multiplayer.refreshBlockedVisibility();
        renderChatMessages();
        renderOnlineModal();
      });

      const reportBtn = document.createElement("button");
      reportBtn.type = "button";
      reportBtn.className = "safety-mini-btn danger";
      reportBtn.textContent = "Report";
      reportBtn.addEventListener("click", () => openSafetyModal(p));

      actions.append(blockBtn, reportBtn);
      row.appendChild(actions);
    }
    onlineList.appendChild(row);
  }
}

const visibilityBtn = document.querySelector("#visibility-btn");
const homeIslandBtn = document.querySelector("#home-island-btn");
const onlineIslandLabel = document.querySelector("#online-island-label");
const visibilityModal = document.querySelector("#visibility-modal");
const visibilityCloseBtn = document.querySelector("#visibility-close-btn");
const visibilitySummary = document.querySelector("#visibility-summary");
const visOptionsEl = document.querySelector("#vis-options");
const visOptionBtns = document.querySelectorAll(".vis-option-btn");
const visInviteBox = document.querySelector("#vis-invite-box");
const inviteLinkText = document.querySelector("#invite-link-text");
const copyInviteBtn = document.querySelector("#copy-invite-btn");
const islandClosedCard = document.querySelector("#island-closed-card");
const closedDesc = document.querySelector("#closed-desc");
const closedReturnHomeBtn = document.querySelector("#closed-return-home-btn");

const boatTravel = createBoatTravelSystem({
  scene,
  camera,
  avatar,
  onArrive: () => {
    yaw = Math.PI;
    pitch = 0.28;
    velocityY = 0;
    onGround = true;
  }
});

function buildInviteUrl() {
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("isle", myIsland.islandId);
  return url.toString();
}

function syncIslandHud() {
  if (onlineIslandLabel) {
    onlineIslandLabel.textContent = `Island: ${activeIslandId}`;
  }
  if (homeIslandBtn) {
    homeIslandBtn.classList.toggle("visible", isVisitingFriend);
  }
  if (visibilityBtn) {
    visibilityBtn.classList.remove("vis-solo", "vis-invite", "vis-public", "visiting");
    if (isVisitingFriend) {
      visibilityBtn.classList.add("visiting");
      visibilityBtn.textContent = "⛵ 방문 중";
    } else if (myIslandVisibility === "solo") {
      visibilityBtn.classList.add("vis-solo");
      visibilityBtn.textContent = "🔒 나만 홀로";
    } else if (myIslandVisibility === "public") {
      visibilityBtn.classList.add("vis-public");
      visibilityBtn.textContent = "🌐 모두 오픈";
    } else {
      visibilityBtn.classList.add("vis-invite");
      visibilityBtn.textContent = "💌 친구 초대";
    }
  }
  if (visibilitySummary) {
    visibilitySummary.textContent = isVisitingFriend
      ? `방문 중인 섬: ${activeIslandId} (내 섬: ${myIsland.islandId})`
      : `내 섬 ID: ${myIsland.islandId}`;
  }
  if (decorBtn) {
    decorBtn.classList.toggle("hidden", isVisitingFriend);
  }
  if (visOptionsEl) {
    visOptionsEl.style.display = isVisitingFriend ? "none" : "flex";
  }
  for (const btn of visOptionBtns) {
    btn.classList.toggle("active", btn.dataset.vis === myIslandVisibility);
  }
  if (inviteLinkText) {
    inviteLinkText.textContent = buildInviteUrl();
  }
  if (visInviteBox) {
    visInviteBox.classList.toggle("hidden", isVisitingFriend || myIslandVisibility === "solo");
  }
}

syncIslandHud();

function toggleVisibilityModal(forceOpen) {
  if (!gameEntered) return;
  const shouldOpen =
    forceOpen !== undefined ? forceOpen : !visibilityModal.classList.contains("open");
  if (shouldOpen) {
    codexModal.classList.remove("open");
    bagModal.classList.remove("open");
    onlineModal.classList.remove("open");
    syncIslandHud();
    visibilityModal.classList.add("open");
  } else {
    visibilityModal.classList.remove("open");
  }
}

visibilityBtn?.addEventListener("click", () => toggleVisibilityModal());
visibilityCloseBtn?.addEventListener("click", () => toggleVisibilityModal(false));
visibilityModal?.addEventListener("click", (e) => {
  if (e.target === visibilityModal) toggleVisibilityModal(false);
});

for (const btn of visOptionBtns) {
  btn.addEventListener("click", async () => {
    if (isVisitingFriend) return;
    const nextVis = btn.dataset.vis;
    if (!nextVis) return;
    myIslandVisibility = nextVis;
    saveMyIslandVisibility(nextVis);
    syncIslandHud();
    const res = await multiplayer.sendVisibility(nextVis);
    if (nextVis === "solo") {
      showMessage("🔒 나만 홀로 모드로 전환했어요.", 2200);
    } else if (nextVis === "public") {
      showMessage("🌐 모두 오픈 모드로 전환했어요.", 2200);
    } else {
      showMessage("💌 친구 초대 모드로 전환했어요.", 2200);
    }
    if (res?.offline) {
      // Saved locally in solo/offline mode
    }
  });
}

copyInviteBtn?.addEventListener("click", async () => {
  const link = buildInviteUrl();
  try {
    await navigator.clipboard.writeText(link);
    copyInviteBtn.textContent = "✓ 복사됨!";
    showMessage("💌 친구 초대 링크를 복사했어요!", 2200);
    setTimeout(() => {
      copyInviteBtn.textContent = "🔗 링크 복사";
    }, 1800);
  } catch {
    showMessage(`초대 링크: ${link}`, 4000);
  }
});

const decorSummaryEl = document.querySelector("#decor-summary");

function decorLocalKey() {
  return `${DECOR_LOCAL_PREFIX}${activeIslandId}`;
}

function loadLocalDecor() {
  try {
    const raw = window.localStorage.getItem(decorLocalKey());
    return raw ? sanitizeDecor(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

function saveLocalDecor(decor) {
  try {
    window.localStorage.setItem(decorLocalKey(), JSON.stringify(sanitizeDecor(decor)));
  } catch {
    // Ignore storage errors
  }
}

function applyDecorState(rawDecor, { persist = true } = {}) {
  currentDecor = decorSystem.apply(rawDecor);
  if (persist) saveLocalDecor(currentDecor);
  renderDecorModal();
}

function renderDecorModal() {
  if (!decorListEl) return;
  const visiting = isVisitingFriend;
  decorNoteEl?.classList.toggle("hidden", !visiting);
  const activeCount = Object.keys(currentDecor).length;
  if (decorSummaryEl) {
    decorSummaryEl.textContent = `고정 슬롯 6곳 · 무료 소품 · 결제 없음 · ${activeCount}/6 켜짐`;
  }
  decorListEl.innerHTML = "";
  for (const slot of DECOR_SLOTS) {
    const row = document.createElement("div");
    row.className = "decor-row";
    row.dataset.slot = slot.id;

    const head = document.createElement("div");
    head.className = "decor-row-head";
    const icon = document.createElement("span");
    icon.className = "decor-row-icon";
    icon.textContent = slot.icon;
    const name = document.createElement("span");
    name.textContent = slot.name;
    head.append(icon, name);

    const opts = document.createElement("div");
    opts.className = "decor-options";
    const active = currentDecor[slot.id] || "none";
    const options = [{ id: "none", label: "끄기" }, ...slot.options];
    for (const opt of options) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "decor-opt" + (opt.id === active ? " active" : "");
      b.dataset.slot = slot.id;
      b.dataset.item = opt.id;
      b.textContent = opt.label;
      b.disabled = visiting;
      b.addEventListener("click", () => chooseDecor(slot.id, opt.id));
      opts.appendChild(b);
    }
    row.append(head, opts);
    decorListEl.appendChild(row);
  }
}

function chooseDecor(slot, item) {
  if (isVisitingFriend) return;
  const sent = multiplayer.sendDecor(slot, item);
  if (!sent) {
    const next = { ...currentDecor };
    if (item === "none") delete next[slot];
    else next[slot] = item;
    applyDecorState(next);
    showMessage("🏡 꾸미기를 바꿨어요!", 1800);
  }
}

function toggleDecorModal(forceOpen) {
  if (!gameEntered) return;
  const shouldOpen =
    forceOpen !== undefined ? forceOpen : !decorModal.classList.contains("open");
  if (shouldOpen) {
    codexModal.classList.remove("open");
    bagModal.classList.remove("open");
    onlineModal.classList.remove("open");
    visibilityModal?.classList.remove("open");
    renderDecorModal();
    decorModal.classList.add("open");
  } else {
    decorModal.classList.remove("open");
  }
}

decorBtn?.addEventListener("click", () => toggleDecorModal());
decorCloseBtn?.addEventListener("click", () => toggleDecorModal(false));
decorModal?.addEventListener("click", (e) => {
  if (e.target === decorModal) toggleDecorModal(false);
});
applyDecorState(isVisitingFriend ? {} : loadLocalDecor(), { persist: false });

const multiplayer = createMultiplayerClient({
  scene,
  getLocalProfile: () => {
    const p = store.getState().player;
    return {
      guestId: p.guestId,
      nickname: p.nickname || "Islander",
      shirtColor: p.shirtColor || selectedShirtColor
    };
  },
  getLocalPose: () => ({
    x: avatar.position.x,
    y: avatar.position.y,
    z: avatar.position.z,
    yaw: avatar.rotation.y,
    moving: currentMoving,
    waving: waveTime > 0
  }),
  getIslandContext: () => ({
    islandId: activeIslandId,
    ownerToken: activeIslandId === myIsland.islandId ? myIsland.ownerToken : ""
  }),
  isBlocked: (id) => store.isBlocked(id),
  onStatusChange: (snapshot) => {
    latestOnlineSnapshot = snapshot;
    onlineBtn.classList.remove("connected", "reconnecting");
    if (snapshot.status === "connected") {
      onlineBtn.classList.add("connected");
      onlineBtn.textContent = `🟢 ${snapshot.onlineCount} ONLINE`;
      chatModeNote.textContent = isVisitingFriend ? `Friend's island` : "Live island";
    } else if (snapshot.status === "reconnecting" || snapshot.status === "connecting") {
      onlineBtn.classList.add("reconnecting");
      onlineBtn.textContent = "🟡 CONNECTING";
      chatModeNote.textContent = "Connecting...";
    } else {
      onlineBtn.textContent = "⚪ SOLO";
      chatModeNote.textContent = "Offline practice mode";
    }
    if (onlineModal.classList.contains("open")) renderOnlineModal();
    if (chatDrawer.classList.contains("open") && chatEntries.length === 0) renderChatMessages();
  },
  onVisibilityChange: ({ visibility, isOwner }) => {
    if (!isVisitingFriend && isOwner && visibility) {
      myIslandVisibility = visibility;
      saveMyIslandVisibility(visibility);
      syncIslandHud();
    }
  },
  onIslandClosed: (msg) => {
    activities.forceExit();
    if (boatTravel.isActive()) boatTravel.skip();
    if (closedDesc) {
      closedDesc.textContent =
        msg?.reason === "The island owner switched to Solo mode."
          ? "섬 주인이 방금 '나만 홀로' 모드로 전환했어요. 내 섬으로 돌아가 산책을 이어갈 수 있어요."
          : "섬 주인이 '나만 홀로' 모드로 설정해 두었어요. 내 섬으로 돌아가서 낚시와 산책을 이어갈 수 있어요.";
    }
    islandClosedCard?.classList.add("open");
  },
  onPlayerEvent: (type, player) => {
    if (!gameEntered) return;
    const name = player?.nickname || "An islander";
    if (type === "join") showMessage(`👋 ${name} arrived on the island.`, 2200);
    if (type === "leave") showMessage(`⛵ ${name} left the island.`, 1800);
  },
  onChatHistory: (history) => {
    chatEntries.length = 0;
    for (const item of history) chatEntries.push(item);
    renderChatMessages();
  },
  onChatMessage: (msg) => {
    if (msg.id === store.getState().player.guestId) {
      localRig.showSpeechBubble(msg.text);
    }
    pushChatEntry(msg);
  },
  onQuickChatMessage: (msg, remoteRig) => {
    const translated = getQuickPhraseText(msg.phraseId, chatLang);
    if (!translated) return;
    if (msg.id === store.getState().player.guestId) {
      localRig.showSpeechBubble(translated);
    } else if (remoteRig) {
      remoteRig.showSpeechBubble(translated);
    }
    pushChatEntry({
      id: msg.id,
      nickname: msg.nickname,
      phraseId: msg.phraseId,
      ts: msg.ts
    });
  },
  onEmoteMessage: (msg) => {
    if (msg.id === store.getState().player.guestId) {
      localRig.showEmote(msg.emote);
      if (msg.emote === "wave") waveTime = 1.4;
    }
    const icon = EMOTE_ICONS[msg.emote] || "✨";
    pushChatEntry({
      id: msg.id,
      nickname: msg.nickname,
      text: `${icon}`,
      ts: msg.ts
    });
  },
  onServerFeedback: (msg) => {
    if (msg.type === "error" && msg.code === "rate_limited") {
      showMessage("⏳ Easy there! Wait 1 second between messages.", 1800);
    } else if (msg.type === "report_ok") {
      showMessage("🛡️ Report received. Thank you for keeping the island cozy.", 2400);
    } else if (msg.type === "error" && msg.code === "forbidden") {
      showMessage("🔒 Only the island owner can change this setting.", 2200);
    }
  },
  onDecorChange: (decor, meta) => {
    if (meta?.fromWelcome) {
      const serverDecor = sanitizeDecor(decor || {});
      if (!isVisitingFriend) {
        const localDecor = loadLocalDecor();
        if (Object.keys(serverDecor).length > 0) {
          applyDecorState(serverDecor);
        } else {
          applyDecorState(localDecor, { persist: false });
          if (meta.isOwner && Object.keys(localDecor).length > 0) {
            for (const [slot, item] of Object.entries(localDecor)) {
              multiplayer.sendDecor(slot, item);
            }
          }
        }
      } else {
        applyDecorState(serverDecor, { persist: false });
      }
    } else {
      applyDecorState(decor || {}, { persist: !isVisitingFriend });
    }
  }
});

function returnToMyIsland() {
  islandClosedCard?.classList.remove("open");
  visibilityModal?.classList.remove("open");
  if (!isVisitingFriend && activeIslandId === myIsland.islandId) return;

  activeIslandId = myIsland.islandId;
  isVisitingFriend = false;
  activities.forceExit();
  toggleDecorModal(false);
  applyDecorState(loadLocalDecor(), { persist: false });

  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete("isle");
  cleanUrl.searchParams.delete("island");
  window.history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);

  chatEntries.length = 0;
  renderChatMessages();
  syncIslandHud();
  multiplayer.switchIsland();
  boatTravel.start({
    islandId: myIsland.islandId,
    isReturning: true,
    onComplete: () => {
      showMessage("🏠 내 섬 부두로 돌아왔어요!", 2400);
    }
  });
}

homeIslandBtn?.addEventListener("click", returnToMyIsland);
closedReturnHomeBtn?.addEventListener("click", returnToMyIsland);

function toggleOnlineModal(forceOpen) {
  if (!gameEntered) return;
  const shouldOpen =
    forceOpen !== undefined ? forceOpen : !onlineModal.classList.contains("open");
  if (shouldOpen) {
    codexModal.classList.remove("open");
    bagModal.classList.remove("open");
    visibilityModal?.classList.remove("open");
    renderOnlineModal();
    onlineModal.classList.add("open");
  } else {
    onlineModal.classList.remove("open");
  }
}

onlineBtn.addEventListener("click", () => toggleOnlineModal());
onlineCloseBtn.addEventListener("click", () => toggleOnlineModal(false));
onlineModal.addEventListener("click", (e) => {
  if (e.target === onlineModal) toggleOnlineModal(false);
});
onlineReconnectBtn.addEventListener("click", () => {
  multiplayer.retryConnect();
  showMessage("Checking island server connection...", 1800);
});

function isModalOpen() {
  return (
    codexModal.classList.contains("open") ||
    bagModal.classList.contains("open") ||
    onlineModal.classList.contains("open") ||
    safetyModal.classList.contains("open") ||
    Boolean(decorModal?.classList.contains("open")) ||
    Boolean(visibilityModal?.classList.contains("open")) ||
    Boolean(islandClosedCard?.classList.contains("open")) ||
    activities.isFarmOpen()
  );
}

function isOverlayBlockingMovement() {
  return fishing.isActive() || boatTravel.isActive() || activities.blocksMovement() || isModalOpen();
}

function triggerJump() {
  if (!gameEntered || !onGround || isOverlayBlockingMovement()) return;
  velocityY = 5.6;
  onGround = false;
}

function triggerWave() {
  if (!gameEntered || isOverlayBlockingMovement()) return;
  waveTime = 1.4;
  if (!multiplayer.sendEmote("wave")) {
    localRig.showEmote("wave");
  }
  showMessage("👋 Hello there! What a peaceful day on the island.", 2000);
}

document.querySelector("#enter").addEventListener("click", () => {
  const chosenName = nicknameInput.value.trim();
  store.setPlayerProfile({
    nickname: chosenName,
    shirtColor: selectedShirtColor
  });
  localRig.setShirtColor(selectedShirtColor);

  gameEntered = true;
  introEl.classList.add("hidden");
  syncIslandHud();
  multiplayer.connect();
  renderChatMessages();

  if (isVisitingFriend) {
    boatTravel.start({
      islandId: activeIslandId,
      isReturning: false,
      onComplete: () => {
        showMessage(`⛵ ${activeIslandId} 섬 부두에 도착했어요!`, 2600);
      }
    });
  } else if (store.hasExistingSave()) {
    showMessage(
      `Welcome back! ${store.getTotalItemCount("all")} items restored in your Island Bag.`
    );
  } else {
    showMessage("You made it. Gather island keepsakes or cast a line at the pier!");
  }
});

document.querySelector("#jump-btn").addEventListener("click", triggerJump);
document.querySelector("#wave-btn").addEventListener("click", triggerWave);

window.addEventListener("keydown", (e) => {
  const activeEl = document.activeElement;
  const isTextInputFocused =
    activeEl === chatInput ||
    activeEl === safetyReasonInput ||
    activeEl === nicknameInput ||
    ((activeEl?.tagName === "INPUT" || activeEl?.tagName === "TEXTAREA") &&
      Boolean(activeEl.closest("#reflect-bar, #farm-panel, #decor-modal, #intro")));

  if (!isTextInputFocused && ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
  }
  if (!gameEntered) {
    if (e.code === "Enter" && document.activeElement !== nicknameInput) {
      document.querySelector("#enter").click();
    }
    return;
  }

  if (activities.hasFocusMode()) {
    if (!e.repeat) {
      const typing = activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
      if (e.code === "Escape") activities.handleActionKey("Escape");
      else if (e.code === "KeyE" && !typing) activities.handleActionKey("KeyE");
    }
    return;
  }

  if (e.code === "Escape") {
    if (activities.isFarmOpen()) {
      activities.closeFarm();
      return;
    }
    if (decorModal?.classList.contains("open")) {
      toggleDecorModal(false);
      return;
    }
    if (visibilityModal?.classList.contains("open")) {
      toggleVisibilityModal(false);
      return;
    }
    if (safetyModal.classList.contains("open")) {
      closeSafetyModal();
      return;
    }
    if (onlineModal.classList.contains("open")) {
      toggleOnlineModal(false);
      return;
    }
    if (bagModal.classList.contains("open")) {
      toggleBag(false);
      return;
    }
    if (codexModal.classList.contains("open")) {
      toggleCodex(false);
      return;
    }
    if (chatDrawer.classList.contains("open")) {
      chatInput.blur();
      setChatDrawerOpen(false);
      return;
    }
    if (fishing.isActive()) {
      fishing.cancel();
      showMessage("Put away your fishing rod.", 1600);
      return;
    }
  }

  if (isTextInputFocused) return;

  if (!e.repeat && !fishing.isMovementLocked()) {
    if (e.code === "KeyI" || e.code === "KeyB") {
      toggleBag();
      return;
    }
    if (e.code === "KeyC") {
      toggleCodex();
      return;
    }
  }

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

  if (isModalOpen()) return;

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

function flushPositionOnExit() {
  if (!gameEntered) return;
  if (activities.hasFocusMode()) return;
  store.updatePlayerPosition(avatar.position.x, avatar.position.z, yaw, true);
}
window.addEventListener("beforeunload", flushPositionOnExit);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushPositionOnExit();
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
    camDistance = clamp(camDistance + e.deltaY * 0.006, 3.0, 14.0);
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
  if (!gameEntered || isModalOpen()) return;
  if (fishing.isActive()) {
    fishing.triggerAction();
    return;
  }
  if (!activePrompt || actionCooldown > 0) return;
  actionCooldown = 0.45;

  if (activePrompt.action === "fish") {
    keys.clear();
    resetStick();
    store.updatePlayerPosition(avatar.position.x, avatar.position.z, yaw, true);
    fishing.start();
  } else if (activePrompt.action === "rest") {
    store.recordRest();
    showMessage("☕ You take a peaceful rest on the cottage bench.");
  } else if (activePrompt.action === "tea") {
    keys.clear();
    resetStick();
    store.recordRest();
    store.updatePlayerPosition(avatar.position.x, avatar.position.z, yaw, true);
    activities.startInteraction("tea");
  } else if (activePrompt.action === "reflect") {
    keys.clear();
    resetStick();
    store.updatePlayerPosition(avatar.position.x, avatar.position.z, yaw, true);
    activities.startInteraction("reflect");
  } else if (activePrompt.action === "farm") {
    keys.clear();
    resetStick();
    activities.startInteraction("farm");
  } else if (activePrompt.action === "row") {
    keys.clear();
    resetStick();
    activities.startInteraction("row");
  } else if (activePrompt.action === "pet") {
    petCat();
    ambientAudio.playMeow();
    showMessage("🐱 Meow! The island cat seems happy to see you.", 2100);
  } else if (activePrompt.action === "gather") {
    const cd = getForageCooldown(activePrompt.id);
    if (cd > 0) {
      showMessage(`🌱 Still regrowing... ready in ${Math.ceil(cd)}s.`, 1800);
      return;
    }
    const harvested = harvestForageNode(activePrompt.id);
    if (harvested) {
      const item = ITEMS_BY_ID[harvested.itemId];
      const newQty = store.recordForage(harvested.itemId, 1);
      store.updatePlayerPosition(avatar.position.x, avatar.position.z, yaw, true);
      showMessage(`${item.icon} Gathered ${item.name}! (In Bag: ×${newQty})`);
    }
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
  if (boatTravel.update(dt, time)) {
    currentMoving = false;
    interactionButton.classList.remove("visible");
    localRig.animatePose(time, {
      moving: false,
      onGround: true,
      waving: false,
      lockRightArm: false
    });
    multiplayer.update(dt, time);
    updateWorldProps(dt, time, avatar.position);
    decorSystem.update(dt, time);
    return;
  }

  if (activities.hasFocusMode()) {
    currentMoving = false;
    interactionButton.classList.remove("visible");
    activePrompt = null;
    localRig.animatePose(time, {
      moving: false,
      onGround: true,
      waving: false,
      lockRightArm: false
    });
    activities.update(dt, time);
    multiplayer.update(dt, time);
    updateWorldProps(dt, time, avatar.position);
    decorSystem.update(dt, time);
    actionCooldown = Math.max(0, actionCooldown - dt);
    const fm = activities.getFocusMode();
    if (fm === "tea") {
      desktopHint.textContent = "TEA TIME · PRESS E OR STAND UP WHEN READY";
    } else if (fm === "row") {
      desktopHint.textContent = "ROWING · PRESS E OR STOP TO RETURN TO THE PIER";
    } else {
      desktopHint.textContent = "";
    }
    return;
  }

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

  constrainToWalkableArea(avatar.position, prevPos);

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

  const moving = moveWorld.lengthSq() > 0.008;
  currentMoving = moving;
  if (moving) {
    const targetRot = Math.atan2(moveWorld.x, moveWorld.z);
    avatar.rotation.y = lerpAngle(avatar.rotation.y, targetRot, 1 - Math.exp(-14 * dt));
    store.updatePlayerPosition(avatar.position.x, avatar.position.z, yaw, false);
  }

  waveTime = Math.max(0, waveTime - dt);
  localRig.animatePose(time, {
    moving,
    onGround,
    waving: waveTime > 0,
    lockRightArm: fishing.isMovementLocked()
  });

  fishing.update(dt, time);
  multiplayer.update(dt, time);
  updateWorldProps(dt, time, avatar.position);
  activities.update(dt, time);
  decorSystem.update(dt, time);

  actionCooldown = Math.max(0, actionCooldown - dt);
  activePrompt = fishing.isActive() ? null : nearestSpot();
  interactionButton.classList.toggle("visible", !!activePrompt);
  const touchUI = isTouchLayout();

  if (fishing.isMovementLocked()) {
    desktopHint.textContent = touchUI
      ? "WATCH BOBBER · TAP HOOK & REEL IN THE GREEN ZONE"
      : "FISHING · SPACE / E TO HOOK & REEL · ESC TO CANCEL";
  } else if (activePrompt) {
    const cd = activePrompt.action === "gather" ? getForageCooldown(activePrompt.id) : 0;
    interactionButton.classList.toggle("cooldown", cd > 0);
    if (cd > 0) {
      const sec = Math.ceil(cd);
      interactionButton.textContent = `REGROWING ${sec}S`;
      desktopHint.textContent = `${activePrompt.name.toUpperCase()} · REGROWING IN ${sec}S`;
    } else {
      interactionButton.textContent = touchUI
        ? activePrompt.promptLabel
        : `${activePrompt.promptLabel} · E`;
      desktopHint.textContent = touchUI
        ? `NEAR ${activePrompt.name.toUpperCase()} · TAP ${activePrompt.promptLabel}`
        : `NEAR ${activePrompt.name.toUpperCase()} · PRESS E TO ${activePrompt.promptLabel}`;
    }
  } else {
    interactionButton.classList.remove("cooldown");
    interactionButton.textContent = "INTERACT";
    desktopHint.textContent = touchUI
      ? "LEFT STICK WALK · DRAG LOOK · TAP BAG / CODEX"
      : "WASD MOVE · DRAG LOOK · SPACE JUMP · E INTERACT · I BAG · C CODEX";
  }

  camTarget.set(
    avatar.position.x - Math.sin(yaw) * camDistance,
    avatar.position.y + 2.15 + Math.sin(pitch) * camDistance,
    avatar.position.z - Math.cos(yaw) * camDistance
  );
  const camTerrainFloor = getIslandTerrainHeight(camTarget.x, camTarget.z) + 0.7;
  if (camTarget.y < camTerrainFloor) camTarget.y = camTerrainFloor;

  camera.position.lerp(camTarget, 1 - Math.exp(-8 * dt));
  camera.lookAt(avatar.position.x, avatar.position.y + 1.25, avatar.position.z);

  if (qaCamMode === "wide") {
    camera.position.set(17, 27, 40);
    camera.lookAt(-1.2, 0.2, -1.5);
  } else if (qaCamMode === "face") {
    camera.position.set(avatar.position.x, avatar.position.y + 1.52, avatar.position.z + 2.35);
    camera.lookAt(avatar.position.x, avatar.position.y + 1.46, avatar.position.z);
  } else if (qaCamMode === "hero") {
    camera.position.set(avatar.position.x + 1.4, avatar.position.y + 2.0, avatar.position.z + 6.6);
    camera.lookAt(avatar.position.x - 2.0, avatar.position.y + 1.15, avatar.position.z - 1.6);
  } else if (qaCamMode === "explorer") {
    // Three-quarter full-body portrait of the rigged explorer
    camera.position.set(avatar.position.x + 0.62, avatar.position.y + 1.35, avatar.position.z + 4.0);
    camera.lookAt(avatar.position.x, avatar.position.y + 0.98, avatar.position.z);
  } else if (qaCamMode === "cottage") {
    camera.position.set(-4.6, 3.5, 4.4);
    camera.lookAt(-6.0, 2.45, -1.0);
  }
}

updateHudCounters();

// Lightweight read-only QA hook (prototype diagnostics)
window.__littleIsland = {
  avatar: () => ({
    x: Number(avatar.position.x.toFixed(2)),
    y: Number(avatar.position.y.toFixed(2)),
    z: Number(avatar.position.z.toFixed(2)),
    rotY: Number(avatar.rotation.y.toFixed(3))
  }),
  camera: () => camera.position.toArray().map((n) => Number(n.toFixed(2))),
  focusMode: () => activities.getFocusMode(),
  farm: () => activities.getFarmState().plots,
  decor: () => decorSystem.getActive(),
  decorMeshCount,
  isVisiting: () => isVisitingFriend,
  assetsLoaded: islandAssets.count,
  assetsTotal: islandAssets.expected,
  character: () => ({
    ...getCharacterInfo(),
    ...(localRig.info ? localRig.info() : { kind: "procedural" })
  }),
  stats: () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    pointLights: scene.children.filter((o) => o.isPointLight).length +
      (() => { let n = 0; scene.traverse((o) => { if (o.isPointLight) n++; }); return n; })()
  })
};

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

const soundBtn = document.querySelector("#sound-btn");
function syncSoundButton() {
  if (!soundBtn) return;
  const on = ambientAudio.isEnabled();
  soundBtn.textContent = on ? "🔊" : "🔇";
  soundBtn.classList.toggle("active", on);
  soundBtn.setAttribute("aria-pressed", String(on));
  soundBtn.title = on ? "Mute ambient waves & breeze" : "Play ambient waves & breeze";
}
if (soundBtn) {
  syncSoundButton();
  soundBtn.addEventListener("click", () => {
    const on = ambientAudio.toggle();
    syncSoundButton();
    showMessage(on ? "🌊 Ambient waves & breeze ON" : "🔇 Ambient sound OFF", 1600);
  });
}
document.querySelector("#enter")?.addEventListener("click", () => {
  if (ambientAudio.hasSavedOn()) {
    ambientAudio.applySavedPreferenceOnGesture();
    syncSoundButton();
  }
});

showMessage(
  isTouchLayout()
    ? "Use the left stick to walk. Gather keepsakes & fish at the pier!"
    : "Explore with WASD. Gather items, fish at the pier, press I for Bag."
);
