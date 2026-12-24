// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

// Runs inside the recorded page. Describes elements and finds them again later.
(() => {
  if (window.__demoRecorderLib) return;

  const SELECTOR = 'a[href],button,input:not([type=hidden]),select,textarea,summary,label,[role=button],[role=link],[role=tab],' +
    '[role=menuitem],[role=option],[role=checkbox],[role=radio],[role=switch],[role=combobox],[onclick],[tabindex]:not([tabindex="-1"]),[contenteditable=true],[contenteditable=""]';

  // Words that interfaces commonly swap for each other.
  const SYNONYMS = [
    ['create', 'new', 'add'], ['save', 'apply', 'update'], ['login', 'signin', 'logon'], ['signup', 'register', 'join'],
    ['settings', 'preferences', 'options'], ['delete', 'remove', 'trash', 'erase', 'discard'], ['next', 'continue', 'proceed'],
    ['search', 'find'], ['close', 'dismiss'], ['send', 'submit'], ['edit', 'change', 'modify'],
  ];
  const CANON = new Map(SYNONYMS.flatMap((g) => g.map((w) => [w, g[0]])));
  const DESTRUCTIVE = new Set(['delete', 'reset', 'revoke', 'cancel', 'archive', 'deactivate', 'disable']);
  const FILLER = new Set(['a', 'an', 'the', 'your', 'my', 'to', 'of']);

  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const tokens = (s) => clean(s).toLowerCase().replace(/\b(log|sign) (in|on|up)\b/g, '$1$2')
    .split(/[^\p{L}\p{N}]+/u).filter((w) => w && !FILLER.has(w)).map((w) => CANON.get(w) || w);

  function similarity(a, b) {
    if (clean(a) === clean(b)) return 1;
    const x = new Set(tokens(a)), y = new Set(tokens(b));
    if (!x.size || !y.size) return 0;
    let shared = 0;
    for (const w of x) if (y.has(w)) shared++;
    return 0.95 * (2 * shared) / (x.size + y.size);
  }

  const destructive = (s) => tokens(s).some((w) => DESTRUCTIVE.has(w));

  function visible(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    // Styled switches keep a fully transparent input on top of their own drawing.
    const drawn = el.matches('input[type=checkbox],input[type=radio],input[type=file]');
    return el.checkVisibility({ visibilityProperty: true, opacityProperty: !drawn });
  }

  function role(el) {
    const explicit = el.getAttribute('role');
    if (explicit) return explicit;
    if (el.isContentEditable) return 'textbox';
    const tag = el.tagName.toLowerCase(), type = (el.getAttribute('type') || '').toLowerCase();
    if (tag === 'a') return 'link';
    if (tag === 'button' || tag === 'summary' || ['submit', 'button', 'reset', 'image'].includes(type)) return 'button';
    if (tag === 'select') return 'combobox';
    if (tag === 'input' && ['checkbox', 'radio'].includes(type)) return type;
    if (tag === 'input' || tag === 'textarea') return 'textbox';
    return tag;
  }

  function name(el) {
    const by = el.getAttribute('aria-labelledby');
    if (by) {
      const text = clean(by.split(/\s+/).map((id) => document.getElementById(id)?.textContent).join(' '));
      if (text) return text;
    }
    if (clean(el.getAttribute('aria-label'))) return clean(el.getAttribute('aria-label'));
    if (el.labels?.length) {
      // A label may wrap its control: leave the control's own text out.
      const copy = el.labels[0].cloneNode(true);
      copy.querySelectorAll('select,textarea,input').forEach((n) => n.remove());
      if (clean(copy.textContent)) return clean(copy.textContent);
    }
    if (el.matches('input[type=submit],input[type=button],input[type=reset]')) return clean(el.value);
    // A clickable card is known by its heading, not by all of its text.
    const heading = !el.isContentEditable && !el.matches('a,button,summary,label,input,select,textarea,[role]') && el.querySelector('h1,h2,h3,h4,h5,h6');
    if (heading && clean(heading.innerText)) return clean(heading.innerText).slice(0, 80);
    if (!el.matches('input,select,textarea') && !el.isContentEditable && clean(el.innerText)) {
      // Keyboard hints are not part of what a button is called.
      const hints = [...el.querySelectorAll('kbd')].map((k) => clean(k.innerText)).filter(Boolean);
      const text = hints.reduce((t, hint) => (t.endsWith(' ' + hint) ? clean(t.slice(0, -hint.length)) : t), clean(el.innerText));
      return text.slice(0, 80);
    }
    return clean(el.getAttribute('placeholder') || el.getAttribute('title') || el.querySelector?.('img[alt]')?.alt ||
      el.querySelector?.('svg title')?.textContent || el.getAttribute('name') || '');
  }

  // The row or section an element sits in, which tells repeated controls apart.
  function context(el) {
    const row = el.parentElement?.closest('tr,li,article,[role=row],[role=listitem]');
    if (row) {
      const own = clean(el.innerText);
      return clean(clean(row.innerText).replace(own, '')).slice(0, 80);
    }
    const box = el.parentElement?.closest('dialog,[role=dialog],form,section,nav,header,aside,main');
    if (!box) return '';
    return clean(box.getAttribute('aria-label') || box.querySelector('h1,h2,h3,h4,legend')?.textContent || box.tagName.toLowerCase());
  }

  // Ids with long numbers or hashes are usually generated on every page load.
  const stableId = (id) => (id && !/(?=[a-f]*\d)[\da-f]{8,}/i.test(id) && !/\d{3,}|[:]|^(radix|react|ember|yui|mui)/i.test(id) ? id : null);
  const path = (href) => { try { const u = new URL(href, location.href); return u.pathname + u.search; } catch { return null; } };

  function describe(el) {
    const r = el.getBoundingClientRect();
    return {
      role: role(el),
      name: name(el),
      context: context(el),
      testid: el.dataset?.testid || el.dataset?.test || el.dataset?.cy || null,
      id: stableId(el.id),
      field: el.getAttribute('name'),
      href: el.tagName === 'A' ? path(el.href) : null,
      type: el.getAttribute('type'),
      at: [+((r.x + r.width / 2) / innerWidth).toFixed(3), +((r.y + r.height / 2) / innerHeight).toFixed(3)],
    };
  }

  // Position in the document. Only compared between two runs of the same version, such as another language.
  function anchor(el) {
    const parts = [];
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      parts.unshift(n.tagName.toLowerCase() + ':' + [...(n.parentElement?.children || [])].filter((c) => c.tagName === n.tagName).indexOf(n));
    }
    return parts.join('>');
  }

  function describeFrame(el) {
    return {
      id: stableId(el.id), name: el.getAttribute('name') || null, title: el.getAttribute('title'),
      path: el.getAttribute('src') ? path(el.src) : null, index: [...el.ownerDocument.querySelectorAll('iframe,frame')].indexOf(el),
    };
  }

  function candidates() {
    const found = [...document.querySelectorAll(SELECTOR)];
    // Clickable elements without semantics.
    for (const el of document.body.querySelectorAll('*')) {
      if (getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement || el).cursor !== 'pointer') found.push(el);
    }
    return [...new Set(found)].filter(visible);
  }

  const PRESSABLE = new Set(['button', 'link', 'tab', 'menuitem']);
  const TOGGLES = new Set(['checkbox', 'switch']);
  const TYPABLE = new Set(['textbox', 'searchbox', 'combobox']);

  // Returns 0..1, or 0 when the candidate must never stand in for the target.
  function score(want, have) {
    const sameRole = want.role === have.role;
    const compatible = sameRole || (TOGGLES.has(want.role) && TOGGLES.has(have.role)) || (PRESSABLE.has(want.role) && PRESSABLE.has(have.role)) ||
      (TYPABLE.has(want.role) && TYPABLE.has(have.role));
    if (!compatible) return 0;
    if (destructive(have.name) !== destructive(want.name)) return 0;
    if ((want.type === 'password') !== (have.type === 'password')) return 0;
    let got = 0, max = 0;
    const add = (weight, value) => { max += weight; got += weight * value; };
    add(45, want.name || have.name ? similarity(want.name, have.name) : 0.5);
    add(10, sameRole ? 1 : 0.5);
    if (want.testid) add(40, want.testid === have.testid ? 1 : 0);
    if (want.id) add(25, want.id === have.id ? 1 : 0);
    if (want.field) add(20, want.field === have.field ? 1 : 0);
    if (want.href) add(20, want.href === have.href ? 1 : 0);
    if (want.context) add(18, similarity(want.context, have.context));
    add(7, Math.max(0, 1 - Math.hypot(want.at[0] - have.at[0], want.at[1] - have.at[1])));
    return got / max;
  }

  function resolve(want) {
    if (want.anchor) {
      const el = candidates().find((c) => role(c) === want.role && anchor(c) === want.anchor);
      window.__demoRecorderBest = el || null;
      return { exact: !!el, usable: !!el, margin: 1, score: el ? 1 : 0, now: el ? describe(el) : null, closest: [] };
    }
    const ranked = candidates().map((el) => ({ el, now: describe(el) }))
      .map((c) => ({ ...c, score: score(want, c.now) }))
      .sort((a, b) => b.score - a.score);
    const best = ranked[0];
    // A link inside a menu item of the same name is one target, not two.
    const nested = (c) => c.now.name === best.now.name && (c.el.contains(best.el) || best.el.contains(c.el));
    const second = ranked.slice(1).find((c) => !nested(c));
    const margin = best ? best.score - (second?.score || 0) : 0;
    const exact = !!best && best.score >= 0.9 && margin >= 0.05;
    const usable = !!best && best.score >= 0.5 && margin >= 0.08;
    window.__demoRecorderBest = best?.score > 0 ? best.el : null;
    return {
      exact, usable, margin: +margin.toFixed(2),
      score: best ? +best.score.toFixed(2) : 0,
      now: best?.now || null,
      closest: ranked.slice(0, 3).filter((c) => c.score > 0).map((c) => ({ role: c.now.role, name: c.now.name, score: +c.score.toFixed(2) })),
    };
  }

  function target(node) {
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el) return null;
    const semantic = el.closest(SELECTOR);
    if (semantic) return semantic;
    let hit = null;
    for (let n = el; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).cursor === 'pointer') hit = n;
    return hit;
  }

  window.__demoRecorderLib = { describe, describeFrame, anchor, resolve, target, similarity, score };
})();
