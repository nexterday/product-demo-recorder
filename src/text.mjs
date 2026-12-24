// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

// Sentences for each step, used in captions and guides.
const SENTENCES = {
  en: { quote: ['"', '"'], click: 'Click {n}', open: 'Open {n}', tick: 'Tick {n}', type: 'Type {v} in {n}', fill: 'Fill in {n}', secret: 'Enter {n}', select: 'Choose {v} in {n}', press: 'Press {k}', result: 'Result', step: 'Step', video: 'Watch the video' },
  de: { quote: ['„', '“'], click: 'Auf {n} klicken', open: '{n} öffnen', tick: '{n} anwählen', type: '{v} in {n} eingeben', fill: '{n} ausfüllen', secret: '{n} eingeben', select: '{v} in {n} auswählen', press: '{k} drücken', result: 'Ergebnis', step: 'Schritt', video: 'Video ansehen' },
  fr: { quote: ['« ', ' »'], click: 'Cliquer sur {n}', open: 'Ouvrir {n}', tick: 'Cocher {n}', type: 'Saisir {v} dans {n}', fill: 'Remplir {n}', secret: 'Saisir {n}', select: 'Choisir {v} dans {n}', press: 'Appuyer sur {k}', result: 'Résultat', step: 'Étape', video: 'Voir la vidéo' },
  es: { quote: ['«', '»'], click: 'Hacer clic en {n}', open: 'Abrir {n}', tick: 'Marcar {n}', type: 'Escribir {v} en {n}', fill: 'Rellenar {n}', secret: 'Introducir {n}', select: 'Elegir {v} en {n}', press: 'Pulsar {k}', result: 'Resultado', step: 'Paso', video: 'Ver el vídeo' },
  it: { quote: ['«', '»'], click: 'Fare clic su {n}', open: 'Aprire {n}', tick: 'Selezionare {n}', type: 'Digitare {v} in {n}', fill: 'Compilare {n}', secret: 'Inserire {n}', select: 'Scegliere {v} in {n}', press: 'Premere {k}', result: 'Risultato', step: 'Passaggio', video: 'Guarda il video' },
};

export const words = (language) => SENTENCES[language] || SENTENCES.en;

// A flow can override the sentence with "text", or with "texts" per language.
export function describeStep(step, target = step.target, language = 'en') {
  const own = step.texts?.[language] || (language === 'en' ? step.text : null);
  if (own) return own;
  const w = words(language), quoted = (s) => w.quote[0] + s + w.quote[1];
  const kind = step.action === 'fill' ? (step.env ? 'secret' : step.value.length > 60 || step.value.includes('\n') ? 'fill' : 'type')
    : step.action !== 'click' ? step.action
      : ['checkbox', 'switch', 'radio'].includes(target.role) ? 'tick' : target.role === 'link' ? 'open' : 'click';
  const values = { n: quoted(target.name || target.role), v: quoted(step.shown || step.value || ''), k: step.key };
  return w[kind].replace(/\{(\w)\}/g, (_, key) => values[key]);
}
