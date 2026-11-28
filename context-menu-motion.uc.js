// ==UserScript==
// @name           Context Menu Motion
// @description    Animates the native page context-menu window from the pointer, with a blurred-to-sharp surface and reverse close motion.
// @include        main
// ==/UserScript==

(() => {
  "use strict";

  const MENU_ID = "contentAreaContextMenu";
  const FLAG = "__zenContextMenuMotionV13Installed";

  const OPEN_MS = 230;
  const CLOSE_MS = 180;
  const START_SCALE = 0.72;
  const START_BLUR = 12;
  const OPEN_EASING = "cubic-bezier(0.16, 1, 0.3, 1)";
  const CLOSE_EASING = "cubic-bezier(0.4, 0, 1, 1)";

  if (window[FLAG]) return;
  window[FLAG] = true;

  let menu = null;
  let surface = null;
  let closeTimer = null;
  let closeInProgress = false;
  let allowNativeHide = false;
  let lastOrigin = "50% 50%";
  let opened = false;

  const openTransition = [
    `transform ${OPEN_MS}ms ${OPEN_EASING}`,
    `opacity ${OPEN_MS}ms ${OPEN_EASING}`,
    `filter ${OPEN_MS}ms ${OPEN_EASING}`,
    `-moz-window-transform ${OPEN_MS}ms ${OPEN_EASING}`,
    `-moz-window-opacity ${OPEN_MS}ms ${OPEN_EASING}`,
  ].join(", ");

  const closeTransition = [
    `transform ${CLOSE_MS}ms ${CLOSE_EASING}`,
    `opacity ${CLOSE_MS}ms ${CLOSE_EASING}`,
    `filter ${CLOSE_MS}ms ${CLOSE_EASING}`,
    `-moz-window-transform ${CLOSE_MS}ms ${CLOSE_EASING}`,
    `-moz-window-opacity ${CLOSE_MS}ms ${CLOSE_EASING}`,
  ].join(", ");

  const clamp = (n, min, max) => Math.min(Math.max(n, min), max);

  function isTarget(event) {
    return event.target?.id === MENU_ID;
  }

  // Keep the blur on the painted menu surface, but move/scale/fade the
  // native popup window itself through Gecko's privileged window properties.
  function getPaintedSurface(popup) {
    const candidates = [];
    try {
      if (popup.shadowRoot) {
        candidates.push(
          popup.shadowRoot.querySelector(".menupopup-arrowscrollbox"),
          popup.shadowRoot.querySelector("arrowscrollbox")
        );
      }
    } catch (_) {}
    candidates.push(
      popup.querySelector?.(".menupopup-arrowscrollbox"),
      popup.querySelector?.("arrowscrollbox")
    );
    return candidates.find(Boolean) || popup;
  }

  function screenRect(element) {
    const r = element.getBoundingClientRect();
    return {
      left: (window.mozInnerScreenX ?? window.screenX ?? 0) + r.left,
      top: (window.mozInnerScreenY ?? window.screenY ?? 0) + r.top,
      width: r.width,
      height: r.height,
    };
  }

  function pointerOrigin(popup) {
    const cm = window.gContextMenu;
    const dpr = window.devicePixelRatio || 1;
    const sx = Number(cm?.screenXDevPx);
    const sy = Number(cm?.screenYDevPx);
    const r = screenRect(popup);

    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !r.width || !r.height) {
      return "50% 50%";
    }

    const x = clamp((sx / dpr) - r.left, 0, r.width);
    const y = clamp((sy / dpr) - r.top, 0, r.height);
    return `${(x / r.width * 100).toFixed(2)}% ${(y / r.height * 100).toFixed(2)}%`;
  }

  function setProp(element, name, value) {
    element.style.setProperty(name, value, "important");
  }

  function setWindowStart(popup) {
    // `transform` handles the popup's Gecko-rendered surface on platforms
    // where it is composited normally. `-moz-window-*` targets the actual
    // native popup widget, including its outer bounds/native shadow.
    setProp(popup, "transition", "none");
    setProp(popup, "transform-origin", lastOrigin);
    setProp(popup, "transform", `scale(${START_SCALE})`);
    setProp(popup, "opacity", "0");
    setProp(popup, "-moz-window-transform", `scale(${START_SCALE})`);
    setProp(popup, "-moz-window-opacity", "0");

    if (surface) {
      setProp(surface, "transition", "none");
      setProp(surface, "filter", `blur(${START_BLUR}px)`);
      setProp(surface, "will-change", "filter");
    }
  }

  function setWindowEnd(popup) {
    setProp(popup, "transition", openTransition);
    setProp(popup, "transform-origin", lastOrigin);
    setProp(popup, "transform", "none");
    setProp(popup, "opacity", "1");
    setProp(popup, "-moz-window-transform", "none");
    setProp(popup, "-moz-window-opacity", "1");

    if (surface) {
      setProp(surface, "transition", `filter ${OPEN_MS}ms ${OPEN_EASING}`);
      setProp(surface, "filter", "blur(0px)");
    }
  }

  function setWindowClose(popup) {
    setProp(popup, "transition", closeTransition);
    setProp(popup, "transform-origin", lastOrigin);
    setProp(popup, "transform", `scale(${START_SCALE})`);
    setProp(popup, "opacity", "0");
    setProp(popup, "-moz-window-transform", `scale(${START_SCALE})`);
    setProp(popup, "-moz-window-opacity", "0");

    if (surface) {
      setProp(surface, "transition", `filter ${CLOSE_MS}ms ${CLOSE_EASING}`);
      setProp(surface, "filter", `blur(${START_BLUR}px)`);
    }
  }

  function clearInlineStyles(element) {
    if (!element) return;
    for (const prop of [
      "transition", "transform", "transform-origin", "opacity", "filter",
      "will-change", "-moz-window-transform", "-moz-window-opacity"
    ]) {
      element.style.removeProperty(prop);
    }
  }

  function cleanup() {
    if (closeTimer !== null) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    clearInlineStyles(surface);
    clearInlineStyles(menu);
    menu = null;
    surface = null;
    closeInProgress = false;
    allowNativeHide = false;
    opened = false;
    lastOrigin = "50% 50%";
  }

  document.addEventListener("popupshowing", (event) => {
    if (!isTarget(event)) return;

    menu = event.target;
    surface = getPaintedSurface(menu);
    closeInProgress = false;
    allowNativeHide = false;
    opened = false;
    lastOrigin = "50% 50%";

    if (closeTimer !== null) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }

    setWindowStart(menu);
  }, true);

  document.addEventListener("popupshown", (event) => {
    if (!isTarget(event) || !menu) return;

    lastOrigin = pointerOrigin(menu);
    setProp(menu, "transform-origin", lastOrigin);
    // Flush the initial state before changing the native-window properties.
    void menu.getBoundingClientRect().width;

    requestAnimationFrame(() => {
      if (!menu || closeInProgress) return;
      setWindowEnd(menu);
      opened = true;
    });
  }, true);

  document.addEventListener("popuphiding", (event) => {
    if (!isTarget(event)) return;

    if (allowNativeHide) {
      allowNativeHide = false;
      return;
    }
    if (closeInProgress || !event.cancelable || !menu) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    closeInProgress = true;

    // Preserve the click point as the reverse animation origin.
    if (!opened) lastOrigin = pointerOrigin(menu);
    setWindowClose(menu);

    closeTimer = window.setTimeout(() => {
      if (!menu) return;
      closeTimer = null;
      allowNativeHide = true;
      closeInProgress = false;
      try {
        menu.hidePopup();
      } catch (error) {
        allowNativeHide = false;
        cleanup();
        console.warn("[Context Menu Motion] Native popup close failed:", error);
      }
    }, CLOSE_MS + 35);
  }, true);

  document.addEventListener("popuphidden", (event) => {
    if (!isTarget(event)) return;
    cleanup();
  }, true);

  console.info(
    "[Context Menu Motion] v1.3 loaded. Native popup-window animation enabled.",
    "-moz-window-transform:",
    document.getElementById(MENU_ID)?.style.getPropertyValue("-moz-window-transform") || "ready"
  );
})();
