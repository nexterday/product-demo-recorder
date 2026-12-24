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
    assert.equal(result.steps[1].env, 'RETAKE_PW');
    await assert.rejects(replay(result, { capture: false }), /RETAKE_PW/);
  }));

test('finds a clickable card without semantics again', () => page(
  '<style>article{cursor:pointer;padding:20px}</style>' + ['Alpha', 'Beta'].map((n) => `<article onclick="document.title='${n}'"><h3>${n}</h3><p>Some long text</p></article>`).join(''), async (url) => {
    const session = await record(url, { headless: true });
    await session.page.click('text=Beta');
    const result = await session.finish();
    assert.equal(result.steps[0].target.name, 'Beta');
    assert.ok((await replay(result, { capture: false })).steps[0].exact);
  }));
