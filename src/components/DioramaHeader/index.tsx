'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useTheme } from '../ThemeProvider';
import {
  mountDioramaHeader,
  type DioramaController,
  type DioramaStyle,
  type DioramaWeather,
} from './diorama';

const STYLE_LABELS: Record<DioramaStyle, string> = {
  panorama: 'Elliott Bay',
  kerry: 'Kerry Park',
  alki: 'Alki',
  woodblock: 'Woodblock',
  etching: 'Engraving',
  pointillist: 'Divisionist',
  oil: 'Oil',
  watercolor: 'Watercolor',
  riso: 'Risograph',
  pixel: 'Pixel',
  mist: 'Mist',
};
const VALID_STYLES = Object.keys(STYLE_LABELS) as DioramaStyle[];
const VALID_WEATHERS: DioramaWeather[] = ['twilight', 'drizzle'];

export interface DioramaHeaderProps {
  children?: React.ReactNode;
  /** Visual treatment; see STYLE_LABELS for the list */
  style?: DioramaStyle;
  /** Atmospheric mood: 'twilight' | 'drizzle' */
  weather?: DioramaWeather;
  /** Target frame rate (default 30 on desktop, auto-capped at 24 on mobile) */
  fps?: number;
  /** Show prev/next buttons for flipping through styles (for previewing) */
  showStyleSwitcher?: boolean;
  /** Optional extra Tailwind classes on the outer <header> */
  className?: string;
}

/**
 * Puget Dusk / Puget Morning — Ambient panoramic diorama header for andmarek.com.
 *
 * Automatically syncs with the site's dark/light theme switcher and supports
 * optional URL overrides for previewing styles live:
 *   ?style=oil|watercolor|riso|pixel|mist&weather=twilight|drizzle
 */
export default function DioramaHeader({
  children,
  style = 'oil',
  weather = 'twilight',
  fps = 30,
  showStyleSwitcher = false,
  className = '',
}: DioramaHeaderProps) {
  const { theme } = useTheme();
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<DioramaController | null>(null);
  const [ready, setReady] = useState(false);
  const [activeStyle, setActiveStyle] = useState<DioramaStyle>(style);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let resolvedStyle = style;
    let resolvedWeather = weather;

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const qStyle = params.get('style') as DioramaStyle | null;
      const qWeather = params.get('weather') as DioramaWeather | null;
      if (qStyle && VALID_STYLES.indexOf(qStyle) !== -1) {
        resolvedStyle = qStyle;
      }
      if (qWeather && VALID_WEATHERS.indexOf(qWeather) !== -1) {
        resolvedWeather = qWeather;
      }
    }

    const initialTheme =
      document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';

    const controller = mountDioramaHeader(canvas, {
      style: resolvedStyle,
      weather: resolvedWeather,
      theme: initialTheme,
      fps,
    });
    controllerRef.current = controller;
    setActiveStyle(resolvedStyle);

    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setReady(true));
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      controller.destroy();
      controllerRef.current = null;
      setReady(false);
    };
  }, [style, weather, fps]);

  useEffect(() => {
    // The pre-paint theme can differ from React's initial dark default.
    if (document.documentElement.dataset.theme === theme) controllerRef.current?.setTheme(theme);
  }, [theme]);

  // The skyline stays behind the market so a reverse swipe can reveal it immediately.
  useEffect(() => {
    controllerRef.current?.setPaused(pathname !== '/');
  }, [pathname]);

  const step = (dir: 1 | -1) => {
    const i = VALID_STYLES.indexOf(activeStyle);
    const next = VALID_STYLES[(i + dir + VALID_STYLES.length) % VALID_STYLES.length];
    controllerRef.current?.setStyle(next);
    setActiveStyle(next);
    const url = new URL(window.location.href);
    url.searchParams.set('style', next);
    window.history.replaceState(null, '', url);
  };
  const arrow =
    'w-7 h-7 inline-flex items-center justify-center rounded-full text-[#f3e6d4] hover:bg-white/15 transition-colors';

  return (
    <header
      className={[
        'relative w-full overflow-hidden transition-colors duration-300',
        activeStyle === 'panorama'
          ? 'panorama h-[100lvh] min-h-[17rem]'
          : 'bg-raisin-black h-[min(52vw,210px)] sm:h-[clamp(240px,calc(100vw/3.4),420px)]',
        activeStyle !== 'panorama' && activeStyle !== 'kerry' ? 'border-b border-wenge/40' : '',
        className,
      ].join(' ')}
    >
      <canvas
        aria-hidden="true"
        ref={canvasRef}
        className={[
          'block w-full h-full pointer-events-none select-none',
          'motion-safe:transition-opacity duration-300 ease-out',
          ready ? 'opacity-100' : 'opacity-0',
        ].join(' ')}
      />
      {children}
      {showStyleSwitcher && (
        <div className="absolute right-3 bottom-3 sm:right-5 sm:bottom-5 flex items-center gap-1 rounded-full bg-[rgba(22,21,31,0.62)] backdrop-blur-md px-1 py-1 font-mono text-xs text-[#f3e6d4] shadow-lg">
          <button type="button" className={arrow} onClick={() => step(-1)} aria-label="Previous style">
            ‹
          </button>
          <span className="min-w-[7.5rem] text-center tracking-wide" aria-live="polite">
            {STYLE_LABELS[activeStyle]}
            <span className="opacity-60">
              {' '}
              {VALID_STYLES.indexOf(activeStyle) + 1}/{VALID_STYLES.length}
            </span>
          </span>
          <button type="button" className={arrow} onClick={() => step(1)} aria-label="Next style">
            ›
          </button>
        </div>
      )}
    </header>
  );
}
