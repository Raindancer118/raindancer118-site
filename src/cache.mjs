// Stale-while-revalidate around a slow or flaky source: visitors never wait on Twitch/YouTube after the first load,
// and an outage keeps showing the last good data instead of an empty section.
export function cached(load, ttlMs, { now = Date.now, fallback = null, log = () => {} } = {}) {
  let value, at = -Infinity, has = false, pending = null;

  const refresh = () => {
    pending ??= load()
      .then(v => { value = v; has = true; at = now(); })
      .catch(err => { log(err); at = now(); }) // back off for one ttl, keep the old value
      .finally(() => { pending = null; });
    return pending;
  };

  return async function get() {
    if (!has && at === -Infinity) await refresh();
    else if (now() - at >= ttlMs) refresh();
    return has ? value : fallback;
  };
}
