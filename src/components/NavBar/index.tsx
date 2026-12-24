'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { useTheme } from '../ThemeProvider';
import styles from './NavBar.module.css';

const pages = [
  { href: '/', label: 'Home', icon: 'M3 10 12 2.5 21 10v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z' },
  { href: '/about', label: 'About', icon: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0Z' },
  { href: '/projects', label: 'Projects', icon: 'M2 7V6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM2 10h20' },
];

export default function NavBar({ active, onPreview }: {
  active: number;
  onPreview: (index: number | null) => void;
}) {
  const drag = useRef<{ id: number; x: number; y: number; top: number; step: number; center: number }>();
  const hold = useRef<number>();
  const moved = useRef(false);
  const [position, setPosition] = useState<number | null>(null);
  // Pull the lens gently toward each icon without delaying the pointer.
  const lens = position === null ? active : position - .1 * Math.sin(2 * Math.PI * position);

  useEffect(() => () => window.clearTimeout(hold.current), []);

  function navigate(index: number) {
    if (index !== active) window.history.pushState(null, '', pages[index].href);
  }

  function start(event: PointerEvent<HTMLAnchorElement>, index: number) {
    if (!event.isPrimary || event.button !== 0) return;
    moved.current = false;
    if (active < 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const { top, height, left, width } = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      top: top - index * height, step: height, center: left + width / 2,
    };
    hold.current = window.setTimeout(() => {
      moved.current = true;
      setPosition(index);
      onPreview(index);
    }, 160);
  }

  function slide(event: PointerEvent<HTMLElement>) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    if (!moved.current && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) return;
    window.clearTimeout(hold.current);
    moved.current = true;
    const offset = (event.clientY - start.top) / start.step;
    const outside = Math.abs(event.clientX - start.center) > 64 || offset < -.5 || offset >= pages.length;
    return outside ? null : Math.max(0, Math.min(pages.length - 1, offset - .5));
  }

  function reset(event: PointerEvent<HTMLElement>, destination: number | null = null) {
    if (drag.current?.id !== event.pointerId) return;
    window.clearTimeout(hold.current);
    drag.current = undefined;
    setPosition(null);
    // Keep the preview in place until Next commits the URL change.
    onPreview(destination === active ? null : destination);
  }

  const { theme, toggleTheme } = useTheme();
  const action = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <nav aria-label="Main" className={styles.rail} data-sliding={position !== null}
      onPointerMove={event => {
        const next = slide(event);
        if (next === undefined) return;
        setPosition(next);
        onPreview(next === null ? null : Math.round(next));
      }}
      onPointerCancel={reset} onLostPointerCapture={reset}
      onPointerUp={event => {
        const next = slide(event);
        const destination = next == null ? null : Math.round(next);
        reset(event, destination);
        if (destination !== null) navigate(destination);
      }}>
      {active >= 0 && <span aria-hidden="true" className={styles.selection}
        style={{ transform: `translateY(${lens * 100}%)`, '--light': `${18 + lens * 31}%` } as CSSProperties} />}
      {pages.map(({ href, label, icon }, index) => (
        <Link key={href} href={href} title={position === null ? label : undefined} aria-label={label}
          aria-current={active === index ? 'page' : undefined}
          style={{ '--proximity': Math.max(0, 1 - Math.abs(lens - index)) } as CSSProperties}
          draggable={false}
          onPointerDown={event => start(event, index)}
          onClick={event => {
            if (active < 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return;
            event.preventDefault();
            // Pointer capture sends the click back to the link where the slide began.
            if (!moved.current || event.detail === 0) navigate(index);
          }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
        </Link>
      ))}
      <button type="button" onClick={toggleTheme} title={action} aria-label={action}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <mask id="crescent" stroke="none">
            <rect width="24" height="24" fill="white" />
            <circle className={styles.shadow} cx="17" cy="7" r="8" fill="black" />
          </mask>
          <circle className={styles.disc} cx="12" cy="12" r="9" fill="currentColor" stroke="none" mask="url(#crescent)" />
          <path className={styles.rays} d="M12 1v3m0 16v3M1 12h3m16 0h3M4.2 4.2l2.1 2.1m11.4 11.4 2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
        </svg>
      </button>
    </nav>
  );
}
