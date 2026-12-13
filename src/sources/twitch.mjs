// Helix with an app access token (client credentials): live state and the channel's clips.
const CLIP_ID = /^[\w-]{1,100}$/;
const THUMB_HOST = 'static-cdn.jtvnw.net';

// clips inherit the stream title, often ending in "|| !discord !socials"
const cleanTitle = t => {
  const s = String(t ?? '').trim();
  return s.replace(/(\s*(\|\||[|·•-]))?(\s+![a-z]\w*)+$/i, '').trim() || s;
};

export function toClip(c) {
  if (!c?.id || !CLIP_ID.test(c.id)) return null;
  let thumb = null;
  try { if (new URL(c.thumbnail_url).hostname === THUMB_HOST) thumb = c.thumbnail_url; } catch { /* no thumbnail */ }
  return {
    id: c.id,
    url: `https://clips.twitch.tv/${c.id}`,
    title: cleanTitle(c.title),
    by: c.creator_name ?? '',
    views: Number(c.view_count) || 0,
    seconds: Math.round(Number(c.duration) || 0),
    created: Date.parse(c.created_at),
    thumb,
  };
}

export function createTwitch({ clientId, clientSecret, broadcasterId, fetch: fetchImpl = fetch, now = Date.now }) {
  if (!clientId || !clientSecret) return null;
  let token = null, expires = 0;

  async function appToken() {
    if (token && now() < expires - 60_000) return token;
    const body = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: 'client_credentials' });
    const res = await fetchImpl('https://id.twitch.tv/oauth2/token', { method: 'POST', body, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`twitch token ${res.status}`);
    const j = await res.json();
    token = j.access_token;
    expires = now() + j.expires_in * 1000;
    return token;
  }

  async function helix(path, params) {
    const url = `https://api.twitch.tv/helix/${path}?${new URLSearchParams(params)}`;
    const res = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${await appToken()}`, 'Client-Id': clientId },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 401) token = null;
    if (!res.ok) throw new Error(`twitch ${path} ${res.status}`);
    return (await res.json()).data ?? [];
  }

  return {
    async live() {
      const [s] = await helix('streams', { user_id: broadcasterId });
      return s ? { live: true, title: s.title, game: s.game_name, since: Date.parse(s.started_at) } : { live: false };
    },
    // most watched clips of the last 90 days; Helix sorts by views within the window
    async clips(first = 12) {
      // ended_at is required in practice: without it Helix only searches one week after started_at
      const t = now();
      const data = await helix('clips', {
        broadcaster_id: broadcasterId, first,
        started_at: new Date(t - 90 * 86_400_000).toISOString(), ended_at: new Date(t).toISOString(),
      });
      return data.map(toClip).filter(Boolean).sort((a, b) => b.views - a.views);
    },
  };
}
