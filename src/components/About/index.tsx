'use client';

import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useRef, useState } from 'react';
import useSWR from 'swr';
import { playlistUrl } from './playlist';
import styles from './About.module.css';

type Track = {
  id: string;
  name: string;
  artists: { name: string }[];
  album?: { images: { url: string; width: number }[] };
};

async function fetchTracks(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Playlist unavailable');
  const { items }: { items: { track: Track | null }[] } = await response.json();
  return items.flatMap(({ track }) => (track?.id && track.name ? [track] : []));
}

function TrackList() {
  const active = usePathname() === '/about';
  const { data, error } = useSWR(active ? '/api/spotify' : null, fetchTracks, {
    // Keep the cards in place while dissolving out of a scrolled playlist.
    keepPreviousData: true,
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });

  if (!data)
    return (
      <p role="status">
        {error ? 'The track list is unavailable right now.' : 'Loading tracks…'}
      </p>
    );
  if (!data.length) return <p>No tracks in rotation right now.</p>;

  return <TrackCards tracks={data} />;
}

function TrackCards({ tracks }: { tracks: Track[] }) {
  const strip = useRef<HTMLOListElement>(null);
  const [current, setCurrent] = useState(0);

  function show(index: number) {
    const list = strip.current;
    const card = list?.children[index];
    if (card instanceof HTMLElement) list?.scrollTo({ left: card.offsetLeft });
  }

  return (
    <>
      <ol
        ref={strip}
        className={styles.tracks}
        aria-label="Current 10 tracks"
        onScroll={({ currentTarget: list }) => {
          const range = list.scrollWidth - list.clientWidth;
          if (range) setCurrent(Math.round((list.scrollLeft / range) * (tracks.length - 1)));
        }}
      >
        {tracks.map((track, index) => {
          const images = track.album?.images;
          const cover = images?.find((image) => image.width === 300) ?? images?.[0];
          return (
            <li key={`${track.id}-${index}`}>
              <a
                href={`https://open.spotify.com/track/${track.id}`}
                target="_blank"
                rel="noopener noreferrer"
                onFocus={() => show(index)}
              >
                <span className={styles.cover} aria-hidden="true">
                  {cover?.url && <Image unoptimized src={cover.url} width={300} height={300} alt="" />}
                </span>
                {track.name}
                <small>{track.artists?.map((artist) => artist.name).join(', ')}</small>
              </a>
            </li>
          );
        })}
      </ol>
      {tracks.length > 1 && (
        <div className={styles.positions}>
          {tracks.map((track, index) => (
            <button
              key={`${track.id}-${index}`}
              type="button"
              aria-label={`Show ${track.name}`}
              aria-current={current === index ? 'true' : undefined}
              onClick={() => show(index)}
            />
          ))}
        </div>
      )}
    </>
  );
}

export default function About() {
  return (
    <main id="about" className={styles.market}>
      <section className={styles.bio} aria-labelledby="about-heading">
        <h1 id="about-heading">about</h1>
        <p>
          I’m Andrew, a software engineer living in Seattle. At Optum, I build analytics tools for
          healthcare support engineers.
        </p>
        <p>
          I’m from Chicago and spent a few years in Iowa, where I earned my degree in software
          engineering at Iowa State University.
        </p>
        <p>
          I run long-distance races and love following the sport. You can follow my training on{' '}
          <a href="https://www.strava.com/athletes/16371872">Strava</a>.
        </p>
      </section>
      <section className={styles.playlist} aria-labelledby="playlist-heading">
        <div className={styles.heading}>
          <h2 id="playlist-heading">current 10</h2>
          <a
            href={playlistUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open Current 10 on Spotify"
          >
            Spotify
          </a>
        </div>
        <p>The songs I keep coming back to lately.</p>
        <TrackList />
      </section>
    </main>
  );
}
