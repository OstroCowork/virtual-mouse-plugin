# Virtual Mouse & CDP UI Controller (`virtual-mouse-plugin`)

Non-intrusive Chrome DevTools Protocol (CDP) virtual mouse and keyboard automation plugin for Ostro Cowork. Allows AI agents to hover, click, drag, scroll, type, inspect interactive elements, and capture screenshots without hijacking your physical OS cursor.

## Agent Tools
- `vmouse_move` — Move virtual cursor smoothly to `(x, y)` or CSS selector.
- `vmouse_click` — Click (left/right/double) at `(x, y)` or CSS selector with optional visual ripple overlay.
- `vmouse_drag` — Smooth interpolated drag-and-drop between coordinates or selectors.
- `vmouse_scroll` — Wheel scroll at target coordinates.
- `vmouse_type` — Focus selector, insert text, and dispatch keys (`Enter`, `Escape`, `ArrowUp`, `ArrowDown`, `Tab`).
- `vmouse_inspect` — List visible interactive buttons, links, and inputs with `(x, y)` center coordinates.
- `vmouse_screenshot` — Capture a PNG screenshot of the active CDP page.
