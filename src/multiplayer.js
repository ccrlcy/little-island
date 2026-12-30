import * as THREE from "three";
import { createAvatarRig } from "./avatar.js";

function lerpAngle(current, target, factor) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

export function createMultiplayerClient({
  scene,
  getLocalProfile,
  getLocalPose,
  onStatusChange,
  onPlayerEvent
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

  const isOfflineForced = new URLSearchParams(window.location.search).get("offline") === "1";

  function notifyStatus() {
    onStatusChange?.({
      status,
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

  function upsertRemotePlayer(data, snap = false) {
    if (!data?.id) return;
    const localProfile = getLocalProfile();
    if (data.id === localProfile.guestId) return;

    let remote = remotePlayers.get(data.id);
    if (!remote) {
      const rig = createAvatarRig({
        shirtColor: data.color || "#cde4f2",
        nickname: data.nickname || "Islander",
        showNametag: true
      });
      rig.root.position.set(data.x ?? 0, data.y ?? 1.7, data.z ?? 1.5);
      rig.root.rotation.y = data.yaw ?? 0;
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
      return;
    }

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
    const params = new URLSearchParams({
      island: "main",
      guestId: profile.guestId,
      nickname: profile.nickname || "Islander",
      color: profile.shirtColor || "#e9f1d5",
      x: pose.x.toFixed(2),
      y: pose.y.toFixed(2),
      z: pose.z.toFixed(2),
      yaw: pose.yaw.toFixed(3)
    });
    return `${protocol}//${window.location.host}/ws?${params.toString()}`;
  }

  function scheduleReconnect() {
    if (intentionallyClosed || isOfflineForced) return;
    clearTimeout(reconnectTimer);
    // Exponential backoff: 1.5s, 3s, 6s, then cap at 10s; fall back to solo if static server has no /ws
    if (reconnectAttempts >= 3 && status !== "connected") {
      status = "solo";
      notifyStatus();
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

  function connect() {
    if (isOfflineForced) {
      status = "solo";
      notifyStatus();
      return;
    }
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    intentionallyClosed = false;
    status = reconnectAttempts > 0 ? "reconnecting" : "connecting";
    notifyStatus();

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
        notifyStatus();
        return;
      }

      if (msg.type === "join" && msg.player) {
        const existed = remotePlayers.has(msg.player.id);
        upsertRemotePlayer(msg.player, true);
        notifyStatus();
        if (!existed) {
          onPlayerEvent?.("join", msg.player);
        }
        return;
      }

      if (msg.type === "state") {
        upsertRemotePlayer(msg, false);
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
        if (leaving) {
          onPlayerEvent?.("leave", leaving);
        }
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
      // Close event handles cleanup & reconnect/fallback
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
    if (ws?.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: "profile", nickname, color }));
  }

  function update(dt, time) {
    // Interpolate all remote avatars smoothly
    for (const remote of remotePlayers.values()) {
      const posFactor = 1 - Math.exp(-12 * dt);
      remote.rig.root.position.lerp(remote.targetPos, posFactor);
      remote.rig.root.rotation.y = lerpAngle(remote.rig.root.rotation.y, remote.targetYaw, posFactor);

      // Stop walking animation automatically if no update arrived recently
      const stale = performance.now() - remote.lastStateAt > 450;
      remote.rig.animatePose(time, {
        moving: remote.moving && !stale,
        onGround: true,
        waving: remote.waving && !stale
      });
    }

    // Throttle outgoing local pose sync (~13 Hz when moving/waving, or 2s keepalive)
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
    disconnect();
    connect();
  }

  return {
    connect,
    disconnect,
    retryConnect,
    sendProfileUpdate,
    update,
    getStatus: () => status,
    getOnlineCount: () => (status === "connected" ? remotePlayers.size + 1 : 1)
  };
}
