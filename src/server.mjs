import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as defaultConfig } from './config.mjs';
import { cached } from './cache.mjs';
import { renderHome, renderLegal, renderNotFound, renderAmongUs } from './render.mjs';
import { upcoming, scheduleUrl } from './sources/schedule.mjs';
import { fetchVideos, parseFeed, thumbUrl } from './sources/youtube.mjs';
import { createTwitch } from './sources/twitch.mjs';
import { fetchInvite } from './sources/discord.mjs';
import { ping } from './sources/mcping.mjs';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const FIXTURES = fileURLToPath(new URL('../test/fixtures/', import.meta.url));
const MIN = 60_000;

const TYPES = {
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

const SECURITY = {
  'content-security-policy': "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'strict-transport-security': 'max-age=63072000', // no includeSubDomains: some raindancer118.de subdomains are not web servers
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
};

function createSources(cfg, fetchImpl, log) {
  if (cfg.offline) {
    const read = f => existsSync(FIXTURES + f) ? readFileSync(FIXTURES + f, 'utf8') : '';
    const ics = read('twitch-schedule.ics');
    const videos = parseFeed(read('youtube-feed.xml'));
    return {
      ics: async () => ics, live: async () => ({ live: false }), videos: async () => videos,
      clips: async () => [], server: async () => ({ online: true }), discord: async () => null,
    };
  }
  const twitch = createTwitch({ ...cfg.twitch, fetch: fetchImpl });
  const get = async url => {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`${url} ${res.status}`);
    return res.text();
  };
  const opt = fallback => ({ fallback, log });
  return {
    ics: cached(() => get(scheduleUrl(cfg.twitch.broadcasterId)), 10 * MIN, opt('')),
    live: twitch ? cached(() => twitch.live(), MIN, opt(null)) : async () => null,
    videos: cached(() => fetchVideos(cfg.youtube.channelId, fetchImpl), 30 * MIN, opt([])),
    clips: twitch ? cached(() => twitch.clips(), 30 * MIN, opt([])) : async () => [],
    server: cached(() => ping(cfg.minecraft.host), MIN, opt(null)),
    discord: cfg.discord.invite ? cached(() => fetchInvite(cfg.discord.invite, fetchImpl), 30 * MIN, opt(null)) : async () => null,
  };
}

// Thumbnails are fetched by this server so visitors never talk to YouTube/Twitch; only ids currently on the page.
function createThumbs(fetchImpl, max = 60) {
  const store = new Map();
  return async (key, url) => {
    if (store.has(key)) return store.get(key);
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok || !/^image\/(jpeg|webp|png)/.test(res.headers.get('content-type') ?? '')) return null;
    const img = { type: res.headers.get('content-type'), body: Buffer.from(await res.arrayBuffer()) };
    store.set(key, img);
    if (store.size > max) store.delete(store.keys().next().value);
    return img;
  };
}

export async function startServer(cfg = defaultConfig, { fetch: fetchImpl = fetch, quiet = false } = {}) {
  const log = quiet ? () => {} : err => console.error(new Date().toISOString(), err.message);
  const src = createSources(cfg, fetchImpl, log);
  const thumbs = createThumbs(fetchImpl);

  async function data() {
    const [ics, live, videos, clips, server, discord] = await Promise.all([src.ics(), src.live(), src.videos(), src.clips(), src.server(), src.discord()]);
    const now = Date.now();
    let schedule = [];
    try { schedule = upcoming(ics, now); } catch (err) { log(err); }
    return { now, live, schedule, videos: videos ?? [], clips: clips ?? [], server, discord };
  }

  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { ...SECURITY, ...headers });
    res.end(res.req.method === 'HEAD' ? undefined : body);
  };
  const html = (res, status, body) => send(res, status, body, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });

  async function serveStatic(res, path, query) {
    const file = normalize(join(PUBLIC, path));
    if (!file.startsWith(PUBLIC) || file.endsWith(sep)) return false;
    let body;
    try { body = await readFile(file); } catch { return false; }
    const versioned = query.has('v') || path.startsWith('/fonts/');
    send(res, 200, body, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
    });
    return true;
  }

  async function handle(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed', { allow: 'GET, HEAD', 'content-type': 'text/plain' });
    let url;
    try { url = new URL(req.url, 'http://x'); } catch { return send(res, 400, 'bad request', { 'content-type': 'text/plain' }); }
    const path = decodeURIComponent(url.pathname);

    if (path === '/') return html(res, 200, renderHome(await data(), cfg));
    if (path === '/healthz') return send(res, 200, 'ok', { 'content-type': 'text/plain', 'cache-control': 'no-store' });
    if (path === '/among-us') return html(res, 200, renderAmongUs(cfg));
    if (path === '/imprint' || path === '/privacy') return html(res, 200, renderLegal(path.slice(1), cfg));
    if (path === '/schedule.ics') {
      const ics = await src.ics();
      if (!ics) return send(res, 503, 'schedule unavailable', { 'content-type': 'text/plain', 'retry-after': '600' });
      return send(res, 200, ics, { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'inline; filename="raindancer118.ics"', 'cache-control': 'public, max-age=600' });
    }
    if (path === '/robots.txt') return send(res, 200, `User-agent: *\nAllow: /\nSitemap: ${cfg.siteUrl}/sitemap.xml\n`, { 'content-type': 'text/plain' });
    if (path === '/sitemap.xml') {
      const locs = ['/', '/among-us', '/imprint', '/privacy'].map(p => `<url><loc>${cfg.siteUrl}${p}</loc></url>`).join('');
      return send(res, 200, `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locs}</urlset>`, { 'content-type': 'application/xml' });
    }

    const thumb = /^\/img\/(yt|clip)\/([\w-]{1,100})\.jpg$/.exec(path);
    if (thumb) {
      const [, kind, id] = thumb;
      const upstream = kind === 'yt'
        ? (v => v && thumbUrl(v.id, v.short))(((await src.videos()) ?? []).find(v => v.id === id))
        : ((await src.clips()) ?? []).find(c => c.id === id)?.thumb;
      const img = upstream && await thumbs(`${kind}:${id}`, upstream).catch(err => (log(err), null));
      if (img) return send(res, 200, img.body, { 'content-type': img.type, 'cache-control': 'public, max-age=86400' });
      return send(res, 404, 'not found', { 'content-type': 'text/plain' });
    }

    if (/^\/(assets|fonts|art)\//.test(path) && await serveStatic(res, path, url.searchParams)) return;
    return html(res, 404, renderNotFound(cfg));
  }

  const server = createServer((req, res) => {
    handle(req, res).catch(err => {
      log(err);
      if (!res.headersSent) send(res, 500, 'internal error', { 'content-type': 'text/plain' });
      else res.end();
    });
  });
  server.requestTimeout = 15_000;
  await new Promise(r => server.listen(cfg.port, '0.0.0.0', r));
  if (!quiet) console.log(`raindancer118.de listening on :${server.address().port}${cfg.offline ? ' (offline fixtures)' : ''}`);
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await startServer();
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
}
