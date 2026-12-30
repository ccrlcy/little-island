import { DurableObject } from "cloudflare:workers";

const MAX_ROOM_PLAYERS = 30;
const MAX_CHAT_HISTORY = 20;
const MAX_STORED_REPORTS = 100;
const CHAT_COOLDOWN_MS = 1000;
const REPORT_DEDUP_WINDOW_MS = 5 * 60 * 1000;

const ALLOWED_COLORS = new Set([
  "#e9f1d5",
  "#f6d4c8",
  "#cde4f2",
  "#f4e5b2",
  "#dfd3f2",
  "#d5ecd8"
]);

const ALLOWED_EMOTES = new Set(["wave", "fish", "shell", "heart", "coffee"]);
const ALLOWED_QUICK_PHRASES = new Set(["hi", "tea", "fish", "island", "chill", "bye"]);
const ALLOWED_VISIBILITY = new Set(["solo", "invite", "public"]);

// Phase E: free fixed-slot decorations (6 cozy slots, 2 free variants each + "none" = off)
const ALLOWED_DECOR = {
  porch_lantern: new Set(["none", "amber", "seafoam"]),
  path_flowers: new Set(["none", "tulip", "daisy"]),
  pier_flag: new Set(["none", "coral", "mint"]),
  cat_cushion: new Set(["none", "sun", "knit"]),
  garden_sign: new Set(["none", "wood", "blossom"]),
  cottage_wreath: new Set(["none", "spring", "berry"])
};

const PROFANITY_PATTERNS = [
  /\b(fuck|shit|bitch|asshole|bastard|dick|cunt|slut|whore)\b/gi,
  /(시발|씨발|ㅅㅂ|ㅆㅂ|병신|ㅂㅅ|개새끼|새끼|존나|ㅈㄴ|미친놈|미친년|꺼져|닥쳐|느금마)/g
];

function sanitizeNickname(raw) {
  if (typeof raw !== "string") return "Islander";
  const cleaned = raw.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 16);
  return cleaned || "Islander";
}

function sanitizeColor(raw) {
  if (typeof raw === "string" && ALLOWED_COLORS.has(raw.toLowerCase())) {
    return raw.toLowerCase();
  }
  return "#e9f1d5";
}

function sanitizeChatText(raw, maxLen = 120) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function maskProfanity(text) {
  let out = text;
  for (const pattern of PROFANITY_PATTERNS) {
    out = out.replace(pattern, "***");
  }
  return out;
}

function sanitizeIsland(raw) {
  if (typeof raw !== "string") return "main";
  return raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "main";
}

function sanitizeToken(raw) {
  if (typeof raw !== "string") return "";
  return raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
}

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export class IslandRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.recentChats = [];
    this.lastChatByGuest = new Map();

    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS reports (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          reporter_id TEXT NOT NULL,
          target_id TEXT NOT NULL,
          reason TEXT NOT NULL,
          created_at INTEGER NOT NULL
        )
      `);
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS island_meta (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          visibility TEXT NOT NULL DEFAULT 'invite',
          owner_token TEXT NOT NULL DEFAULT '',
          updated_at INTEGER NOT NULL
        )
      `);
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS decor_state (
          slot_id TEXT PRIMARY KEY,
          item_id TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        )
      `);
    });
  }

  getDecor() {
    const decor = {};
    try {
      const rows = this.ctx.storage.sql
        .exec("SELECT slot_id, item_id FROM decor_state")
        .toArray();
      for (const row of rows) {
        const allowed = ALLOWED_DECOR[row.slot_id];
        if (allowed && allowed.has(row.item_id) && row.item_id !== "none") {
          decor[row.slot_id] = row.item_id;
        }
      }
    } catch {
      // If the table is not ready yet, present an undecorated island
    }
    return decor;
  }

  getOrInitMeta(island = "main") {
    const rows = this.ctx.storage.sql
      .exec("SELECT visibility, owner_token FROM island_meta WHERE id = 1")
      .toArray();
    if (rows.length > 0) {
      const vis = ALLOWED_VISIBILITY.has(rows[0].visibility) ? rows[0].visibility : "invite";
      return { visibility: vis, ownerToken: rows[0].owner_token || "" };
    }
    const defaultVis = island === "main" ? "public" : "invite";
    this.ctx.storage.sql.exec(
      "INSERT OR IGNORE INTO island_meta (id, visibility, owner_token, updated_at) VALUES (1, ?, '', ?)",
      defaultVis,
      Date.now()
    );
    return { visibility: defaultVis, ownerToken: "" };
  }

  verifyOrClaimOwner(island, rawToken) {
    const meta = this.getOrInitMeta(island);
    const token = sanitizeToken(rawToken);
    if (!token || token.length < 12 || island === "main") {
      return { isOwner: false, meta };
    }
    if (!meta.ownerToken) {
      this.ctx.storage.sql.exec(
        "UPDATE island_meta SET owner_token = ?, updated_at = ? WHERE id = 1",
        token,
        Date.now()
      );
      return { isOwner: true, meta: { ...meta, ownerToken: token } };
    }
    return { isOwner: token === meta.ownerToken, meta };
  }

  async setVisibility(island, rawVisibility, rawToken) {
    const vis = typeof rawVisibility === "string" ? rawVisibility.trim().toLowerCase() : "";
    if (!ALLOWED_VISIBILITY.has(vis)) {
      return { ok: false, status: 400, error: "Invalid visibility mode" };
    }
    const { isOwner } = this.verifyOrClaimOwner(sanitizeIsland(island), rawToken);
    if (!isOwner) {
      return { ok: false, status: 403, error: "Only the island owner can change visibility" };
    }
    this.ctx.storage.sql.exec(
      "UPDATE island_meta SET visibility = ?, updated_at = ? WHERE id = 1",
      vis,
      Date.now()
    );
    this.broadcast({ type: "visibility_updated", visibility: vis, island: sanitizeIsland(island) });
    if (vis === "solo") {
      this.kickNonOwners(sanitizeIsland(island), "The island owner switched to Solo mode.");
    }
    return { ok: true, visibility: vis };
  }

  kickNonOwners(island, reason) {
    const payload = JSON.stringify({
      type: "island_closed",
      island,
      visibility: "solo",
      reason
    });
    for (const client of this.ctx.getWebSockets()) {
      const att = client.deserializeAttachment();
      if (!att?.isOwner) {
        try {
          client.send(payload);
          client.close(4003, "island_closed");
        } catch {
          // Ignore closed socket
        }
      }
    }
  }

  /**
   * RPC method for /api/island/status
   */
  async getStatus(island = "main") {
    const meta = this.getOrInitMeta(sanitizeIsland(island));
    const sockets = this.ctx.getWebSockets();
    const players = [];
    for (const ws of sockets) {
      const data = ws.deserializeAttachment();
      if (data?.id) {
        players.push({
          id: data.id,
          nickname: data.nickname,
          color: data.color
        });
      }
    }
    return {
      onlineCount: players.length,
      maxPlayers: MAX_ROOM_PLAYERS,
      visibility: meta.visibility,
      decor: this.getDecor(),
      players
    };
  }

  async fetch(request) {
    const upgrade = request.headers.get("Upgrade");
    if (!upgrade || upgrade.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const url = new URL(request.url);
    const island = sanitizeIsland(url.searchParams.get("isle") || url.searchParams.get("island"));
    const ownerToken = url.searchParams.get("ownerToken") || "";
    const { isOwner, meta } = this.verifyOrClaimOwner(island, ownerToken);

    if (meta.visibility === "solo" && !isOwner) {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      server.send(
        JSON.stringify({
          type: "island_closed",
          island,
          visibility: "solo",
          reason: "This island is currently in Solo mode."
        })
      );
      server.close(4003, "island_closed");
      return new Response(null, { status: 101, webSocket: client });
    }

    const guestIdRaw = url.searchParams.get("guestId") || "";
    const guestId =
      guestIdRaw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) ||
      `guest_${crypto.randomUUID().slice(0, 8)}`;

    // Enforce room capacity (excluding same guestId reconnecting)
    const existingForGuest = this.ctx.getWebSockets(guestId);
    const allSockets = this.ctx.getWebSockets();
    if (existingForGuest.length === 0 && allSockets.length >= MAX_ROOM_PLAYERS) {
      return Response.json(
        { error: "Island is currently full. Please try again soon." },
        { status: 503 }
      );
    }

    // Close any stale socket for the same guestId (e.g. fast reload / reconnect)
    for (const oldWs of existingForGuest) {
      try {
        oldWs.close(1000, "Replaced by new session");
      } catch {
        // Ignore already-closed socket
      }
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const playerState = {
      id: guestId,
      island,
      isOwner,
      nickname: sanitizeNickname(url.searchParams.get("nickname")),
      color: sanitizeColor(url.searchParams.get("color")),
      x: clampNum(url.searchParams.get("x"), -28, 28, 0),
      y: clampNum(url.searchParams.get("y"), -2, 12, 1.7),
      z: clampNum(url.searchParams.get("z"), -28, 28, 1.5),
      yaw: clampNum(url.searchParams.get("yaw"), -Math.PI * 2, Math.PI * 2, 0),
      moving: false,
      waving: false,
      lastChatAt: 0,
      lastStateAt: 0,
      updatedAt: Date.now()
    };

    // Accept using WebSocket Hibernation API with guestId tag
    this.ctx.acceptWebSocket(server, [guestId]);
    server.serializeAttachment(playerState);

    // Collect existing active players to send in welcome snapshot
    const others = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === server) continue;
      const att = ws.deserializeAttachment();
      if (att?.id && att.id !== guestId) {
        others.push(att);
      }
    }

    server.send(
      JSON.stringify({
        type: "welcome",
        selfId: guestId,
        island,
        visibility: meta.visibility,
        isOwner,
        decor: this.getDecor(),
        players: others,
        recentChats: this.recentChats
      })
    );

    this.broadcast({ type: "join", player: playerState }, server);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, rawMessage) {
    if (typeof rawMessage !== "string" || rawMessage.length > 2048) return;

    let msg;
    try {
      msg = JSON.parse(rawMessage);
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object") return;

    const current = ws.deserializeAttachment();
    if (!current?.id) return;

    if (msg.type === "ping") {
      ws.send(JSON.stringify({ type: "pong", t: Number(msg.t) || Date.now() }));
      return;
    }

    if (msg.type === "state") {
      const now = Date.now();
      if (now - (current.lastStateAt || 0) < 50) return;

      const next = {
        ...current,
        x: clampNum(msg.x, -28, 28, current.x),
        y: clampNum(msg.y, -2, 12, current.y),
        z: clampNum(msg.z, -28, 28, current.z),
        yaw: clampNum(msg.yaw, -Math.PI * 4, Math.PI * 4, current.yaw),
        moving: Boolean(msg.moving),
        waving: Boolean(msg.waving),
        lastStateAt: now,
        updatedAt: now
      };
      ws.serializeAttachment(next);
      this.broadcast(
        {
          type: "state",
          id: current.id,
          x: next.x,
          y: next.y,
          z: next.z,
          yaw: next.yaw,
          moving: next.moving,
          waving: next.waving
        },
        ws
      );
      return;
    }

    if (msg.type === "profile") {
      const next = {
        ...current,
        nickname: sanitizeNickname(msg.nickname),
        color: sanitizeColor(msg.color),
        updatedAt: Date.now()
      };
      ws.serializeAttachment(next);
      this.broadcast(
        {
          type: "profile",
          id: current.id,
          nickname: next.nickname,
          color: next.color
        },
        ws
      );
      return;
    }

    if (msg.type === "chat") {
      const now = Date.now();
      const prevChatAt = Math.max(
        current.lastChatAt || 0,
        this.lastChatByGuest.get(current.id) || 0
      );
      if (now - prevChatAt < CHAT_COOLDOWN_MS) {
        ws.send(
          JSON.stringify({
            type: "error",
            code: "rate_limited",
            retryAfterMs: CHAT_COOLDOWN_MS - (now - prevChatAt)
          })
        );
        return;
      }

      const cleaned = sanitizeChatText(msg.text, 120);
      if (!cleaned) return;
      const masked = maskProfanity(cleaned);

      this.lastChatByGuest.set(current.id, now);
      ws.serializeAttachment({ ...current, lastChatAt: now });

      const chatEvent = {
        type: "chat",
        id: current.id,
        nickname: current.nickname,
        color: current.color,
        text: masked,
        ts: now
      };

      this.recentChats.push(chatEvent);
      if (this.recentChats.length > MAX_CHAT_HISTORY) {
        this.recentChats.shift();
      }

      this.broadcast(chatEvent);
      return;
    }

    if (msg.type === "quick_chat") {
      const phraseId =
        typeof msg.phraseId === "string" ? msg.phraseId.trim().toLowerCase() : "";
      if (!ALLOWED_QUICK_PHRASES.has(phraseId)) return;

      const now = Date.now();
      const prevChatAt = Math.max(
        current.lastChatAt || 0,
        this.lastChatByGuest.get(current.id) || 0
      );
      if (now - prevChatAt < CHAT_COOLDOWN_MS) {
        ws.send(
          JSON.stringify({
            type: "error",
            code: "rate_limited",
            retryAfterMs: CHAT_COOLDOWN_MS - (now - prevChatAt)
          })
        );
        return;
      }

      this.lastChatByGuest.set(current.id, now);
      ws.serializeAttachment({ ...current, lastChatAt: now });

      const quickEvent = {
        type: "quick_chat",
        id: current.id,
        nickname: current.nickname,
        color: current.color,
        phraseId,
        ts: now
      };

      this.recentChats.push(quickEvent);
      if (this.recentChats.length > MAX_CHAT_HISTORY) {
        this.recentChats.shift();
      }

      this.broadcast(quickEvent);
      return;
    }

    if (msg.type === "emote") {
      const emote = typeof msg.emote === "string" ? msg.emote.trim().toLowerCase() : "";
      if (!ALLOWED_EMOTES.has(emote)) return;

      this.broadcast({
        type: "emote",
        id: current.id,
        nickname: current.nickname,
        emote,
        ts: Date.now()
      });
      return;
    }

    if (msg.type === "report") {
      const targetId =
        typeof msg.targetId === "string"
          ? msg.targetId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40)
          : "";
      if (!targetId || targetId === current.id) return;

      const reason = sanitizeChatText(msg.reason, 120) || "Inappropriate behavior";
      const now = Date.now();
      const cutoff = now - REPORT_DEDUP_WINDOW_MS;

      const existing = this.ctx.storage.sql
        .exec(
          "SELECT id FROM reports WHERE reporter_id = ? AND target_id = ? AND created_at > ? LIMIT 1",
          current.id,
          targetId,
          cutoff
        )
        .toArray();

      if (existing.length === 0) {
        this.ctx.storage.sql.exec(
          "INSERT INTO reports (reporter_id, target_id, reason, created_at) VALUES (?, ?, ?, ?)",
          current.id,
          targetId,
          reason,
          now
        );
        this.ctx.storage.sql.exec(
          `DELETE FROM reports WHERE id NOT IN (SELECT id FROM reports ORDER BY id DESC LIMIT ${MAX_STORED_REPORTS})`
        );
      }

      ws.send(
        JSON.stringify({
          type: "report_ok",
          targetId,
          duplicate: existing.length > 0,
          ts: now
        })
      );
      return;
    }

    if (msg.type === "set_visibility") {
      if (!current.isOwner) {
        ws.send(
          JSON.stringify({
            type: "error",
            code: "forbidden",
            message: "Only the island owner can change visibility."
          })
        );
        return;
      }
      const nextVis =
        typeof msg.visibility === "string" ? msg.visibility.trim().toLowerCase() : "";
      if (!ALLOWED_VISIBILITY.has(nextVis)) return;

      this.ctx.storage.sql.exec(
        "UPDATE island_meta SET visibility = ?, updated_at = ? WHERE id = 1",
        nextVis,
        Date.now()
      );
      this.broadcast({
        type: "visibility_updated",
        visibility: nextVis,
        island: current.island || "main"
      });
      if (nextVis === "solo") {
        this.kickNonOwners(
          current.island || "main",
          "The island owner switched to Solo mode."
        );
      }
      return;
    }

    if (msg.type === "set_decor") {
      if (!current.isOwner) {
        ws.send(
          JSON.stringify({
            type: "error",
            code: "forbidden",
            message: "Only the island owner can decorate this island."
          })
        );
        return;
      }
      const slot = typeof msg.slot === "string" ? msg.slot.trim() : "";
      const item = typeof msg.item === "string" ? msg.item.trim().toLowerCase() : "";
      const allowed = ALLOWED_DECOR[slot];
      if (!allowed || !allowed.has(item)) return;

      const now = Date.now();
      if (item === "none") {
        this.ctx.storage.sql.exec("DELETE FROM decor_state WHERE slot_id = ?", slot);
      } else {
        this.ctx.storage.sql.exec(
          "INSERT INTO decor_state (slot_id, item_id, updated_at) VALUES (?, ?, ?) ON CONFLICT(slot_id) DO UPDATE SET item_id = excluded.item_id, updated_at = excluded.updated_at",
          slot,
          item,
          now
        );
      }
      const decor = this.getDecor();
      this.broadcast({
        type: "decor_updated",
        island: current.island || "main",
        decor
      });
      return;
    }
  }

  async webSocketClose(ws) {
    this.handleDisconnect(ws);
  }

  async webSocketError(ws) {
    this.handleDisconnect(ws);
  }

  handleDisconnect(ws) {
    const att = ws.deserializeAttachment();
    if (!att?.id) return;
    // Only broadcast leave if no newer replacement socket for the same guestId is active
    const remaining = this.ctx.getWebSockets(att.id).filter((s) => s !== ws);
    if (remaining.length === 0) {
      this.broadcast({ type: "leave", id: att.id }, ws);
    }
  }

  broadcast(payload, excludeWs = null) {
    const encoded = JSON.stringify(payload);
    for (const client of this.ctx.getWebSockets()) {
      if (client === excludeWs) continue;
      try {
        client.send(encoded);
      } catch {
        // Ignore broken sockets; webSocketClose/Error will clean up
      }
    }
  }
}
