var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// ../../Nodejs/OstroCoworkRegistries/plugins/virtual-mouse-plugin/ui.tsx
var ui_exports = {};
__export(ui_exports, {
  default: () => VirtualMouseTrayPill,
  order: () => order,
  slot: () => slot,
  title: () => title
});
module.exports = __toCommonJS(ui_exports);
var import_react = require("react");
var import_jsx_runtime = require("react/jsx-runtime");
var slot = "chat.topbar.pill";
var title = "Virtual Mouse";
var order = 26;
var MY_POPOVER_ID = "virtual-mouse.tray";
function getBridge() {
  return window.electron;
}
function VirtualMouseTrayPill() {
  const [open, setOpen] = (0, import_react.useState)(false);
  const [state, setState] = (0, import_react.useState)({
    running: false,
    connected: false,
    activeTitle: "",
    activeUrl: "",
    lastX: 120,
    lastY: 120,
    history: []
  });
  const [pinging, setPinging] = (0, import_react.useState)(false);
  const [toggling, setToggling] = (0, import_react.useState)(false);
  const rootRef = (0, import_react.useRef)(null);
  const refresh = (0, import_react.useCallback)(async () => {
    const res = await getBridge()?.executePluginCommand?.("virtual-mouse.getState").catch(() => null);
    if (res && typeof res === "object") setState(res);
  }, []);
  (0, import_react.useEffect)(() => {
    void refresh();
    const unsub = getBridge()?.onEvent?.((ev) => {
      if (ev.topic === "plugin.slot.updated" && ev.payload && typeof ev.payload === "object") {
        const p = ev.payload;
        if (p.slot === "virtual-mouse.updated" && p.state) setState(p.state);
      }
    });
    const onOtherTray = (e) => {
      const id = e.detail?.id;
      if (id && id !== MY_POPOVER_ID) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDocDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener("ostro:tray-popover-open", onOtherTray);
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDocDown);
    return () => {
      unsub?.();
      window.removeEventListener("ostro:tray-popover-open", onOtherTray);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDocDown);
    };
  }, [refresh]);
  const handleToggle = () => {
    if (!open) {
      window.dispatchEvent(new CustomEvent("ostro:tray-popover-open", { detail: { id: MY_POPOVER_ID } }));
      void refresh();
    }
    setOpen((v) => !v);
  };
  const handlePing = async () => {
    setPinging(true);
    try {
      await getBridge()?.executePluginCommand?.("virtual-mouse.ping");
      await refresh();
    } finally {
      setPinging(false);
    }
  };
  const handleToggleRunning = async () => {
    setToggling(true);
    try {
      await getBridge()?.executePluginCommand?.(state.running ? "virtual-mouse.stop" : "virtual-mouse.start");
      await refresh();
    } finally {
      setToggling(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { ref: rootRef, style: { position: "relative", display: "inline-flex" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "button",
      {
        type: "button",
        onClick: handleToggle,
        "aria-label": "Virtual Mouse",
        title: "Virtual Mouse (CDP UI Controller)",
        style: {
          position: "relative",
          display: "flex",
          height: 28,
          width: 28,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 8,
          border: open ? "1px solid rgba(56,189,248,0.6)" : "1px solid #2c2d37",
          backgroundColor: open ? "rgba(56,189,248,0.16)" : "#21222a",
          color: open ? "#7dd3fc" : "#cbd5e1",
          cursor: "pointer"
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.9", strokeLinecap: "round", strokeLinejoin: "round", style: { width: 15, height: 15 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 3l14 9-6 1.5L10.5 20z" }) }),
          state.running && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "span",
            {
              style: {
                position: "absolute",
                top: 3,
                right: 3,
                width: 6,
                height: 6,
                borderRadius: 999,
                backgroundColor: state.connected ? "#34d399" : "#fbbf24"
              }
            }
          )
        ]
      }
    ),
    open && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "div",
      {
        "data-tray-popover": "true",
        style: {
          position: "fixed",
          top: 46,
          right: 16,
          zIndex: 80,
          width: 300,
          maxHeight: "72vh",
          overflowY: "auto",
          borderRadius: 14,
          border: "1px solid #2d303d",
          backgroundColor: "#16171d",
          color: "#e2e8f0",
          boxShadow: "0 18px 48px rgba(0,0,0,0.55)",
          fontSize: 12
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", borderBottom: "1px solid #242632" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 700, color: "#f8fafc", fontSize: 12 }, children: "Virtual Mouse (CDP)" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                onClick: () => setOpen(false),
                style: { border: "none", background: "transparent", color: "#94a3b8", cursor: "pointer", fontSize: 13 },
                children: "\u2715"
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { padding: "10px 14px", borderBottom: "1px solid #242632", display: "flex", flexDirection: "column", gap: 8 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, color: state.running ? state.connected ? "#34d399" : "#fbbf24" : "#94a3b8" }, children: state.running ? state.connected ? "\u25CF Running \xB7 CDP Connected" : "\u25CF Running \xB7 Waiting for CDP" : "\u25CB Stopped (click Start)" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontFamily: "monospace", fontSize: 10.5, color: "#7dd3fc" }, children: [
                "(",
                state.lastX,
                ", ",
                state.lastY,
                ")"
              ] })
            ] }),
            state.activeTitle && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 10.5, color: "#94a3b8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: [
              "Target: ",
              state.activeTitle
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                disabled: toggling,
                onClick: () => void handleToggleRunning(),
                style: {
                  width: "100%",
                  padding: "6px 10px",
                  borderRadius: 7,
                  border: state.running ? "1px solid rgba(244,63,94,0.5)" : "none",
                  backgroundColor: state.running ? "rgba(244,63,94,0.16)" : "#10b981",
                  color: state.running ? "#fda4af" : "#052e16",
                  fontWeight: 700,
                  fontSize: 11,
                  cursor: "pointer"
                },
                children: toggling ? "Updating\u2026" : state.running ? "\u25A0 Stop Virtual Mouse" : "\u25B6 Start Virtual Mouse"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 8 }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "button",
                {
                  type: "button",
                  disabled: pinging,
                  onClick: () => void handlePing(),
                  style: { flex: 1, padding: "5px 10px", borderRadius: 7, border: "none", backgroundColor: "#38bdf8", color: "#0f172a", fontWeight: 700, fontSize: 11, cursor: "pointer" },
                  children: pinging ? "Connecting\u2026" : "Ping CDP"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "button",
                {
                  type: "button",
                  onClick: () => void getBridge()?.executePluginCommand?.("virtual-mouse.clearLog").then(() => refresh()),
                  style: { padding: "5px 10px", borderRadius: 7, border: "1px solid #303443", backgroundColor: "#21242f", color: "#cbd5e1", fontSize: 11, cursor: "pointer" },
                  children: "Clear"
                }
              )
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { padding: "10px 14px" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 11, fontWeight: 600, color: "#94a3b8", marginBottom: 6 }, children: [
              "Recent Actions (",
              state.history.length,
              ")"
            ] }),
            state.history.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11, color: "#64748b" }, children: "No virtual pointer actions yet." }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 5 }, children: state.history.slice(0, 12).map((h) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { padding: "5px 8px", borderRadius: 7, backgroundColor: "#1c1e27", border: "1px solid #282b38", fontSize: 11 }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: "#38bdf8", fontWeight: 600, fontFamily: "monospace" }, children: h.action }),
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: "#cbd5e1" }, children: h.detail })
            ] }, h.id)) })
          ] })
        ]
      }
    )
  ] });
}
