// ==UserScript==
// @name           Popup Motion
// @include        main
// ==/UserScript==

(() => {
  "use strict";
  const FLAG = "__zenPopupMotionInstalled";
  if (window[FLAG]) return;
  window[FLAG] = true;

  const OPEN_MS = 200;
  const CLOSE_MS = 150;
  const START_SCALE = 0.92;
  const OPEN_EASING = "cubic-bezier(0.16, 1, 0.3, 1)";
  const CLOSE_EASING = "cubic-bezier(0.4, 0, 1, 1)";

  const states = new WeakMap();
  const clamp = (n, a, b) => Math.min(Math.max(n, a), b);
  const set = (el, k, v) => el.style.setProperty(k, v, "important");

  const isPopup = (e) =>
    e.target && (e.target.localName === "menupopup" || e.target.localName === "panel");

  function originFor(p) {
    const r = p.getBoundingClientRect();
    if (!r.width || !r.height) return "50% 0%";
    let cx, cy;
    const cm = window.gContextMenu;
    const sx = Number(cm?.screenXDevPx);
    const sy = Number(cm?.screenYDevPx);
    if (p.id === "contentAreaContextMenu" && Number.isFinite(sx) && Number.isFinite(sy)) {
      const dpr = window.devicePixelRatio || 1;
      cx = sx / dpr - (window.mozInnerScreenX ?? 0);
      cy = sy / dpr - (window.mozInnerScreenY ?? 0);
    } else if (p.anchorNode?.getBoundingClientRect) {
      const a = p.anchorNode.getBoundingClientRect();
      cx = a.left + a.width / 2;
      cy = a.top + a.height / 2;
    } else {
      return "50% 0%";
    }
    const x = clamp(cx - r.left, 0, r.width);
    const y = clamp(cy - r.top, 0, r.height);
    return `${((x / r.width) * 100).toFixed(1)}% ${((y / r.height) * 100).toFixed(1)}%`;
  }

  function trans(ms, ease) {
    return [
      `transform ${ms}ms ${ease}`,
      `opacity ${ms}ms ${ease}`,
      `-moz-window-transform ${ms}ms ${ease}`,
      `-moz-window-opacity ${ms}ms ${ease}`,
    ].join(", ");
  }

  function apply(p, hidden, transition, origin) {
    set(p, "transition", transition);
    set(p, "transform-origin", origin);
    set(p, "transform", hidden ? `scale(${START_SCALE})` : "none");
    set(p, "opacity", hidden ? "0" : "1");
    set(p, "-moz-window-transform", hidden ? `scale(${START_SCALE})` : "none");
    set(p, "-moz-window-opacity", hidden ? "0" : "1");
  }

  function clear(p) {
    for (const k of ["transition", "transform", "transform-origin", "opacity",
                     "-moz-window-transform", "-moz-window-opacity"]) {
      p.style.removeProperty(k);
    }
  }

  document.addEventListener("popupshowing", (e) => {
    if (!isPopup(e)) return;
    const p = e.target;
    const old = states.get(p);
    if (old?.timer) clearTimeout(old.timer);
    states.set(p, { closing: false, allowHide: false, timer: null, origin: "50% 0%" });
    apply(p, true, "none", "50% 0%");
  }, true);

  document.addEventListener("popupshown", (e) => {
    if (!isPopup(e)) return;
    const p = e.target;
    const s = states.get(p);
    if (!s) return;
    s.origin = originFor(p);
    set(p, "transform-origin", s.origin);
    void p.getBoundingClientRect().width;
    requestAnimationFrame(() => {
      if (s.closing) return;
      apply(p, false, trans(OPEN_MS, OPEN_EASING), s.origin);
    });
  }, true);

  document.addEventListener("popuphiding", (e) => {
    if (!isPopup(e)) return;
    const p = e.target;
    const s = states.get(p);
    if (!s) return;
    if (s.allowHide) { s.allowHide = false; return; }
    if (s.closing || !e.cancelable) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    s.closing = true;
    apply(p, true, trans(CLOSE_MS, CLOSE_EASING), s.origin);

    s.timer = setTimeout(() => {
      s.timer = null;
      s.allowHide = true;
      s.closing = false;
      try { p.hidePopup(); } catch (_) { s.allowHide = false; clear(p); }
    }, CLOSE_MS + 30);
  }, true);

  document.addEventListener("popuphidden", (e) => {
    if (!isPopup(e)) return;
    const s = states.get(e.target);
    if (s?.timer) clearTimeout(s.timer);
    states.delete(e.target);
    clear(e.target);
  }, true);
})();