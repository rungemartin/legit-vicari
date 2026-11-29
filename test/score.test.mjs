// Tests für scoreProcess (US-19), Erwartungswerte aus US-20.
//
// Entsteht vor der Implementierung. Solange src/scoring/score.js fehlt, schlägt
// die Datei beim Import fehl. Das ist der beabsichtigte Zustand.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { scoreProcess } from '../src/scoring/score.js';
import { criticality as expected, TOLERANCE } from './expected-values.mjs';
import {
  WINDOW,
  accessRequest,
  monthEndClosing,
  cohort,
  unscorableProcess,
  fourExecutions,
  fiveExecutions,
} from './fixtures.mjs';

// Wird hereingereicht, nicht aus Date.now() gelesen (US-19). Kein Test hängt an
// der aktuellen Uhrzeit (US-20).
const COMPUTED_AT = '2026-12-31T12:00:00.000Z';

function closeTo(actual, target, label) {
  assert.ok(
    Math.abs(actual - target) <= TOLERANCE,
    `${label}: erwartet ${target} (Toleranz ${TOLERANCE}), bekommen ${actual}`,
  );
}

test('Prüfbeispiel US-19, Zugang anlegen: Score 0,432', () => {
  const e = expected.accessRequest;
  const r = scoreProcess(accessRequest, WINDOW, cohort, COMPUTED_AT);

  closeTo(r.concentration, e.concentration, 'concentration');
  closeTo(r.coverage, e.coverage, 'coverage');
  closeTo(r.criticality, e.criticality, 'criticality');
  closeTo(r.score, e.score, 'score');
  assert.equal(r.signals.executionCount, e.executionCount);
  assert.equal(r.signals.rareProcess, e.rareProcess);
  assert.equal(r.processId, accessRequest.id);
  assert.equal(r.computedAt, COMPUTED_AT);
});

test('Prüfbeispiel US-19, Monatsabschluss: Score 0,824', () => {
  const e = expected.monthEndClosing;
  const r = scoreProcess(monthEndClosing, WINDOW, cohort, COMPUTED_AT);

  closeTo(r.concentration, e.concentration, 'concentration');
  closeTo(r.coverage, e.coverage, 'coverage');
  closeTo(r.criticality, e.criticality, 'criticality');
  closeTo(r.score, e.score, 'score');
  assert.equal(r.signals.executionCount, e.executionCount);
  assert.equal(r.signals.rareProcess, e.rareProcess);
});

test('Rangfolge: der seltene Compliance-Prozess steht vor dem Massenprozess', () => {
  const results = [
    scoreProcess(accessRequest, WINDOW, cohort, COMPUTED_AT),
    scoreProcess(monthEndClosing, WINDOW, cohort, COMPUTED_AT),
  ];
  const ranked = [...results].sort((a, b) => b.score - a.score).map((r) => r.processId);

  assert.deepEqual(
    ranked,
    expected.rankOrder,
    'Dreht sich diese Rangfolge, ist die Gewichtung kaputt, unabhängig davon wie plausibel die Einzelwerte aussehen',
  );
});

test('rareProcess ist true bei vier Ausführungen und false bei fünf', () => {
  const four = scoreProcess(fourExecutions, WINDOW, cohort, COMPUTED_AT);
  const five = scoreProcess(fiveExecutions, WINDOW, cohort, COMPUTED_AT);

  assert.equal(four.signals.rareProcess, expected.rareProcessThreshold.four);
  assert.equal(five.signals.rareProcess, expected.rareProcessThreshold.five);
});

test('Unbewertbarer Prozess: score ist null, nicht 0', () => {
  const e = expected.unscorable;
  const r = scoreProcess(unscorableProcess, WINDOW, cohort, COMPUTED_AT);

  assert.equal(r.signals.concentrationBasis, e.concentrationBasis);
  assert.strictEqual(
    r.score,
    e.score,
    'Eine Null bedeutet in der Matrix "kein Risiko". Ein Prozess ohne Bearbeiterdaten ist aber unbewertbar, nicht risikofrei',
  );
});

test('Alle Nebensignale aus der Konzentration landen im ScoreBreakdown', () => {
  const r = scoreProcess(accessRequest, WINDOW, cohort, COMPUTED_AT);

  const required = [
    'executionCount',
    'rareProcess',
    'topPersonShare',
    'hhi',
    'effectiveContributors',
    'actorShares',
    'assigneeTopPersonShare',
    'assigneeShares',
    'holderTimeCoverage',
    'concentrationBasis',
    'degraded',
    'automationShare',
    'coverageChecks',
    'docLinkBasis',
  ];
  for (const key of required) {
    assert.ok(key in r.signals, `signals.${key} fehlt im ScoreBreakdown`);
  }

  // concentration ist topPersonShare, nicht der HHI und nicht die Assignee-Sicht.
  closeTo(r.concentration, r.signals.topPersonShare, 'concentration gleich topPersonShare');
});

test('docLinkBasis sagt, woher die Doku-Zuordnung stammt', () => {
  // Ohne dieses Signal sieht eine Instanz ohne jede Doku-Verknüpfung wie eine
  // gemessene schlechte Absicherung aus, und das hebt jeden Score (US-44).
  const withDoc = scoreProcess(accessRequest, WINDOW, cohort, COMPUTED_AT);
  assert.equal(withDoc.signals.docLinkBasis, expected.accessRequest.docLinkBasis);

  const withoutDoc = scoreProcess(monthEndClosing, WINDOW, cohort, COMPUTED_AT);
  assert.equal(withoutDoc.signals.docLinkBasis, expected.monthEndClosing.docLinkBasis);
});

test('automationShare wird unverändert durchgereicht', () => {
  const input = { ...accessRequest, automationShare: 0.42 };
  const r = scoreProcess(input, WINDOW, cohort, COMPUTED_AT);
  closeTo(r.signals.automationShare, 0.42, 'automationShare');
});

test('Reproduzierbarkeit: zweimaliger Lauf liefert identische Werte', () => {
  const first = scoreProcess(accessRequest, WINDOW, cohort, COMPUTED_AT);
  const second = scoreProcess(accessRequest, WINDOW, cohort, COMPUTED_AT);
  assert.deepEqual(first, second);
});

test('score ist das Produkt aus Kritikalität, Konzentration und Gegenwahrscheinlichkeit der Absicherung', () => {
  for (const input of [accessRequest, monthEndClosing]) {
    const r = scoreProcess(input, WINDOW, cohort, COMPUTED_AT);
    closeTo(
      r.score,
      r.criticality * r.concentration * (1 - r.coverage),
      `score passt nicht zur Formel bei ${input.id}`,
    );
  }
});
