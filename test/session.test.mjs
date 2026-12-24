// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launch, open } from '../src/browser.mjs';
import { saveSession, startUrl } from '../src/session.mjs';

const CLI = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));
const step = (action, role, name, extra = {}) => ({ action, target: { role, name, context: '', at: [0.1, 0.1] }, ...extra });
let server, url, dir;
const cli = (args, env = {}) => new Promise((done) => execFile(process.execPath, [CLI, ...args], { cwd: dir, env: { ...process.env, ...env } },
  (error, stdout, stderr) => done({ code: error?.code || 0, text: stdout + stderr })));

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'demo-recorder-'));
  // A small app with a login and a counter file that a reset can restore.
  server = createServer(async (request, response) => {
    const send = (body, headers = {}) => { response.writeHead(200, { 'content-type': 'text/html', ...headers }); response.end('<!doctype html><title>T</title>' + body); };
    if (request.url === '/in') {
      let body = ''; for await (const part of request) body += part;
      return new URLSearchParams(body).get('pw') === 'sample' ? send('Welcome', { 'set-cookie': 'who=sam; Path=/' }) : send('Wrong');
    }
    if (request.url === '/add') { await writeFile(join(dir, 'count'), 'used'); return send('Added'); }
    if (!request.headers.cookie?.includes('who=sam')) return send('<form method=post action=/in><label>Password <input type=password name=pw></label><button>Log in</button></form>');
    const count = await readFile(join(dir, 'count'), 'utf8').catch(() => 'fresh');
    send(count === 'fresh' ? '<form action=/add method=post><button>Add item</button></form>' : 'Nothing left to add');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${server.address().port}/`;
  await writeFile(join(dir, 'login.json'), JSON.stringify({ title: 'L', url, steps: [step('fill', 'textbox', 'Password', { env: 'DEMO_PW', target: { role: 'textbox', name: 'Password', type: 'password', context: '', at: [0, 0] } }), step('click', 'button', 'Log in')] }));
  await writeFile(join(dir, 'add.json'), JSON.stringify({ title: 'Add', url, viewport: { width: 1280, height: 800 }, steps: [step('click', 'button', 'Add item')] }));
});
after(async () => { server.closeAllConnections(); server.close(); await rm(dir, { recursive: true, force: true }); });

test('config with reset and login makes a flow repeatable', async () => {
  await writeFile(join(dir, 'demo-recorder.config.json'), JSON.stringify({ reset: 'rm -f count', login: 'login.json' }));
  for (let i = 0; i < 2; i++) {
    const run = await cli(['check', 'add.json'], { DEMO_PW: 'sample' });
    assert.equal(run.code, 0, run.text);
  }
  const failed = await cli(['check', 'add.json', '--reset', 'exit 3'], { DEMO_PW: 'sample' });
  assert.equal(failed.code, 2);
  assert.match(failed.text, /reset command failed/);
  await rm(join(dir, 'demo-recorder.config.json'));
});

test('a saved session is private and signs the replay in', async () => {
  const file = join(dir, 'session.json');
  await saveSession(url, file, { headless: true, ready: async (page) => { await page.fill('[name=pw]', 'sample'); await page.click('button'); await page.waitForSelector('text=Welcome'); } });
  assert.equal((await stat(file)).mode & 0o777, 0o600);
  await rm(join(dir, 'count'), { force: true });
  const run = await cli(['render', 'add.json', '--session', file, '-o', 'out']);
  assert.equal(run.code, 0, run.text);
  assert.equal((await cli(['check', 'add.json', '--session', 'missing.json'])).code, 2);

  // The browser itself has to accept the animation and see more than one frame.
  const data = await readFile(join(dir, 'out/demo.webp'));
  const browser = await launch();
  try {
    const { page } = await open(browser);
    await page.route('https://stage.invalid/', (route) => route.fulfill({ body: '' })); // image decoding needs a secure page
    await page.goto('https://stage.invalid/');
    const info = await page.evaluate(async (text) => {
      const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
      const decoder = new ImageDecoder({ data: bytes, type: 'image/webp' });
      await decoder.tracks.ready;
      await decoder.completed;
      const count = decoder.tracks.selectedTrack.frameCount;
      let total = 0; for (let i = 0; i < count; i++) total += (await decoder.decode({ frameIndex: i })).image.duration;
      return { count, seconds: total / 1e6 };
    }, data.toString('base64'));
    const { video } = JSON.parse(await readFile(join(dir, 'out/report.json'), 'utf8'));
    assert.ok(info.count > 5);
    assert.ok(Math.abs(info.seconds - video.seconds) < 0.3, `${info.seconds} against ${video.seconds}`);
  } finally { await browser.close(); }
});

test('moves a flow to another server', () => {
  assert.equal(startUrl('http://a.test/course?id=2', 'http://b.test'), 'http://b.test/course?id=2');
  assert.equal(startUrl('http://a.test/course?id=2', 'http://b.test/other'), 'http://b.test/other');
});
