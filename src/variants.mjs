// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import { StepError } from './replay.mjs';

const DEVICES = { desktop: {}, mobile: { viewport: { width: 390, height: 844 }, mobile: true }, tablet: { viewport: { width: 820, height: 1180 }, mobile: true } };
const list = (text) => (text || '').split(',').map((s) => s.trim()).filter(Boolean);

// Every requested combination of language, theme and device.
export function variants({ locale, theme, device }) {
  const locales = list(locale), themes = list(theme), devices = list(device);
  for (const t of themes) if (!['light', 'dark'].includes(t)) throw new StepError(`Unknown theme "${t}". Use light or dark.`);
  for (const d of devices) if (!DEVICES[d]) throw new StepError(`Unknown device "${d}". Use ${Object.keys(DEVICES).join(', ')}.`);
  for (const l of locales) try { new Intl.Locale(l); } catch { throw new StepError(`Unknown language "${l}".`); }
  if (!locales.length && !themes.length && !devices.length) return [];
  const all = [];
  for (const l of locales.length ? locales : [null]) for (const t of themes.length ? themes : [null]) for (const d of devices.length ? devices : [null]) {
    all.push({ name: [l, t, d].filter(Boolean).join('-'), locale: l, look: { ...(l && { locale: l }), ...(t && { theme: t }), ...DEVICES[d || 'desktop'] } });
  }
  return all;
}

// Labels differ between languages, so steps are followed by their place in the document.
// That is only safe right after a normal run of the same version has shown where each step is.
export function translated(flow, take) {
  return { ...flow, steps: take.steps.map((done) => ({ ...flow.steps[done.number - 1], target: done.now, option: done.option })) };
}

