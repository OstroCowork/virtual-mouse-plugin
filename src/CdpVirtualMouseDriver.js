'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { MinimalWebSocketClient } = require('./MinimalWebSocketClient.js');

const KEY_CODES = {
  Enter: { code: 'Enter', vk: 13 },
  Escape: { code: 'Escape', vk: 27 },
  Tab: { code: 'Tab', vk: 9 },
  Backspace: { code: 'Backspace', vk: 8 },
  ArrowUp: { code: 'ArrowUp', vk: 38 },
  ArrowDown: { code: 'ArrowDown', vk: 40 },
  ArrowLeft: { code: 'ArrowLeft', vk: 37 },
  ArrowRight: { code: 'ArrowRight', vk: 39 },
};

/**
 * CdpVirtualMouseDriver - Zero-dependency Chrome DevTools Protocol (CDP) virtual
 * pointer & keyboard driver with smooth cursor interpolation and visual overlay.
 */
class CdpVirtualMouseDriver {
  constructor(context) {
    this.context = context;
    this.lastX = 120;
    this.lastY = 120;
    this.running = false;
    this.connected = false;
    this.activeTitle = '';
    this.activeUrl = '';
    this.history = [];
  }

  async getConfig() {
    const get = async (k, fallback) => {
      if (!this.context?.settings || typeof this.context.settings.get !== 'function') return fallback;
      try {
        const v = await this.context.settings.get(k);
        return v !== undefined && v !== null && v !== '' ? v : fallback;
      } catch {
        return fallback;
      }
    };
    const cdpUrl = String(await get('cdpUrl', 'http://127.0.0.1:9222')).replace(/\/+$/, '');
    const showVisualCursor = (await get('showVisualCursor', true)) !== false;
    const stepDelayMs = Math.max(5, Math.min(150, Number(await get('stepDelayMs', 25)) || 25));
    return { cdpUrl, showVisualCursor, stepDelayMs };
  }

  getState() {
    return {
      running: this.running,
      connected: this.connected,
      activeTitle: this.activeTitle,
      activeUrl: this.activeUrl,
      lastX: this.lastX,
      lastY: this.lastY,
      history: [...this.history],
    };
  }

  async start() {
    this.running = true;
    const pingRes = await this.ping();
    this.recordAction('start', pingRes.ok ? 'Virtual mouse started' : 'Started (waiting for CDP)');
    return { ok: true, running: this.running, connected: this.connected, error: pingRes.ok ? undefined : pingRes.error };
  }

  async stop() {
    this.running = false;
    this.connected = false;
    try {
      await this.withSession(async ({ evalJs }) => {
        await evalJs(`document.getElementById('__ostro_vmouse_cursor')?.remove();`).catch(() => undefined);
      });
    } catch {
      // CDP may already be offline when stopping
    }
    this.connected = false;
    this.recordAction('stop', 'Virtual mouse stopped manually');
    return { ok: true, running: false };
  }

  assertRunning() {
    if (!this.running) {
      throw new Error('Virtual Mouse is stopped. Click Start in the Virtual Mouse tray popup first.');
    }
  }

  clearLog() {
    this.history = [];
    this.emitUpdate();
    return { ok: true };
  }

  recordAction(action, detail) {
    this.history = [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, action, detail, at: Date.now() }, ...this.history].slice(0, 25);
    this.emitUpdate();
  }

  emitUpdate() {
    if (this.context?.events && typeof this.context.events.emit === 'function') {
      this.context.events.emit('plugin.slot.updated', { slot: 'virtual-mouse.updated', state: this.getState() });
    }
  }

  async withSession(fn, targetFilter = '') {
    const cfg = await this.getConfig();
    const listRes = await fetch(`${cfg.cdpUrl}/json/list`, { signal: AbortSignal.timeout(4000) });
    if (!listRes.ok) {
      this.connected = false;
      this.emitUpdate();
      throw new Error(`CDP endpoint returned HTTP ${listRes.status} at ${cfg.cdpUrl}`);
    }
    const pages = await listRes.json();
    const cleanFilter = String(targetFilter || '').toLowerCase();
    const page =
      (cleanFilter && pages.find((p) => p.type === 'page' && (String(p.url || '').toLowerCase().includes(cleanFilter) || String(p.title || '').toLowerCase().includes(cleanFilter)))) ||
      pages.find((p) => p.type === 'page' && p.webSocketDebuggerUrl);
    if (!page || !page.webSocketDebuggerUrl) {
      this.connected = false;
      this.emitUpdate();
      throw new Error(`No debuggable CDP page found at ${cfg.cdpUrl}`);
    }

    this.connected = true;
    this.activeTitle = String(page.title || '');
    this.activeUrl = String(page.url || '');

    const WsCtor = typeof globalThis.WebSocket === 'function' ? globalThis.WebSocket : MinimalWebSocketClient;
    const ws = new WsCtor(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', rej, { once: true });
    });

    let nextId = 1;
    const pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.rej(new Error(msg.error.message));
        else p.res(msg.result);
      }
    });

    const send = (method, params = {}) =>
      new Promise((res, rej) => {
        const id = nextId++;
        pending.set(id, { res, rej });
        ws.send(JSON.stringify({ id, method, params }));
      });

    const evalJs = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'Page evaluation failed');
      return r.result ? r.result.value : undefined;
    };

    try {
      return await fn({ send, evalJs, cfg });
    } finally {
      ws.close();
    }
  }

  async ping() {
    try {
      const info = await this.withSession(async () => ({ ok: true, title: this.activeTitle, url: this.activeUrl }));
      this.recordAction('ping', `Connected to ${info.title || info.url}`);
      return info;
    } catch (err) {
      this.connected = false;
      this.emitUpdate();
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  async resolvePoint(evalJs, x, y, selector) {
    if (selector) {
      const pt = await evalJs(`(() => {
        const el = document.querySelector(${JSON.stringify(String(selector))});
        if (!el) return null;
        el.scrollIntoView({ block: 'center', inline: 'center' });
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
      })()`);
      if (!pt) throw new Error(`Selector not found: ${selector}`);
      return pt;
    }
    return { x: Math.round(Number(x ?? this.lastX)), y: Math.round(Number(y ?? this.lastY)) };
  }

  async drawOverlay(evalJs, x, y, ripple = false) {
    await evalJs(`(() => {
      let cur = document.getElementById('__ostro_vmouse_cursor');
      if (!cur) {
        cur = document.createElement('div');
        cur.id = '__ostro_vmouse_cursor';
        cur.style.cssText = 'position:fixed;left:0;top:0;width:16px;height:16px;border-radius:999px;border:2px solid #38bdf8;background:rgba(56,189,248,0.28);box-shadow:0 0 12px rgba(56,189,248,0.75);pointer-events:none;z-index:2147483647;transform:translate(-50%,-50%);transition:left 40ms linear,top 40ms linear;';
        document.body.appendChild(cur);
      }
      cur.style.left = '${x}px';
      cur.style.top = '${y}px';
      if (${ripple ? 'true' : 'false'}) {
        const ring = document.createElement('div');
        ring.style.cssText = 'position:fixed;left:${x}px;top:${y}px;width:18px;height:18px;border-radius:999px;border:2px solid #38bdf8;pointer-events:none;z-index:2147483646;transform:translate(-50%,-50%);opacity:0.95;transition:all 260ms ease-out;';
        document.body.appendChild(ring);
        requestAnimationFrame(() => { ring.style.width = '42px'; ring.style.height = '42px'; ring.style.opacity = '0'; });
        setTimeout(() => ring.remove(), 280);
      }
    })()`).catch(() => undefined);
  }

  async smoothMove(send, evalJs, cfg, toX, toY, steps = 5) {
    const startX = this.lastX;
    const startY = this.lastY;
    for (let i = 1; i <= steps; i += 1) {
      const nx = Math.round(startX + ((toX - startX) * i) / steps);
      const ny = Math.round(startY + ((toY - startY) * i) / steps);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: nx, y: ny });
      if (cfg.showVisualCursor) await this.drawOverlay(evalJs, nx, ny, false);
      await new Promise((r) => setTimeout(r, cfg.stepDelayMs));
    }
    this.lastX = toX;
    this.lastY = toY;
  }

  async move(args = {}) {
    this.assertRunning();
    return this.withSession(async ({ send, evalJs, cfg }) => {
      const pt = await this.resolvePoint(evalJs, args.x, args.y, args.selector);
      await this.smoothMove(send, evalJs, cfg, pt.x, pt.y, 5);
      this.recordAction('move', args.selector ? `${args.selector} (${pt.x}, ${pt.y})` : `(${pt.x}, ${pt.y})`);
      return { ok: true, x: pt.x, y: pt.y };
    }, args.targetFilter);
  }

  async click(args = {}) {
    this.assertRunning();
    return this.withSession(async ({ send, evalJs, cfg }) => {
      const pt = await this.resolvePoint(evalJs, args.x, args.y, args.selector);
      const button = args.button === 'right' ? 'right' : 'left';
      const clickCount = Number(args.clickCount) === 2 ? 2 : 1;
      await this.smoothMove(send, evalJs, cfg, pt.x, pt.y, 5);
      if (cfg.showVisualCursor) await this.drawOverlay(evalJs, pt.x, pt.y, true);
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button, clickCount });
      await new Promise((r) => setTimeout(r, 35));
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button, clickCount });
      this.recordAction('click', args.selector ? `${args.selector} (${pt.x}, ${pt.y})` : `(${pt.x}, ${pt.y})`);
      return { ok: true, x: pt.x, y: pt.y, button, clickCount };
    }, args.targetFilter);
  }

  async drag(args = {}) {
    this.assertRunning();
    return this.withSession(async ({ send, evalJs, cfg }) => {
      const from = await this.resolvePoint(evalJs, args.fromX, args.fromY, args.fromSelector);
      const to = await this.resolvePoint(evalJs, args.toX, args.toY, args.toSelector);
      await this.smoothMove(send, evalJs, cfg, from.x, from.y, 4);
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', clickCount: 1 });
      await this.smoothMove(send, evalJs, cfg, to.x, to.y, 8);
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', clickCount: 1 });
      this.recordAction('drag', `(${from.x},${from.y}) -> (${to.x},${to.y})`);
      return { ok: true, from, to };
    }, args.targetFilter);
  }

  async scroll(args = {}) {
    this.assertRunning();
    return this.withSession(async ({ send, evalJs }) => {
      const pt = await this.resolvePoint(evalJs, args.x, args.y, args.selector);
      const deltaX = Number(args.deltaX || 0);
      const deltaY = Number(args.deltaY || 320);
      await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: pt.x, y: pt.y, deltaX, deltaY });
      this.recordAction('scroll', `dx=${deltaX}, dy=${deltaY}`);
      return { ok: true, x: pt.x, y: pt.y, deltaX, deltaY };
    }, args.targetFilter);
  }

  async type(args = {}) {
    this.assertRunning();
    return this.withSession(async ({ send, evalJs, cfg }) => {
      if (args.selector) {
        const pt = await this.resolvePoint(evalJs, undefined, undefined, args.selector);
        await this.smoothMove(send, evalJs, cfg, pt.x, pt.y, 4);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
      }
      const text = String(args.text || '');
      if (text) await send('Input.insertText', { text });
      const key = String(args.key || '').trim();
      if (key) {
        const mapped = KEY_CODES[key] || { code: key, vk: 0 };
        await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: mapped.code, windowsVirtualKeyCode: mapped.vk });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: mapped.code, windowsVirtualKeyCode: mapped.vk });
      }
      this.recordAction('type', `${text ? `"${text.slice(0, 36)}"` : ''}${key ? ` [${key}]` : ''}`.trim());
      return { ok: true, typedChars: text.length, key: key || undefined };
    }, args.targetFilter);
  }

  async inspect(args = {}) {
    this.assertRunning();
    return this.withSession(async ({ evalJs }) => {
      const q = String(args.query || '').toLowerCase();
      const elements = await evalJs(`(() => {
        const nodes = Array.from(document.querySelectorAll('button, a, input, textarea, select, [role="button"]'));
        return nodes.map((el) => {
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return null;
          const label = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || el.getAttribute('placeholder') || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
          return { tag: el.tagName.toLowerCase(), label, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) };
        }).filter(Boolean).filter((item) => !${JSON.stringify(q)} || item.label.toLowerCase().includes(${JSON.stringify(q)}) || item.tag.includes(${JSON.stringify(q)})).slice(0, 35);
      })()`);
      this.recordAction('inspect', `${Array.isArray(elements) ? elements.length : 0} elements`);
      return { ok: true, count: Array.isArray(elements) ? elements.length : 0, elements: elements || [] };
    }, args.targetFilter);
  }

  async screenshot(args = {}) {
    this.assertRunning();
    return this.withSession(async ({ send }) => {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      const outPath = args.outputPath
        ? String(args.outputPath)
        : path.join(os.tmpdir(), `ostro-vmouse-${Date.now()}.png`);
      fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
      this.recordAction('screenshot', path.basename(outPath));
      return { ok: true, path: outPath };
    }, args.targetFilter);
  }
}

module.exports = { CdpVirtualMouseDriver };
