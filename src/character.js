import { createAvatarRig as createProceduralAvatarRig } from "./avatar.js";
import {
  EXPLORER_MODEL_URL,
  createExplorerAvatarRig,
  loadExplorerPrototype
} from "./explorerRig.js";

// ─────────────────────────────────────────────────────────────────────────────
// Character factory. The rigged explorer GLB (explorerRig.js) is the primary
// avatar; if it cannot be loaded (offline CDN decoder, corrupt asset, …) the
// original procedural avatar in avatar.js is used instead, so the island never
// ends up without a player.
//
// `?character=procedural` forces the fallback (QA / visual regression).
// ─────────────────────────────────────────────────────────────────────────────

let prototype = null;
let state = { kind: "procedural", reason: "not-initialized" };

export async function initCharacter() {
  let forced = "";
  try {
    forced = new URLSearchParams(window.location.search).get("character") || "";
  } catch {
    forced = "";
  }
  if (forced === "procedural") {
    prototype = null;
    state = { kind: "procedural", reason: "forced-by-query" };
    return getCharacterInfo();
  }
  const loaded = await loadExplorerPrototype();
  prototype = loaded;
  if (loaded) {
    state = {
      kind: "explorer",
      source: EXPLORER_MODEL_URL,
      rawHeight: Number(loaded.rawHeight.toFixed(4)),
      skinnedVerts: loaded.skinnedVerts
    };
  } else {
    state = { kind: "procedural", reason: "glb-load-failed" };
  }
  return getCharacterInfo();
}

export function createAvatarRig(options = {}) {
  if (prototype) return createExplorerAvatarRig(prototype, options);
  return createProceduralAvatarRig(options);
}

export function getCharacterInfo() {
  return { ...state, fallbackActive: state.kind !== "explorer" };
}
