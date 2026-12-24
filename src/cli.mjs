#!/usr/bin/env node
import { readFile, stat } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { record, saveFlow } from './record.mjs';
import { render } from './render.mjs';
import { replay, StepError } from './replay.mjs';

const HELP = `retake: record a web app once, regenerate its video and guide any time

  retake record <url> [-o demo.flow.json] [--title "Create a project"]
      Opens Chrome. Click through your app, then close the window.
  retake render <flow.json> [-o out/<name>] [--url <url>] [--update] [--accept <step>] [--no-video]
      Replays the flow and writes demo.mp4, guide.md and images.
      --update saves renamed or moved elements back into the flow.
      --accept confirms the closest match for a step that was refused.
  retake check <flow.json> [--url <url>]
      Replays without output. Exit code 1 if the interface changed, 2 if a step is broken.
`;

const { values, positionals: [command, input] } = parseArgs({
  allowPositionals: true, allowNegative: true,
  options: { out: { type: 'string', short: 'o' }, url: { type: 'string' }, title: { type: 'string' }, update: { type: 'boolean' }, accept: { type: 'string', multiple: true, default: [] }, video: { type: 'boolean', default: true }, help: { type: 'boolean', short: 'h' } },
});
const log = (line) => console.log(line);
const drifted = (step) => !step.exact || step.renamed;

async function main() {
  if (values.help || !command || !input) return void console.log(HELP);
  if (command === 'record') {
    const out = resolve(values.out || 'demo.flow.json');
    if (await stat(out).catch(() => null)) throw new StepError(`${out} already exists. Choose another name with -o.`);
    const session = await record(input, { title: values.title, log });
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
  const take = await replay(flow, { url: values.url, capture: command === 'render', accept: values.accept.map(Number), log });
  const changed = take.steps.filter(drifted);
  if (command === 'check') {
    log(changed.length ? `${changed.length} step(s) changed. Run "retake render" to refresh.` : 'All steps still match.');
    process.exitCode = changed.length ? 1 : 0;
    return;
  }
  const out = resolve(values.out || `out/${basename(input).replace(/(\.flow)?\.json$/, '')}`);
  const report = await render(take, out, { video: values.video });
  if (values.update && changed.length) {
    for (const step of changed) flow.steps[step.number - 1].target = step.now;
    await saveFlow(input, flow);
    log(`Updated ${changed.length} step(s) in ${input}`);
  }
  if (report.changedImages !== null) log(`${report.changedImages} of ${report.images.length} images changed since the last run`);
  log(`Wrote ${out}` + (report.video ? ` (${report.video.seconds}s video)` : ''));
}

main().catch((error) => {
  console.error(error instanceof StepError ? error.message : error);
  process.exitCode = 2;
});
