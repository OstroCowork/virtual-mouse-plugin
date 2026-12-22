import React, { useCallback, useEffect, useRef, useState } from 'react';

export const slot = 'chat.topbar.pill';
export const title = 'Virtual Mouse';
export const order = 26;

interface MouseActionLog {
  readonly id: string;
  readonly action: string;
  readonly detail: string;
  readonly at: number;
}

interface VirtualMouseState {
  readonly running: boolean;
  readonly connected: boolean;
  readonly activeTitle: string;
  readonly activeUrl: string;
  readonly lastX: number;
  readonly lastY: number;
  readonly history: ReadonlyArray<MouseActionLog>;
}

interface BridgeApi {
  executePluginCommand?: (id: string, ...args: unknown[]) => Promise<unknown>;
  onEvent?: (cb: (ev: { topic: string; payload: unknown }) => void) => () => void;
}

const MY_POPOVER_ID = 'virtual-mouse.tray';

function getBridge(): BridgeApi | undefined {
  return (window as unknown as { electron?: BridgeApi }).electron;
}

export default function VirtualMouseTrayPill() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<VirtualMouseState>({
    running: false,
    connected: false,
    activeTitle: '',
    activeUrl: '',
    lastX: 120,
    lastY: 120,
    history: [],
  });
  const [pinging, setPinging] = useState(false);
  const [toggling, setToggling] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    const res = (await getBridge()?.executePluginCommand?.('virtual-mouse.getState').catch(() => null)) as VirtualMouseState | null;
    if (res && typeof res === 'object') setState(res);
  }, []);

  useEffect(() => {
    void refresh();
    const unsub = getBridge()?.onEvent?.((ev) => {
      if (ev.topic === 'plugin.slot.updated' && ev.payload && typeof ev.payload === 'object') {
        const p = ev.payload as { slot?: string; state?: VirtualMouseState };
        if (p.slot === 'virtual-mouse.updated' && p.state) setState(p.state);
      }
    });
    const onOtherTray = (e: Event): void => {
      const id = (e as CustomEvent<{ id?: string }>).detail?.id;
      if (id && id !== MY_POPOVER_ID) setOpen(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onDocDown = (e: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('ostro:tray-popover-open', onOtherTray);
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDocDown);
    return () => {
      unsub?.();
      window.removeEventListener('ostro:tray-popover-open', onOtherTray);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDocDown);
    };
  }, [refresh]);

  const handleToggle = (): void => {
    if (!open) {
      window.dispatchEvent(new CustomEvent('ostro:tray-popover-open', { detail: { id: MY_POPOVER_ID } }));
      void refresh();
    }
    setOpen((v) => !v);
  };

  const handlePing = async (): Promise<void> => {
    setPinging(true);
    try {
      await getBridge()?.executePluginCommand?.('virtual-mouse.ping');
      await refresh();
    } finally {
      setPinging(false);
    }
  };

  const handleToggleRunning = async (): Promise<void> => {
    setToggling(true);
    try {
      await getBridge()?.executePluginCommand?.(state.running ? 'virtual-mouse.stop' : 'virtual-mouse.start');
      await refresh();
    } finally {
      setToggling(false);
    }
  };

  return (
    <div ref={rootRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Virtual Mouse"
        title="Virtual Mouse (CDP UI Controller)"
        style={{
          position: 'relative',
          display: 'flex',
          height: 28,
          width: 28,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 8,
          border: open ? '1px solid rgba(56,189,248,0.6)' : '1px solid #2c2d37',
          backgroundColor: open ? 'rgba(56,189,248,0.16)' : '#21222a',
          color: open ? '#7dd3fc' : '#cbd5e1',
          cursor: 'pointer',
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ width: 15, height: 15 }}>
          <path d="M5 3l14 9-6 1.5L10.5 20z" />
        </svg>
        {state.running && (
          <span
            style={{
              position: 'absolute',
              top: 3,
              right: 3,
              width: 6,
              height: 6,
              borderRadius: 999,
              backgroundColor: state.connected ? '#34d399' : '#fbbf24',
            }}
          />
        )}
      </button>

      {open && (
        <div
          data-tray-popover="true"
          style={{
            position: 'fixed',
            top: 46,
            right: 16,
            zIndex: 80,
            width: 300,
            maxHeight: '72vh',
            overflowY: 'auto',
            borderRadius: 14,
            border: '1px solid #2d303d',
            backgroundColor: '#16171d',
            color: '#e2e8f0',
            boxShadow: '0 18px 48px rgba(0,0,0,0.55)',
            fontSize: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid #242632' }}>
            <span style={{ fontWeight: 700, color: '#f8fafc', fontSize: 12 }}>Virtual Mouse (CDP)</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{ border: 'none', background: 'transparent', color: '#94a3b8', cursor: 'pointer', fontSize: 13 }}
            >
              ✕
            </button>
          </div>

          <div style={{ padding: '10px 14px', borderBottom: '1px solid #242632', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 11, color: state.running ? (state.connected ? '#34d399' : '#fbbf24') : '#94a3b8' }}>
                {state.running
                  ? state.connected
                    ? '● Running · CDP Connected'
                    : '● Running · Waiting for CDP'
                  : '○ Stopped (click Start)'}
              </span>
              <span style={{ fontFamily: 'monospace', fontSize: 10.5, color: '#7dd3fc' }}>
                ({state.lastX}, {state.lastY})
              </span>
            </div>
            {state.activeTitle && (
              <div style={{ fontSize: 10.5, color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Target: {state.activeTitle}
              </div>
            )}
            <button
              type="button"
              disabled={toggling}
              onClick={() => void handleToggleRunning()}
              style={{
                width: '100%',
                padding: '6px 10px',
                borderRadius: 7,
                border: state.running ? '1px solid rgba(244,63,94,0.5)' : 'none',
                backgroundColor: state.running ? 'rgba(244,63,94,0.16)' : '#10b981',
                color: state.running ? '#fda4af' : '#052e16',
                fontWeight: 700,
                fontSize: 11,
                cursor: 'pointer',
              }}
            >
              {toggling ? 'Updating…' : state.running ? '■ Stop Virtual Mouse' : '▶ Start Virtual Mouse'}
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                disabled={pinging}
                onClick={() => void handlePing()}
                style={{ flex: 1, padding: '5px 10px', borderRadius: 7, border: 'none', backgroundColor: '#38bdf8', color: '#0f172a', fontWeight: 700, fontSize: 11, cursor: 'pointer' }}
              >
                {pinging ? 'Connecting…' : 'Ping CDP'}
              </button>
              <button
                type="button"
                onClick={() => void getBridge()?.executePluginCommand?.('virtual-mouse.clearLog').then(() => refresh())}
                style={{ padding: '5px 10px', borderRadius: 7, border: '1px solid #303443', backgroundColor: '#21242f', color: '#cbd5e1', fontSize: 11, cursor: 'pointer' }}
              >
                Clear
              </button>
            </div>
          </div>

          <div style={{ padding: '10px 14px' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', marginBottom: 6 }}>
              Recent Actions ({state.history.length})
            </div>
            {state.history.length === 0 ? (
              <div style={{ fontSize: 11, color: '#64748b' }}>No virtual pointer actions yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {state.history.slice(0, 12).map((h) => (
                  <div key={h.id} style={{ padding: '5px 8px', borderRadius: 7, backgroundColor: '#1c1e27', border: '1px solid #282b38', fontSize: 11 }}>
                    <span style={{ color: '#38bdf8', fontWeight: 600, fontFamily: 'monospace' }}>{h.action}</span>{' '}
                    <span style={{ color: '#cbd5e1' }}>{h.detail}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
