// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { record } from '../src/record.mjs';
import { replay } from '../src/replay.mjs';

async function page(html, use) {
  const server = createServer((_q, r) => r.setHeader('content-type', 'text/html').end('<!doctype html><title>T</title>' + html));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try { return await use(`http://127.0.0.1:${server.address().port}/`); } finally { server.closeAllConnections(); server.close(); }
}

test('never replaces a safe button with a destructive one', () => page('<button onclick="document.title=1">Delete project</button>', (url) =>
  assert.rejects(replay({ url, steps: [{ action: 'click', target: { role: 'button', name: 'New project', context: '', at: [0, 0] } }] }, { capture: false, timeout: 2000 }), /could not safely find/)));

test('picks the right row, and refuses to guess between equal ones', () => page(
  '<ul>' + ['Anna', 'Ben', 'Carla'].map((n) => `<li>${n} <button onclick="document.title='${n}'">Edit</button></li>`).join('') + '</ul>', async (url) => {
    const target = { role: 'button', name: 'Edit', context: 'Ben', at: [0.1, 0.05] };
    const take = await replay({ url, steps: [{ action: 'click', target }] }, { capture: false });
    assert.equal(take.steps[0].now.context, 'Ben');
    await assert.rejects(replay({ url, steps: [{ action: 'click', target: { ...target, context: 'Zoe' } }] }, { capture: false, timeout: 2000 }), /could not safely find/);
  }));

test('never stores passwords and submits a form with Enter once', () => page(
  '<form onsubmit="event.preventDefault();document.title=\'in\'"><label>User <input name=user></label><label>Password <input name=pw type=password></label><button>Log in</button></form>', async (url) => {
    const session = await record(url, { headless: true });
    await session.page.click('[name=user]');
    await session.page.keyboard.type('sam');
    await session.page.click('[name=pw]');
    await session.page.keyboard.type('not-a-real-one');
    await session.page.keyboard.press('Enter');
    const result = await session.finish();
    assert.deepEqual(result.steps.map((s) => s.action), ['fill', 'fill', 'press']);
    assert.ok(!JSON.stringify(result).includes('not-a-real-one'));
    assert.equal(result.steps[1].env, 'DEMO_PW');
    await assert.rejects(replay(result, { capture: false }), /DEMO_PW/);
  }));

test('finds a clickable card without semantics again', () => page(
  '<style>article{cursor:pointer;padding:20px}</style>' + ['Alpha', 'Beta'].map((n) => `<article onclick="document.title='${n}'"><h3>${n}</h3><p>Some long text</p></article>`).join(''), async (url) => {
    const session = await record(url, { headless: true });
    await session.page.click('text=Beta');
    const result = await session.finish();
    assert.equal(result.steps[0].target.name, 'Beta');
    assert.ok((await replay(result, { capture: false })).steps[0].exact);
  }));

test('finds an element again when the page swaps it out', () => page(
  `<label>City <input name=city></label><script>
    let swaps = 0;
    document.addEventListener('mouseover', (e) => { if (e.target.name === 'city' && swaps++ < 2) e.target.replaceWith(e.target.cloneNode()); });
  </script>`, async (url) => {
    const target = { role: 'textbox', name: 'City', context: '', field: 'city', at: [0.1, 0.03] };
    const take = await replay({ url, steps: [{ action: 'fill', value: 'Bern', target }] }, { capture: false });
    assert.equal(take.steps.length, 1);
  }));

test('handles styled switches whose input is transparent, across a role change', () => page(
  '<label><input type=checkbox role=switch name=mode style="opacity:0" onchange="document.title=this.checked"> Edit mode</label>', async (url) => {
    const target = { role: 'checkbox', name: 'Edit mode', context: '', field: 'mode', type: 'checkbox', at: [0.1, 0.03] };
    const take = await replay({ url, steps: [{ action: 'click', target }] }, { capture: false });
    assert.equal(take.steps[0].now.role, 'switch');
  }));

test('treats a link inside a menu item of the same name as one target', () => page(
  '<div role=menuitem tabindex=0><a href="#a">Assignment</a></div><div role=menuitem tabindex=0><a href="#b">Quiz</a></div>', async (url) => {
    const target = { role: 'link', name: 'Assignment', context: 'Old dialog', at: [0.5, 0.5] };
    const take = await replay({ url, steps: [{ action: 'click', target }] }, { capture: false });
    assert.equal(take.steps[0].now.role, 'link');
  }));

test('a flow from someone else cannot read local files or other secrets', async () => {
  const step = { action: 'fill', env: 'HOME', target: { role: 'textbox', name: 'x', at: [0, 0] } };
  await assert.rejects(replay({ url: 'http://127.0.0.1:1/', steps: [step] }), /Only names starting with DEMO_/);
  await assert.rejects(replay({ url: 'file:///etc/hosts', steps: [] }), /Only http and https/);
  await assert.rejects(replay({ url: 'http://127.0.0.1:1/' }), /not a flow file/);
});

test('keeps keys out of the flow even in plain text fields', () => page('<label>API key <input name=k></label><label>City <input name=c></label>', async (url) => {
  const session = await record(url, { headless: true });
  await session.page.click('[name=k]'); await session.page.keyboard.type('sample-value');
  await session.page.click('[name=c]'); await session.page.keyboard.type('Bern');
  await session.page.click('[name=k]');
  const flow = await session.finish();
  assert.deepEqual(flow.steps.map((s) => s.value ?? s.env), ['DEMO_K', 'Bern']);
  assert.ok(!JSON.stringify(flow).includes('sample-value'));
}));
