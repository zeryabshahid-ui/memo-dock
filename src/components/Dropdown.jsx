import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconChevron, IconCheck } from './Icons';

// Themed dropdown.
//
// The menu is rendered in a portal with fixed positioning and measured against
// the viewport, because the board is a scroll container: an absolutely
// positioned menu gets clipped (or drags the board into a scroll) whenever a
// dropdown sits inside it. Portalling also lets every theme use one menu
// surface instead of a per-theme override.
//
// Keyboard: Enter/Space/ArrowDown open, ArrowUp/Down move, Home/End jump,
// Enter/Space select, Escape closes, Tab closes and moves on.

const GAP = 6;
const PAD = 8;
const MIN_W = 140;

export default function Dropdown({
  value,
  options = [],
  onChange,
  className = '',
  ariaLabel,
  placeholder = 'Select…',
  menuWidth,
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const current = options.find((o) => o.value === value);
  const selectedIndex = options.findIndex((o) => o.value === value);

  /* ---------------------------------------------------------------- position */
  const measure = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const r = trigger.getBoundingClientRect();
    const width = Math.max(menuWidth || r.width, MIN_W);
    const height = menu.offsetHeight;

    let left = r.left;
    if (left + width > window.innerWidth - PAD) left = window.innerWidth - PAD - width;
    left = Math.max(PAD, left);

    let top = r.bottom + GAP;
    let place = 'below';
    if (top + height > window.innerHeight - PAD) {
      const above = r.top - GAP - height;
      if (above >= PAD) {
        top = above;
        place = 'above';
      } else {
        top = Math.max(PAD, window.innerHeight - PAD - height);
      }
    }
    setPos({ left, top, width, place });
  }, [menuWidth]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    measure();
  }, [open, measure]);

  /* ------------------------------------------------------- open / dismiss */
  useEffect(() => {
    if (!open) return undefined;

    const onDown = (e) => {
      if (triggerRef.current?.contains(e.target)) return;
      if (menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    // Anchored menus should close rather than drift when the page moves.
    const onScroll = () => setOpen(false);
    const onResize = () => measure();

    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, measure]);

  const openMenu = (index) => {
    setActive(index);
    setOpen(true);
  };

  const choose = (option) => {
    if (!option) return;
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const move = (delta) => {
    if (!options.length) return;
    setActive((prev) => {
      const start = prev < 0 ? (delta > 0 ? -1 : 0) : prev;
      return (start + delta + options.length) % options.length;
    });
  };

  const onTriggerKeyDown = (e) => {
    if (!open) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        openMenu(selectedIndex >= 0 ? selectedIndex : 0);
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        move(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        move(-1);
        break;
      case 'Home':
        e.preventDefault();
        setActive(0);
        break;
      case 'End':
        e.preventDefault();
        setActive(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        choose(options[active]);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        break;
      case 'Tab':
        setOpen(false);
        break;
      default:
        break;
    }
  };

  const activeId = open && active >= 0 ? `dd-opt-${active}` : undefined;

  return (
    <div className={`dd ${className}`} ref={triggerRef}>
      <button
        type="button"
        className={`dd-trigger${open ? ' open' : ''}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-activedescendant={activeId}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => (open ? setOpen(false) : openMenu(selectedIndex >= 0 ? selectedIndex : 0))}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="dd-value">
          {current?.dot && <i className="dd-dot" style={{ background: current.dot }} />}
          {current?.label || placeholder}
        </span>
        <IconChevron className="dd-chevron" size={13} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="dd-portal"
            role="listbox"
            aria-label={ariaLabel}
            data-place={pos?.place || 'below'}
            style={{
              left: pos?.left ?? 0,
              top: pos?.top ?? 0,
              width: pos?.width ?? undefined,
              visibility: pos ? 'visible' : 'hidden',
            }}
            onMouseDown={(e) => e.preventDefault()}
          >
            {options.map((option, index) => (
              <button
                key={option.value}
                id={`dd-opt-${index}`}
                type="button"
                role="option"
                aria-selected={option.value === value}
                data-active={index === active}
                className={`dd-option${option.value === value ? ' selected' : ''}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(option)}
              >
                {option.dot && <i className="dd-dot" style={{ background: option.dot }} />}
                <span className="dd-option-label">{option.label}</span>
                {option.value === value && <IconCheck className="dd-check" size={13} />}
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
