// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import { launch, open } from './browser.mjs';
import { describeStep } from './text.mjs';

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const gone = (error) => /not attached|detached|lost focus/i.test(error.message);

export class StepError extends Error {}

// Flow files may come from someone else. They must not reach local files or unrelated secrets.
export function checkFlow(flow, url = flow.url) {
  if (!Array.isArray(flow.steps) || !URL.canParse(url)) throw new StepError('This is not a flow file.');
  if (!/^https?:$/.test(new URL(url).protocol)) throw new StepError(`Only http and https addresses can be opened, not ${url}.`);
  for (const step of flow.steps) {
    if (step.env && !/^DEMO_[A-Z0-9_]+$/.test(step.env)) throw new StepError(`The flow asks for the environment variable ${step.env}. Only names starting with DEMO_ are allowed.`);
  }
}

// The tab a step happened in, once it has opened.
async function pageFor(context, step, number, timeout) {
  for (const start = Date.now(); Date.now() - start < timeout; await sleep(100)) {
    const page = context.pages()[step.tab || 0];
    if (page) return page;
  }
  throw new StepError(`Step ${number}: the tab it belongs to did not open.`);
}

// The page itself, or the embedded frame that matches the recorded one.
async function scopeFor(page, step) {
  if (!step.frame) return page.mainFrame();
  let best = null, bestScore = 0;
  for (const frame of page.frames().slice(1)) {
    const element = await frame.frameElement().catch(() => null);
    const now = await element?.evaluate((el) => window.__demoRecorderLib.describeFrame(el)).catch(() => null);
    if (!now) continue;
    const score = (now.id && now.id === step.frame.id ? 3 : 0) + (now.name && now.name === step.frame.name ? 3 : 0) +
      (now.title && now.title === step.frame.title ? 1 : 0) + (now.path && now.path === step.frame.path ? 2 : 0) + (now.index === step.frame.index ? 0.5 : 0);
    if (score > bestScore) { best = frame; bestScore = score; }
  }
  return bestScore >= 1 ? best : null;
}

async function locate(page, step, number, timeout, accept) {
  const start = Date.now();
  let result = null, scope = null, steadySince = 0, steadyKey = '';
  while (Date.now() - start < timeout) {
    try {
      scope = await scopeFor(page, step);
      if (!scope) { await sleep(100); continue; }
      result = await scope.evaluate((want) => window.__demoRecorderLib.resolve(want), step.target);
    } catch { await sleep(100); continue; } // the page is navigating
    if (result.exact) break;
    result.usable ||= accept && !!result.now && result.score > 0;
    // Accept a changed element only once the page has stopped moving, so a slow exact match still wins.
    const key = JSON.stringify([result.usable, result.now?.name, result.score]);
    if (key !== steadyKey) { steadyKey = key; steadySince = Date.now(); }
    if (result.usable && Date.now() - steadySince > 1200) break;
    await sleep(100);
  }
  if (!result?.exact && !result?.usable) {
    const near = (result?.closest || []).map((c) => `  - ${c.role} "${c.name}" (${Math.round(c.score * 100)}%)`).join('\n');
    const error = new StepError(`Step ${number}: could not safely find ${step.target.role} "${step.target.name}".` +
      (near ? `\nClosest on the page:\n${near}` : '\nNothing similar is on the page.') +
      '\nShow the new way with "demo-recorder repair".' +
      (near ? ` Or, if the first one above is right, use --accept ${number} --update.` : '') + ` If the step is no longer needed, use --skip ${number} --update.`);
    error.notFound = true;
    throw error;
  }
  const element = (await scope.evaluateHandle(() => window.__demoRecorderBest)).asElement();
  if (!element) throw new Error('Element is not attached');
  return { element, ...result };
}

async function perform(page, element, step, options, onType) {
  if (step.action === 'click') return element.click(options);
  if (step.action === 'select') return element.selectOption(step.option >= 0 ? { index: step.option } : { label: step.value }, options);
  if (step.action === 'press') return element.press(step.key, options);
  if (step.action !== 'fill') throw new StepError(`Unknown action "${step.action}".`);
  if (step.env) await element.evaluate((el) => { el.style.webkitTextSecurity = 'disc'; });
  await element.click(options);
  await element.fill('', options);
  const value = [...(step.env ? process.env[step.env] : step.value)];
  const size = Math.max(1, Math.ceil(value.length / 24));
  for (let i = 0; i < value.length; i += size) {
    // Typing goes wherever the focus is, so make sure a password cannot land in another field.
    if (!(await element.evaluate((el) => el.isConnected && el.ownerDocument.activeElement === el))) throw new Error('The field lost focus');
    await page.keyboard.type(value.slice(i, i + size).join(''));
    await onType();
  }
}

export async function replay(flow, {
  url = flow.url, capture = true, timeout = 8000, accept = [], skip = [], state, look = {}, language = 'en', headless = true, onBroken, log = () => {},
} = {}) {
  checkFlow(flow, url);
  const missing = flow.steps.filter((s) => s.env && !process.env[s.env]).map((s) => s.env);
  if (missing.length) throw new StepError(`Set these environment variables first: ${[...new Set(missing)].join(', ')}`);

  const viewport = look.viewport || flow.viewport;
  const browser = await launch({ headless });
  let page, onStep = () => {};
  try {
    const { page: first, context } = await open(browser, { scale: capture ? 2 : 1, state, look: { ...look, viewport }, listen: !!onBroken, onStep: (step) => onStep(step) });
    page = first;
    const shoot = async () => {
      if (!capture) return null;
      try { return await page.screenshot({ type: 'jpeg', quality: 92, timeout: 5000 }); } catch { return null; }
    };
    // Follow the page until it stops changing, keeping the frames in between as a transition.
    const settle = async () => {
      if (!capture) await sleep(150); // a click may only now start a page load
      await page.waitForLoadState('load', { timeout }).catch(() => {});
      if (!capture) return [];
      const frames = [], start = Date.now();
      let still = 0;
      while (Date.now() - start < 2500 && still < 3) {
        const shot = await shoot();
        if (shot && frames.length && shot.equals(frames.at(-1).image)) still++;
        else if (shot) { frames.push({ image: shot, at: Date.now() - start }); still = 0; }
        await sleep(30);
      }
      return frames;
    };

    await page.goto(url);
    const opening = await settle();
    const steps = [], repaired = [];
    for (const [index, recorded] of flow.steps.entries()) {
      const number = index + 1;
      const step = { ...recorded, value: recorded.values?.[language] ?? recorded.value };
      if (skip.includes(number)) { log(`${number}. skipped`); continue; }
      page = await pageFor(context, step, number, timeout);
      const typing = [];
      let found, text, renamed, box, before, option;
      const act = async (wait) => {
        for (let attempt = 1; ; attempt++) {
          try {
            found = await locate(page, step, number, wait, accept.includes(number));
            if (step.option >= 0) step.shown = await found.element.evaluate((el, i) => el.options[i]?.label, step.option);
            renamed = found.now.name !== step.target.name;
            text = describeStep(step, found.now, language);
            if (attempt === 1) log(`${number}. ${text}` + ((found.exact && !renamed) || step.target.anchor ? '' : `  [found again, ${Math.round(found.score * 100)}% match, was "${step.target.name}"]`));
            await found.element.scrollIntoViewIfNeeded({ timeout });
            box = await found.element.boundingBox();
            found.now.anchor = await found.element.evaluate((el) => window.__demoRecorderLib.anchor(el));
            before = await shoot();
            await perform(page, found.element, step, { timeout }, async () => typing.push(await shoot()));
            if (step.action === 'select') option = await found.element.evaluate((el) => el.selectedIndex).catch(() => undefined);
            return;
          } catch (error) {
            // Frameworks may swap an element while it is being used. The action did not happen, so find it again.
            if (gone(error) && attempt < 4) { typing.length = 0; continue; }
            if (error instanceof StepError) throw error;
            throw new StepError(`Step ${number}: "${text || describeStep(step)}" failed. ${error.message.split('\n')[0]}`);
          }
        }
      };
      try {
        await act(timeout);
      } catch (error) {
        if (!onBroken || !error.notFound) throw error;
        const shown = [];
        onStep = (s) => addStep(shown, s);
        await onBroken({ page, number, step, message: error.message });
        page = await pageFor(context, step, number, timeout);
        await settle();
        onStep = () => {};
        // If the person did not do the recorded step themselves and it can be done now, theirs lead up to it.
        const done = await page.evaluate(([want, all]) => all.some((s) => s.action === want.action && window.__demoRecorderLib.score(want.target, s.target) >= 0.5), [step, shown]);
        let keep = false;
        if (!done && shown.length) {
          try { await act(2500); keep = true; } catch (again) { if (!again.notFound) throw again; }
        }
        repaired.push({ number, steps: shown, keep });
        if (!keep) continue;
      }
      const { exact, score, now } = found;
      const after = await settle();
      steps.push({ number, action: step.action, text, box, before, typing: typing.filter(Boolean), after, exact, renamed, score, option, was: step.target, now });
    }
    return { state: await context.storageState(), title: flow.titles?.[language] || flow.title, language, viewport, opening, steps, repaired };
  } catch (error) {
    if (error instanceof StepError) error.screenshot = await page?.screenshot().catch(() => null);
    throw error;
  } finally {
    await browser.close();
  }
}

// Adds a step a person has just made and returns how many there are.
export function addStep(steps, { secret, ...step }) {
  const last = steps.at(-1);
  // Typing again in the same field replaces the earlier text.
  if (step.action === 'fill' && last?.action === 'fill' && JSON.stringify([last.target, last.tab]) === JSON.stringify([step.target, step.tab])) steps.pop();
  if (secret) {
    step.env = 'DEMO_' + (step.target.field || step.target.name || 'SECRET').toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    delete step.value;
  }
  return steps.push(step);
}

// Replaces repaired steps in a flow with the ones a person has just shown.
export function applyRepairs(flow, repaired) {
  const byNumber = new Map(repaired.map((r) => [r.number, r]));
  return {
    ...flow,
    steps: flow.steps.flatMap((step, index) => {
      const repair = byNumber.get(index + 1);
      return repair ? [...repair.steps, ...(repair.keep ? [step] : [])] : [step];
    }),
  };
}
