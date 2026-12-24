'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from '../ThemeProvider';
import styles from './NavBar.module.css';

const pages = [
  { href: '/', label: 'Home', icon: 'M3 10 12 2.5 21 10v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z' },
  { href: '/about', label: 'About', icon: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0Z' },
  { href: '/projects', label: 'Projects', icon: 'M2 7V6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM2 10h20' },
];

export default function NavBar() {
  const pathname = usePathname();
  const active = pages.findIndex(page => page.href === pathname);

  const { theme, toggleTheme } = useTheme();
  const action = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <nav aria-label="Main" className={styles.rail}>
      {active >= 0 && <span aria-hidden="true" className={styles.selection}
        style={{ transform: `translateY(${active * 100}%)` }} />}
      {pages.map(({ href, label, icon }, index) => (
        <Link key={href} href={href} title={label} aria-label={label}
          aria-current={active === index ? 'page' : undefined}
          onClick={event => {
            if (active < 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return;
            event.preventDefault();
            if (active !== index) window.history.pushState(null, '', href);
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
