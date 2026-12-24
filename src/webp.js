// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

// Joins still WebP images from a canvas into one animated WebP.
const text = (s) => [...s].map((c) => c.charCodeAt(0));
const number = (value, bytes) => Array.from({ length: bytes }, (_, i) => (value >>> (8 * i)) & 255);
const chunk = (id, ...parts) => {
  const size = parts.reduce((n, p) => n + p.length, 0);
  return [text(id), number(size, 4), ...parts, size % 2 ? [0] : []];
};

function imageChunks(bytes) {
  const view = new DataView(bytes.buffer), kept = [];
  for (let at = 12; at + 8 <= bytes.length;) {
    const size = view.getUint32(at + 4, true), end = at + 8 + size + (size % 2);
    if (['VP8 ', 'VP8L', 'ALPH'].includes(String.fromCharCode(...bytes.subarray(at, at + 4)))) kept.push(bytes.subarray(at, end));
    at = end;
  }
  return kept;
}

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export function animation(width, height, quality = 0.72) {
  const frames = [];
  return {
    async add(canvas, duration) {
      const blob = await new Promise((done) => canvas.toBlob(done, 'image/webp', quality));
      if (blob.type !== 'image/webp') throw new Error('This browser cannot write WebP images.');
      const bytes = new Uint8Array(await blob.arrayBuffer()), last = frames.at(-1);
      if (last && same(last.bytes, bytes)) last.duration += duration; // nothing moved
      else frames.push({ bytes, duration });
    },
    finish() {
      const size = [...number(width - 1, 3), ...number(height - 1, 3)];
      const body = [
        ...chunk('VP8X', [2, 0, 0, 0], size),
        ...chunk('ANIM', [255, 255, 255, 255], [0, 0]),
        ...frames.flatMap((f) => chunk('ANMF', number(0, 6), size, number(Math.round(f.duration), 3), [2], ...imageChunks(f.bytes))),
      ];
      const total = body.reduce((n, p) => n + p.length, 0);
      const out = new Uint8Array(12 + total);
      let at = 0;
      for (const part of [text('RIFF'), number(total + 4, 4), text('WEBP'), ...body]) { out.set(part, at); at += part.length; }
      return out;
    },
  };
}
