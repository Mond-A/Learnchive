import { renderCircuit, cleanupCircuit } from "./circuit.js";

export async function render(host, ctx) {
  await renderCircuit(host, ctx);
}

export function cleanup() {
  cleanupCircuit();
}
