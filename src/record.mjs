import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { launch, open, VIEWPORT } from './browser.mjs';
import { checkFlow } from './replay.mjs';
import { describeStep } from './text.mjs';

export async function record(url, { headless = false, title, state, log = () => {} } = {}) {
  checkFlow({ steps: [] }, url);
  const steps = [];
  const browser = await launch({ headless });
  const onStep = (step) => {
    const last = steps.at(-1);
    // Typing again in the same field replaces the earlier text.
    if (step.action === 'fill' && last?.action === 'fill' && JSON.stringify(last.target) === JSON.stringify(step.target)) steps.pop();
    if (step.secret) step.env = 'RETAKE_' + (step.target.field || step.target.name || 'SECRET').toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    delete step.secret;
    if (step.env) delete step.value;
    steps.push(step);
    log(`${steps.length}. ${describeStep(step)}`);
  };
  const { page } = await open(browser, { listen: true, onStep, state });
  await page.goto(url);
  const pageTitle = title || (await page.title()) || 'Demo';
  return {
    page, browser,
    async finish() {
      if (browser.isConnected()) await browser.close();
      return { version: 1, title: pageTitle, url, viewport: VIEWPORT, steps };
    },
  };
}

export async function saveFlow(file, flow) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(flow, null, 2) + '\n');
}
