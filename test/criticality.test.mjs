// Tests für computeCriticality (US-19), Erwartungswerte aus US-20.
//
// Entsteht vor der Implementierung. Solange src/scoring/criticality.js fehlt,
// schlägt die Datei beim Import fehl. Das ist der beabsichtigte Zustand.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { computeCriticality } from '../src/scoring/criticality.js';
import { criticality as expected, TOLERANCE } from './expected-values.mjs';
import { WINDOW, accessRequest, monthEndClosing, cohort, processInput, heldWholly } from './fixtures.mjs';

const DAY = 24 * 60 * 60 * 1000;

function closeTo(actual, target, label) {
  assert.ok(
    Math.abs(actual - target) <= TOLERANCE,
    `${label}: erwartet ${target} (Toleranz ${TOLERANCE}), bekommen ${actual}`,
  );
}

test('Prüfbeispiel US-19, Zugang anlegen: Kritikalität 0,864', () => {
  const value = computeCriticality(accessRequest, WINDOW, cohort);
  closeTo(value, expected.accessRequest.criticality, 'criticality');
});

test('Prüfbeispiel US-19, Monatsabschluss: Kritikalität 0,824', () => {
  const value = computeCriticality(monthEndClosing, WINDOW, cohort);
  closeTo(value, expected.monthEndClosing.criticality, 'criticality');
});

test('Kritikalität liegt immer zwischen 0 und 1', () => {
  const cases = [
    accessRequest,
    monthEndClosing,
    processInput({ executions: [], slaOrCompliance: false, impactOnFailure: 'low' }),
    processInput({
      executions: heldWholly('max', 'ACTOR_A', 48, 2 * DAY, 5 * DAY),
      slaOrCompliance: true,
      impactOnFailure: 'high',
    }),
  ];

  for (const input of cases) {
    const value = computeCriticality(input, WINDOW, cohort);
    assert.ok(value >= 0 && value <= 1, `criticality ausserhalb von 0 bis 1: ${value} bei ${input.id}`);
  }
});

test('Ein Prozess ohne Ausführungen hat volumeFactor 0, aber nicht zwingend Kritikalität 0', () => {
  const input = processInput({
    id: 'rt-ohne-ausfuehrung',
    executions: [],
    slaOrCompliance: true,
    impactOnFailure: 'high',
  });

  // volumeFactor 0, complianceFactor 1, impactFactor 1,0
  // criticality = 0,3 x 0 + 0,3 x 1 + 0,4 x 1,0 = 0,7
  closeTo(computeCriticality(input, WINDOW, cohort), 0.7, 'criticality ohne Ausführungen');
});

test('Compliance und Auswirkung können das Volumen übersteuern', () => {
  // Der Kern der Gewichtung aus US-19: Kopfmonopole sitzen in volumenschwachen
  // Prozessen. Ein seltener Prozess mit Compliance und hoher Auswirkung muss
  // über einem häufigen ohne beides liegen.
  const seltenUndKritisch = processInput({
    id: 'rt-selten-kritisch',
    executions: heldWholly('sk', 'ACTOR_A', 4, 10 * DAY, 30 * DAY),
    slaOrCompliance: true,
    impactOnFailure: 'high',
  });
  const haeufigUndHarmlos = processInput({
    id: 'rt-haeufig-harmlos',
    executions: heldWholly('hh', 'ACTOR_A', 48, 1 * DAY, 2 * DAY),
    slaOrCompliance: false,
    impactOnFailure: 'low',
  });

  assert.ok(
    computeCriticality(seltenUndKritisch, WINDOW, cohort) >
      computeCriticality(haeufigUndHarmlos, WINDOW, cohort),
    'Volumen dominiert die Kritikalität, die Gewichtung aus US-19 ist nicht umgesetzt',
  );
});

test('Die Funktion ist rein: zweimaliger Aufruf liefert identische Werte', () => {
  assert.equal(
    computeCriticality(accessRequest, WINDOW, cohort),
    computeCriticality(accessRequest, WINDOW, cohort),
  );
});
