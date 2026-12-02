/** Apply MICL's native Material 3 component classes to existing Learnchive
 * markup without changing the page templates or the API. MICL is the visual
 * source of truth for buttons, icon buttons and cards. */

const BUTTON_STYLES = [
  ["btn-primary", "micl-button-filled"],
  ["btn-danger", "micl-button-filled"],
  ["btn-secondary", "micl-button-outlined"],
  ["btn-ghost", "micl-button-text"],
];

function componentSize(element) {
  return element.classList.contains("btn-lg") ? "m" : "s";
}

export function enhanceWithMicl(root = document) {
  root.querySelectorAll("button.btn, a.btn").forEach((element) => {
    if (element.dataset.miclButton === "1") return;
    element.dataset.miclButton = "1";
    const style = BUTTON_STYLES.find(([className]) => element.classList.contains(className));
    if (!style) return;
    element.classList.add(`${style[1]}-${componentSize(element)}`);
    if (element.classList.contains("btn-danger")) element.classList.add("learnchive-danger-button");
    element.querySelectorAll(":scope > .icon").forEach((iconNode) => {
      iconNode.classList.add("micl-button__icon");
      iconNode.setAttribute("aria-hidden", "true");
    });
  });

  root.querySelectorAll(".icon-button").forEach((element) => {
    if (element.dataset.miclIconButton === "1") return;
    element.dataset.miclIconButton = "1";
    element.classList.add("micl-iconbutton-standard-s");
  });

  root.querySelectorAll(".card, .login-card, .stat-card, .summary-chip, .quick-tile").forEach((element) => {
    if (element.dataset.miclCard === "1") return;
    element.dataset.miclCard = "1";
    element.classList.add("micl-card-filled");
  });
}

export function initMiclAdapter() {
  enhanceWithMicl(document);
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (node instanceof Element) enhanceWithMicl(node.parentElement || node);
      });
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return observer;
}
