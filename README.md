# raindancer118.de

Website for Raindancer118's Twitch streams: next stream with countdown and schedule in the visitor's time zone, calendar subscription, latest YouTube Shorts/videos, top Twitch clips, how to join Hyades and the Discord.

Plain Node 22, no dependencies. The server fetches everything (Twitch iCal + Helix, YouTube RSS, Discord invite, Minecraft ping), caches it and serves thumbnails itself, so visitors never load anything from another host.

```sh
npm test        # unit + server tests
npm run dev     # offline fixtures on :8080
npm start       # live data, needs .env (see .env.example)
```

Deploy: push to `main` → CI tests, builds, runs a startup test and pushes `ghcr.io/raindancer118/raindancer118-site:latest`; Watchtower on the server picks it up within 5 minutes (`compose.yaml`).
