/** Load local UMD libraries only when a subject tool needs them. */

const assets = {
  jsxgraph: {
    scripts: ["/vendor/jsxgraph/jsxgraphcore.js"],
    styles: ["/vendor/jsxgraph/jsxgraph.css"],
    ready: () => Boolean(window.JXG),
  },
  mathjs: {
    scripts: ["/vendor/mathjs/math.js"],
    styles: [],
    ready: () => Boolean(window.math),
  },
  "vis-timeline": {
    scripts: ["/vendor/vis-timeline/vis-timeline-graph2d.min.js"],
    styles: ["/vendor/vis-timeline/vis-timeline-graph2d.min.css"],
    ready: () => Boolean(window.vis && window.vis.Timeline),
  },
  "vis-network": {
    scripts: ["/vendor/vis-network/vis-network.min.js"],
    styles: ["/vendor/vis-network/vis-network.min.css"],
    ready: () => Boolean(window.vis && window.vis.Network),
  },
};

const loaded = new Map();

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === "true") resolve();
      else {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", reject, { once: true });
      }
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.addEventListener("load", () => {
      script.dataset.loaded = "true";
      resolve();
    });
    script.addEventListener("error", () => reject(new Error(`无法加载本地依赖：${src}`)));
    document.head.appendChild(script);
  });
}

function loadStyle(href) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

export function loadVendor(name) {
  if (!assets[name]) return Promise.reject(new Error(`未知依赖：${name}`));
  if (assets[name].ready()) return Promise.resolve();
  if (loaded.has(name)) return loaded.get(name);
  const promise = (async () => {
    assets[name].styles.forEach(loadStyle);
    for (const src of assets[name].scripts) await loadScript(src);
    if (!assets[name].ready()) throw new Error(`本地依赖没有正确初始化：${name}`);
  })();
  loaded.set(name, promise);
  return promise;
}
