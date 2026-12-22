'use strict';

const manifest = require('./package.json');
const { CdpVirtualMouseDriver } = require('./src/CdpVirtualMouseDriver.js');

class VirtualMousePlugin {
  constructor() {
    this.driver = null;
  }

  async activate(context) {
    this.driver = new CdpVirtualMouseDriver(context);

    context.commands.registerCommand('virtual-mouse.getState', () => this.driver.getState());
    context.commands.registerCommand('virtual-mouse.start', () => this.driver.start());
    context.commands.registerCommand('virtual-mouse.stop', () => this.driver.stop());
    context.commands.registerCommand('virtual-mouse.ping', () => this.driver.ping());
    context.commands.registerCommand('virtual-mouse.move', (a) => this.driver.move(a || {}));
    context.commands.registerCommand('virtual-mouse.click', (a) => this.driver.click(a || {}));
    context.commands.registerCommand('virtual-mouse.drag', (a) => this.driver.drag(a || {}));
    context.commands.registerCommand('virtual-mouse.scroll', (a) => this.driver.scroll(a || {}));
    context.commands.registerCommand('virtual-mouse.type', (a) => this.driver.type(a || {}));
    context.commands.registerCommand('virtual-mouse.inspect', (a) => this.driver.inspect(a || {}));
    context.commands.registerCommand('virtual-mouse.screenshot', (a) => this.driver.screenshot(a || {}));
    context.commands.registerCommand('virtual-mouse.clearLog', () => this.driver.clearLog());

    this.registerAgentTools(context);
  }

  registerAgentTools(context) {
    if (!context.tools || typeof context.tools.registerAgentTool !== 'function') return;

    context.tools.registerAgentTool({
      name: 'vmouse_move',
      description: 'Move the virtual CDP cursor to (x, y) or a CSS selector without moving the user physical mouse.',
      parameters: {
        type: 'object',
        'x-risk': 'read',
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          selector: { type: 'string' },
          targetFilter: { type: 'string' },
        },
      },
      execute: (args) => this.driver.move(args || {}),
    });

    context.tools.registerAgentTool({
      name: 'vmouse_click',
      description: 'Click at (x, y) or a CSS selector using the virtual CDP mouse (supports left/right and double click).',
      parameters: {
        type: 'object',
        'x-risk': 'write',
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          selector: { type: 'string' },
          button: { type: 'string', enum: ['left', 'right'] },
          clickCount: { type: 'number' },
          targetFilter: { type: 'string' },
        },
      },
      execute: (args) => this.driver.click(args || {}),
    });

    context.tools.registerAgentTool({
      name: 'vmouse_drag',
      description: 'Drag from (fromX, fromY) or fromSelector to (toX, toY) or toSelector with smooth virtual pointer movement.',
      parameters: {
        type: 'object',
        'x-risk': 'write',
        properties: {
          fromX: { type: 'number' },
          fromY: { type: 'number' },
          toX: { type: 'number' },
          toY: { type: 'number' },
          fromSelector: { type: 'string' },
          toSelector: { type: 'string' },
          targetFilter: { type: 'string' },
        },
      },
      execute: (args) => this.driver.drag(args || {}),
    });

    context.tools.registerAgentTool({
      name: 'vmouse_scroll',
      description: 'Scroll the target page at (x, y) or selector by (deltaX, deltaY).',
      parameters: {
        type: 'object',
        'x-risk': 'read',
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          selector: { type: 'string' },
          deltaX: { type: 'number' },
          deltaY: { type: 'number' },
          targetFilter: { type: 'string' },
        },
      },
      execute: (args) => this.driver.scroll(args || {}),
    });

    context.tools.registerAgentTool({
      name: 'vmouse_type',
      description: 'Focus an optional CSS selector, insert text, and optionally press a key (Enter, Escape, ArrowUp, ArrowDown, Tab).',
      parameters: {
        type: 'object',
        'x-risk': 'write',
        properties: {
          selector: { type: 'string' },
          text: { type: 'string' },
          key: { type: 'string' },
          targetFilter: { type: 'string' },
        },
      },
      execute: (args) => this.driver.type(args || {}),
    });

    context.tools.registerAgentTool({
      name: 'vmouse_inspect',
      description: 'List visible interactive elements (buttons, links, inputs) with their center (x, y) coordinates for virtual mouse clicking.',
      parameters: {
        type: 'object',
        'x-risk': 'read',
        properties: {
          query: { type: 'string' },
          targetFilter: { type: 'string' },
        },
      },
      execute: (args) => this.driver.inspect(args || {}),
    });

    context.tools.registerAgentTool({
      name: 'vmouse_screenshot',
      description: 'Capture a PNG screenshot of the CDP target page and return the saved file path.',
      parameters: {
        type: 'object',
        'x-risk': 'read',
        properties: {
          outputPath: { type: 'string' },
          targetFilter: { type: 'string' },
        },
      },
      execute: (args) => this.driver.screenshot(args || {}),
    });
  }

  deactivate() {
    this.driver = null;
  }
}

const instance = new VirtualMousePlugin();

module.exports = {
  getManifest: () => manifest,
  activate: (ctx) => instance.activate(ctx),
  deactivate: () => instance.deactivate(),
  CdpVirtualMouseDriver,
};
