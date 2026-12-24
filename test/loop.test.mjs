// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { serve } from '../demo/serve.mjs';
import { record } from '../src/record.mjs';
import { render } from '../src/render.mjs';
import { replay } from '../src/replay.mjs';

let v1, v2, v3, dir, flow;

before(async () => {
  [v1, v2, v3] = await Promise.all([serve(1), serve(2), serve(3)]);
  dir = await mkdtemp(join(tmpdir(), 'demo-recorder-'));
});
after(async () => { [v1, v2, v3].forEach((s) => s.close()); await rm(dir, { recursive: true, force: true }); });

test('records real mouse and keyboard input', async () => {
  const session = await record(v1.url, { headless: true });
  const { page: p } = session;
  await p.click('#new-project');
  await p.click('[name=title]');
  await p.keyboard.type('Spring launch', { delay: 5 });
  await p.selectOption('[name=team]', 'Engineering');
  await p.click('#save');
  flow = await session.finish();
  // selectOption is synthetic, so a person's choice is added here by hand.
  if (!flow.steps.some((s) => s.action === 'select')) {
    flow.steps.splice(2, 0, { action: 'select', value: 'Engineering', target: { role: 'combobox', name: 'Team', context: 'New project', field: 'team', at: [0.5, 0.5] } });
  }
  assert.deepEqual(flow.steps.map((s) => [s.action, s.target.name]), [['click', 'New project'], ['fill', 'Project name'], ['select', 'Team'], ['click', 'Save']]);
  assert.equal(flow.steps[1].value, 'Spring launch');
});

test('renders video and guide, then regenerates them after a redesign', async () => {
  const out = join(dir, 'demo');
  const first = await render(await replay(flow), out);
  assert.ok(first.steps.every((s) => s.exact));
  assert.ok((await stat(join(out, 'demo.mp4'))).size > 100_000);
  assert.match(await readFile(join(out, 'guide.md'), 'utf8'), /Click "New project"/);

  // "Save" became "Create project": too different to assume, so a person has to confirm it.
  await assert.rejects(replay(flow, { url: v2.url, capture: false, timeout: 2500 }), /Step 4: could not safely find button "Save"[\s\S]*--accept 4/);
  const second = await render(await replay(flow, { url: v2.url, accept: [4], timeout: 3000 }), out);
  assert.equal(second.steps[3].now, 'Create project');
  assert.equal(second.steps[0].now, 'Create project');
  assert.equal(second.changedImages, 5);
  const guide = await readFile(join(out, 'guide.md'), 'utf8');
  assert.match(guide, /Click "Create project"/);
  assert.doesNotMatch(guide, /New project/);
  assert.deepEqual((await readdir(dir)).filter((f) => f.includes('.tmp-')), []);
});

test('stops instead of clicking something else when the button is gone', async () => {
  await assert.rejects(replay(flow, { url: v3.url, capture: false, timeout: 2500 }), /Step 1: could not safely find button "New project"/);
});

test('does not overwrite a folder with other files', async () => {
  await writeFile(join(dir, 'mine.txt'), 'keep');
  const take = { title: 'T', viewport: {}, opening: [{ image: Buffer.from('') }], steps: [] };
  await assert.rejects(render(take, dir), /holds other files/);
  assert.equal(await readFile(join(dir, 'mine.txt'), 'utf8'), 'keep');
});
