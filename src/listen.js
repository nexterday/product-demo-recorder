// Runs inside the page while recording and reports what the user does.
(() => {
  if (window.__demoRecorderListening) return;
  window.__demoRecorderListening = true;
  const lib = () => window.__demoRecorderLib;
  const send = (step) => {
    try { if (window.frameElement) step.frame = lib().describeFrame(window.frameElement); } catch { /* another site's frame */ }
    return window.__demoRecorderStep(step);
  };
  const TEXT = 'input:not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]):not([type=file]),textarea,[contenteditable=true],[contenteditable=""]';

  let pending = null; // text field with unreported typing
  let implicitSubmit = false;

  function flush() {
    if (!pending) return;
    const { el, target } = pending;
    pending = null;
    const secret = el.type === 'password' || /cc-|one-time-code|password/.test(el.autocomplete || '') ||
      /pass(word|phrase|code)|secret|token|api.?key|credit.?card|cvc|\bpin\b|\botp\b|passwort|kennwort|mot de passe|contraseña/i.test([target.name, target.field, target.id].join(' '));
    send({ action: 'fill', target, secret, value: secret ? null : el.value ?? el.innerText.trim() });
  }

  addEventListener('input', (e) => {
    if (!e.isTrusted || !e.target.matches?.(TEXT)) return;
    if (pending?.el !== e.target) {
      flush();
      pending = { el: e.target, target: lib().describe(e.target) };
    }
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
    if (!e.isTrusted) return;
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
