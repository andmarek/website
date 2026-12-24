import type { Viewport } from 'next';
import Link from 'next/link';
import About from '../components/About';
import Projects from '../components/Projects';
import Scenes from '../components/Scenes';
import DioramaHeader from '../components/DioramaHeader';
import Nameplate from '../components/Hero/Nameplate';
import styles from '../components/Hero/Nameplate.module.css';

export const viewport: Viewport = { viewportFit: 'cover' };

const profiles = [
  ['github', 'https://github.com/andmarek'],
  ['twitter', 'https://twitter.com/AndrewMarek'],
  ['strava', 'https://www.strava.com/athletes/16371872'],
  ['linkedin', 'https://www.linkedin.com/in/andmarek/'],
];

export default function Home() {
  return (
    <Scenes about={<About />} projects={<Projects />}>
      <main id="home" className={styles.scene}>
        <DioramaHeader style="panorama">
          <Nameplate />
          <div className={styles.profiles}>
            {profiles.map(([label, href]) => (
              <Link key={label} href={href} target="_blank" rel="noopener noreferrer">
                {label}
              </Link>
            ))}
          </div>
        </DioramaHeader>
      </main>
    </Scenes>
  );
}
