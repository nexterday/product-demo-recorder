#!/usr/bin/env node
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { record, saveFlow } from './record.mjs';
import { render } from './render.mjs';
import { replay, StepError } from './replay.mjs';
import { prepare, saveSession, startUrl } from './session.mjs';

const HELP = `retake: record a web app once, regenerate its video and guide any time

  retake record <url> [-o demo.flow.json] [--title "Create a project"]
      Opens Chrome. Click through your app, then close the window.
  retake login <url> [-o .retake/session.json]
      Opens Chrome. Sign in, then close the window. Use the result with --session.
  retake render <flow.json> [-o out/<name>] [--url <url>] [--update] [--accept <step>] [--skip <step>] [--no-video]
      Replays the flow and writes demo.mp4, guide.md and images.
      --update saves renamed or moved elements back into the flow.
      --accept confirms the closest match for a step that was refused.
      --skip leaves out a step that no longer exists.
  retake check <flow.json> [--url <url>]
      Replays without output. Exit code 1 if the interface changed, 2 if a step is broken.

Before a recording or replay:
  --reset <command>      Restores your test data. Runs in your shell.
  --login <flow.json>    Signs in by replaying a recorded login.
  --session <file>       Uses a session saved with "retake login".

These options can also be stored in retake.config.json, or another file named with --config:
  { "url": "http://localhost:8000", "reset": "npm run db:reset", "login": "login.flow.json" }
`;

const { values, positionals: [command, input] } = parseArgs({
  allowPositionals: true, allowNegative: true,
  options: { reset: { type: 'string' }, login: { type: 'string' }, session: { type: 'string' }, config: { type: 'string' }, out: { type: 'string', short: 'o' }, url: { type: 'string' }, title: { type: 'string' }, update: { type: 'boolean' }, accept: { type: 'string', multiple: true, default: [] }, skip: { type: 'string', multiple: true, default: [] }, video: { type: 'boolean', default: true }, help: { type: 'boolean', short: 'h' } },
});
const log = (line) => console.log(line);
const drifted = (step) => !step.exact || step.renamed;

// Paths in the config are relative to it; command-line options win.
async function settings() {
  const file = resolve(values.config || 'retake.config.json');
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
    const file = resolve(values.out || '.retake/session.json');
    log('Sign in, then close the Chrome window (or press Ctrl+C here).');
    await saveSession(input, file);
    return log(`Saved the session to ${file}. It gives access to your account: do not commit or share it.`);
  }
  const setup = await settings();
  if (command === 'record') {
    const out = resolve(values.out || 'demo.flow.json');
    if (await stat(out).catch(() => null)) throw new StepError(`${out} already exists. Choose another name with -o.`);
    const session = await record(input, { title: values.title, state: await prepare({ ...setup, url: input }), log });
    log('Recording. Click through your app, then close the Chrome window (or press Ctrl+C here).');
    await new Promise((done) => {
      process.once('SIGINT', done);
      session.page.once('close', done);
      session.browser.once('disconnected', done);
    });
    const flow = await session.finish();
    if (!flow.steps.length) throw new StepError('Nothing was recorded.');
    await saveFlow(out, flow);
    return log(`Saved ${flow.steps.length} steps to ${out}`);
  }
  if (command !== 'render' && command !== 'check') throw new StepError(`Unknown command "${command}".\n\n${HELP}`);

  const flow = JSON.parse(await readFile(input, 'utf8'));
  const url = startUrl(flow.url, setup.url);
  const skip = values.skip.map(Number);
  const take = await replay(flow, { url, state: await prepare({ ...setup, url }), capture: command === 'render', accept: values.accept.map(Number), skip, log });
  const changed = take.steps.filter(drifted);
  if (command === 'check') {
    log(changed.length ? `${changed.length} step(s) changed. Run "retake render" to refresh.` : 'All steps still match.');
    process.exitCode = changed.length ? 1 : 0;
    return;
  }
  const out = resolve(values.out || `out/${basename(input).replace(/(\.flow)?\.json$/, '')}`);
  const report = await render(take, out, { video: values.video });
  if (values.update && (changed.length || skip.length)) {
    for (const step of changed) { const { anchor, ...target } = step.now; flow.steps[step.number - 1].target = target; }
    flow.steps = flow.steps.filter((_, index) => !skip.includes(index + 1));
    await saveFlow(input, flow);
    log(`Updated ${changed.length + skip.length} step(s) in ${input}`);
  }
  if (report.changedImages !== null) log(`${report.changedImages} of ${report.images.length} images changed since the last run`);
  log(`Wrote ${out}` + (report.video ? ` (${report.video.seconds}s video)` : ''));
}

main().catch(async (error) => {
  console.error(error instanceof StepError ? error.message : error);
  if (error.screenshot) {
    const file = resolve('.retake/failure.png');
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, error.screenshot, { mode: 0o600 });
    console.error(`The page at that moment: ${file}`);
  }
  process.exitCode = 2;
});
