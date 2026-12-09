// Phase 20 — browser-side glass coverage audit.
// Walks every interactive control in the live DOM and verifies real glass:
//   PASS when (backdrop-filter present AND translucent surface) OR a visible
//   glass rim/reflection exists (box-shadow inset or ::after gloss).
//   An opaque chip with zero glass cues FAILS (mission §1 hard rule).
window.__glassAudit = () => {
  const sel =
    'button, [role="button"], a[data-mgb], a[data-mgb-compact], [data-slot="select-trigger"], [data-slot="tabs-trigger"], [data-slot="toggle"], [data-slot="toggle-group-item"]';
  const all = [...document.querySelectorAll(sel)];
  const visible = all.filter((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return (
      r.width > 1 &&
      r.height > 1 &&
      s.visibility !== "hidden" &&
      s.display !== "none" &&
      s.pointerEvents !== "none"
    );
  });

  const alphaOf = (bg) => {
    if (!bg || bg === "transparent") return 0;
    const m = bg.match(/rgba?\(([^)]+)\)/);
    if (!m) return 1;
    const parts = m[1].split(",").map((x) => x.trim());
    return parts.length === 4 ? parseFloat(parts[3]) : 1;
  };

  const rows = visible.map((el) => {
    const s = getComputedStyle(el);
    const after = getComputedStyle(el, "::after");
    const before = getComputedStyle(el, "::before");
    const bf = (s.backdropFilter || s.webkitBackdropFilter || "none") !== "none";
    const bgA = alphaOf(s.backgroundColor);
    const boxRim = /inset/.test(s.boxShadow || "");
    const afterRim =
      after.content !== "none" && /inset/.test(after.boxShadow || "");
    const beforeRim =
      before.content !== "none" && /inset/.test(before.boxShadow || "");
    const minH = parseFloat(s.minHeight) || 0;
    const glassOk = (bf && bgA < 0.99) || boxRim || afterRim || beforeRim;
    return {
      el,
      tag: el.tagName.toLowerCase(),
      hook:
        el.getAttribute("data-slot") ||
        (el.hasAttribute("data-mgb") ? "mgb" : "") ||
        (el.hasAttribute("data-mgb-dot") ? "dot" : "") ||
        (el.hasAttribute("data-mgb-compact") ? "compact" : "") ||
        "—",
      label: (el.getAttribute("aria-label") || el.textContent || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 28),
      bf: bf ? 1 : 0,
      bgA: Math.round(bgA * 100) / 100,
      rim: boxRim || afterRim || beforeRim ? 1 : 0,
      minH,
      ok: glassOk ? 1 : 0,
    };
  });

  const fails = rows.filter((r) => !r.ok);
  return {
    total: rows.length,
    pass: rows.length - fails.length,
    failCount: fails.length,
    bfCount: rows.filter((r) => r.bf).length,
    hookless: rows.filter((r) => r.hook === "—").length,
    failures: fails.slice(0, 24).map((f) => `${f.tag}[${f.hook}] "${f.label}" bgA=${f.bgA}`),
    minHLow: rows
      .filter((r) => r.minH > 0 && r.minH < 40 && r.hook !== "dot" && r.hook !== "compact")
      .map((r) => `${r.tag}[${r.hook}] "${r.label}" minH=${r.minH}`)
      .slice(0, 10),
  };
  return "audit-ready";
};
