const env = process.env;

export const config = {
  port: Number(env.PORT) || 8080,
  siteUrl: env.SITE_URL || 'https://raindancer118.de',
  offline: env.SITE_OFFLINE === '1', // dev/tests: never call out, use fixtures
  twitch: {
    login: 'raindancer118',
    broadcasterId: '926499461',
    clientId: env.TWITCH_CLIENT_ID,
    clientSecret: env.TWITCH_CLIENT_SECRET,
  },
  youtube: { handle: '@raindancer118', channelId: 'UC7dyOOO7NtYVehZOI_R-25g' },
  discord: { invite: env.DISCORD_INVITE || '' },
  amongUs: { name: 'Raindancer118', host: 'amongus.raindancer118.de' },
  minecraft: { host: 'hyadesmc.net', bedrockPort: 19132, site: 'https://hyadesmc.net' },
  links: {
    twitch: 'https://www.twitch.tv/raindancer118',
    youtube: 'https://www.youtube.com/@raindancer118',
    tiktok: 'https://www.tiktok.com/@raindancer118',
    instagram: 'https://www.instagram.com/raindancer118/',
    github: 'https://github.com/Raindancer118',
  },
  contact: env.CONTACT_EMAIL || 'contact@raindancer118.de',
  owner: { name: 'Tom Stieh', street: 'Achterndiek 8', city: '22869 Schenefeld', country: 'Germany', phone: '+49 162 7353449' },
  timeZone: 'Europe/Berlin',
};
