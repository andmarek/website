'use client';

import { useState, useEffect } from 'react';
import styles from './Nameplate.module.css';

const phrases = [
  'Software Developer',
  'Runner',
  'Caffeine Connoisseur',
  'Tech Enthusiast',
  'Living in Seattle'
];

export default function Nameplate() {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timeout: number;
    const interval = setInterval(() => {
      setVisible(false);
      timeout = window.setTimeout(() => {
        setIndex((prevIndex) => (prevIndex + 1) % phrases.length);
        setVisible(true);
      }, 300);
    }, 3000);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, []);

  return (
    <div className={styles.nameplate}>
      <h1 className="leading-none tracking-tight">Andrew Marek</h1>
      <p className={`italic leading-tight transition-opacity duration-300 ${visible ? 'opacity-90' : 'opacity-0'}`}>
        {phrases[index]}
      </p>
    </div>
  );
}
