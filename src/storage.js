import { ALL_ITEMS, ITEMS_BY_ID } from "./catalog.js";

export const STORAGE_KEY = "little_island_save_v1";
export const SCHEMA_VERSION = 1;

function generateGuestId() {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36).slice(-4);
  return `li_guest_${ts}${rand}`;
}

export function createDefaultSaveState(existingGuestId = null) {
  return {
    version: SCHEMA_VERSION,
    revision: 0,
    updatedAt: new Date().toISOString(),
    player: {
      guestId: existingGuestId || generateGuestId(),
      nickname: "",
      shirtColor: "#e9f1d5",
      position: null
    },
    blockedGuestIds: [],
    inventory: {},
    codex: {},
    stats: {
      totalFishCaught: 0,
      totalForaged: 0,
      restCount: 0
    }
  };
}

export function sanitizeAndMigrateState(raw) {
  if (!raw || typeof raw !== "object") return createDefaultSaveState();

  const base = createDefaultSaveState(
    typeof raw.player?.guestId === "string" ? raw.player.guestId : null
  );
  base.revision = Number.isFinite(raw.revision) ? Math.max(0, Math.floor(raw.revision)) : 0;
  if (typeof raw.updatedAt === "string") base.updatedAt = raw.updatedAt;

  if (typeof raw.player?.nickname === "string") {
    base.player.nickname = raw.player.nickname.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 16);
  }
  if (typeof raw.player?.shirtColor === "string" && /^#[0-9a-f]{6}$/i.test(raw.player.shirtColor)) {
    base.player.shirtColor = raw.player.shirtColor.toLowerCase();
  }
  if (Array.isArray(raw.blockedGuestIds)) {
    base.blockedGuestIds = Array.from(
      new Set(
        raw.blockedGuestIds
          .filter((id) => typeof id === "string")
          .map((id) => id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40))
          .filter(Boolean)
      )
    ).slice(0, 100);
  }

  // Restore saved walkable position if valid numbers
  const pos = raw.player?.position;
  if (
    pos &&
    Number.isFinite(pos.x) &&
    Number.isFinite(pos.z) &&
    Math.abs(pos.x) <= 28 &&
    Math.abs(pos.z) <= 28
  ) {
    base.player.position = {
      x: Number(pos.x.toFixed(3)),
      z: Number(pos.z.toFixed(3)),
      yaw: Number.isFinite(pos.yaw) ? Number(pos.yaw.toFixed(4)) : 0
    };
  }

  // Sanitize inventory counts against known catalog items (preserve unknown future IDs safely too)
  if (raw.inventory && typeof raw.inventory === "object") {
    for (const [itemId, count] of Object.entries(raw.inventory)) {
      const n = Math.floor(Number(count));
      if (Number.isFinite(n) && n > 0) {
        base.inventory[itemId] = n;
      }
    }
  }

  // Sanitize fish codex records
  if (raw.codex && typeof raw.codex === "object") {
    for (const [fishId, entry] of Object.entries(raw.codex)) {
      if (!entry || typeof entry !== "object") continue;
      const count = Math.floor(Number(entry.count));
      const bestCm = Number(entry.bestCm);
      if (Number.isFinite(count) && count > 0) {
        base.codex[fishId] = {
          count,
          bestCm: Number.isFinite(bestCm) && bestCm > 0 ? bestCm : 10.0,
          firstCaughtAt:
            typeof entry.firstCaughtAt === "string"
              ? entry.firstCaughtAt
              : base.updatedAt
        };
      }
    }
  }

  if (raw.stats && typeof raw.stats === "object") {
    base.stats.totalFishCaught = Math.max(0, Math.floor(Number(raw.stats.totalFishCaught) || 0));
    base.stats.totalForaged = Math.max(0, Math.floor(Number(raw.stats.totalForaged) || 0));
    base.stats.restCount = Math.max(0, Math.floor(Number(raw.stats.restCount) || 0));
  }

  return base;
}

/**
 * LocalStorageAdapter — default offline-first persistence adapter.
 * Falls back safely to in-memory storage if browser storage is restricted.
 */
export class LocalStorageAdapter {
  constructor(key = STORAGE_KEY) {
    this.key = key;
    this.memoryFallback = null;
  }

  load() {
    try {
      const rawText = window.localStorage.getItem(this.key);
      if (!rawText) return null;
      return JSON.parse(rawText);
    } catch {
      return this.memoryFallback;
    }
  }

  save(snapshot) {
    this.memoryFallback = snapshot;
    try {
      window.localStorage.setItem(this.key, JSON.stringify(snapshot));
      return true;
    } catch {
      return false;
    }
  }

  clear() {
    this.memoryFallback = null;
    try {
      window.localStorage.removeItem(this.key);
    } catch {
      // Ignore storage removal errors
    }
  }
}

/**
 * Server-extensible GameStore:
 * Currently persists synchronously via LocalStorageAdapter and exposes
 * attachRemoteAdapter({ pull, push }) so Stage 4 cloud persistence
 * (e.g., Cloudflare Workers + D1 or Supabase) can sync snapshots by revision.
 */
export function createGameStore(localAdapter = new LocalStorageAdapter()) {
  const loadedRaw = localAdapter.load();
  let hadSavedData = Boolean(loadedRaw);
  let state = sanitizeAndMigrateState(loadedRaw);
  let remoteAdapter = null;
  let dirtyPositionTimer = null;
  const listeners = new Set();

  function notify() {
    for (const fn of listeners) fn(state);
  }

  function persistNow() {
    state.revision += 1;
    state.updatedAt = new Date().toISOString();
    hadSavedData = true;
    localAdapter.save(state);
    if (remoteAdapter?.push) {
      Promise.resolve(remoteAdapter.push(structuredClone(state))).catch(() => {});
    }
    notify();
  }

  function addItem(itemId, qty = 1) {
    const delta = Math.floor(Number(qty));
    if (!itemId || !Number.isFinite(delta) || delta <= 0) return 0;
    state.inventory[itemId] = (state.inventory[itemId] || 0) + delta;
    persistNow();
    return state.inventory[itemId];
  }

  function removeItem(itemId, qty = 1) {
    const delta = Math.floor(Number(qty));
    if (!itemId || !Number.isFinite(delta) || delta <= 0) return false;
    const current = state.inventory[itemId] || 0;
    if (current < delta) return false;
    const next = current - delta;
    if (next <= 0) delete state.inventory[itemId];
    else state.inventory[itemId] = next;
    persistNow();
    return true;
  }

  function recordFishCatch(fishId, lengthCm) {
    state.inventory[fishId] = (state.inventory[fishId] || 0) + 1;
    state.stats.totalFishCaught += 1;

    const prev = state.codex[fishId];
    const isNewSpecies = !prev;
    const isNewRecord = !prev || lengthCm > prev.bestCm;
    state.codex[fishId] = {
      count: (prev?.count || 0) + 1,
      bestCm: prev ? Math.max(prev.bestCm, lengthCm) : lengthCm,
      firstCaughtAt: prev?.firstCaughtAt || new Date().toISOString()
    };

    persistNow();
    return { isNewSpecies, isNewRecord };
  }

  function recordForage(itemId, qty = 1) {
    const delta = Math.max(1, Math.floor(Number(qty) || 1));
    state.inventory[itemId] = (state.inventory[itemId] || 0) + delta;
    state.stats.totalForaged += delta;
    persistNow();
    return state.inventory[itemId];
  }

  function recordRest() {
    state.stats.restCount += 1;
    persistNow();
  }

  function updatePlayerPosition(x, z, yaw, immediate = false) {
    state.player.position = {
      x: Number(x.toFixed(3)),
      z: Number(z.toFixed(3)),
      yaw: Number(yaw.toFixed(4))
    };
    if (immediate) {
      clearTimeout(dirtyPositionTimer);
      dirtyPositionTimer = null;
      localAdapter.save(state);
      return;
    }
    if (!dirtyPositionTimer) {
      dirtyPositionTimer = setTimeout(() => {
        dirtyPositionTimer = null;
        state.updatedAt = new Date().toISOString();
        localAdapter.save(state);
      }, 2200);
    }
  }

  function getInventoryEntries(categoryFilter = "all") {
    const entries = [];
    for (const item of ALL_ITEMS) {
      const qty = state.inventory[item.id] || 0;
      if (qty <= 0) continue;
      if (categoryFilter !== "all" && item.category !== categoryFilter) continue;
      entries.push({ item, quantity: qty });
    }
    // Include any legacy/future item IDs not in static ALL_ITEMS
    for (const [id, qty] of Object.entries(state.inventory)) {
      if (qty <= 0 || ITEMS_BY_ID[id]) continue;
      if (categoryFilter !== "all") continue;
      entries.push({
        item: {
          id,
          name: id,
          category: "misc",
          icon: "📦",
          rarity: "common",
          description: "Collected island item."
        },
        quantity: qty
      });
    }
    return entries;
  }

  function getTotalItemCount(categoryFilter = "all") {
    let sum = 0;
    for (const [id, qty] of Object.entries(state.inventory)) {
      if (qty <= 0) continue;
      if (categoryFilter !== "all" && ITEMS_BY_ID[id]?.category !== categoryFilter) continue;
      sum += qty;
    }
    return sum;
  }

  async function attachRemoteAdapter(adapter) {
    remoteAdapter = adapter;
    if (adapter?.pull) {
      try {
        const remoteRaw = await adapter.pull(state.player.guestId);
        if (remoteRaw && (remoteRaw.revision || 0) > state.revision) {
          state = sanitizeAndMigrateState(remoteRaw);
          hadSavedData = true;
          localAdapter.save(state);
          notify();
        }
      } catch {
        // Offline-first: keep local snapshot when remote sync is unavailable
      }
    }
  }

  function setPlayerProfile({ nickname, shirtColor }) {
    if (typeof nickname === "string") {
      state.player.nickname = nickname
        .replace(/[\u0000-\u001f\u007f<>]/g, "")
        .trim()
        .slice(0, 16);
    }
    if (typeof shirtColor === "string" && /^#[0-9a-f]{6}$/i.test(shirtColor)) {
      state.player.shirtColor = shirtColor.toLowerCase();
    }
    persistNow();
  }

  function blockGuest(guestId) {
    if (typeof guestId !== "string" || !guestId || guestId === state.player.guestId) return false;
    if (!state.blockedGuestIds.includes(guestId)) {
      state.blockedGuestIds.push(guestId);
      persistNow();
    }
    return true;
  }

  function unblockGuest(guestId) {
    const idx = state.blockedGuestIds.indexOf(guestId);
    if (idx === -1) return false;
    state.blockedGuestIds.splice(idx, 1);
    persistNow();
    return true;
  }

  function isBlocked(guestId) {
    return state.blockedGuestIds.includes(guestId);
  }

  function resetSave() {
    clearTimeout(dirtyPositionTimer);
    dirtyPositionTimer = null;
    const guestId = state.player.guestId;
    localAdapter.clear();
    state = createDefaultSaveState(guestId);
    hadSavedData = false;
    localAdapter.save(state);
    notify();
  }

  return {
    getState: () => state,
    hasExistingSave: () =>
      hadSavedData &&
      (Object.keys(state.inventory).length > 0 ||
        Object.keys(state.codex).length > 0 ||
        state.stats.totalFishCaught > 0 ||
        state.stats.totalForaged > 0),
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    addItem,
    removeItem,
    recordFishCatch,
    recordForage,
    recordRest,
    setPlayerProfile,
    blockGuest,
    unblockGuest,
    isBlocked,
    getBlockedGuestIds: () => state.blockedGuestIds,
    updatePlayerPosition,
    getInventoryEntries,
    getTotalItemCount,
    attachRemoteAdapter,
    resetSave
  };
}
