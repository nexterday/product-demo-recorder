import { launch, open } from './browser.mjs';
import { describeStep } from './text.mjs';

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export class StepError extends Error {}

async function locate(page, step, number, timeout, accept) {
  const start = Date.now();
  let result = null, steadySince = 0, steadyKey = '';
  while (Date.now() - start < timeout) {
    try {
      result = await page.evaluate((want) => window.__retakeLib.resolve(want), step.target);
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
    throw new StepError(`Step ${number}: could not safely find ${step.target.role} "${step.target.name}".` +
      (near ? `\nClosest on the page:\n${near}` : '\nNothing similar is on the page.') + (near ? `\nIf the first one is right, run again with --accept ${number} --update.` : '\nRecord the flow again or edit this step.'));
  }
  const element = (await page.evaluateHandle(() => window.__retakeBest)).asElement();
  if (!element) throw new StepError(`Step ${number}: the element disappeared before it could be used.`);
  return { element, ...result };
}

export async function replay(flow, { url = flow.url, capture = true, timeout = 8000, accept = [], log = () => {} } = {}) {
  const missing = flow.steps.filter((s) => s.env && !process.env[s.env]).map((s) => s.env);
  if (missing.length) throw new StepError(`Set these environment variables first: ${[...new Set(missing)].join(', ')}`);

  const browser = await launch();
  try {
    const { page } = await open(browser, { scale: capture ? 2 : 1 });
    const shoot = async () => {
      if (!capture) return null;
      try { return await page.screenshot({ type: 'jpeg', quality: 92, timeout: 5000 }); } catch { return null; }
    };
    // Follow the page until two shots match, keeping the frames in between as a transition.
    const settle = async () => {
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
    const steps = [];
    for (const [index, step] of flow.steps.entries()) {
      const number = index + 1;
      const { element, exact, score, now } = await locate(page, step, number, timeout, accept.includes(number));
      await element.scrollIntoViewIfNeeded();
      const box = await element.boundingBox();
      const renamed = now.name !== step.target.name;
      const text = describeStep(step, now);
      log(`${number}. ${text}` + (exact && !renamed ? '' : `  [found again, ${Math.round(score * 100)}% match, was "${step.target.name}"]`));
      const before = await shoot();
      const typing = [];
      const options = { timeout };
      try {
        if (step.action === 'click') await element.click(options);
        else if (step.action === 'select') await element.selectOption({ label: step.value }, options);
        else if (step.action === 'press') await element.press(step.key, options);
        else if (step.action === 'fill') {
          if (step.env) await element.evaluate((el) => { el.style.webkitTextSecurity = 'disc'; });
          await element.click(options);
          await element.fill('', options);
          const value = [...(step.env ? process.env[step.env] : step.value)];
          const size = Math.max(1, Math.ceil(value.length / 24));
          for (let i = 0; i < value.length; i += size) {
            await page.keyboard.type(value.slice(i, i + size).join(''));
            typing.push(await shoot());
          }
        } else throw new StepError(`Step ${number}: unknown action "${step.action}".`);
      } catch (error) {
        if (error instanceof StepError) throw error;
        throw new StepError(`Step ${number}: "${text}" failed. ${error.message.split('\n')[0]}`);
      }
      const after = await settle();
      steps.push({ number, action: step.action, text, box, before, typing: typing.filter(Boolean), after, exact, renamed, score, was: step.target, now });
    }
    return { title: flow.title, viewport: flow.viewport, opening, steps };
  } finally {
    await browser.close();
  }
}
