'use client';

import Image from 'next/image';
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

function TrackList({ active }: { active: boolean }) {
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

export default function About({ active }: { active: boolean }) {
  return (
    <main id="about" className={styles.about}>
      <div className={styles.photos} aria-hidden="true" data-active={active}>
        <span />
        <span />
      </div>
      <section className={styles.bio} aria-labelledby="about-heading">
        <h1 id="about-heading">about</h1>
        <p>
          Hey! I’m Andrew, a software engineer living in Seattle, Washington. I’m originally from
          Chicago and made my way out west by way of Iowa, where I studied software engineering at
          Iowa State University (go Cyclones!).
        </p>
        <div className={styles.trail} aria-hidden="true" />
        <p>
          I currently work at Optum, where I build analytics tools that bring transparency to
          billions of healthcare transactions across the United States. I got my start at Principal
          Financial, where I met some really great people and learned the ropes of building software
          as part of a team.
        </p>
        <div className={styles.marathon} aria-hidden="true" />
        <p>
          Outside of work, a lot of my life revolves around endurance sports. I’ve been running
          since middle school, and somewhere along the way it became something I can’t really
          imagine living without. I still love to race and am usually{' '}
          <a href="https://www.strava.com/athletes/16371872">training</a> for something between
          the mile and the marathon. I also dabble in cycling and lifting weights when I can find
          the time.
        </p>
        <p>
          One of my favorite things about living in Seattle is the running community. Shortly after
          moving here, I joined the <a href="https://seattlerunclub.com/">Capitol Hill Running Club</a>,
          and it’s been a big part of what’s made Seattle feel like home. If you’re ever in the area,
          come run with us!
        </p>
        <div className={styles.mirrors} aria-hidden="true" />
        <p>
          I’m also a big fan of music and love catching live shows. If you’re curious what I’ve been
          listening to lately, here are ten songs currently in my rotation.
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
        <TrackList active={active} />
      </section>
    </main>
  );
}
