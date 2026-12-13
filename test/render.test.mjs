import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc, renderHome, renderLegal, renderNotFound, renderAmongUs, berlinLabel } from '../src/render.mjs';
import { config } from '../src/config.mjs';

const NOW = Date.parse('2026-12-13T12:00:00Z'); // Sunday
const tue = Date.parse('2026-12-15T18:00:00Z');
const base = {
  now: NOW,
  live: { live: false },
  schedule: [
    { title: 'PLAYING GTA IN MINECRAFT?? || CHAT PICKS THE MISSIONS!', start: tue, end: tue + 3 * 3600_000 },
    { title: 'SURVIVING THE APOCALYPSE <in> Hypixel Zombies', start: tue + 2 * 86_400_000 - 3 * 3600_000, end: tue + 2 * 86_400_000 },
  ],
  videos: [{ id: '04RQK3WDUGM', title: '15 zombies left. Just me. #shorts', published: NOW - 86_400_000, short: true, url: 'https://www.youtube.com/shorts/04RQK3WDUGM' }],
  clips: [{ id: 'Clip1', url: 'https://clips.twitch.tv/Clip1', title: 'omg HUH', by: 'zuni', views: 42, seconds: 28, created: NOW, thumb: 'x' }],
  server: { online: true },
  discord: { name: "Rain's Cloud", members: 31 },
};

test('esc neutralises markup and quotes', () => {
  assert.equal(esc(`<img src=x onerror="a">&'`), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
  assert.equal(esc(null), '');
});

test('berlinLabel formats in German time with CET/CEST', () => {
  assert.equal(berlinLabel(tue), 'Tue 15 Dec, 19:00 CET');
  assert.equal(berlinLabel(Date.parse('2027-07-03T17:00:00Z')), 'Sat 3 Jul, 19:00 CEST');
});

test('home: next stream in the hero, countdown target, schedule rows, escaped titles', () => {
  const html = renderHome(base, config);
  assert.match(html, /<h1[^>]*>.*Raindancer118/s);
  assert.match(html, /data-countdown="2026-12-15T18:00:00.000Z"/);
  assert.match(html, /PLAYING GTA IN MINECRAFT\?\? \|\| CHAT PICKS THE MISSIONS/);
  assert.match(html, /SURVIVING THE APOCALYPSE &lt;in&gt; Hypixel Zombies/);
  assert.doesNotMatch(html, /<in>/);
  assert.match(html, /Tue 15 Dec, 19:00 CET/);
  assert.match(html, /href="\/schedule\.ics"/);
  assert.doesNotMatch(html, /Live now/);
});

test('home: live state replaces the countdown', () => {
  const html = renderHome({ ...base, live: { live: true, title: 'GTA <3', game: 'Minecraft', since: NOW - 600_000 } }, config);
  assert.match(html, /Live now/);
  assert.match(html, /GTA &lt;3/);
  assert.doesNotMatch(html, /data-countdown=/);
  assert.match(html, /Watch on Twitch/);
});

test('home: media comes from this server only, links go out', () => {
  const html = renderHome(base, config);
  assert.match(html, /src="\/img\/yt\/04RQK3WDUGM\.jpg"/);
  assert.match(html, /src="\/img\/clip\/Clip1\.jpg"/);
  assert.match(html, /href="https:\/\/clips\.twitch\.tv\/Clip1"/);
  assert.doesNotMatch(html, /src="https?:/);
  assert.doesNotMatch(html, /ytimg|jtvnw|fonts\.googleapis/);
});

test('home: server dot and Discord count', () => {
  const withInvite = { ...config, discord: { invite: 'raincloud' } };
  const up = renderHome(base, withInvite);
  assert.match(up, /class="dot up"/);
  assert.match(up, />31<\/span> members/);
  assert.match(up, /href="https:\/\/discord\.gg\/raincloud"/);
  const down = renderHome({ ...base, server: { online: false }, discord: null }, withInvite);
  assert.match(down, /class="dot down"/);
  assert.doesNotMatch(down, /members/);
});

test('home: empty sources still render a complete page', () => {
  const html = renderHome({ now: NOW, live: null, schedule: [], videos: [], clips: [], server: null, discord: null }, config);
  assert.match(html, /No stream on the schedule/);
  assert.match(html, /<\/html>\s*$/);
  assert.doesNotMatch(html, /undefined|NaN|null/);
});

test('legal pages and 404 share the frame', () => {
  for (const html of [renderLegal('imprint', config), renderLegal('privacy', config), renderNotFound(config)]) {
    assert.match(html, /<header/);
    assert.match(html, /href="\/imprint"/);
    assert.match(html, /<\/html>\s*$/);
  }
  assert.match(renderLegal('imprint', config), /§ 5 DDG/);
  assert.match(renderLegal('privacy', config), /Art\. 6\(1\)\(f\) GDPR/);
  assert.equal(renderLegal('nope', config), null);
});

test('brand icons next to every platform link', () => {
  const html = renderHome(base, { ...config, discord: { invite: 'raincloud' } });
  for (const brand of ['twitch', 'youtube', 'tiktok', 'instagram', 'github', 'discord']) {
    assert.match(html, new RegExp(`<svg class="i b ${brand}"[^>]*><use href="/assets/icons.svg\\?v=[0-9a-f]{10}#${brand}"/></svg>`), brand);
  }
  assert.match(html, /class="btn primary"[^>]*>\s*<svg class="i b twitch"/);
});

test('only the top 3 clips, the rest behind a link to the Twitch clips page', () => {
  const clips = Array.from({ length: 6 }, (_, i) => ({ id: `Clip${i}`, url: `https://clips.twitch.tv/Clip${i}`, title: `c${i}`, by: 'x', views: 10 - i, seconds: 20, created: NOW, thumb: 'x' }));
  const html = renderHome({ ...base, clips }, config);
  assert.equal((html.match(/<li class="clip"|clips\.twitch\.tv\/Clip/g) || []).length, 3);
  assert.match(html, /href="https:\/\/www\.twitch\.tv\/raindancer118\/clips\?filter=clips&amp;range=all"[^>]*>[\s\S]*?All clips on Twitch/);
});

const DEEP = 'amongus://init?servername=Raindancer118&amp;serverport=443&amp;serverip=https%3A%2F%2Famongus.raindancer118.de&amp;usedtls=false';

test('Among Us card in play with me: deep link and the way to the full guide', () => {
  const html = renderHome(base, config);
  const play = html.slice(html.indexOf('id="play"'));
  assert.match(play, /<h3>Among Us<\/h3>/);
  assert.ok(play.includes(`href="${DEEP}"`));
  assert.match(play, /href="\/among-us"/);
});

test('Among Us page: phone deep link, PC file, path to copy, console note', () => {
  const html = renderAmongUs(config);
  assert.match(html, /<title>Among Us server · Raindancer118<\/title>/);
  assert.ok(html.includes(`href="${DEEP}"`));
  assert.match(html, /href="https:\/\/amongus\.raindancer118\.de\/regionInfo\.json"/);
  assert.match(html, /%APPDATA%\\\.\.\\LocalLow\\Innersloth\\Among Us/);
  assert.match(html, /data-copy="%APPDATA%/);
  assert.match(html, /Consoles can.t add other servers/);
  assert.match(html, /data-mobile-first="au-phone"[\s\S]*id="au-pc"[\s\S]*id="au-phone"/);
  // same look as the home page: hero with the violet panel, full-width sections
  assert.match(html, /<section class="hero">[\s\S]*class="panel"[\s\S]*<h1 class="name"><span>Among<\/span><span>Us<\/span>/);
  assert.match(html, /<section class="sec" id="join"[\s\S]*<section class="sec" id="good-to-know"/);
  assert.doesNotMatch(html, /class="doc/);
});

test('privacy covers the Among Us server', () => {
  assert.match(renderLegal('privacy', config), /Among Us server[\s\S]*IP address, in-game name/);
  assert.match(renderLegal('privacy', config), /game server log[^<]*deleted after at most three days/);
});

test('imprint covers the Among Us server and its trademark notice', () => {
  const html = renderLegal('imprint', config);
  assert.match(html, /Among Us server at amongus\.raindancer118\.de/);
  assert.match(html, /“Among Us” is a trademark of Innersloth LLC/);
  assert.match(html, /not affiliated with or endorsed by Innersloth/);
});
