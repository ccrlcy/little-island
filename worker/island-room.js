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
    });
  }

  /**
   * RPC method for /api/island/status
   */
  async getStatus() {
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
      players
    };
  }

  async fetch(request) {
    const upgrade = request.headers.get("Upgrade");
    if (!upgrade || upgrade.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const url = new URL(request.url);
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
        island: sanitizeIsland(url.searchParams.get("island")),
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
