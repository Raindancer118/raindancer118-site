import { test } from 'node:test';
import assert from 'node:assert/strict';
import { varint, readVarint, handshake, summarize } from '../src/sources/mcping.mjs';

test('varint encodes like the Minecraft protocol', () => {
  assert.deepEqual([...varint(0)], [0]);
  assert.deepEqual([...varint(300)], [0xac, 0x02]);
  assert.deepEqual([...varint(25565)], [0xdd, 0xc7, 0x01]);
});

test('readVarint returns value and bytes used', () => {
  assert.deepEqual(readVarint(Buffer.from([0xac, 0x02, 0xff]), 0), { value: 300, size: 2 });
  assert.equal(readVarint(Buffer.from([0x80]), 0), null);
});

test('handshake packet is length-prefixed with next state 1', () => {
  const p = handshake('hyadesmc.net', 25565);
  const len = readVarint(p, 0);
  assert.equal(len.value, p.length - len.size);
  assert.equal(p[p.length - 1], 1);
});

test('summarize keeps the public fields of a status response', () => {
  const s = summarize({ version: { name: 'Velocity 1.7.2-26.3' }, players: { online: 3, max: 100, sample: [{ name: 'Raindancer118', id: 'x' }] }, description: { text: 'x' } }, 42);
  assert.deepEqual(s, { online: true, players: { online: 3, max: 100, names: ['Raindancer118'] }, version: 'Velocity 1.7.2-26.3', ping: 42 });
});
