// ==UserScript==
// @name           Context Menu Motion
// @include        main
// ==/UserScript==

(() => {
  "use strict";
  const closing = new WeakSet();

  const cs = () => getComputedStyle(document.documentElement);
  const num = (n, d) => parseFloat(cs().getPropertyValue(n)) || d;
  const str = (n, d) => cs().getPropertyValue(n).trim() || d;

  const content = (p) => p.shadowRoot?.querySelector('[part="content"]') || p;

  const frames = (hide) => {
    const blur = str("--my-ctx-anim-blur", "8px");
    const scale = num("--my-ctx-anim-scale", 0.96);
    const shown = { opacity: 1, scale: 1, filter: "blur(0px)" };
    const hidden = { opacity: 0, scale, filter: `blur(${blur})` };
    return hide ? [shown, hidden] : [hidden, shown];
  };

  const opts = (extra) => ({
    duration: num("--my-ctx-anim-time", 0.22) * 1000,
    easing: str("--my-ctx-anim-ease", "ease-out"),
    ...extra,
  });

  document.addEventListener("popupshowing", (e) => {
    const p = e.target;
    if (p.localName !== "menupopup") return;
    closing.delete(p);
    const c = content(p);
    c.style.transformOrigin = "top left";
    c.getAnimations().forEach((a) => a.cancel());
    c.animate(frames(false), opts({ fill: "backwards" }));
  });

  document.addEventListener("popuphiding", (e) => {
    const p = e.target;
    if (p.localName !== "menupopup") return;
    if (closing.has(p)) { closing.delete(p); return; }
    e.preventDefault();
    closing.add(p);
    content(p)
      .animate(frames(true), opts({ fill: "forwards" }))
      .finished.then(() => p.hidePopup())
      .catch(() => closing.delete(p));
  });

  document.addEventListener("popuphidden", (e) => {
    const p = e.target;
    if (p.localName !== "menupopup") return;
    content(p).getAnimations().forEach((a) => a.cancel());
  });
})();