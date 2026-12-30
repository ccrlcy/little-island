export { IslandRoom } from "./island-room.js";

function sanitizeIslandName(raw) {
  if (typeof raw !== "string") return "main";
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24);
  return cleaned || "main";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return Response.json({
        ok: true,
        service: "little-island-worker",
        phase: "4-1"
      });
    }

    if (url.pathname === "/api/island/status") {
      const island = sanitizeIslandName(url.searchParams.get("island"));
      const stub = env.ISLAND_ROOM.getByName(island);
      const status = await stub.getStatus();
      return Response.json({ island, ...status });
    }

    if (url.pathname === "/ws") {
      const upgrade = request.headers.get("Upgrade");
      if (!upgrade || upgrade.toLowerCase() !== "websocket") {
        return new Response("Expected WebSocket upgrade", { status: 426 });
      }
      const island = sanitizeIslandName(url.searchParams.get("island"));
      const stub = env.ISLAND_ROOM.getByName(island);
      return stub.fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  }
};
