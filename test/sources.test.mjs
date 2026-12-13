import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFeed } from '../src/sources/youtube.mjs';
import { createTwitch, toClip } from '../src/sources/twitch.mjs';
import { parseInvite } from '../src/sources/discord.mjs';
import { cached } from '../src/cache.mjs';

const fixture = name => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

test('youtube feed: entries with id, decoded title, date and shorts flag', () => {
  const videos = parseFeed(fixture('youtube-feed.xml'));
  assert.ok(videos.length >= 2);
  const zombies = videos.find(v => v.id === '04RQK3WDUGM');
  assert.equal(zombies.title, '15 zombies left. Just me. #shorts');
  assert.equal(zombies.short, true);
  assert.equal(zombies.url, 'https://www.youtube.com/shorts/04RQK3WDUGM');
  assert.equal(zombies.published, Date.parse('2026-12-10T22:24:44+00:00'));
  assert.deepEqual(videos.map(v => v.published), [...videos.map(v => v.published)].sort((a, b) => b - a));
});

test('youtube feed: entities decoded, regular videos are not shorts, junk ids dropped', () => {
  const xml = `<feed><entry><yt:videoId>abcDEF12345</yt:videoId><title>Tom &amp; Jim&#39;s &quot;base&quot;</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=abcDEF12345"/><published>2026-12-11T10:00:00+00:00</published></entry>
    <entry><yt:videoId>bad id"</yt:videoId><title>x</title><published>2026-12-11T10:00:00+00:00</published></entry></feed>`;
  const [v, ...rest] = parseFeed(xml);
  assert.equal(rest.length, 0);
  assert.equal(v.title, 'Tom & Jim\'s "base"');
  assert.equal(v.short, false);
  assert.equal(v.url, 'https://www.youtube.com/watch?v=abcDEF12345');
});

test('twitch clip mapping keeps only what the page shows', () => {
  const clip = toClip({
    id: 'BraveTiredCarrot-abc_123', url: 'https://clips.twitch.tv/BraveTiredCarrot-abc_123', title: ' omg HUH ',
    creator_name: 'zuni', view_count: 42, duration: 27.9, created_at: '2026-12-05T20:11:00Z',
    thumbnail_url: 'https://static-cdn.jtvnw.net/twitch-clips/x/preview-480x272.jpg',
  });
  assert.deepEqual(clip, {
    id: 'BraveTiredCarrot-abc_123', url: 'https://clips.twitch.tv/BraveTiredCarrot-abc_123', title: 'omg HUH',
    by: 'zuni', views: 42, seconds: 28, created: Date.parse('2026-12-05T20:11:00Z'),
    thumb: 'https://static-cdn.jtvnw.net/twitch-clips/x/preview-480x272.jpg',
  });
  assert.equal(toClip({ id: '../etc', thumbnail_url: 'https://evil.example/x.jpg' }), null);
  assert.equal(toClip({ id: 'Ok', url: 'https://clips.twitch.tv/Ok', thumbnail_url: 'https://evil.example/x.jpg' }).thumb, null);
});

test('clip titles lose trailing chat commands from the stream title', () => {
  const t = title => toClip({ id: 'X', title }).title;
  assert.equal(t('GETTING ABSOLUTELY WRECKED IN BEDWARS (w/ viewers) || !clip !discord !socials'), 'GETTING ABSOLUTELY WRECKED IN BEDWARS (w/ viewers)');
  assert.equal(t('omg HUH'), 'omg HUH');
  assert.equal(t('type !sr to request'), 'type !sr to request');
  assert.equal(t('!!!'), '!!!');
});

test('twitch client: one app token, reused until it expires, live state and clips', async () => {
  const calls = [];
  const fakeFetch = async (url, init = {}) => {
    calls.push(String(url));
    const u = new URL(url);
    if (u.hostname === 'id.twitch.tv') return Response.json({ access_token: 'tok', expires_in: 3600 });
    assert.equal(init.headers.Authorization, 'Bearer tok');
    assert.equal(init.headers['Client-Id'], 'cid');
    if (u.pathname === '/helix/streams') return Response.json({ data: [{ title: 'GTA in Minecraft', game_name: 'Minecraft', started_at: '2026-12-13T18:00:00Z' }] });
    if (u.pathname === '/helix/clips') {
      assert.equal(u.searchParams.get('broadcaster_id'), '926499461');
      // without ended_at Helix only looks at one week after started_at
      assert.equal(Date.parse(u.searchParams.get('ended_at')), now);
      assert.equal(now - Date.parse(u.searchParams.get('started_at')), 90 * 86_400_000);
      return Response.json({ data: [
        { id: 'A', url: 'https://clips.twitch.tv/A', title: 'a', view_count: 1, duration: 10, created_at: '2026-12-01T00:00:00Z', thumbnail_url: '' },
        { id: 'B', url: 'https://clips.twitch.tv/B', title: 'b', view_count: 9, duration: 10, created_at: '2026-12-02T00:00:00Z', thumbnail_url: '' },
      ] });
    }
    throw new Error(`unexpected ${url}`);
  };
  let now = 1_000_000;
  const tw = createTwitch({ clientId: 'cid', clientSecret: 'sec', broadcasterId: '926499461', fetch: fakeFetch, now: () => now });
  assert.deepEqual(await tw.live(), { live: true, title: 'GTA in Minecraft', game: 'Minecraft', since: Date.parse('2026-12-13T18:00:00Z') });
  const clips = await tw.clips();
  assert.deepEqual(clips.map(c => c.id), ['B', 'A']);
  assert.equal(calls.filter(c => c.includes('id.twitch.tv')).length, 1);
  now += 3600_000;
  await tw.live();
  assert.equal(calls.filter(c => c.includes('id.twitch.tv')).length, 2);
});

test('twitch client: offline channel and missing credentials', async () => {
  const fakeFetch = async url => new URL(url).hostname === 'id.twitch.tv'
    ? Response.json({ access_token: 't', expires_in: 60 }) : Response.json({ data: [] });
  const tw = createTwitch({ clientId: 'c', clientSecret: 's', broadcasterId: '1', fetch: fakeFetch });
  assert.deepEqual(await tw.live(), { live: false });
  assert.equal(createTwitch({ broadcasterId: '1' }), null);
});

test('twitch client: http errors surface as exceptions', async () => {
  const tw = createTwitch({ clientId: 'c', clientSecret: 's', broadcasterId: '1', fetch: async () => new Response('no', { status: 401 }) });
  await assert.rejects(tw.live(), /401/);
});

test('discord invite: name and member count, nothing else', () => {
  assert.deepEqual(parseInvite({ code: 'x', guild: { name: "Rain's Cloud" }, approximate_member_count: 31, approximate_presence_count: 7 }),
    { name: "Rain's Cloud", members: 31 });
  assert.equal(parseInvite({ message: 'Unknown Invite' }), null);
});

test('cache: first call waits, stale value served while refreshing, errors keep the last good value', async () => {
  let n = 0, fail = false, now = 0;
  const get = cached(async () => { if (fail) throw new Error('down'); return ++n; }, 1000, { now: () => now });
  assert.equal(await get(), 1);
  assert.equal(await get(), 1);
  now = 1500;
  assert.equal(await get(), 1);          // stale, refresh runs in the background
  await new Promise(r => setImmediate(r));
  assert.equal(await get(), 2);
  now = 3000; fail = true;
  assert.equal(await get(), 2);
  await new Promise(r => setImmediate(r));
  assert.equal(await get(), 2);
});

test('cache: a source that never worked yields the fallback', async () => {
  const get = cached(async () => { throw new Error('down'); }, 1000, { fallback: [] });
  assert.deepEqual(await get(), []);
});
