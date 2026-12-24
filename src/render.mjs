import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';

const BUNDLE = join(dirname(fileURLToPath(import.meta.resolve('mediabunny'))), '../../bundles/mediabunny.mjs');
const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
const escape = (s) => s.replace(/([\\`*_[\]<>#|])/g, '\\$1');

export async function render(take, out, { video = true } = {}) {
  // Everything is served from memory on a secure origin, which video encoding needs.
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
  const browser = await launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('https://stage.invalid/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: await readFile(new URL('./stage.html', import.meta.url)) });
      if (path === '/webp.js') return route.fulfill({ contentType: 'text/javascript', body: await readFile(new URL('./webp.js', import.meta.url)) });
      if (path === '/mediabunny.mjs') return route.fulfill({ contentType: 'text/javascript', body: await readFile(BUNDLE) });
      const shot = shots.get(path.replace('/shots/', ''));
      return shot ? route.fulfill({ contentType: 'image/jpeg', body: shot }) : route.fulfill({ status: 404, body: '' });
    });
    await page.goto('https://stage.invalid/');
    await page.waitForFunction('window.ready', null, { timeout: 15000 }).catch(() => { throw new Error(`Renderer did not start. ${errors.join(' ')}`); });

    await mkdir(join(temp, 'images'));
    const hashes = [];
    const still = async (file, id, box) => {
      const data = await page.evaluate(([f, b, v]) => window.renderStep(f, b, v), [id, box, take.viewport]);
      await writeFile(join(temp, 'images', file), Buffer.from(data, 'base64'));
      hashes.push(hash(shots.get(id)));
    };
    const lines = [`# ${escape(take.title)}`, ''];
    if (video) lines.push(`![${escape(take.title)}](demo.webp)`, '', '[Watch the video](demo.mp4)', '');
    for (const [i, step] of take.steps.entries()) {
      // For typing, show the field with its text in place.
      const typed = plan.steps[i].typing.at(-1);
      const file = `step-${String(step.number).padStart(2, '0')}.png`;
      await still(file, typed || plan.steps[i].before, step.box);
      lines.push(`${step.number}. ${escape(step.text)}`, '', `   ![Step ${step.number}](images/${file})`, '');
    }
    const last = plan.steps.at(-1)?.after.at(-1)?.file || plan.opening;
    await still('result.png', last, null);
    lines.push('## Result', '', '![Result](images/result.png)', '');
    await writeFile(join(temp, 'guide.md'), lines.join('\n'));

    let clip = null;
    if (video) {
      const { data, animation, ...info } = await page.evaluate((p) => window.renderVideo(p), plan);
      await writeFile(join(temp, 'demo.mp4'), Buffer.from(data, 'base64'));
      await writeFile(join(temp, 'demo.webp'), Buffer.from(animation, 'base64'));
      clip = info;
    }
    const report = {
      title: take.title, video: clip, images: hashes,
      steps: take.steps.map(({ number, text, exact, renamed, score, was, now }) => ({ number, text, exact, score, ...(renamed || !exact ? { was: was.name, now: now.name } : {}) })),
    };
    await writeFile(join(temp, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    // Replace the old output only after everything has worked.
    await rm(out, { recursive: true, force: true });
    await rename(temp, out);
    const changedImages = previous ? hashes.filter((h, i) => h !== previous.images?.[i]).length : null;
    return { ...report, changedImages };
  } finally {
    await browser.close();
    await rm(temp, { recursive: true, force: true });
  }
}
