#!/usr/bin/env node
// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import { readFile, stat } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { record, saveFlow } from './record.mjs';
import { describeStep } from './text.mjs';
import { render } from './render.mjs';
import { createInterface } from 'node:readline/promises';
import { compare } from './compare.mjs';
import { applyRepairs, replay, StepError } from './replay.mjs';
import { translated, variants } from './variants.mjs';
import { prepare, privateFile, saveSession, startUrl } from './session.mjs';

const HELP = `demo-recorder: record a web app once, regenerate its video and guide any time

  demo-recorder record <url> [-o demo.flow.json] [--title "Create a project"]
      Opens Chrome. Click through your app, then press Stop.
  demo-recorder login <url> [-o .demo-recorder/session.json]
      Opens Chrome. Sign in, then close the window. Use the result with --session.
  demo-recorder render <flow.json> [-o out/<name>] [--url <url>] [--update] [--accept <step>] [--skip <step>] [--no-video]
      Replays the flow and writes demo.mp4, guide.md and images.
      --update saves renamed or moved elements back into the flow.
      --accept confirms the closest match for a step that was refused.
      --skip leaves out a step that no longer exists.
      --locale de,fr  --theme light,dark  --device desktop,tablet,mobile
      Makes one set of files per combination. {locale} in --url is replaced.
  demo-recorder repair <flow.json> [--url <url>]
      Opens the app at each broken step so you can show the new way, then saves the flow.
  demo-recorder compare <old output> <new output> [-o comparison]
      Shows what changed between two runs, step by step.
  demo-recorder check <flow.json> [--url <url>]
      Replays without output. Exit code 1 if the interface changed, 2 if a step is broken.

Before a recording or replay:
  --reset <command>      Restores your test data. Runs in your shell.
  --login <flow.json>    Signs in by replaying a recorded login.
  --session <file>       Uses a session saved with "demo-recorder login".

These options can also be stored in demo-recorder.config.json, or another file named with --config:
  { "url": "http://localhost:8000", "reset": "npm run db:reset", "login": "login.flow.json" }
`;

const { values, positionals: [command, input, second] } = parseArgs({
  allowPositionals: true, allowNegative: true,
  options: { locale: { type: 'string' }, theme: { type: 'string' }, device: { type: 'string' }, reset: { type: 'string' }, login: { type: 'string' }, session: { type: 'string' }, config: { type: 'string' }, out: { type: 'string', short: 'o' }, url: { type: 'string' }, title: { type: 'string' }, update: { type: 'boolean' }, accept: { type: 'string', multiple: true, default: [] }, skip: { type: 'string', multiple: true, default: [] }, video: { type: 'boolean', default: true }, help: { type: 'boolean', short: 'h' } },
});
const log = (line) => console.log(line);
const drifted = (step) => !step.exact || step.renamed;

// Paths in the config are relative to it; command-line options win.
async function settings() {
  const file = resolve(values.config || 'demo-recorder.config.json');
  const text = await readFile(file, 'utf8').catch(() => null);
  if (text === null && values.config) throw new StepError(`No config file at ${file}.`);
  const config = JSON.parse(text || '{}');
  for (const key of ['login', 'session']) if (config[key]) config[key] = resolve(dirname(file), config[key]);
  const own = Object.fromEntries(['url', 'reset', 'login', 'session'].filter((k) => values[k]).map((k) => [k, values[k]]));
  if (own.session) delete config.login;
  return { ...config, ...own };
}

async function main() {
  if (values.help || !command || !input) return void console.log(HELP);
  if (command === 'login') {
    const file = resolve(values.out || '.demo-recorder/session.json');
    log('Sign in, then close the Chrome window (or press Ctrl+C here).');
    await saveSession(input, file);
    return log(`Saved the session to ${file}. It gives access to your account: do not commit or share it.`);
  }
  const setup = await settings();
  if (command === 'record') {
    const out = resolve(values.out || 'demo.flow.json');
    if (await stat(out).catch(() => null)) throw new StepError(`${out} already exists. Choose another name with -o.`);
    const session = await record(input, { title: values.title, state: await prepare({ ...setup, url: input }), log });
    log('Recording. Click through your app in the Chrome window that just opened.\nEach step appears here. Press the red Stop button in that window when you are done.');
    await new Promise((done) => {
      process.once('SIGINT', done);
      session.stopped.then(done);
      session.page.once('close', done);
      session.browser.once('disconnected', done);
    });
    const flow = await session.finish();
    if (!flow.steps.length) throw new StepError('Nothing was recorded. Use the Chrome window with the red Stop button; it confirms every step.');
    await saveFlow(out, flow);
    log(`Saved ${flow.steps.length} steps to ${out}`);
    return log(`\nNow make the video and guide:\n  demo-recorder render ${/^[\w./-]+$/.test(out) ? out : `'${out.replaceAll("'", "'\\''")}'`}`);
  }
  if (command === 'compare') {
    if (!second) throw new StepError('Name two output folders: demo-recorder compare <old> <new>.');
    const out = resolve(values.out || 'comparison');
    const { changed, total } = await compare(resolve(input), resolve(second), out);
    return log(`${changed} of ${total} steps look different. Wrote ${out}`);
  }
  if (!['render', 'check', 'repair'].includes(command)) throw new StepError(`Unknown command "${command}".\n\n${HELP}`);

  const flow = JSON.parse(await readFile(input, 'utf8'));
  if (command === 'repair') {
    const url = startUrl(flow.url, setup.url), ask = createInterface({ input: process.stdin, output: process.stdout });
    const { repaired } = await replay(flow, {
      url, capture: false, headless: false, state: await prepare({ ...setup, url }), log,
      onBroken: async ({ message }) => {
        log(message.split('\nShow the new way')[0]);
        await ask.question('Do this step in the Chrome window, then press Enter here. ');
      },
    }).finally(() => ask.close());
    if (!repaired.length) return log('Nothing to repair.');
    await saveFlow(input, applyRepairs(flow, repaired));
    for (const r of repaired) log(`Step ${r.number}: ${r.keep ? 'added before it' : 'replaced by'} ${r.steps.map((s) => describeStep(s)).join(', ') || 'nothing'}`);
    return log(`Saved ${input}`);
  }

  const looks = variants(values);
  const plain = setup.url?.replace('{locale}', 'en');
  const url = startUrl(flow.url, plain);
  const skip = values.skip.map(Number);
  const take = await replay(flow, { url, state: await prepare({ ...setup, url }), capture: command === 'render' && !looks.length, accept: values.accept.map(Number), skip, log });
  const changed = take.steps.filter(drifted);
  if (command === 'check') {
    log(changed.length ? `${changed.length} step(s) changed. Run "demo-recorder render" to refresh.` : 'All steps still match.');
    process.exitCode = changed.length ? 1 : 0;
    return;
  }
  const out = resolve(values.out || `out/${basename(input).replace(/(\.flow)?\.json$/, '')}`);
  if (looks.length) {
    // The first run found every step; each combination now follows it from a fresh start.
    let failed = 0;
    for (const { name, locale, look } of looks) {
      log(`\n${name}`);
      const there = startUrl(flow.url, setup.url?.replace('{locale}', locale || 'en'));
      const language = locale ? new Intl.Locale(locale).language : 'en';
      try {
        const next = await replay(locale ? translated(flow, take) : flow, { url: there, state: await prepare({ ...setup, url: there }), accept: values.accept.map(Number), skip: locale ? [] : skip, look, language, log });
        await render(next, resolve(out, name), { video: values.video });
      } catch (error) {
        if (!(error instanceof StepError)) throw error;
        failed++;
        log(error.message.split('\nShow the new way')[0]);
      }
    }
    if (failed) throw new StepError(`${failed} of ${looks.length} combinations could not be made.`);
    return log(`\nWrote ${looks.length} sets to ${out}`);
  }
  const report = await render(take, out, { video: values.video });
  if (values.update && (changed.length || skip.length)) {
    for (const step of changed) { const { anchor, ...target } = step.now; flow.steps[step.number - 1].target = target; }
    flow.steps = flow.steps.filter((_, index) => !skip.includes(index + 1));
    await saveFlow(input, flow);
    log(`Updated ${changed.length + skip.length} step(s) in ${input}`);
  }
  if (report.changedImages !== null) log(`${report.changedImages} of ${report.images.length} images changed since the last run`);
  log(`Wrote ${out}` + (report.video ? ` (${report.video.seconds}s video)\nVideo: ${resolve(out, 'demo.mp4')}` : ''));
}

main().catch(async (error) => {
  console.error(error instanceof StepError ? error.message : error);
  if (error.screenshot) {
    const file = resolve('.demo-recorder/failure.png');
    await privateFile(file, error.screenshot);
    console.error(`The page at that moment: ${file}`);
  }
  process.exitCode = 2;
});
