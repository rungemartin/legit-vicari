// Tests für computeCoverage (US-18), Erwartungswerte aus US-20.
//
// Entsteht vor der Implementierung. Solange src/scoring/coverage.js fehlt,
// schlägt die Datei beim Import fehl. Das ist der beabsichtigte Zustand.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { computeCoverage } from '../src/scoring/coverage.js';
import { coverage as expected, TOLERANCE } from './expected-values.mjs';
import { WINDOW, actorShares, doc, processInput } from './fixtures.mjs';

// Doku, die existiert, aber seit über zwölf Monaten weder geändert noch geprüft
// wurde und keine ausführbare Anleitung ist.
const staleDoc = doc({
  lastModifiedAt: '2024-06-01T00:00:00.000Z',
  lastReviewedAt: '2024-06-01T00:00:00.000Z',
  executability: 'notes',
});

test('Doku vorhanden, Review veraltet, Zweitakteur mit 25 Prozent', () => {
  const e = expected.docOldSecondActor25;
  const input = processInput({ docs: [staleDoc], deputyNamed: false });
  const r = computeCoverage(input, WINDOW, actorShares([['ACTOR_A', 0.75], ['ACTOR_B', 0.25]]));

  assert.ok(
    Math.abs(r.value - e.value) <= TOLERANCE,
    `value: erwartet ${e.value}, bekommen ${r.value}`,
  );
  assert.deepEqual(r.checks, e.checks);
});

test('Gegenprobe: Zweitakteur mit 3 Prozent zählt nicht als Zweitbesetzung', () => {
  const e = expected.docOldSecondActor3;
  const input = processInput({ docs: [staleDoc], deputyNamed: false });
  const r = computeCoverage(input, WINDOW, actorShares([['ACTOR_A', 0.97], ['ACTOR_B', 0.03]]));

  assert.ok(
    Math.abs(r.value - e.value) <= TOLERANCE,
    `value: erwartet ${e.value}, bekommen ${r.value}`,
  );
  assert.deepEqual(r.checks, e.checks);
  // Beteiligung ist keine Ausführung. Ohne Schwellwert wäre die Metrik wertlos.
  assert.equal(r.checks.multipleExecutors, false);
});

test('Keine Doku gefunden: docLinkBasis none, drei Doku-Prüfungen false', () => {
  const e = expected.noDocs;
  const input = processInput({ docs: [] });
  const r = computeCoverage(input, WINDOW, actorShares([['ACTOR_A', 1.0]]));

  assert.equal(r.docLinkBasis, e.docLinkBasis);
  for (const key of e.docChecksFalse) {
    assert.equal(r.checks[key], false, `${key} muss ohne Doku false sein`);
  }
});

test('Doku nur über Titeltreffer im KB-Space', () => {
  const e = expected.titleMatchOnly;
  const input = processInput({ docs: [doc({ linkBasis: 'spaceAndTitleMatch' })] });
  const r = computeCoverage(input, WINDOW, actorShares([['ACTOR_A', 1.0]]));

  assert.equal(r.checks.docExists, e.docExists);
  assert.equal(r.docLinkBasis, e.docLinkBasis);
});

test('checks enthält immer alle fünf Schlüssel, auch die nicht erfüllten', () => {
  const input = processInput({ docs: [] });
  const r = computeCoverage(input, WINDOW, actorShares([['ACTOR_A', 1.0]]));

  assert.deepEqual(Object.keys(r.checks).sort(), [...expected.allCheckKeys].sort());
});

test('Jede Prüfung steuert genau 0,2 bei, keine Gewichtung untereinander', () => {
  // Alle fünf erfüllt: frische, ausführbare Doku, Zweitbesetzung, Vertretung.
  const all = processInput({
    docs: [doc({ lastReviewedAt: '2026-10-01T00:00:00.000Z', executability: 'executable' })],
    deputyNamed: true,
  });
  const full = computeCoverage(all, WINDOW, actorShares([['ACTOR_A', 0.6], ['ACTOR_B', 0.4]]));
  assert.ok(Math.abs(full.value - 1.0) <= TOLERANCE, `alle fünf erfüllt: erwartet 1,0, bekommen ${full.value}`);

  // Keine erfüllt.
  const none = processInput({ docs: [], deputyNamed: false });
  const empty = computeCoverage(none, WINDOW, actorShares([['ACTOR_A', 1.0]]));
  assert.ok(Math.abs(empty.value - 0) <= TOLERANCE, `keine erfüllt: erwartet 0, bekommen ${empty.value}`);

  // Der Wert folgt der Anzahl erfüllter Prüfungen, in Schritten von 0,2.
  for (const result of [full, empty]) {
    const met = Object.values(result.checks).filter(Boolean).length;
    assert.ok(
      Math.abs(result.value - met * 0.2) <= TOLERANCE,
      `value ${result.value} passt nicht zu ${met} erfüllten Prüfungen`,
    );
  }
});

test('lastReviewedAt null: lastModifiedAt zählt ersatzweise', () => {
  const input = processInput({
    docs: [doc({ lastReviewedAt: null, lastModifiedAt: '2026-10-01T00:00:00.000Z' })],
  });
  const r = computeCoverage(input, WINDOW, actorShares([['ACTOR_A', 1.0]]));
  assert.equal(r.checks.docReviewedWithin12Months, true);

  const stale = processInput({
    docs: [doc({ lastReviewedAt: null, lastModifiedAt: '2024-01-01T00:00:00.000Z' })],
  });
  const r2 = computeCoverage(stale, WINDOW, actorShares([['ACTOR_A', 1.0]]));
  assert.equal(r2.checks.docReviewedWithin12Months, false);
});

test('Der Schwellwert für multipleExecutors liegt bei 10 Prozent', () => {
  const input = processInput({ docs: [] });
  const threshold = expected.multipleExecutorsThreshold;

  const atThreshold = computeCoverage(
    input,
    WINDOW,
    actorShares([['ACTOR_A', 1 - threshold], ['ACTOR_B', threshold]]),
  );
  assert.equal(atThreshold.checks.multipleExecutors, true, 'genau 10 Prozent zählen noch');

  const below = computeCoverage(
    input,
    WINDOW,
    actorShares([['ACTOR_A', 1 - threshold + 0.01], ['ACTOR_B', threshold - 0.01]]),
  );
  assert.equal(below.checks.multipleExecutors, false, 'unter 10 Prozent zählt nicht');
});

test('Die Funktion ist rein: zweimaliger Aufruf liefert identische Werte', () => {
  const input = processInput({ docs: [staleDoc] });
  const shares = actorShares([['ACTOR_A', 0.75], ['ACTOR_B', 0.25]]);
  assert.deepEqual(computeCoverage(input, WINDOW, shares), computeCoverage(input, WINDOW, shares));
});
