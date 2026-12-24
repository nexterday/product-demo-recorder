// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

// Runs inside the page while recording and reports what the user does.
(() => {
  if (window.__demoRecorderListening) return;
  window.__demoRecorderListening = true;
  const lib = () => window.__demoRecorderLib;
  // Shows which window is recording. Only its Stop button takes clicks, and it is never part of a video.
  let badge = null;
  function show(text) {
    if (window.top !== window || !document.documentElement) return;
    if (!badge?.host.isConnected) {
      const host = document.createElement('demo-recorder-badge');
      Object.assign(host.style, { all: 'initial', position: 'fixed', left: '50%', bottom: '18px', transform: 'translateX(-50%)', zIndex: '2147483647', pointerEvents: 'none' });
      host.setAttribute('aria-hidden', 'true');
      const bar = document.createElement('div'), label = document.createElement('span');
      Object.assign(bar.style, { display: 'flex', alignItems: 'center', gap: '12px', font: '600 14px system-ui, sans-serif', color: '#fff', background: '#1d2026', borderRadius: '99px', padding: '7px 8px 7px 16px', minHeight: '32px', whiteSpace: 'nowrap', boxShadow: '0 4px 16px rgba(0,0,0,.35)' });
      bar.append(label);
      // A repair is finished in the terminal, so it has no Stop button.
      if (window.__demoRecorderStop) {
        const stop = document.createElement('button');
        stop.textContent = '\u25A0 Stop';
        stop.tabIndex = -1;
        Object.assign(stop.style, { all: 'unset', pointerEvents: 'auto', cursor: 'pointer', background: '#d92d32', borderRadius: '99px', padding: '7px 16px' });
        stop.addEventListener('mousedown', (e) => e.preventDefault());
        stop.addEventListener('click', (e) => {
          if (!e.isTrusted) return;
          flush();
          window.__demoRecorderStop();
        });
        bar.append(stop);
      }
      host.attachShadow({ mode: 'closed' }).append(bar);
      document.documentElement.append(host);
      badge = { host, label };
    }
    badge.label.textContent = text;
  }
  const start = () => show('Recording');
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start); else start();

  const send = (step) => {
    try { if (window.frameElement) step.frame = lib().describeFrame(window.frameElement); } catch { /* another site's frame */ }
    return window.__demoRecorderStep(step).then((count) => { if (count) show(`Step ${count} recorded`); }).catch(() => {});
  };
  const TEXT = 'input:not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]):not([type=file]),textarea,[contenteditable=true],[contenteditable=""]';

  let pending = null; // text field with unreported typing
  let implicitSubmit = false;
  let timer;

  // Reports typing so far. A later report for the same field replaces this one.
  function report() {
    if (!pending) return;
    const { el, target } = pending, value = el.value ?? el.innerText.trim();
    if (value === pending.sent) return;
    pending.sent = value;
    const secret = el.type === 'password' || /cc-|one-time-code|password/.test(el.autocomplete || '') ||
      /pass(word|phrase|code)|secret|token|api.?key|credit.?card|cvc|\bpin\b|\botp\b|passwort|kennwort|mot de passe|contraseña/i.test([target.name, target.field, target.id].join(' '));
    send({ action: 'fill', target, secret, value: secret ? null : value });
  }

  function flush() {
    clearTimeout(timer);
    report();
    pending = null;
  }

  addEventListener('input', (e) => {
    if (!e.isTrusted || !e.target.matches?.(TEXT)) return;
    if (pending?.el !== e.target) {
      flush();
      pending = { el: e.target, target: lib().describe(e.target) };
    }
    clearTimeout(timer);
    timer = setTimeout(report, 500);
  }, true);
  addEventListener('change', (e) => {
    if (!e.isTrusted) return;
    if (e.target.matches?.('select')) {
      send({ action: 'select', target: lib().describe(e.target), value: e.target.selectedOptions[0]?.label || '' });
    } else if (pending?.el === e.target) flush();
  }, true);
  addEventListener('keydown', (e) => {
    if (!e.isTrusted || e.key !== 'Enter' || !e.target.matches?.('input')) return;
    const target = lib().describe(e.target);
    flush();
    implicitSubmit = true;
    setTimeout(() => { implicitSubmit = false; });
    send({ action: 'press', key: 'Enter', target });
  }, true);
  addEventListener('click', (e) => {
    if (!e.isTrusted || e.target === badge?.host) return;
    if (implicitSubmit && e.detail === 0) return;
    const el = lib().target(e.target);
    // Text fields and selects are reported when their value changes; a label passes its click on.
    if (!el || el.matches(TEXT + ',select') || (el.tagName === 'LABEL' && el.control)) return;
    flush();
    send({ action: 'click', target: lib().describe(el) });
  }, true);
  addEventListener('blur', (e) => { if (pending && (e.target === pending.el || e.target === window)) flush(); }, true);
  addEventListener('pagehide', flush, true);
})();
