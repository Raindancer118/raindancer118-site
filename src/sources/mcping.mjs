// Minimal Minecraft Server List Ping (status only), so the overlay shows live numbers instead of a cached API.
import { connect } from 'node:net';
import { resolveSrv } from 'node:dns/promises';

export function varint(n) {
  const out = [];
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n) b |= 0x80;
    out.push(b);
  } while (n);
  return Buffer.from(out);
}

export function readVarint(buf, offset) {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    if (offset + i >= buf.length) return null;
    const b = buf[offset + i];
    value |= (b & 0x7f) << (7 * i);
    if (!(b & 0x80)) return { value, size: i + 1 };
  }
  throw new Error('varint too long');
}

const packet = (...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([varint(body.length), body]);
};

export function handshake(host, port) {
  const h = Buffer.from(host, 'utf8');
  const p = Buffer.alloc(2);
  p.writeUInt16BE(port);
  // protocol -1: "just asking", servers answer status for any version
  return packet(varint(0), varint(-1), varint(h.length), h, p, varint(1));
}

export function summarize(status, ping) {
  return {
    online: true,
    players: {
      online: status.players?.online ?? 0,
      max: status.players?.max ?? 0,
      names: (status.players?.sample ?? []).map(p => p.name).filter(n => /^[A-Za-z0-9_.]{1,17}$/.test(n)),
    },
    version: status.version?.name ?? '',
    ping,
  };
}

async function target(host, port) {
  if (port) return { host, port };
  try {
    const [srv] = await resolveSrv(`_minecraft._tcp.${host}`);
    if (srv) return { host: srv.name, port: srv.port };
  } catch { /* no SRV record */ }
  return { host, port: 25565 };
}

export async function ping(host, port, timeoutMs = 4000) {
  const t = await target(host, port);
  return new Promise(resolve => {
    const sock = connect(t.port, t.host);
    let buf = Buffer.alloc(0);
    let sentAt = 0;
    const done = r => { sock.destroy(); resolve(r); };
    sock.setTimeout(timeoutMs, () => done({ online: false }));
    sock.on('error', () => done({ online: false }));
    sock.on('connect', () => {
      sentAt = Date.now();
      sock.write(Buffer.concat([handshake(host, t.port), packet(varint(0))]));
    });
    sock.on('data', d => {
      buf = Buffer.concat([buf, d]);
      const len = readVarint(buf, 0);
      if (!len || buf.length < len.size + len.value) return;
      try {
        let o = len.size;
        o += readVarint(buf, o).size; // packet id 0
        const strLen = readVarint(buf, o);
        o += strLen.size;
        const json = JSON.parse(buf.subarray(o, o + strLen.value).toString('utf8'));
        done(summarize(json, Date.now() - sentAt));
      } catch {
        done({ online: false });
      }
    });
  });
}
