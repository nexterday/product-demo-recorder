// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

export const VIEWPORT = { width: 1280, height: 800 };
const source = (file) => readFile(new URL(file, import.meta.url), 'utf8');

export async function launch({ headless = true } = {}) {
  const executablePath = process.env.DEMO_BROWSER || undefined;
  try {
    return await chromium.launch({ headless, executablePath, handleSIGINT: headless, channel: executablePath ? undefined : 'chrome' });
  } catch (error) {
    throw new Error(`Could not start Chrome. Install it or set DEMO_BROWSER to a Chromium path.\n${error.message.split('\n')[0]}`);
  }
}

export async function open(browser, { listen = false, scale = 1, onStep, onStop, state, look = {} } = {}) {
  const context = await browser.newContext({
    viewport: look.viewport || VIEWPORT, deviceScaleFactor: scale, locale: look.locale || 'en-GB', colorScheme: look.theme || 'light', isMobile: !!look.mobile, hasTouch: !!look.mobile, storageState: state, reducedMotion: listen ? null : 'no-preference',
  });
  if (listen) {
    await context.exposeBinding('__demoRecorderStep', ({ page, frame }, step) => {
      const tab = context.pages().indexOf(page);
      if (tab > 0) step.tab = tab;
      // Frames from another site cannot describe themselves.
      if (frame !== page.mainFrame() && !step.frame) step.frame = { id: null, name: frame.name() || null, title: null, path: new URL(frame.url(), 'http://x').pathname, index: page.frames().indexOf(frame) - 1 };
      return onStep(step);
    });
  }
  if (onStop) await context.exposeBinding('__demoRecorderStop', () => onStop());
  await context.addInitScript({ content: await source('./page.js') });
  if (listen) await context.addInitScript({ content: await source('./listen.js') });
  const page = await context.newPage();
  return { context, page };
}
