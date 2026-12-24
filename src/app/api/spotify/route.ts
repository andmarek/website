import axios from 'axios';
import { playlistId, playlistUrl } from '../../../components/About/playlist';

const PLAYLIST_CACHE_TTL_MS = 10 * 60 * 1000;
const TOKEN_EXPIRY_BUFFER_MS = 60 * 1000;

let cachedAccessToken: { token: string; expiresAt: number } | null = null;
let cachedPlaylist: { data: unknown; expiresAt: number } | null = null;

const getAccessToken = async () => {
  const now = Date.now();

  if (cachedAccessToken && cachedAccessToken.expiresAt > now) {
    return cachedAccessToken.token;
  }

  const tokenResponse = await axios.post(
    'https://accounts.spotify.com/api/token',
    'grant_type=client_credentials',
    {
      timeout: 4000,
      headers: {
        Authorization:
          'Basic ' +
          Buffer.from(process.env.SPOTIFY_CLIENT_ID + ':' + process.env.SPOTIFY_CLIENT_SECRET).toString(
            'base64',
          ),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    },
  );

  cachedAccessToken = {
    token: tokenResponse.data.access_token,
    expiresAt: now + tokenResponse.data.expires_in * 1000 - TOKEN_EXPIRY_BUFFER_MS,
  };

  return cachedAccessToken.token;
};

async function fetchPlaylist() {
  const accessToken = await getAccessToken();
  const playlistResponse = await axios.get(
    `https://api.spotify.com/v1/playlists/${playlistId}/tracks?fields=items(track(id,name,external_urls,artists(name,external_urls),album(images)))`,
    {
      timeout: 4000,
      headers: {
        Authorization: 'Bearer ' + accessToken,
      },
    },
  );

  return playlistResponse.data;
}

// Spotify's public playlist page includes the displayed credits and covers.
// Keep this fallback isolated: its markup isn't a stable Web API contract.
async function fetchPublicPlaylist() {
  const response = await fetch(playlistUrl, { signal: AbortSignal.timeout(5000), cache: 'no-store' });
  if (!response.ok) throw new Error('Playlist unavailable');
  const html = await response.text();
  const encoded = html.match(/<script id="initialState"[^>]*>([^<]+)</)?.[1];
  if (!encoded) throw new Error('Missing playlist metadata');
  const state = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  const entries = state.entities.items[`spotify:playlist:${playlistId}`].content.items;
  const items = [];
  for (const entry of entries) {
    const data = entry?.itemV3?.data;
    const id = data?.uri?.match(/^spotify:track:([a-zA-Z0-9]{22})$/)?.[1];
    const name = data?.identityTrait?.name;
    if (!id || !name) continue;
    const artists = data.identityTrait.contributors?.items ?? [];
    const covers = data.visualIdentityTrait?.squareCoverImage?.image?.data?.sources ?? [];
    items.push({
      track: {
        id,
        name,
        external_urls: { spotify: `https://open.spotify.com/track/${id}` },
        artists: artists.map((artist: { name: string }) => ({ name: artist.name })),
        album: {
          images: covers.map((cover: { url: string; maxWidth: number; maxHeight: number }) => ({
            url: cover.url,
            width: cover.maxWidth,
            height: cover.maxHeight,
          })),
        },
      },
    });
  }
  if (!items.length) throw new Error('No public tracks');
  return { items };
}

export async function GET() {
  if (cachedPlaylist && cachedPlaylist.expiresAt > Date.now()) {
    return Response.json(cachedPlaylist.data);
  }
  try {
    const configured = process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET;
    const playlist = configured ? await fetchPlaylist().catch(() => null) : null;
    const data = Array.isArray(playlist?.items) ? playlist : await fetchPublicPlaylist();
    cachedPlaylist = { data, expiresAt: Date.now() + PLAYLIST_CACHE_TTL_MS };
    return Response.json(data);
  } catch {
    if (cachedPlaylist) return Response.json(cachedPlaylist.data);
    return Response.json({ error: 'Failed to fetch Spotify playlist.' }, { status: 502 });
  }
}
