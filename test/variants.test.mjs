// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { serve } from '../demo/serve.mjs';
import { launch, open } from '../src/browser.mjs';
import { align } from '../src/compare.mjs';
import { variants } from '../src/variants.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), FLOW = join(root, 'demo/create-project.flow.json');
let dir, v1, v2;
const cli = (...args) => new Promise((done) => execFile(process.execPath, [join(root, 'src/cli.mjs'), ...args], { cwd: dir }, (error, out, err) => done({ code: error?.code || 0, text: out + err })));

before(async () => { dir = await mkdtemp(join(tmpdir(), 'demo-recorder-')); [v1, v2] = await Promise.all([serve(1), serve(2)]); });
after(async () => { v1.close(); v2.close(); await rm(dir, { recursive: true, force: true }); });

test('one recording becomes other languages, themes and devices', async () => {
  const run = await cli('render', FLOW, '--url', v1.url, '--locale', 'de', '--theme', 'dark', '--device', 'mobile', '-o', 'sets', '--no-video');
  assert.equal(run.code, 0, run.text);
  const guide = await readFile(join(dir, 'sets/de-dark-mobile/guide.md'), 'utf8');
  for (const part of ['# Ein Projekt anlegen', 'Auf „Neues Projekt“ klicken', '„Frühjahrsaktion“ in „Projektname“ eingeben', '„Entwicklung“ in „Team“ auswählen', '## Ergebnis']) assert.ok(guide.includes(part), part);
  assert.match(await readFile(join(dir, 'sets/de-dark-mobile/demo.html'), 'utf8'), /<html lang="de">/);
});

test('interactive demo can be clicked through and asks for nothing online; comparison marks changes', async () => {
  const [a, b] = await Promise.all([
    cli('render', FLOW, '--url', v1.url, '-o', 'one', '--no-video'), cli('render', FLOW, '--url', v2.url, '--accept', '4', '-o', 'two', '--no-video')]);
  assert.equal(a.code, 0, a.text); assert.equal(b.code, 0, b.text);
  const browser = await launch();
  try {
    const { page } = await open(browser), requests = [], errors = [];
    page.on('request', (r) => { if (!/^(data|file):/.test(r.url())) requests.push(r.url()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(join(dir, 'one/demo.html')).href);
    for (let i = 1; i <= 4; i++) { assert.equal(await page.textContent('span'), `${i} / 5`); await page.click('.spot'); }
    assert.equal(await page.textContent('p'), 'Result');
    assert.equal(await page.isVisible('.spot'), false);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.textContent('span'), '4 / 5');
    assert.deepEqual([requests, errors], [[], []]);
  } finally { await browser.close(); }

  const run = await cli('compare', 'one', 'two', '-o', 'diff');
  assert.equal(run.code, 0, run.text);
  const text = await readFile(join(dir, 'diff/comparison.md'), 'utf8');
  assert.match(text, /4 of 4 steps look different/);
  assert.match(text, /Click "New project" \| Click "Create project"/);
  assert.match((await cli('compare', 'one', 'one', '-o', 'same')).text, /0 of 4 steps look different/);
});

test('comparison lines up added and removed steps', () => {
  const step = (text) => ({ action: 'click', text, was: text, now: text });
  assert.deepEqual(align([step('a'), step('b'), step('c')], [step('a'), step('x'), step('c')]).map((p) => p.map((s) => s?.text || '-').join('')), ['aa', 'b-', '-x', 'cc']);
});

test('rejects unknown looks before opening a browser', () => {
  assert.throws(() => variants({ theme: 'blue' }), /Unknown theme/);
  assert.throws(() => variants({ device: 'watch' }), /Unknown device/);
  assert.equal(variants({ locale: 'de,fr', theme: 'light,dark' }).length, 4);
});
