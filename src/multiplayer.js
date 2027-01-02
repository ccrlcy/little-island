import * as THREE from "three";
import { createAvatarRig } from "./character.js";

function lerpAngle(current, target, factor) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

export function createMultiplayerClient({
  scene,
  getLocalProfile,
  getLocalPose,
  getIslandContext = () => ({ islandId: "main", ownerToken: "" }),
  isBlocked = () => false,
  onStatusChange,
  onPlayerEvent,
  onChatMessage,
  onQuickChatMessage,
  onChatHistory,
  onEmoteMessage,
  onServerFeedback,
  onVisibilityChange,
  onIslandClosed,
  onDecorChange
}) {
  const remotePlayers = new Map();
  let ws = null;
  let status = "solo"; // "solo" | "connecting" | "connected" | "reconnecting"
  let reconnectTimer = null;
  let heartbeatTimer = null;
  let reconnectAttempts = 0;
  let lastSentAt = 0;
  let lastSentPose = null;
  let intentionallyClosed = false;
  let closedByServer = false;
  let currentVisibility = "invite";
  let currentIsOwner = false;

  const isOfflineForced = new URLSearchParams(window.location.search).get("offline") === "1";

  function notifyStatus() {
    const ctx = getIslandContext();
    onStatusChange?.({
      status,
      islandId: ctx.islandId || "main",
      visibility: currentVisibility,
      isOwner: currentIsOwner,
      onlineCount: status === "connected" ? remotePlayers.size + 1 : 1,
      remotePlayers: Array.from(remotePlayers.values()).map((p) => ({
        id: p.id,
        nickname: p.nickname,
        color: p.color
      }))
    });
  }

  function clearAllRemotes() {
    for (const remote of remotePlayers.values()) {
      scene.remove(remote.rig.root);
      remote.rig.dispose();
    }
    remotePlayers.clear();
  }

  function refreshBlockedVisibility() {
    for (const [id, remote] of remotePlayers.entries()) {
      remote.rig.root.visible = !isBlocked(id);
    }
  }

  function upsertRemotePlayer(data, snap = false) {
    if (!data?.id) return false;
    const localProfile = getLocalProfile();
    if (data.id === localProfile.guestId) return false;

    let remote = remotePlayers.get(data.id);
    if (!remote) {
      const rig = createAvatarRig({
        shirtColor: data.color || "#cde4f2",
        nickname: data.nickname || "Islander",
        showNametag: true
      });
      rig.root.position.set(data.x ?? 0, data.y ?? 1.7, data.z ?? 1.5);
      rig.root.rotation.y = data.yaw ?? 0;
      rig.root.visible = !isBlocked(data.id);
      scene.add(rig.root);

      remote = {
        id: data.id,
        nickname: data.nickname || "Islander",
        color: data.color || "#cde4f2",
        rig,
        targetPos: new THREE.Vector3(data.x ?? 0, data.y ?? 1.7, data.z ?? 1.5),
        targetYaw: data.yaw ?? 0,
        moving: Boolean(data.moving),
        waving: Boolean(data.waving),
        lastStateAt: performance.now()
      };
      remotePlayers.set(data.id, remote);
      return true;
    }

    remote.rig.root.visible = !isBlocked(data.id);
    if (data.nickname && data.nickname !== remote.nickname) {
      remote.nickname = data.nickname;
      remote.rig.setNickname(data.nickname);
    }
    if (data.color && data.color !== remote.color) {
      remote.color = data.color;
      remote.rig.setShirtColor(data.color);
    }
    if (Number.isFinite(data.x) && Number.isFinite(data.y) && Number.isFinite(data.z)) {
      remote.targetPos.set(data.x, data.y, data.z);
      if (snap) remote.rig.root.position.copy(remote.targetPos);
    }
    if (Number.isFinite(data.yaw)) {
      remote.targetYaw = data.yaw;
      if (snap) remote.rig.root.rotation.y = data.yaw;
    }
    remote.moving = Boolean(data.moving);
    remote.waving = Boolean(data.waving);
    remote.lastStateAt = performance.now();
    return false;
  }

  function removeRemotePlayer(id) {
    const remote = remotePlayers.get(id);
    if (!remote) return;
    scene.remove(remote.rig.root);
    remote.rig.dispose();
    remotePlayers.delete(id);
  }

  function buildWsUrl() {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const profile = getLocalProfile();
    const pose = getLocalPose();
    const ctx = getIslandContext();
    const params = new URLSearchParams({
      isle: ctx.islandId || "main",
      guestId: profile.guestId,
      nickname: profile.nickname || "Islander",
      color: profile.shirtColor || "#e9f1d5",
      x: pose.x.toFixed(2),
      y: pose.y.toFixed(2),
      z: pose.z.toFixed(2),
      yaw: pose.yaw.toFixed(3)
    });
    if (ctx.ownerToken) {
      params.set("ownerToken", ctx.ownerToken);
    }
    return `${protocol}//${window.location.host}/ws?${params.toString()}`;
  }

  function scheduleReconnect() {
    if (intentionallyClosed || closedByServer || isOfflineForced) return;
    clearTimeout(reconnectTimer);
    if (reconnectAttempts >= 3 && status !== "connected") {
      status = "solo";
      notifyStatus();
      // Quiet low-frequency background retry every 30s instead of giving up permanently
      reconnectTimer = setTimeout(() => {
        connect({ silent: true });
      }, 30000);
      return;
    }
    const delay = Math.min(10000, 1500 * Math.pow(2, reconnectAttempts));
    reconnectAttempts += 1;
    status = "reconnecting";
    notifyStatus();
    reconnectTimer = setTimeout(() => {
      connect();
    }, delay);
  }

  function connect({ silent = false } = {}) {
    if (isOfflineForced) {
      status = "solo";
      notifyStatus();
      return;
    }
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    intentionallyClosed = false;
    closedByServer = false;
    if (!silent) {
      status = reconnectAttempts > 0 ? "reconnecting" : "connecting";
      notifyStatus();
    }

    try {
      ws = new WebSocket(buildWsUrl());
    } catch {
      status = "solo";
      notifyStatus();
      return;
    }

    ws.addEventListener("open", () => {
      reconnectAttempts = 0;
      status = "connected";
      lastSentPose = null;
      clearInterval(heartbeatTimer);
      heartbeatTimer = setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping", t: Date.now() }));
        }
      }, 25000);
      notifyStatus();
    });

    ws.addEventListener("message", (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!msg?.type) return;

      if (msg.type === "welcome") {
        clearAllRemotes();
        for (const player of msg.players || []) {
          upsertRemotePlayer(player, true);
        }
        if (typeof msg.visibility === "string") {
          currentVisibility = msg.visibility;
        }
        currentIsOwner = Boolean(msg.isOwner);
        onVisibilityChange?.({
          visibility: currentVisibility,
          isOwner: currentIsOwner,
          islandId: msg.island || getIslandContext().islandId
        });
        if (msg.decor && typeof msg.decor === "object") {
          onDecorChange?.(msg.decor, { fromWelcome: true, isOwner: currentIsOwner });
        }
        if (Array.isArray(msg.recentChats)) {
          onChatHistory?.(msg.recentChats.filter((c) => !isBlocked(c.id)));
        }
        notifyStatus();
        return;
      }

      if (msg.type === "visibility_updated" && typeof msg.visibility === "string") {
        currentVisibility = msg.visibility;
        onVisibilityChange?.({
          visibility: currentVisibility,
          isOwner: currentIsOwner,
          islandId: msg.island || getIslandContext().islandId
        });
        notifyStatus();
        return;
      }

      if (msg.type === "decor_updated" && msg.decor && typeof msg.decor === "object") {
        onDecorChange?.(msg.decor, { fromWelcome: false, islandId: msg.island });
        return;
      }

      if (msg.type === "island_closed") {
        closedByServer = true;
        intentionallyClosed = true;
        clearTimeout(reconnectTimer);
        clearInterval(heartbeatTimer);
        clearAllRemotes();
        status = "solo";
        notifyStatus();
        onIslandClosed?.(msg);
        return;
      }

      if (msg.type === "join" && msg.player) {
        const existed = remotePlayers.has(msg.player.id);
        upsertRemotePlayer(msg.player, true);
        notifyStatus();
        if (!existed && !isBlocked(msg.player.id)) {
          onPlayerEvent?.("join", msg.player);
        }
        return;
      }

      if (msg.type === "state") {
        const created = upsertRemotePlayer(msg, false);
        if (created) notifyStatus();
        return;
      }

      if (msg.type === "profile") {
        upsertRemotePlayer(msg, false);
        notifyStatus();
        return;
      }

      if (msg.type === "leave" && msg.id) {
        const leaving = remotePlayers.get(msg.id);
        removeRemotePlayer(msg.id);
        notifyStatus();
        if (leaving && !isBlocked(msg.id)) {
          onPlayerEvent?.("leave", leaving);
        }
        return;
      }

      if (msg.type === "chat") {
        if (isBlocked(msg.id)) return;
        const remote = remotePlayers.get(msg.id);
        if (remote) {
          remote.rig.showSpeechBubble(msg.text);
        }
        onChatMessage?.(msg);
        return;
      }

      if (msg.type === "quick_chat") {
        if (isBlocked(msg.id)) return;
        const remote = remotePlayers.get(msg.id);
        onQuickChatMessage?.(msg, remote?.rig || null);
        return;
      }

      if (msg.type === "emote") {
        if (isBlocked(msg.id)) return;
        const remote = remotePlayers.get(msg.id);
        if (remote) {
          remote.rig.showEmote(msg.emote);
        }
        onEmoteMessage?.(msg);
        return;
      }

      if (msg.type === "error" || msg.type === "report_ok") {
        onServerFeedback?.(msg);
      }
    });

    ws.addEventListener("close", () => {
      clearInterval(heartbeatTimer);
      clearAllRemotes();
      ws = null;
      if (!intentionallyClosed) {
        scheduleReconnect();
      } else {
        status = "solo";
        notifyStatus();
      }
    });

    ws.addEventListener("error", () => {
      // Handled by close event
    });
  }

  function disconnect() {
    intentionallyClosed = true;
    clearTimeout(reconnectTimer);
    clearInterval(heartbeatTimer);
    if (ws) {
      try {
        ws.close(1000, "Client disconnected");
      } catch {
        // Ignore
      }
      ws = null;
    }
    clearAllRemotes();
    status = "solo";
    notifyStatus();
  }

  function sendProfileUpdate(nickname, color) {
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: "profile", nickname, color }));
    return true;
  }

  function sendChat(text) {
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: "chat", text }));
    return true;
  }

  function sendQuickChat(phraseId) {
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: "quick_chat", phraseId }));
    return true;
  }

  function sendEmote(emote) {
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: "emote", emote }));
    return true;
  }

  function sendDecor(slot, item) {
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: "set_decor", slot, item }));
    return true;
  }

  function sendReport(targetId, reason) {
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: "report", targetId, reason }));
    return true;
  }

  async function sendVisibility(visibility) {
    const ctx = getIslandContext();
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "set_visibility", visibility }));
      return { ok: true, visibility };
    }
    if (!ctx.ownerToken || isOfflineForced) {
      return { ok: false, offline: true };
    }
    try {
      const res = await fetch(
        `/api/island/visibility?isle=${encodeURIComponent(ctx.islandId || "main")}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visibility, ownerToken: ctx.ownerToken })
        }
      );
      const data = await res.json();
      if (data?.ok) {
        currentVisibility = data.visibility;
        notifyStatus();
      }
      return data;
    } catch {
      return { ok: false, offline: true };
    }
  }

  function update(dt, time) {
    for (const remote of remotePlayers.values()) {
      const posFactor = 1 - Math.exp(-12 * dt);
      remote.rig.root.position.lerp(remote.targetPos, posFactor);
      remote.rig.root.rotation.y = lerpAngle(remote.rig.root.rotation.y, remote.targetYaw, posFactor);

      const stale = performance.now() - remote.lastStateAt > 450;
      remote.rig.animatePose(time, {
        moving: remote.moving && !stale,
        onGround: true,
        waving: remote.waving && !stale
      });
    }

    if (ws?.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (now - lastSentAt < 75) return;

    const pose = getLocalPose();
    const changed =
      !lastSentPose ||
      Math.abs(pose.x - lastSentPose.x) > 0.02 ||
      Math.abs(pose.y - lastSentPose.y) > 0.02 ||
      Math.abs(pose.z - lastSentPose.z) > 0.02 ||
      Math.abs(pose.yaw - lastSentPose.yaw) > 0.02 ||
      pose.moving !== lastSentPose.moving ||
      pose.waving !== lastSentPose.waving;

    if (!changed && now - lastSentAt < 2000) return;

    lastSentAt = now;
    lastSentPose = { ...pose };
    ws.send(
      JSON.stringify({
        type: "state",
        x: Number(pose.x.toFixed(3)),
        y: Number(pose.y.toFixed(3)),
        z: Number(pose.z.toFixed(3)),
        yaw: Number(pose.yaw.toFixed(3)),
        moving: Boolean(pose.moving),
        waving: Boolean(pose.waving)
      })
    );
  }

  function retryConnect() {
    reconnectAttempts = 0;
    closedByServer = false;
    disconnect();
    connect();
  }

  function switchIsland() {
    reconnectAttempts = 0;
    closedByServer = false;
    currentIsOwner = false;
    disconnect();
    connect();
  }

  document.addEventListener("visibilitychange", () => {
    if (
      document.visibilityState === "visible" &&
      !intentionallyClosed &&
      !closedByServer &&
      !isOfflineForced &&
      status === "solo" &&
      (!ws || ws.readyState === WebSocket.CLOSED)
    ) {
      connect({ silent: true });
    }
  });

  return {
    connect,
    disconnect,
    retryConnect,
    switchIsland,
    sendProfileUpdate,
    sendChat,
    sendQuickChat,
    sendEmote,
    sendDecor,
    sendReport,
    sendVisibility,
    refreshBlockedVisibility,
    update,
    getStatus: () => status,
    getVisibility: () => currentVisibility,
    getIsOwner: () => currentIsOwner,
    getOnlineCount: () => (status === "connected" ? remotePlayers.size + 1 : 1)
  };
}
