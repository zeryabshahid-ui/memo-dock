import { useEffect, useRef, useState } from 'react';
import { themes } from '../utils/themes';
import { IconDots, IconPlay, IconX, IconMinus, IconPlus, IconCollapse } from './Icons';

export default function Titlebar({
  theme,
  onTheme,
  glassAlpha,
  onGlassAlpha,
  isGlass,
  isIOS,
  startWithWindows,
  onToggleStart,
  dataLocation,
  onOpenDataFolder,
  onChangeDataFolder,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const menuRef = useRef(null);
  const api = window.electronAPI;

  // Maximised windows must lose the rounded corners (the OS fills the screen).
  const applyMaximized = (value) => {
    const next = !!value;
    setMaximized(next);
    document.documentElement.dataset.maximized = next ? '1' : '0';
  };

  useEffect(() => {
    if (!api) return undefined;
    api.winGetState?.().then(applyMaximized).catch(() => {});
    const offState = api.onWinState?.(applyMaximized);
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      offState?.();
    };
  }, []);

  const menu = (
    <div className="theme-menu no-drag">
      {isIOS && (
        <div className="ios-menu-actions">
          <button type="button" onClick={() => { api?.winMaximize?.(); setMenuOpen(false); }}>
            {maximized ? 'Restore window' : 'Maximize window'}
          </button>
          <button type="button" onClick={() => { api?.winHide?.(); setMenuOpen(false); }}>
            Hide to tray
          </button>
        </div>
      )}
      <div className="menu-title">Appearance</div>
      <div className="menu-themes">
        {Object.entries(themes).map(([key, t]) => (
          <button
            key={key}
            className={`menu-theme${theme === key ? ' selected' : ''}`}
            onClick={() => { onTheme(key); setMenuOpen(false); }}
          >
            <span
              className="menu-swatch"
              style={{ background: t.vars['--bg'], borderColor: t.vars['--accent'] }}
            >
              <i style={{ background: t.vars['--accent'] }} />
            </span>
            <span>{t.name}</span>
          </button>
        ))}
      </div>

      {isGlass && (
        <div className="glass-control">
          <div className="glass-control-head">
            <span>Glass tint</span>
            <strong>{Math.round(glassAlpha * 100)}%</strong>
          </div>
          <input
            type="range"
            min="2"
            max="60"
            step="1"
            value={Math.round(glassAlpha * 100)}
            aria-label="Glass tint"
            onChange={(e) => onGlassAlpha(Number(e.target.value) / 100)}
          />
          <div className="glass-control-hint">
            <span>Clear</span>
            <span>Tinted</span>
          </div>
        </div>
      )}

      <label className="login-toggle">
        <input
          type="checkbox"
          checked={startWithWindows}
          onChange={(e) => onToggleStart(e.target.checked)}
        />
        <span>Start with Windows</span>
      </label>
      {dataLocation?.dir && (
        <div className="menu-note menu-storage">
          <span className="menu-storage-label">Notes are saved in</span>
          <span className="menu-storage-path" title={dataLocation.file}>{dataLocation.dir}</span>
          <div className="menu-storage-actions">
            <button type="button" onClick={() => { onOpenDataFolder?.(); setMenuOpen(false); }}>
              Open folder
            </button>
            <button type="button" onClick={() => { setMenuOpen(false); onChangeDataFolder?.(); }}>
              Change location…
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="titlebar">
      <div className="traffic-lights no-drag">
        <button className="light close" title="Close (to tray)" onClick={() => api?.winClose?.()}>
          <span><IconX size={7} /></span>
        </button>
        <button className="light min" title="Minimize" onClick={() => api?.winMinimize?.()}>
          <span><IconMinus size={8} /></span>
        </button>
        <button className="light max" title="Maximize" onClick={() => api?.winMaximize?.()}>
          <span>{maximized ? <IconCollapse size={7} /> : <IconPlus size={8} />}</span>
        </button>
      </div>

      <div className="titlebar-brand">Memo Dock</div>

      <div className="titlebar-right" ref={menuRef}>
        {isIOS && (
          <div className="ios-controls no-drag">
            <button
              className="ios-pill ios-play"
              title="Hide to tray"
              aria-label="Hide to tray"
              onClick={() => api?.winHide?.()}
            >
              <IconPlay size={12} />
            </button>
            <button
              className="ios-pill ios-more"
              title="Menu & themes"
              aria-label="Menu and themes"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <IconDots size={14} />
            </button>
          </div>
        )}
        {!isIOS && (
          <div className="menu-wrap">
            <button
              className="windows-btn no-drag"
              title="Menu & themes"
              aria-label="Menu and themes"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <span className="win-grid"><i /><i /><i /><i /></span>
            </button>
            {menuOpen && menu}
          </div>
        )}
        {isIOS && menuOpen && menu}
      </div>
    </div>
  );
}
