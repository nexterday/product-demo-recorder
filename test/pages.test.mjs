// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { serve } from '../demo/serve.mjs';
import { record } from '../src/record.mjs';
import { applyRepairs, replay } from '../src/replay.mjs';

const target = (role, name) => ({ role, name, context: '', at: [0.5, 0.5] });
const PAGES = {
  '/editor': '<title>E</title><h1>Post</h1><iframe id="body_ifr" title="Rich text" src="/frame"></iframe><button onclick="this.textContent=frames[0].document.body.innerText">Publish</button>',
  '/frame': '<title>F</title><body contenteditable="true" aria-label="Story"></body>',
  '/tabs': '<title>A</title><a href="/second" target="_blank">Open report</a>',
  '/second': '<title>B</title><button onclick="document.title=\'done\'">Download</button>',
};
let server, url, v3;
before(async () => {
  server = createServer((request, response) => response.setHeader('content-type', 'text/html').end('<!doctype html>' + (PAGES[request.url] || '')));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${server.address().port}`;
  v3 = await serve(3);
});
after(() => { server.closeAllConnections(); server.close(); v3.close(); });

test('records and replays a rich text editor inside a frame', async () => {
  const session = await record(url + '/editor', { headless: true });
  await session.page.frameLocator('#body_ifr').locator('body').click();
  await session.page.keyboard.type('Hello there');
  await session.page.click('button');
  const flow = await session.finish();
  assert.deepEqual(flow.steps.map((s) => [s.action, s.target.name, s.frame?.id]), [['fill', 'Story', 'body_ifr'], ['click', 'Publish', undefined]]);
  assert.equal(flow.steps[0].value, 'Hello there');
  const take = await replay(flow, { capture: false });
  assert.equal(take.steps.length, 2);
});

test('follows a link into a new tab', async () => {
  const session = await record(url + '/tabs', { headless: true });
  const [second] = await Promise.all([session.page.waitForEvent('popup'), session.page.click('a')]);
  await second.click('button');
  const flow = await session.finish();
  assert.deepEqual(flow.steps.map((s) => s.tab || 0), [0, 1]);
  assert.equal((await replay(flow, { capture: false })).steps.length, 2);
});

test('repair replaces a step or puts new ones before it', async () => {
  const flow = { url: v3.url, steps: [{ action: 'click', target: target('button', 'New project') }, { action: 'click', target: target('link', 'People') }] };
  const { repaired } = await replay(flow, { capture: false, timeout: 2000, onBroken: ({ page }) => page.click('text=Export list') });
  assert.equal(repaired[0].keep, false);
  assert.deepEqual(applyRepairs(flow, repaired).steps.map((s) => s.target.name), ['Export list', 'People']);

  const before = { url: url + '/tabs', steps: [{ action: 'click', target: target('button', 'Download') }] };
  const fixed = await replay(before, { capture: false, timeout: 1500, onBroken: ({ page }) => page.evaluate(() => { document.body.innerHTML = '<button onclick="this.outerHTML=\'<button>Download</button>\'">Show menu</button>'; }).then(() => page.click('text=Show menu')) });
  assert.deepEqual(applyRepairs(before, fixed.repaired).steps.map((s) => s.target.name), ['Show menu', 'Download']);
});
