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

const VALID_STYLES: DioramaStyle[] = ['oil', 'watercolor', 'riso', 'pixel', 'mist'];
const VALID_WEATHERS: DioramaWeather[] = ['twilight', 'drizzle'];

export interface DioramaHeaderProps {
  /** Visual treatment: 'oil' | 'watercolor' | 'riso' | 'pixel' | 'mist' */
  style?: DioramaStyle;
  /** Atmospheric mood: 'twilight' | 'drizzle' */
  weather?: DioramaWeather;
  /** Target frame rate (default 30 on desktop, auto-capped at 24 on mobile) */
  fps?: number;
  /** Render only on the homepage ('/') when mounted inside RootLayout */
  homeOnly?: boolean;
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
  style = 'oil',
  weather = 'twilight',
  fps = 30,
  homeOnly = false,
  className = '',
}: DioramaHeaderProps) {
  const pathname = usePathname();
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<DioramaController | null>(null);
  const [ready, setReady] = useState(false);

  const shouldRender = !homeOnly || pathname === '/';

  useEffect(() => {
    if (!shouldRender) return;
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
  }, [shouldRender, style, weather, fps]);

  useEffect(() => {
    controllerRef.current?.setTheme(theme);
  }, [theme]);

  if (!shouldRender) {
    return null;
  }

  return (
    <header
      aria-hidden="true"
      className={[
        'relative w-full overflow-hidden bg-raisin-black border-b border-wenge/40 transition-colors duration-300',
        'h-[min(52vw,210px)] sm:h-[clamp(240px,calc(100vw/3.4),420px)]',
        className,
      ].join(' ')}
    >
      <canvas
        ref={canvasRef}
        className={[
          'block w-full h-full pointer-events-none select-none',
          'transition-opacity duration-1000 ease-out',
          ready ? 'opacity-100' : 'opacity-0',
        ].join(' ')}
      />
    </header>
  );
}
