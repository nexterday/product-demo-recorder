import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

export const VIEWPORT = { width: 1280, height: 800 };
const source = (file) => readFile(new URL(file, import.meta.url), 'utf8');

export async function launch({ headless = true } = {}) {
  const executablePath = process.env.RETAKE_BROWSER || undefined;
  try {
    return await chromium.launch({ headless, executablePath, handleSIGINT: headless, channel: executablePath ? undefined : 'chrome' });
  } catch (error) {
    throw new Error(`Could not start Chrome. Install it or set RETAKE_BROWSER to a Chromium path.\n${error.message.split('\n')[0]}`);
  }
}

export async function open(browser, { listen = false, scale = 1, onStep } = {}) {
  const context = await browser.newContext({
    viewport: VIEWPORT, deviceScaleFactor: scale, locale: 'en-GB', reducedMotion: listen ? null : 'no-preference',
  });
  if (listen) await context.exposeBinding('__retakeStep', (_source, step) => onStep(step));
  await context.addInitScript({ content: await source('./page.js') });
  if (listen) await context.addInitScript({ content: await source('./listen.js') });
  const page = await context.newPage();
  return { context, page };
}
