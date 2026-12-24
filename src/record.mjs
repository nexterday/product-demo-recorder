// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { launch, open, VIEWPORT } from './browser.mjs';
import { addStep, checkFlow } from './replay.mjs';
import { describeStep } from './text.mjs';

export async function record(url, { headless = false, title, state, log = () => {} } = {}) {
  checkFlow({ steps: [] }, url);
  const steps = [];
  const browser = await launch({ headless });
  const onStep = (step) => {
    addStep(steps, step);
    log(`${steps.length}. ${describeStep(steps.at(-1))}`);
    return steps.length;
  };
  let onStop;
  const stopped = new Promise((done) => { onStop = done; });
  const { page } = await open(browser, { listen: true, onStep, onStop: () => onStop(), state });
  await page.goto(url);
  await page.bringToFront();
  const pageTitle = title || (await page.title()) || 'Demo';
  return {
    page, browser, stopped,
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
