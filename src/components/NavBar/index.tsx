'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { useTheme } from '../ThemeProvider';
import styles from './NavBar.module.css';

const pages = [
  { href: '/', label: 'Home', outline: 'M2 20L11 4Q12 2 13 4L22 20Z', detail: 'M7 12L11 14L14 11L17 12M12 20V17' },
  { href: '/about', label: 'About', outline: 'M3 11C3 5 6 2.5 12 2.5S21 5 21 11V13C21 19 18 21.5 12 21.5S3 19 3 13Z', detail: 'M8.5 9.5V11M15.5 9.5V11M9 15Q12 18 15 15' },
  { href: '/projects', label: 'Projects', outline: 'M12 2L21 7V17L12 22L3 17V7Z', detail: 'M3 7L12 12L21 7M12 12V22M7.5 4.5L16.5 9.5' },
];

// Sample each contour once. Bending the strokes directly also works on Safari,
// where a displacement filter can't reliably sample the backdrop.
function sampleIcons() {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  function sample(contour: string) {
    path.setAttribute('d', contour);
    const length = path.getTotalLength();
    const steps = Math.ceil(length * 2);
    return Array.from({ length: steps + 1 }, (_, i) => path.getPointAtLength(length * i / steps));
  }
  return pages.map(({ outline, detail }) => ({
    outline: [sample(outline)],
    detail: detail.split(/(?=M)/).map(sample),
  }));
}

function refract(contours: DOMPoint[][], offset: number, stretch: number, horizontal: boolean) {
  // Map the moving 55px lens into the 24-unit viewBox of each 22px icon.
  const center = 12 + offset * 24 / 22;
  const along = 30 * (1 + .12 * stretch);
  const across = 30 * (1 - .08 * stretch);
  return contours.map(points => 'M' + points.map(({ x, y }) => {
    const dx = x - (horizontal ? center : 12);
    const dy = y - (horizontal ? 12 : center);
    const radius = Math.hypot((horizontal ? dx : dy) / along, (horizontal ? dy : dx) / across);
    // Magnify the center and compress the outer ring back to its original boundary.
    const bend = .29 * Math.max(0, 1 - radius ** 4) ** 2;
    return `${(x + dx * bend).toFixed(2)} ${(y + dy * bend).toFixed(2)}`;
  }).join(' ')).join('');
}

export default function NavBar({ active, onPreview }: {
  active: number;
  onPreview: (index: number | null) => void;
}) {
  const contours = useRef<ReturnType<typeof sampleIcons>>();
  const drag = useRef<{
    id: number; x: number; y: number; time: number;
    horizontal: boolean; origin: number; step: number; center: number;
  }>();
  const hold = useRef<number>();
  const settle = useRef<number>();
  const moved = useRef(false);
  const [position, setPosition] = useState<number | null>(null);
  const [stretch, setStretch] = useState(0);
  // Pull the lens gently toward each icon without delaying the pointer.
  const lens = position === null ? active : position - .05 * Math.sin(2 * Math.PI * position);

  useEffect(() => () => {
    window.clearTimeout(hold.current);
    window.clearTimeout(settle.current);
  }, []);

  function navigate(index: number) {
    if (index !== active) window.history.pushState(null, '', pages[index].href);
  }

  function start(event: PointerEvent<HTMLAnchorElement>, index: number) {
    if (!event.isPrimary || event.button !== 0) return;
    moved.current = false;
    if (active < 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) contours.current = undefined;
    else contours.current ??= sampleIcons();
    const { top, height, left, width } = event.currentTarget.getBoundingClientRect();
    const rail = event.currentTarget.parentElement!;
    const horizontal = rail.offsetWidth > rail.offsetHeight;
    const step = horizontal ? width : height;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
      horizontal, step, origin: (horizontal ? left : top) - index * step,
      center: horizontal ? top + height / 2 : left + width / 2,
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
    const offset = ((start.horizontal ? event.clientX : event.clientY) - start.origin) / start.step;
    const cross = start.horizontal ? event.clientY : event.clientX;
    const outside = Math.abs(cross - start.center) > 64 || offset < -.5 || offset >= pages.length;
    return outside ? null : Math.max(0, Math.min(pages.length - 1, offset - .5));
  }

  function reset(event: PointerEvent<HTMLElement>, destination: number | null = null) {
    if (drag.current?.id !== event.pointerId) return;
    window.clearTimeout(hold.current);
    window.clearTimeout(settle.current);
    setStretch(0);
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
        const previous = drag.current;
        if (next === undefined || !previous) return;
        const delta = previous.horizontal ? event.clientX - previous.x : event.clientY - previous.y;
        const speed = Math.abs(delta) / Math.max(8, event.timeStamp - previous.time);
        previous.x = event.clientX;
        previous.y = event.clientY;
        previous.time = event.timeStamp;
        setStretch(Math.min(1, speed));
        window.clearTimeout(settle.current);
        settle.current = window.setTimeout(() => setStretch(0), 65);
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
        style={{ '--offset': `${lens * 100}%`, '--light': `${18 + lens * 31}%`, '--stretch': stretch } as CSSProperties} />}
      {pages.map(({ href, label, outline, detail }, index) => {
        const offset = lens - index;
        const shape = position !== null && Math.abs(offset) < 1 && contours.current?.[index];
        const distance = offset * (drag.current?.step ?? 0);
        const horizontal = drag.current?.horizontal ?? false;
        return (
          <Link key={href} href={href} title={position === null ? label : undefined} aria-label={label}
            aria-current={active === index ? 'page' : undefined}
            data-filled={Math.round(lens) === index}
            draggable={false}
            onPointerDown={event => start(event, index)}
            onClick={event => {
              if (active < 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return;
              event.preventDefault();
              // Pointer capture sends the click back to the link where the slide began.
              if (!moved.current || event.detail === 0) navigate(index);
            }}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={shape ? refract(shape.outline, distance, stretch, horizontal) : outline} />
              <path className={styles.detail} d={shape ? refract(shape.detail, distance, stretch, horizontal) : detail} />
            </svg>
          </Link>
        );
      })}
      <button type="button" onClick={toggleTheme} title={action} aria-label={action}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path className={styles.sunrise} d="M2 16H22M6 20H18M6 16A6 6 0 0 1 18 16M12 3V6M3.5 7L5.5 9M20.5 7L18.5 9" />
          <path className={styles.moon} d="M20 15A9 9 0 0 1 9 4A9 9 0 1 0 20 15ZM17 2V9M13.5 5.5H20.5" />
        </svg>
      </button>
    </nav>
  );
}
