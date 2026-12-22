'use strict';

const crypto = require('node:crypto');
const net = require('node:net');

/**
 * MinimalWebSocketClient - Zero-dependency RFC 6455 ws:// client for Electron
 * main-process Node runtimes that do not expose globalThis.WebSocket.
 */
class MinimalWebSocketClient {
  constructor(rawUrl) {
    this.url = new URL(rawUrl);
    this.listeners = { open: [], message: [], error: [], close: [] };
    this.buffer = Buffer.alloc(0);
    this.handshakeDone = false;
    this.socket = null;
    this.connect();
  }

  addEventListener(event, fn, opts = {}) {
    if (!this.listeners[event]) return;
    this.listeners[event].push({ fn, once: Boolean(opts.once) });
  }

  emit(event, payload) {
    const list = this.listeners[event];
    if (!list) return;
    const next = [];
    for (const entry of list) {
      entry.fn(payload);
      if (!entry.once) next.push(entry);
    }
    this.listeners[event] = next;
  }

  connect() {
    const port = Number(this.url.port) || 80;
    const host = this.url.hostname || '127.0.0.1';
    const path = `${this.url.pathname || '/'}${this.url.search || ''}`;
    const key = crypto.randomBytes(16).toString('base64');

    this.socket = net.createConnection({ host, port }, () => {
      const req = [
        `GET ${path} HTTP/1.1`,
        `Host: ${host}:${port}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Key: ${key}`,
        'Sec-WebSocket-Version: 13',
        '',
        '',
      ].join('\r\n');
      this.socket.write(req);
    });

    this.socket.on('data', (chunk) => this.onData(chunk));
    this.socket.on('error', (err) => this.emit('error', err));
    this.socket.on('close', () => this.emit('close', {}));
  }

  onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    if (!this.handshakeDone) {
      const idx = this.buffer.indexOf('\r\n\r\n');
      if (idx === -1) return;
      const header = this.buffer.subarray(0, idx).toString('utf8');
      this.buffer = this.buffer.subarray(idx + 4);
      if (!header.startsWith('HTTP/1.1 101')) {
        this.emit('error', new Error(`WebSocket upgrade failed: ${header.split('\r\n')[0]}`));
        this.close();
        return;
      }
      this.handshakeDone = true;
      this.emit('open', {});
    }
    this.drainFrames();
  }

  drainFrames() {
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const opcode = b0 & 0x0f;
      let len = b1 & 0x7f;
      let offset = 2;

      if (len === 126) {
        if (this.buffer.length < 4) return;
        len = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buffer.length < 10) return;
        len = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }

      if (this.buffer.length < offset + len) return;
      const payload = this.buffer.subarray(offset, offset + len);
      this.buffer = this.buffer.subarray(offset + len);

      if (opcode === 0x01) {
        this.emit('message', { data: payload.toString('utf8') });
      } else if (opcode === 0x08) {
        this.close();
        return;
      } else if (opcode === 0x09) {
        this.sendFrame(0x0a, payload);
      }
    }
  }

  sendFrame(opcode, payloadBuf) {
    if (!this.socket || this.socket.destroyed) return;
    const len = payloadBuf.length;
    const mask = crypto.randomBytes(4);
    let header;
    if (len < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | len;
      mask.copy(header, 2);
    } else if (len < 65536) {
      header = Buffer.alloc(8);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
      mask.copy(header, 4);
    } else {
      header = Buffer.alloc(14);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
      mask.copy(header, 10);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i += 1) masked[i] = payloadBuf[i] ^ mask[i & 3];
    this.socket.write(Buffer.concat([header, masked]));
  }

  send(text) {
    this.sendFrame(0x01, Buffer.from(String(text), 'utf8'));
  }

  close() {
    if (this.socket && !this.socket.destroyed) this.socket.destroy();
  }
}

module.exports = { MinimalWebSocketClient };
