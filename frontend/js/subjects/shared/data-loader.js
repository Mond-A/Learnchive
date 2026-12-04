/** Local JSON data loader with a small in-memory cache. */

const cache = new Map();

export async function loadJSON(path) {
  if (cache.has(path)) return cache.get(path);
  const promise = fetch(path, { credentials: "same-origin" }).then(async (response) => {
    if (!response.ok) throw new Error(`数据加载失败：${path}（HTTP ${response.status}）`);
    return response.json();
  });
  cache.set(path, promise);
  try {
    return await promise;
  } catch (error) {
    cache.delete(path);
    throw error;
  }
}

export function clearDataCache() {
  cache.clear();
}
