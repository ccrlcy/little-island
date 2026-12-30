import { DurableObject } from "cloudflare:workers";

const MAX_ROOM_PLAYERS = 30;
const ALLOWED_COLORS = new Set([
  "#e9f1d5",
  "#f6d4c8",
  "#cde4f2",
  "#f4e5b2",
  "#dfd3f2",
  "#d5ecd8"
]);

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

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export class IslandRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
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
    const guestId = guestIdRaw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || `guest_${crypto.randomUUID().slice(0, 8)}`;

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
        island: url.searchParams.get("island") || "main",
        players: others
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
      const next = {
        ...current,
        x: clampNum(msg.x, -28, 28, current.x),
        y: clampNum(msg.y, -2, 12, current.y),
        z: clampNum(msg.z, -28, 28, current.z),
        yaw: clampNum(msg.yaw, -Math.PI * 4, Math.PI * 4, current.yaw),
        moving: Boolean(msg.moving),
        waving: Boolean(msg.waving),
        updatedAt: Date.now()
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
