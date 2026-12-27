'use client';

import { usePathname } from 'next/navigation';
import { useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent as ReactTouchEvent } from 'react';
import NavBar from '../NavBar';
import About from '../About';
import styles from './Scenes.module.css';

const routes = ['/', '/about', '/projects'];

export default function Scenes({ children, projects }: { children: ReactNode; projects: ReactNode }) {
  const active = routes.indexOf(usePathname());
  const [preview, setPreview] = useState<number | null>(null);
  const visible = preview ?? active;
  const viewport = useRef<HTMLDivElement>(null);
  const marketTrack = useRef<HTMLDivElement>(null);
  const projectsTrack = useRef<HTMLDivElement>(null);
  const market = useRef<HTMLDivElement>(null);
  const projectsPanel = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number; last: number; time: number; speed: number; direction: number }>();

  function reset() {
    gesture.current = undefined;
    marketTrack.current?.removeAttribute('style');
    projectsTrack.current?.removeAttribute('style');
  }

  function scrollToTop(index: number) {
    if (index === 1 && market.current) market.current.scrollTop = 0;
    if (index === 2 && projectsPanel.current) projectsPanel.current.scrollTop = 0;
  }

  // Preview the destination without disturbing the current page's scroll.
  useLayoutEffect(() => {
    if (preview !== null && preview !== active) scrollToTop(preview);
  }, [preview, active]);

  // Keep the dragged position until the new destination is committed.
  useLayoutEffect(() => {
    reset();
    setPreview(null);
    scrollToTop(active);
    const element = viewport.current;
    if (!element) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');

    function move(event: TouchEvent) {
      const drag = gesture.current;
      if (!drag) return;
      const { clientX, clientY } = event.touches[0];
      const direction = drag.direction || Math.sign(drag.y - clientY);
      if (!direction) return;
      drag.direction = direction;
      const touchesProjects = active === 2 || (active === 1 && direction > 0);
      const track = touchesProjects ? projectsTrack.current : marketTrack.current;
      if (!track) return;
      const distance = (drag.y - clientY) * direction;
      if (distance < 0 || Math.abs(clientX - drag.x) > Math.max(8, distance)) return reset();
      if (event.cancelable) event.preventDefault();
      drag.speed = (direction * (drag.last - clientY)) / Math.max(1, event.timeStamp - drag.time);
      drag.last = clientY;
      drag.time = event.timeStamp;
      if (reduced.matches) return;
      const progress = Math.min(1, distance / (track.clientHeight * 0.72));
      track.style.setProperty('--duration', '0ms');
      track.style.setProperty('--blend', String(direction < 0 ? 1 - progress : progress));
    }
    element.addEventListener('touchmove', move, { passive: false });
    return () => element.removeEventListener('touchmove', move);
  }, [active]);

  function begin(event: ReactTouchEvent) {
    if (event.touches.length !== 1 || window.visualViewport?.scale !== 1) return reset();
    // Only a fresh swipe out of a scroll boundary changes scenes.
    const panel = active === 1 ? market.current : projectsPanel.current;
    const back = active > 0 && panel && panel.scrollTop <= 0;
    const next = active === 0 || (active === 1 && panel && panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 1);
    if (!back && !next) return reset();
    if (active !== 1 && market.current) market.current.scrollTop = 0;
    if (active !== 2 && projectsPanel.current) projectsPanel.current.scrollTop = 0;
    const { clientX: x, clientY: y } = event.touches[0];
    gesture.current = { x, y, last: y, time: event.timeStamp, speed: 0, direction: back ? (next ? 0 : -1) : 1 };
  }

  function release(event: ReactTouchEvent) {
    const drag = gesture.current;
    if (!drag || !viewport.current) return;
    const { direction } = drag;
    const { clientX, clientY } = event.changedTouches[0];
    const distance = (drag.y - clientY) * direction;
    const speed = event.timeStamp - drag.time < 80 ? drag.speed : 0;
    // A flick needs less travel than a deliberate drag. A reversal cancels it.
    if (
      distance > Math.max(30, Math.abs(clientX - drag.x)) &&
      speed > -0.4 &&
      (speed > 0.55 || distance > viewport.current.clientHeight * 0.18)
    ) {
      window.history.pushState(null, '', routes[active + direction]);
      return;
    }
    reset();
  }

  return (
    <>
      <NavBar active={active} onPreview={setPreview} />
      <div ref={viewport} className={styles.viewport} data-preview={preview !== null}
        onTouchStart={begin} onTouchEnd={release} onTouchCancel={reset}>
        <div ref={marketTrack} className={styles.track} data-visible={visible > 0}>
          <div className={styles.skyline} {...{ inert: active !== 0 }}>
            {children}
          </div>
          <div ref={market} className={styles.panel} {...{ inert: active !== 1 }}>
            <About active={active === 1 || preview === 1} />
          </div>
        </div>
        <div ref={projectsTrack} className={styles.track} data-visible={visible === 2} {...{ inert: active !== 2 }}>
          <div ref={projectsPanel} className={styles.panel}>{projects}</div>
        </div>
      </div>
    </>
  );
}
