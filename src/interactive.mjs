// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

const html = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// A click-through demo in a single file, without any outside requests.
export function interactive({ title, language, viewport, slides }) {
  const data = JSON.stringify(slides).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="${html(language)}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${html(title)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;background:#eef0f6;color:#1a2133;font:16px/1.45 system-ui,sans-serif}
main{width:min(100%,calc((100vh - 120px)*${(viewport.width / viewport.height).toFixed(4)}))}
.stage{position:relative;border-radius:12px;overflow:hidden;box-shadow:0 14px 44px rgba(20,28,60,.22);aspect-ratio:${viewport.width}/${viewport.height};background:#fff}
.stage img{width:100%;height:100%;display:block}
.spot{position:absolute;border:3px solid #3157e8;border-radius:10px;background:rgba(49,87,232,.12);cursor:pointer;padding:0;animation:pulse 1.6s infinite}
.spot:focus-visible{outline:3px solid #fff;outline-offset:2px}
@keyframes pulse{50%{box-shadow:0 0 0 9px rgba(49,87,232,.16)}}
@media (prefers-reduced-motion:reduce){.spot{animation:none}}
.bar{display:flex;align-items:center;gap:12px;margin-top:14px}
.bar p{flex:1;margin:0;font-weight:600}
.bar button{font:inherit;width:44px;height:44px;border:1px solid #c5cbdc;border-radius:10px;background:#fff;color:inherit;cursor:pointer}
.bar button:disabled{opacity:.4;cursor:default}
@media (prefers-color-scheme:dark){body{background:#141824;color:#e8ebf5}.bar button{background:#222838;border-color:#414a63}}
</style>
<main>
<div class="stage"><img alt=""><button class="spot"></button></div>
<div class="bar"><button id="back" aria-label="&#8592;">&#8592;</button><p aria-live="polite"></p><span></span><button id="next" aria-label="&#8594;">&#8594;</button></div>
</main>
<script>
const slides = ${data}, $ = (s) => document.querySelector(s);
let at = 0;
function show(n) {
  at = Math.max(0, Math.min(slides.length - 1, n));
  const s = slides[at], spot = $('.spot');
  $('img').src = s.image; $('img').alt = s.text; $('p').textContent = s.text;
  $('span').textContent = (at + 1) + ' / ' + slides.length;
  spot.hidden = !s.spot;
  if (s.spot) { ['left', 'top', 'width', 'height'].forEach((k, i) => { spot.style[k] = s.spot[i] + '%'; }); spot.setAttribute('aria-label', s.text); }
  $('#back').disabled = at === 0; $('#next').disabled = at === slides.length - 1;
}
$('.spot').onclick = $('#next').onclick = () => show(at + 1);
$('#back').onclick = () => show(at - 1);
addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') show(at + 1); if (e.key === 'ArrowLeft') show(at - 1); });
show(0);
</script>
</html>
`;
}
