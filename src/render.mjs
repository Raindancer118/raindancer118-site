// Server-side HTML. Every dynamic value goes through esc(); nothing on the page is loaded from another host.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = v => (v == null ? '' : String(v)).replace(/[&<>"']/g, c => ESC[c]);

// cache-busting stamps, computed once at startup
const stamp = file => createHash('sha256').update(readFileSync(new URL(`../public/assets/${file}`, import.meta.url))).digest('hex').slice(0, 10);
const V = { css: stamp('site.css'), js: stamp('site.js'), svg: stamp('icons.svg') };

const POSES = ['wave', 'peace', 'hands-on-hips', 'vibe-one', 'think'];
const dayIndex = now => Math.floor(now / 86_400_000);

const fmt = (opts, tz = 'Europe/Berlin') => new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...opts });
const parts = (ms, opts) => Object.fromEntries(fmt(opts).formatToParts(ms).map(p => [p.type, p.value]));

// "Tue 15 Dec, 19:00 CET" — the no-JS text; site.js rewrites it into the visitor's own zone
export function berlinLabel(ms) {
  const p = parts(ms, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' });
  const zone = p.timeZoneName === 'GMT+2' ? 'CEST' : p.timeZoneName === 'GMT+1' ? 'CET' : p.timeZoneName;
  return `${p.weekday} ${p.day} ${p.month}, ${p.hour}:${p.minute} ${zone}`;
}
const berlinTime = ms => fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
const shortDate = ms => fmt({ day: 'numeric', month: 'short' }).format(ms);
const iso = ms => new Date(ms).toISOString();
const compact = n => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

const icon = name => `<svg class="i" aria-hidden="true"><use href="/assets/icons.svg?v=${V.svg}#${name}"/></svg>`;
const brand = name => `<svg class="i b ${name}" aria-hidden="true"><use href="/assets/icons.svg?v=${V.svg}#${name}"/></svg>`;

function frame({ title, description, path = '/', body, cfg, bodyClass = '' }) {
  const url = cfg.siteUrl + path;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta name="theme-color" content="#101012">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Raindancer118">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(cfg.siteUrl)}/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preload" href="/fonts/barlow-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/plus-jakarta-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v=${V.css}">
<script src="/assets/site.js?v=${V.js}" defer></script>
</head>
<body class="${esc(bodyClass)}">
<a class="skip" href="#main">Skip to content</a>
<header class="bar">
  <div class="bar-in">
    <a class="brand" href="/" aria-label="Raindancer118, home">Raindancer118</a>
    <nav aria-label="Main">
      <a href="/#schedule">Schedule</a>
      <a href="/#clips">Clips</a>
      <a href="/#play">Play with me</a>
      <a href="/among-us">Among Us</a>
    </nav>
    <button class="theme" type="button" aria-label="Switch to light theme" data-theme-toggle>${icon('sun')}${icon('moon')}</button>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="foot">
  <div class="foot-in">
    <nav class="socials" aria-label="Elsewhere">
      <a href="${esc(cfg.links.twitch)}">${brand('twitch')}Twitch</a>
      <a href="${esc(cfg.links.youtube)}">${brand('youtube')}YouTube</a>
      <a href="${esc(cfg.links.tiktok)}">${brand('tiktok')}TikTok</a>
      <a href="${esc(cfg.links.instagram)}">${brand('instagram')}Instagram</a>
      <a href="${esc(cfg.links.github)}">${brand('github')}GitHub</a>
    </nav>
    <p class="collab">Collabs, events or something else: <a href="mailto:${esc(cfg.contact)}">${esc(cfg.contact)}</a></p>
    <div class="legal">
      <a href="/imprint">Imprint</a>
      <a href="/privacy">Privacy</a>
      <span>Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.</span>
    </div>
  </div>
</footer>
</body>
</html>
`;
}

function hero(d, cfg) {
  const pose = POSES[dayIndex(d.now) % POSES.length];
  const next = d.schedule[0];
  let block;
  if (d.live?.live) {
    block = `
      <p class="kicker"><span class="dot live" aria-hidden="true"></span>Live now</p>
      <p class="stream-title">${esc(d.live.title)}</p>
      <p class="when">${esc(d.live.game)}</p>
      <div class="actions">
        <a class="btn primary" href="${esc(cfg.links.twitch)}">${brand('twitch')}Watch on Twitch</a>
      </div>`;
  } else if (next) {
    block = `
      <p class="kicker">Next stream</p>
      <p class="stream-title">${esc(next.title)}</p>
      <p class="when"><time datetime="${iso(next.start)}" data-local="long">${esc(berlinLabel(next.start))}</time></p>
      <p class="count mono" data-countdown="${iso(next.start)}" aria-live="off"></p>
      <div class="actions">
        <a class="btn primary" href="${esc(cfg.links.twitch)}">${brand('twitch')}Follow on Twitch</a>
        <a class="btn" href="/schedule.ics" data-webcal>${icon('calendar')}Add to calendar</a>
      </div>`;
  } else {
    block = `
      <p class="kicker">Next stream</p>
      <p class="stream-title">No stream on the schedule right now</p>
      <p class="when">Follow on Twitch and you get a ping when I go live.</p>
      <div class="actions">
        <a class="btn primary" href="${esc(cfg.links.twitch)}">${brand('twitch')}Follow on Twitch</a>
      </div>`;
  }
  return heroShell({
    block, pose,
    name: ['Rain', 'dancer', '118'], sr: 'English variety streams on Twitch',
    intro: 'English variety streams on Twitch: Minecraft, Among Us and whatever else chat talks me into.',
  });
}

function heroShell({ block, pose, name, sr, intro }) {
  return `
<section class="hero">
  <div class="hero-in">
    <div class="ghost" aria-hidden="true">118</div>
    <div class="finder">${block}
    </div>
    <div class="panel">
      <h1 class="name">${name.map(n => `<span>${esc(n)}</span>`).join('')}<span class="sr"> · ${esc(sr)}</span></h1>
      <img class="pose" src="/art/${pose}.webp" width="600" height="720" alt="">
    </div>
  </div>${intro ? `
  <p class="intro">${esc(intro)}</p>` : ''}
</section>`;
}

function schedule(d) {
  const rows = d.schedule.map(s => {
    const live = d.live?.live && d.now >= s.start - 30 * 60_000 && d.now < s.end;
    return `
      <li${live ? ' class="is-live"' : ''}>
        <time class="day" datetime="${iso(s.start)}" data-local="day">${esc(berlinLabel(s.start).split(',')[0])}</time>
        <span class="time mono"><time datetime="${iso(s.start)}" data-local="time">${berlinTime(s.start)}</time>–<time datetime="${iso(s.end)}" data-local="time">${berlinTime(s.end)}</time></span>
        <span class="title">${live ? '<span class="dot live" aria-hidden="true"></span><span class="sr">Live now: </span>' : ''}${esc(s.title)}</span>
      </li>`;
  }).join('');
  return `
<section class="sec" id="schedule" aria-labelledby="schedule-h">
  <div class="sec-head">
    <h2 id="schedule-h">Schedule</h2>
    <p class="tz" data-tz-note>Times in German time (CET)</p>
  </div>
  ${rows ? `<ol class="ledger">${rows}</ol>` : `<div class="empty"><p>No stream on the schedule right now.</p><span class="ghost-row"></span><span class="ghost-row"></span></div>`}
  <p class="sub"><a href="/schedule.ics" data-webcal>${icon('calendar')}Subscribe in your calendar</a> and new or cancelled streams show up by themselves.</p>
</section>`;
}

function media(d, cfg) {
  const card = (v, cls) => `
      <a class="vid ${cls}" href="${esc(v.url)}">
        <span class="thumb"><img src="/img/yt/${esc(v.id)}.jpg" alt="" loading="lazy"></span>
        <span class="meta"><span class="t">${esc(v.title.replace(/\s*#shorts\b/i, ''))}</span><span class="d mono">${esc(shortDate(v.published))}</span></span>
      </a>`;
  const longs = d.videos.filter(v => !v.short).slice(0, 3).map((v, i) => card(v, i === 0 ? 'lead' : '')).join('');
  const shorts = d.videos.filter(v => v.short).slice(0, 6).map(v => card(v, 'short')).join('');
  const clips = d.clips.slice(0, 3).map(c => `
      <li><a href="${esc(c.url)}">
        <span class="thumb"><img src="/img/clip/${esc(c.id)}.jpg" alt="" loading="lazy" width="480" height="272"><span class="len mono">${Math.floor(c.seconds / 60)}:${String(c.seconds % 60).padStart(2, '0')}</span></span>
        <span class="t">${esc(c.title)}</span>
        <span class="d">${c.by ? `clipped by ${esc(c.by)} · ` : ''}<span class="mono">${esc(compact(c.views))}</span> views</span>
      </a></li>`).join('');
  return `
<section class="sec" id="clips" aria-labelledby="clips-h">
  <div class="sec-head">
    <h2 id="clips-h">Clips and videos</h2>
    <a class="more" href="${esc(cfg.links.youtube)}">${brand('youtube')}All videos on YouTube</a>
  </div>
  ${longs ? `<div class="vids">${longs}</div>` : ''}
  ${shorts ? `<h3 class="h3">Shorts</h3><div class="shorts">${shorts}</div>` : ''}
  <div class="sub-head">
    <h3 class="h3">Best clips from chat</h3>
    <a class="more" href="${esc(cfg.links.twitch)}/clips?filter=clips&amp;range=all">${brand('twitch')}All clips on Twitch</a>
  </div>
  ${clips ? `<ol class="clips">${clips}</ol>` : `<div class="empty"><p>No clips yet. If something good happens on stream, hit clip and it lands here.</p><span class="ghost-row"></span></div>`}
</section>`;
}

// Among Us reads this link on phones and adds the server to its region list (no TLS flag: the matchmaker runs behind HTTPS).
const amongUsLink = au => `amongus://init?${new URLSearchParams({ servername: au.name, serverport: '443', serverip: `https://${au.host}`, usedtls: 'false' })}`;

function play(d, cfg) {
  const s = d.server;
  const status = s ? `<span class="dot ${s.online ? 'up' : 'down'}" aria-hidden="true"></span><span class="sr">${s.online ? 'Server is online' : 'Server is offline'}</span>` : '';
  const discord = cfg.discord.invite ? `
    <div class="card">
      <h3>${esc(d.discord?.name ?? 'Discord')}</h3>
      <p>Where everyone hangs out between streams: going-live pings, clips, events and the occasional poll about what we play next.</p>
      ${d.discord?.members ? `<p class="fig"><span class="mono">${esc(d.discord.members)}</span> members</p>` : ''}
      <a class="btn" href="https://discord.gg/${esc(cfg.discord.invite)}">${brand('discord')}Join the Discord</a>
    </div>` : '';
  return `
<section class="sec" id="play" aria-labelledby="play-h">
  <div class="sec-head">
    <h2 id="play-h">Play with me</h2>
  </div>
  <div class="play">
    <div class="card server">
      <h3>Hyades ${status}</h3>
      <p>My own Minecraft survival server, open to everyone. When I stream from it, you might end up on stream.</p>
      <div class="ip">
        <code class="mono">${esc(cfg.minecraft.host)}</code>
        <button class="btn copy" type="button" data-copy="${esc(cfg.minecraft.host)}">${icon('copy')}<span>Copy address</span></button>
      </div>
      <ol class="steps">
        <li><b>Java:</b> Multiplayer, Add Server, paste the address</li>
        <li><b>Bedrock:</b> Servers, Add Server, address <span class="mono">${esc(cfg.minecraft.host)}</span>, port <span class="mono">${esc(cfg.minecraft.bedrockPort)}</span></li>
      </ol>
      <a class="link" href="${esc(cfg.minecraft.site)}">More about Hyades</a>
    </div>
    <div class="card">
      <h3>Among Us</h3>
      <p>My own Among Us server with a server-side anticheat: modded clients get kicked before they can ruin a round. Same game, you just pick a different region.</p>
      <div class="row">
        <a class="btn" href="${esc(amongUsLink(cfg.amongUs))}">${icon('play')}Add to Among Us</a>
        <a class="link" href="/among-us">Setup for PC and consoles</a>
      </div>
    </div>${discord}
  </div>
</section>`;
}

export function renderHome(d, cfg) {
  return frame({
    cfg,
    title: 'Raindancer118 · Variety streams on Twitch',
    description: 'English variety streams on Twitch. Stream schedule in your time zone, the best clips and how to play along on my Minecraft server Hyades.',
    body: hero(d, cfg) + schedule(d) + media(d, cfg) + play(d, cfg),
  });
}

const page = (cfg, path, title, inner) => frame({
  cfg, path, title: `${title} · Raindancer118`, description: `${title} of raindancer118.de`, bodyClass: 'text',
  body: `<article class="doc"><h1>${esc(title)}</h1>${inner}</article>`,
});

export function renderLegal(kind, cfg) {
  const o = cfg.owner;
  const mail = `<a href="mailto:${esc(cfg.contact)}">${esc(cfg.contact)}</a>`;
  if (kind === 'imprint') return page(cfg, '/imprint', 'Imprint', `
<p class="lead">Information pursuant to § 5 DDG (German Digital Services Act) for this website and my Among Us server at ${esc(cfg.amongUs.host)}</p>
<h2>Provider</h2>
<p>${esc(o.name)}<br>${esc(o.street)}<br>${esc(o.city)}<br>${esc(o.country)}</p>
<h2>Contact</h2>
<p>Email: ${mail}<br>Phone: ${esc(o.phone)}</p>
<h2>Responsible for the content pursuant to § 18(2) MStV</h2>
<p>${esc(o.name)}, address as above.</p>
<h2>Minecraft and Among Us</h2>
<p>This website and the Hyades server are not official Minecraft products and are not approved by or associated with Mojang or Microsoft. “Minecraft” is a trademark of Mojang Synergies AB.</p>
<p>My Among Us server is a private community server running the open-source Impostor server software. It is not affiliated with or endorsed by Innersloth. “Among Us” is a trademark of Innersloth LLC.</p>
<p>Twitch, YouTube, TikTok, Instagram, Discord and GitHub are trademarks of their respective owners.</p>
<h2>Credits and licences</h2>
<p>Typefaces Barlow (© The Barlow Project Authors), Plus Jakarta Sans (© The Plus Jakarta Sans Project Authors) and JetBrains Mono (© The JetBrains Mono Project Authors), all under the SIL Open Font License 1.1. The character renders were made for this channel with my own skin. Video and clip thumbnails belong to their creators. Platform logos from Simple Icons (CC0 1.0); the marks belong to their owners.</p>
<h2>Liability for content and links</h2>
<p>As a service provider I am responsible for my own content under general law. I am not obliged to monitor third-party information that is transmitted or stored. Obligations to remove or block information under general law remain unaffected; liability is only possible from the moment I become aware of a specific infringement, and I will then remove such content immediately. The operators of linked external sites, such as Twitch, YouTube and Discord, are solely responsible for their content.</p>
<p>How this website handles data: <a href="/privacy">Privacy Policy</a>.</p>`);

  if (kind === 'privacy') return page(cfg, '/privacy', 'Privacy Policy', `
<p class="lead">Last updated: 13 December 2026. This policy covers the website raindancer118.de, my Among Us server and what happens when you write to me. It does not cover Twitch, YouTube, Discord or the Hyades server; they have their own policies.</p>
<h2>1. Who is responsible</h2>
<p>The controller under the General Data Protection Regulation (GDPR) is ${esc(o.name)}, ${esc(o.street)}, ${esc(o.city)}, ${esc(o.country)}, ${mail}. No data protection officer has been appointed because the legal requirements (Art. 37 GDPR, § 38 BDSG) are not met.</p>
<h2>2. In short</h2>
<ul>
<li>No cookies, no tracking, no analytics, no ads, no accounts.</li>
<li>Everything on the page, including fonts and the pictures of videos and clips, comes from this server. Your browser does not contact Twitch, YouTube or Discord while you are here.</li>
<li>The only data this website processes is what every web server sees when you open a page, and it is deleted after a few days.</li>
</ul>
<h2>3. Hosting and server logs</h2>
<p>This website runs on a server rented from Hetzner Online GmbH (Industriestr. 25, 91710 Gunzenhausen, Germany) in a data centre in Finland, under a data processing agreement (Art. 28 GDPR). The connection is encrypted. When you open a page, the reverse proxy in front of the site records your IP address, the date and time, the page requested, the response size and status, the referring page and your browser’s user agent.</p>
<p>These logs are used only to run the site and to keep it secure, for example to automatically block addresses that scan for vulnerabilities. They are rotated daily and deleted after at most eight days. Legal basis: Art. 6(1)(f) GDPR; my legitimate interest is a working and secure website. You are not obliged to provide this data, but without it the site cannot be shown to you.</p>
<h2>4. Stream schedule, videos, clips and Discord</h2>
<p>This server regularly fetches public information about my own channels: the stream schedule and live status from Twitch, my latest videos from YouTube, the most watched clips of my channel from Twitch and the member count of my Discord server, together with the preview pictures. It keeps them in memory and shows them from here. No data about you is sent to these services for this.</p>
<p>A clip shows the name of the viewer who made it, as Twitch publishes it with the clip. If you made a clip and do not want it listed here, write to me and I will hide it.</p>
<p>Videos, clips and the buttons to Twitch, YouTube, TikTok, Instagram, GitHub and Discord are plain links. Only when you click one does your browser go to that service, and from then on its privacy policy applies.</p>
<h2>5. What your browser does by itself</h2>
<p>Stream times and the countdown are shown in your own time zone, which your browser works out by itself. “Copy address” only puts the server address into your clipboard. If you switch between the light and dark theme, your choice is stored in your browser’s local storage so the page looks the same next time; this is strictly necessary for the function you asked for (§ 25(2) no. 2 TDDDG), and you can delete it in your browser at any time. None of this is sent to me.</p>
<h2>6. Calendar subscription</h2>
<p>If you subscribe to the schedule, your calendar app fetches <code>/schedule.ics</code> from this server every now and then. These requests are logged like page views (section 3) and nothing else is stored.</p>
<h2 id="among-us">7. Among Us server</h2>
<p>If you play on my Among Us server (${esc(cfg.amongUs.host)}), it runs on the same Hetzner server as this website. To run the match and the anticheat it processes your IP address, in-game name, platform and game version and what you do in the game. Your game asks the server for lobbies over an encrypted connection; these requests are logged like page views (section 3). The game server itself writes a running log with connections, lobbies and anticheat kicks or bans. That log is limited in size and the oldest entries are overwritten automatically. Legal basis: Art. 6(1)(b) GDPR for running the game you joined and Art. 6(1)(f) GDPR for the anticheat; my legitimate interest is fair rounds without cheaters. The server file and the “Add server” button only add the server to your game; nothing is sent to me by that.</p>
<h2>8. Writing to me</h2>
<p>If you send an email to ${mail}, it is forwarded to my mailbox by Cloudflare Email Routing (Cloudflare, Inc., USA, certified under the EU-U.S. Data Privacy Framework, Art. 45 GDPR). I process your address and what you write to answer you. Legal basis: Art. 6(1)(f) GDPR, or Art. 6(1)(b) GDPR if it is about a collaboration or another agreement. I delete emails when the matter is closed, unless tax or commercial law requires me to keep them.</p>
<h2>9. Your rights</h2>
<p>You have the right to access your data (Art. 15 GDPR), to have it corrected (Art. 16) or erased (Art. 17), to restrict its processing (Art. 18), to data portability (Art. 20) and to object to processing based on Art. 6(1)(f) GDPR for reasons arising from your particular situation (Art. 21). Write to ${mail}.</p>
<p>You can also complain to a data protection supervisory authority, for example the one responsible for me: Unabhängiges Landeszentrum für Datenschutz Schleswig-Holstein, Holstenstraße 98, 24103 Kiel, Germany.</p>`);
  return null;
}

export function renderAmongUs(cfg) {
  const au = cfg.amongUs;
  const path = '%APPDATA%\\..\\LocalLow\\Innersloth\\Among Us';
  const file = `https://${au.host}/regionInfo.json`;
  const block = `
      <p class="kicker">Among Us server</p>
      <p class="stream-title">Among Us, minus the hackers</p>
      <p class="when">A server-side anticheat kicks modded clients before they can ruin a round. You keep the normal game and just pick a different region.</p>
      <div class="actions">
        <a class="btn primary" href="${esc(amongUsLink(au))}">${icon('play')}Add on phone</a>
        <a class="btn" href="${esc(file)}" download="regionInfo.json">${icon('download')}Server file for PC</a>
      </div>`;
  const facts = [
    ['Back to the official servers', 'Switch the region in the bottom right of the game. Nothing else changes.'],
    ['Switch, PlayStation, Xbox', 'Consoles can’t add other servers. Console players can only join lobbies on the official servers.'],
    ['After a game update', 'For a few days after a big Among Us update you may not be able to join. The server needs an update first, then it works again.'],
    ['Lobby codes', 'Codes from this server only work here, and codes from the official servers don’t. Everyone in a lobby has to pick the same region.'],
  ];
  return frame({
    cfg, path: '/among-us', title: 'Among Us server · Raindancer118',
    description: 'Play Among Us on my own server: server-side anticheat, the normal game, just a different region. Setup for phone and PC.',
    body: heroShell({ block, pose: 'think', name: ['Among', 'Us'], sr: 'my Among Us server' }) + `
<section class="sec" id="join" aria-labelledby="join-h">
  <div class="sec-head">
    <h2 id="join-h">How to join</h2>
  </div>
  <div class="ways" data-mobile-first="au-phone">
    <div class="card" id="au-pc">
      <h3>PC (Steam, Epic, Microsoft Store)</h3>
      <ol class="steps">
        <li><a class="btn" href="${esc(file)}" download="regionInfo.json">${icon('download')}Download server file</a>
          <span class="hint">Keep the name <code class="mono">regionInfo.json</code>, no “(1)” at the end.</span></li>
        <li>Press <kbd>Win</kbd> + <kbd>R</kbd>, paste this path and press Enter:
          <span class="ip"><code class="mono">${esc(path)}</code><button class="btn copy" type="button" data-copy="${esc(path)}">${icon('copy')}<span>Copy path</span></button></span></li>
        <li>Put the downloaded file into that folder and replace the old one.</li>
        <li>Start Among Us. The region switcher in the bottom right now shows <b>${esc(au.name)}</b>.</li>
      </ol>
    </div>
    <div class="card" id="au-phone">
      <h3>Phone or tablet</h3>
      <p>Install Among Us, then tap the button. The game opens and adds the server to your region list.</p>
      <a class="btn primary" href="${esc(amongUsLink(au))}">${icon('play')}Add server to Among Us</a>
      <p class="hint">Nothing happens? Start Among Us once, leave it open in the background and tap again.</p>
    </div>
  </div>
</section>
<section class="sec" id="good-to-know" aria-labelledby="gtk-h">
  <div class="sec-head">
    <h2 id="gtk-h">Good to know</h2>
  </div>
  <dl class="facts">${facts.map(([t, d]) => `
    <div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}
  </dl>
  <p class="sub">Not affiliated with Innersloth. What the server does with your data: <a href="/privacy#among-us">Privacy Policy</a></p>
</section>`,
  });
}

export function renderNotFound(cfg) {
  return frame({
    cfg, path: '/404', title: 'Not found · Raindancer118', description: 'This page does not exist.', bodyClass: 'text',
    body: `<article class="doc notfound"><p class="code mono">404</p><h1>This page does not exist</h1><p>Maybe it was a link from an old stream. <a href="/">Back to the start</a></p></article>`,
  });
}
