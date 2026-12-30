export { IslandRoom } from "./island-room.js";

function sanitizeIslandName(raw) {
  if (typeof raw !== "string") return "main";
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
  return cleaned || "main";
}

function getIslandParam(url) {
  return sanitizeIslandName(url.searchParams.get("isle") || url.searchParams.get("island"));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return Response.json({
        ok: true,
        service: "little-island-worker",
        phase: "phase-b"
      });
    }

    if (url.pathname === "/api/island/status") {
      const island = getIslandParam(url);
      const stub = env.ISLAND_ROOM.getByName(island);
      const status = await stub.getStatus(island);
      return Response.json({ island, ...status });
    }

    if (url.pathname === "/api/island/visibility" && request.method === "POST") {
      let body = null;
      try {
        body = await request.json();
      } catch {
        return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
      }
      const island = getIslandParam(url);
      const stub = env.ISLAND_ROOM.getByName(island);
      const result = await stub.setVisibility(island, body?.visibility, body?.ownerToken);
      return Response.json(result, { status: result.ok ? 200 : result.status || 403 });
    }

    if (url.pathname === "/ws") {
      const upgrade = request.headers.get("Upgrade");
      if (!upgrade || upgrade.toLowerCase() !== "websocket") {
        return new Response("Expected WebSocket upgrade", { status: 426 });
      }
      const island = getIslandParam(url);
      const stub = env.ISLAND_ROOM.getByName(island);
      return stub.fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  }
};
