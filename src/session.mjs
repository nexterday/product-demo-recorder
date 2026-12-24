// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import { spawn } from 'node:child_process';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { launch, open } from './browser.mjs';
import { replay, StepError } from './replay.mjs';

// A bare origin moves a flow to another server; a full address replaces its start page.
export function startUrl(flowUrl, override) {
  if (!override) return flowUrl;
  const next = new URL(override), old = new URL(flowUrl);
  return next.pathname === '/' && !next.search ? new URL(old.pathname + old.search + old.hash, next.origin).href : next.href;
}

// Sessions and failure pictures are private, so the folder keeps itself out of git.
export async function privateFile(file, data) {
  await mkdir(dirname(file), { recursive: true });
  if (basename(dirname(file)) === '.demo-recorder') await writeFile(join(dirname(file), '.gitignore'), '*\n');
  await writeFile(file, data, { mode: 0o600 });
  await chmod(file, 0o600);
}

// Lets a person sign in by hand and keeps the resulting cookies.
export async function saveSession(url, file, { headless = false, ready } = {}) {
  const browser = await launch({ headless });
  let timer;
  try {
    const { context, page } = await open(browser);
    let state = null;
    const grab = async () => { state = await context.storageState().catch(() => state); };
    timer = setInterval(grab, 700);
    const closed = new Promise((done) => { page.once('close', done); browser.once('disconnected', done); process.once('SIGINT', done); });
    await page.goto(url);
    await (ready ? ready(page) : closed);
    clearInterval(timer);
    await grab();
    if (!state?.cookies.length && !state?.origins.length) throw new StepError('No session was found to save.');
    await privateFile(file, JSON.stringify(state));
  } finally {
    clearInterval(timer);
    await browser.close();
  }
}

function run(command) {
  return new Promise((done, fail) => {
    const child = spawn(command, { shell: true, stdio: ['ignore', 'inherit', 'inherit'] });
    child.once('error', fail);
    child.once('exit', (code) => (code === 0 ? done() : fail(new StepError(`The reset command failed (exit ${code}). Nothing was replayed.`))));
  });
}

// Brings the app to its starting point: data first, then a signed-in session.
export async function prepare({ reset, login, session, url } = {}) {
  if (reset) await run(reset);
  if (login) {
    const flow = JSON.parse(await readFile(login, 'utf8'));
    return (await replay(flow, { url: startUrl(flow.url, url && new URL(url).origin), capture: false })).state;
  }
  if (!session) return undefined;
  try { return JSON.parse(await readFile(session, 'utf8')); } catch { throw new StepError(`No session in ${session}. Run "demo-recorder login <url>" first.`); }
}
