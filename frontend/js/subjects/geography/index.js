import { renderChina, renderWorld, renderLabeling } from "./map.js";
import { renderTerrain, cleanupTerrain } from "./terrain.js";
import { renderClimate, cleanupClimate } from "./climate.js";
import { renderCoordinates, cleanupCoordinates } from "./coordinates.js";

let activeCleanup = null;

export async function render(host, ctx) {
  const id = ctx.tool.id;
  if (id === "china") return renderChina(host, ctx);
  if (id === "world") return renderWorld(host, ctx);
  if (id === "labeling") return renderLabeling(host, ctx);
  if (id === "terrain") { await renderTerrain(host, ctx); activeCleanup = cleanupTerrain; return; }
  if (id === "climate") { await renderClimate(host, ctx); activeCleanup = cleanupClimate; return; }
  if (id === "coordinates") { await renderCoordinates(host, ctx); activeCleanup = cleanupCoordinates; return; }
  return renderChina(host, ctx);
}

export function cleanup() {
  if (activeCleanup) activeCleanup();
  activeCleanup = null;
}
