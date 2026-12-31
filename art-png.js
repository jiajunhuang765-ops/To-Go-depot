// Makes the print file of a cup design: a PNG that can only hold nothing and the colors given, so never more than three.
import { crc32, deflateSync } from 'node:zlib';
import { rgb } from './public/cup.js';

export function artPng(packed, w, h, inks) {
  const row = Math.ceil(w / 4), lines = Buffer.alloc((row + 1) * h);
  for (let y = 0; y < h; y++) packed.copy(lines, y * (row + 1) + 1, y * row, (y + 1) * row);
  const chunk = (name, data) => {
    const body = Buffer.concat([Buffer.from(name, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 2; head[9] = 3; // two bits a pixel, with a palette
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.from([255, 255, 255, ...inks.flatMap(rgb)])), chunk('tRNS', Buffer.from([0])), chunk('IDAT', deflateSync(lines)), chunk('IEND', Buffer.alloc(0))]);
}
