import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../src/server.mjs';
import { config } from '../src/config.mjs';

let srv, base;
const upstream = [];
const fakeFetch = async url => {
  upstream.push(String(url));
  if (String(url).startsWith('https://i.ytimg.com/vi/04RQK3WDUGM/')) return new Response(new Uint8Array([0xff, 0xd8, 0xff]), { headers: { 'content-type': 'image/jpeg' } });
  return new Response('nope', { status: 404 });
};

before(async () => {
  srv = await startServer({ ...config, port: 0, offline: true }, { fetch: fakeFetch, quiet: true });
  base = `http://127.0.0.1:${srv.address().port}`;
});
after(() => srv.close());

test('home renders with security headers and real fixture data', async () => {
  const res = await fetch(base + '/');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html; charset=utf-8/);
  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(csp, /unsafe-inline/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(res.headers.get('strict-transport-security'));
  const html = await res.text();
  assert.match(html, /15 zombies left/);
  assert.match(html, /Schedule/);
});

test('health check', async () => {
  const res = await fetch(base + '/healthz');
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'ok');
});

test('calendar feed is served from here as text/calendar', async () => {
  const res = await fetch(base + '/schedule.ics');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/calendar/);
  assert.match(await res.text(), /BEGIN:VCALENDAR/);
});

test('thumbnail proxy: only ids that are on the page, nothing else', async () => {
  const ok = await fetch(base + '/img/yt/04RQK3WDUGM.jpg');
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'image/jpeg');
  await ok.arrayBuffer();
  const again = await fetch(base + '/img/yt/04RQK3WDUGM.jpg');
  await again.arrayBuffer();
  assert.equal(upstream.filter(u => u.includes('04RQK3WDUGM')).length, 1, 'cached after the first request');
  for (const p of ['/img/yt/dQw4w9WgXcQ.jpg', '/img/yt/..%2F..%2Fetc.jpg', '/img/clip/unknown.jpg']) {
    assert.equal((await fetch(base + p)).status, 404, p);
  }
});

test('static assets with long caching, no traversal', async () => {
  const css = await fetch(base + '/assets/site.css?v=1');
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type'), /text\/css/);
  assert.match(css.headers.get('cache-control'), /immutable/);
  const font = await fetch(base + '/fonts/barlow-700.woff2');
  assert.equal(font.headers.get('content-type'), 'font/woff2');
  for (const p of ['/assets/../src/server.mjs', '/assets/%2e%2e/src/server.mjs', '/fonts/../../package.json']) {
    assert.equal((await fetch(base + p)).status, 404, p);
  }
});

test('legal pages, 404 page, robots and sitemap', async () => {
  assert.equal((await fetch(base + '/imprint')).status, 200);
  assert.equal((await fetch(base + '/privacy')).status, 200);
  const nf = await fetch(base + '/does-not-exist');
  assert.equal(nf.status, 404);
  assert.match(await nf.text(), /This page does not exist/);
  assert.match(await (await fetch(base + '/robots.txt')).text(), /Sitemap: https:\/\/raindancer118\.de\/sitemap\.xml/);
  assert.match(await (await fetch(base + '/sitemap.xml')).text(), /<loc>https:\/\/raindancer118\.de\/<\/loc>/);
});

test('only GET and HEAD', async () => {
  assert.equal((await fetch(base + '/', { method: 'POST' })).status, 405);
  assert.equal((await fetch(base + '/', { method: 'HEAD' })).status, 200);
});

test('Among Us page is served and in the sitemap', async () => {
  const res = await fetch(base + '/among-us');
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Add server to Among Us/);
  assert.match(await (await fetch(base + '/sitemap.xml')).text(), /<loc>https:\/\/raindancer118\.de\/among-us<\/loc>/);
});
