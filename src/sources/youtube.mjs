// Public channel feed (no API key): the latest 15 uploads, Shorts recognisable by their /shorts/ link.
export const feedUrl = channelId => `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e] ?? m);
const tag = (xml, name) => new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml)?.[1];

export function parseFeed(xml) {
  const videos = [];
  for (const [, entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const id = tag(entry, 'yt:videoId');
    if (!id || !/^[\w-]{11}$/.test(id)) continue;
    const href = /<link rel="alternate" href="([^"]+)"/.exec(entry)?.[1] ?? '';
    const short = href.includes('/shorts/');
    videos.push({
      id,
      title: decode(tag(entry, 'title') ?? '').trim(),
      published: Date.parse(tag(entry, 'published')),
      short,
      url: short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
    });
  }
  return videos.sort((a, b) => b.published - a.published);
}

export async function fetchVideos(channelId, fetchImpl = fetch) {
  const res = await fetchImpl(feedUrl(channelId), { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`youtube feed ${res.status}`);
  return parseFeed(await res.text());
}

// Shorts have a vertical 1080x1920 picture, regular videos a 1280x720 one
export const thumbUrl = (id, short) => `https://i.ytimg.com/vi/${id}/${short ? 'oar2' : 'hq720'}.jpg`;
