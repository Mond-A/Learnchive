import { renderGeometry, cleanupGeometry } from "./geometry.js";
import { renderFunctions, cleanupFunctions } from "./functions.js";
import { renderCalculator, cleanupCalculator } from "./calculator.js";
import { renderEquations, cleanupEquations } from "./equations.js";
import { renderErrorCoach, cleanupErrorCoach } from "./error.js";

let activeCleanup = null;

const views = {
  geometry: [renderGeometry, cleanupGeometry],
  functions: [renderFunctions, cleanupFunctions],
  calculator: [renderCalculator, cleanupCalculator],
  equations: [renderEquations, cleanupEquations],
  error: [renderErrorCoach, cleanupErrorCoach],
};

export async function render(host, ctx) {
  const view = views[ctx.tool.id] || views.geometry;
  await view[0](host, ctx);
  activeCleanup = view[1];
}

export function cleanup() {
  if (activeCleanup) activeCleanup();
  activeCleanup = null;
}
