// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { StepError } from './replay.mjs';
import { withStage } from './render.mjs';

// Pairs equal steps in order, leaving added and removed ones on their own.
export function align(before, after) {
  const n = before.length, m = after.length, best = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  const equal = (a, b) => a.action === b.action && [a.was, a.now].some((name) => name === b.was || name === b.now);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i][j] = equal(before[i], after[j]) ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const pairs = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && equal(before[i], after[j])) pairs.push([before[i++], after[j++]]);
    else if (j < m && (i === n || best[i][j + 1] > best[i + 1][j])) pairs.push([null, after[j++]]);
    else pairs.push([before[i++], null]);
  }
  return pairs;
}

export async function compare(oldDir, newDir, out) {
  const load = async (dir) => {
    try { return JSON.parse(await readFile(join(dir, 'report.json'), 'utf8')); } catch { throw new StepError(`${dir} is not an output folder of "demo-recorder render".`); }
  };
  const [before, after] = await Promise.all([load(oldDir), load(newDir)]);
  const existing = await readdir(out).catch(() => []);
  if (existing.length && !existing.includes('comparison.md')) throw new StepError(`${out} holds other files. Choose an empty folder with -o.`);
  await mkdir(join(out, 'images'), { recursive: true });

  const cell = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/([\\`*_[\]<>#|])/g, '\\$1');
  const rows = [], pictures = [];
  const file = (step) => join('raw', `step-${String(Number(step.number)).padStart(2, '0')}.webp`);
  const shots = new Map();
  await withStage(shots, async (page) => {
    for (const [a, b] of align(before.steps, after.steps)) {
      if (!a || !b) { rows.push({ a, b, change: a ? 'Removed' : 'New' }); continue; }
      shots.set('a', await readFile(join(oldDir, file(a))));
      shots.set('b', await readFile(join(newDir, file(b))));
      const { share, image } = await page.evaluate(() => window.compareShots('a', 'b'));
      const change = share === 0 ? 'Same' : share < 0.001 ? 'Under 0.1% of the screen' : `${(share * 100).toFixed(1)}% of the screen`;
      rows.push({ a, b, change });
      if (image) {
        const name = `step-${String(b.number).padStart(2, '0')}.png`;
        await writeFile(join(out, 'images', name), Buffer.from(image, 'base64'));
        pictures.push(`### ${b.number}. ${cell(b.text)}`, '', `![Before and after](images/${name})`, '');
      }
    }
  });
  const changed = rows.filter((r) => r.change !== 'Same').length;
  await writeFile(join(out, 'comparison.md'), [
    `# ${cell(after.title)}: what changed`, '', `${changed} of ${rows.length} steps look different.`, '',
    '| Before | After | Change |', '| --- | --- | --- |',
    ...rows.map((r) => `| ${cell(r.a?.text) || '–'} | ${cell(r.b?.text) || '–'} | ${r.change} |`), '', ...pictures,
  ].join('\n'));
  return { changed, total: rows.length };
}
