// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';
import { interactive } from './interactive.mjs';
import { words } from './text.mjs';

const BUNDLE = join(dirname(fileURLToPath(import.meta.resolve('mediabunny'))), '../../bundles/mediabunny.mjs');
const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
const escape = (s) => String(s).replace(/\s+/g, ' ').replace(/([\\`*_[\]<>#|])/g, '\\$1');

// Opens the drawing page. Everything is served from memory on a secure origin, which video encoding needs.
export async function withStage(shots, use) {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const local = { '/': ['text/html', new URL('./stage.html', import.meta.url)], '/webp.js': ['text/javascript', new URL('./webp.js', import.meta.url)], '/mediabunny.mjs': ['text/javascript', BUNDLE] };
    await page.route('**', async (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
      if (url.origin !== 'https://stage.invalid') return route.abort();
      if (local[url.pathname]) return route.fulfill({ contentType: local[url.pathname][0], body: await readFile(local[url.pathname][1]) });
      const shot = shots.get(url.pathname.replace('/shots/', ''));
      return shot ? route.fulfill({ body: shot }) : route.fulfill({ status: 404, body: '' });
    });
    await page.goto('https://stage.invalid/');
    await page.waitForFunction('window.ready', null, { timeout: 15000 }).catch(() => { throw new Error(`Renderer did not start. ${errors.join(' ')}`); });
    return await use(page);
  } finally {
    await browser.close();
  }
}

export async function render(take, out, { video = true } = {}) {
  const shots = new Map();
  const put = (id, image) => { shots.set(id, image); return id; };
  const plan = {
    title: take.title, viewport: take.viewport,
    opening: put('opening', take.opening.at(-1).image),
    steps: take.steps.map((s) => ({
      text: s.text, box: s.box,
      before: put(`${s.number}-before`, s.before),
      typing: s.typing.map((image, i) => put(`${s.number}-type-${i}`, image)),
      after: s.after.map((f, i) => ({ file: put(`${s.number}-after-${i}`, f.image), at: f.at })),
    })),
  };
  const existing = await readdir(out).catch(() => []);
  if (existing.length && !(existing.includes('report.json') && existing.includes('guide.md'))) {
    throw new Error(`${out} holds other files. Choose an empty folder or an earlier output folder with -o.`);
  }
  const previous = JSON.parse(await readFile(join(out, 'report.json'), 'utf8').catch(() => 'null'));
  await mkdir(dirname(out), { recursive: true });
  const temp = await mkdtemp(out + '.tmp-');
  try {
    return await withStage(shots, async (page) => {
    await mkdir(join(temp, 'images'));
    await mkdir(join(temp, 'raw'));
    const w = words(take.language), slides = [], { width, height } = take.viewport;
    const hashes = [];
    const still = async (file, id, box) => {
      const data = await page.evaluate(([f, b, v]) => window.renderStep(f, b, v), [id, box, take.viewport]);
      await writeFile(join(temp, 'images', file), Buffer.from(data, 'base64'));
      hashes.push(hash(shots.get(id)));
    };
    const lines = [`# ${escape(take.title)}`, ''];
    if (video) lines.push(`![${escape(take.title)}](demo.webp)`, '', `[${w.video}](demo.mp4)`, '');
    for (const [i, step] of take.steps.entries()) {
      // For typing, show the field with its text in place.
      const typed = plan.steps[i].typing.at(-1);
      const file = `step-${String(step.number).padStart(2, '0')}.png`;
      await still(file, typed || plan.steps[i].before, step.box);
      const picture = await page.evaluate(([f, n]) => window.renderPlain(f, n), [typed || plan.steps[i].before, 1600]);
      await writeFile(join(temp, 'raw', file.replace('.png', '.webp')), Buffer.from(picture, 'base64'));
      const { box } = step;
      slides.push({ text: step.text, image: `data:image/webp;base64,${picture}`, spot: [box.x / width, box.y / height, box.width / width, box.height / height].map((v) => +(v * 100).toFixed(2)) });
      lines.push(`${step.number}. ${escape(step.text)}`, '', `   ![${w.step} ${step.number}](images/${file})`, '');
    }
    const last = plan.steps.at(-1)?.after.at(-1)?.file || plan.opening;
    await still('result.png', last, null);
    lines.push(`## ${w.result}`, '', `![${w.result}](images/result.png)`, '');
    await writeFile(join(temp, 'guide.md'), lines.join('\n'));
    slides.push({ text: w.result, image: `data:image/webp;base64,${await page.evaluate(([f, n]) => window.renderPlain(f, n), [last, 1600])}`, spot: null });
    await writeFile(join(temp, 'demo.html'), interactive({ title: take.title, language: take.language, viewport: take.viewport, slides }));

    let clip = null;
    if (video) {
      const { data, animation, ...info } = await page.evaluate((p) => window.renderVideo(p), plan);
      await writeFile(join(temp, 'demo.mp4'), Buffer.from(data, 'base64'));
      await writeFile(join(temp, 'demo.webp'), Buffer.from(animation, 'base64'));
      clip = info;
    }
    const report = {
      title: take.title, video: clip, images: hashes,
      steps: take.steps.map(({ number, action, text, exact, renamed, score, was, now }) => ({ number, action, text, exact, score, was: was.name, now: now.name })),
    };
    await writeFile(join(temp, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    // Replace the old output only after everything has worked.
    await rm(out, { recursive: true, force: true });
    await rename(temp, out);
    const changedImages = previous ? hashes.filter((h, i) => h !== previous.images?.[i]).length : null;
    return { ...report, changedImages };
    });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
