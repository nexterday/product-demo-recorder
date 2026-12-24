// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { record } from '../src/record.mjs';
import { addStep, replay } from '../src/replay.mjs';

let server, url;
before(async () => {
  server = createServer((_q, r) => r.setHeader('content-type', 'text/html').end('<!doctype html><title>T</title><label>City <input name=city></label><button style="position:fixed;left:50%;bottom:18px;transform:translateX(-50%)">Under the badge</button>'));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${server.address().port}/`;
});
after(() => { server.closeAllConnections(); server.close(); });

test('typing is kept when the window closes right after it', async () => {
  const shown = [], session = await record(url, { headless: true, log: (line) => shown.push(line) });
  await session.page.click('[name=city]');
  await session.page.keyboard.type('Bern');
  await session.page.waitForTimeout(900);
  assert.deepEqual(shown, ['1. Type "Bern" in "City"']);
  await session.page.keyboard.type(' West');
  await session.page.waitForTimeout(900);
  const flow = await session.finish();
  assert.deepEqual(flow.steps.map((s) => s.value), ['Bern West']);
});

test('the badge shows while recording, lets clicks through and stays out of replays', async () => {
  const session = await record(url, { headless: true });
  assert.equal(await session.page.locator('demo-recorder-badge').count(), 1);
  const box = await session.page.locator('button').boundingBox();
  await session.page.mouse.click(box.x + 20, box.y + box.height / 2);
  await session.page.waitForTimeout(200);
  const flow = await session.finish();
  assert.deepEqual(flow.steps.map((s) => s.target.name), ['Under the badge']);
  const [with_, without] = await Promise.all([replay(flow), replay({ ...flow, steps: [] })]);
  assert.ok(with_.opening.at(-1).image.equals(without.opening.at(-1).image));
});

test('Stop ends the recording, keeps the typing and is not a step', async () => {
  const session = await record(url, { headless: true });
  await session.page.click('[name=city]');
  await session.page.keyboard.type('Bern');
  const box = await session.page.locator('demo-recorder-badge').boundingBox();
  await session.page.mouse.click(box.x + box.width - 30, box.y + box.height / 2);
  await Promise.race([session.stopped, new Promise((_, fail) => setTimeout(() => fail(new Error('Stop did nothing')), 5000).unref())]);
  const flow = await session.finish();
  assert.deepEqual(flow.steps.map((s) => [s.action, s.value]), [['fill', 'Bern']]);
});

test('a secret typed during a repair becomes a variable, never a value', () => {
  const steps = [];
  addStep(steps, { action: 'fill', secret: true, value: 'x', target: { name: 'Password', field: 'pw' } });
  assert.deepEqual(steps, [{ action: 'fill', target: { name: 'Password', field: 'pw' }, env: 'DEMO_PW' }]);
});
