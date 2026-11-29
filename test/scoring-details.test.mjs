// Implementierungsnahe Tests zu US-19, geschrieben zusammen mit der Umsetzung.
//
// Ergaenzen das Orakel aus US-20, sie ersetzen es nicht. Die verbindlichen
// Erwartungswerte stehen in test/expected-values.mjs und werden in
// test/criticality.test.mjs und test/score.test.mjs geprueft. Diese Datei hiess
// urspruenglich test/criticality.test.mjs und wurde beim Zusammenfuehren
// umbenannt, weil dieser Name bereits vom Orakel belegt ist.
//
// Besonderheit: die scoreProcess-Tests weiter unten laufen gegen Doubles fuer
// computeConcentration und computeCoverage, nicht gegen die echten Funktionen.
// Gegen die echten Teilfunktionen prueft test/score.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { computeCriticality, countExecutionsInWindow } from '../src/scoring/criticality.js';
import { loadDemoDataset } from '../src/demo/loadDemoDataset.js';

const TOLERANCE = 0.001;
const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) <= TOLERANCE, `${message ?? ''} erwartet ${expected}, erhalten ${actual}`);

const window = { from: '2025-12-01T00:00:00.000Z', to: '2026-11-30T23:59:59.000Z' };

// Eine Ausführung, die im Fenster erledigt wurde. Die Zuweisungen sind für die
// Kritikalität unerheblich.
const execution = (n, resolvedAt = '2026-05-10T10:00:00.000Z') => ({
  id: `e${n}`,
  createdAt: '2026-05-09T10:00:00.000Z',
  resolvedAt,
  assignments: [{ actorId: 'a1', from: '2026-05-09T10:00:00.000Z', to: resolvedAt }],
  changelogActors: ['a1'],
  finalAssignee: 'a1',
});
const executions = (count) => Array.from({ length: count }, (_, i) => execution(i));

const processInput = (overrides = {}) => ({
  id: 'rt-test',
  label: 'Test',
  executions: [],
  docs: [],
  deputyNamed: false,
  slaOrCompliance: false,
  impactOnFailure: 'low',
  automationShare: 0,
  ...overrides,
});

const cohort = { maxExecutionCount: 48 };

// Prüfbeispiel aus US-19, zugleich der wichtigste Test.
const zugangAnlegen = processInput({
  id: 'zugang-anlegen',
  executions: executions(48),
  slaOrCompliance: true,
  impactOnFailure: 'medium',
});
const monatsabschluss = processInput({
  id: 'monatsabschluss',
  executions: executions(4),
  slaOrCompliance: true,
  impactOnFailure: 'high',
});

test('Prüfbeispiel: Kritikalität Zugang anlegen 0,864, Monatsabschluss 0,824', () => {
  near(computeCriticality(zugangAnlegen, window, cohort), 0.864, 'Zugang anlegen');
  near(computeCriticality(monatsabschluss, window, cohort), 0.824, 'Monatsabschluss');
});

test('Prüfbeispiel: Score 0,432 gegen 0,824, der seltene Prozess überholt den häufigen', () => {
  // Konzentration und Absicherung sind Eingaben des Beispiels (US-17, US-18).
  const scoreOf = (input, concentration, coverage) =>
    computeCriticality(input, window, cohort) * concentration * (1 - coverage);
  const zugang = scoreOf(zugangAnlegen, 0.8333, 0.4);
  const abschluss = scoreOf(monatsabschluss, 1.0, 0.0);
  near(zugang, 0.432, 'Zugang anlegen');
  near(abschluss, 0.824, 'Monatsabschluss');
  // Dreht sich diese Rangfolge, ist die Gewichtung kaputt.
  assert.ok(abschluss > zugang * 1.5, 'Monatsabschluss muss Zugang anlegen deutlich überholen');
});

test('Volumenfaktor: logarithmisch, 1 beim Kohortenmaximum, 0,4136 bei vier von 48', () => {
  const only = (count) => computeCriticality(processInput({ executions: executions(count) }), window, cohort);
  // Ohne Compliance und mit Auswirkung low bleibt 0.3 * volumeFactor + 0.4 * 0.33.
  const base = 0.4 * 0.33;
  near((only(4) - base) / 0.3, 0.4136, 'volumeFactor bei 4');
  near((only(48) - base) / 0.3, 1, 'volumeFactor bei 48');
  near((only(1) - base) / 0.3, Math.log(2) / Math.log(49), 'volumeFactor bei 1');
});

test('Volumen über dem Kohortenmaximum wird bei 1 gedeckelt', () => {
  const small = { maxExecutionCount: 10 };
  const input = processInput({ executions: executions(500) });
  near(computeCriticality(input, window, small), 0.3 + 0.4 * 0.33);
});

test('Ohne Ausführungen im Fenster: volumeFactor 0, Kritikalität aber nicht zwingend 0', () => {
  const none = processInput({ slaOrCompliance: true, impactOnFailure: 'high' });
  near(computeCriticality(none, window, cohort), 0.7);
  // Ausführungen ausserhalb des Fensters zählen nicht.
  const outside = processInput({
    executions: [execution(1, '2025-06-01T00:00:00.000Z'), execution(2, '2027-01-01T00:00:00.000Z')],
    slaOrCompliance: true,
    impactOnFailure: 'high',
  });
  near(computeCriticality(outside, window, cohort), 0.7);
});

test('Auswirkungsstufen: low 0,33, medium 0,66, high 1,0 (je mit 0,4 gewichtet)', () => {
  const at = (impactOnFailure) => computeCriticality(processInput({ impactOnFailure }), window, cohort);
  near(at('low'), 0.4 * 0.33);
  near(at('medium'), 0.4 * 0.66);
  near(at('high'), 0.4);
});

test('Compliance hebt die Kritikalität um 0,3', () => {
  const at = (slaOrCompliance) => computeCriticality(processInput({ slaOrCompliance }), window, cohort);
  near(at(true) - at(false), 0.3);
});

test('Compliance und Auswirkung zusammen übersteuern das Volumen', () => {
  const loud = processInput({ executions: executions(48), impactOnFailure: 'low' });
  const quiet = processInput({
    executions: executions(1),
    slaOrCompliance: true,
    impactOnFailure: 'high',
  });
  assert.ok(computeCriticality(quiet, window, cohort) > computeCriticality(loud, window, cohort));
});

test('Kritikalität liegt immer zwischen 0 und 1, auch an den Rändern', () => {
  const maxima = [0, 1, 48, 1000];
  for (const maxExecutionCount of maxima) {
    for (const count of [0, 1, 4, 48, 2000]) {
      for (const slaOrCompliance of [false, true]) {
        for (const impactOnFailure of ['low', 'medium', 'high']) {
          const value = computeCriticality(
            processInput({ executions: executions(count), slaOrCompliance, impactOnFailure }),
            window,
            { maxExecutionCount },
          );
          assert.ok(value >= 0 && value <= 1 && Number.isFinite(value), `${maxExecutionCount}/${count}: ${value}`);
        }
      }
    }
  }
});

test('Demo-Datensatz: Kritikalität aller Prozesse liegt zwischen 0 und 1', () => {
  const { processes, window: demoWindow } = loadDemoDataset();
  const counts = processes.map((p) => countExecutionsInWindow(p.executions, demoWindow));
  const demoCohort = { maxExecutionCount: Math.max(...counts) };
  for (const p of processes) {
    const value = computeCriticality(p, demoWindow, demoCohort);
    assert.ok(value >= 0 && value <= 1, p.id);
  }
});

// --- scoreProcess ----------------------------------------------------------
// computeConcentration (US-17) und computeCoverage (US-18) liegen in eigenen
// Tickets. Damit scoreProcess unabhängig davon prüfbar ist, kopiert der Test die
// echten Dateien score.js und criticality.js in ein Temp-Verzeichnis und
// legt daneben Doubles, die ihre Aufrufe mitzählen.

async function loadScoreProcess({ basis = 'holderTime' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'vicari-score-'));
  mkdirSync(join(dir, 'scoring'));
  const here = new URL('../src/scoring/', import.meta.url);
  for (const file of ['score.js', 'criticality.js']) {
    copyFileSync(new URL(file, here), join(dir, 'scoring', file));
  }
  writeFileSync(
    join(dir, 'scoring', 'concentration.js'),
    `export const calls = [];
export function computeConcentration(executions, window) {
  calls.push(['concentration', executions, window]);
  return {
    value: 0.8333, hhi: 0.72, effectiveContributors: 1.39,
    actorShares: [{ actorId: 'a1', weight: 5, share: 0.8333 }, { actorId: 'a2', weight: 1, share: 0.1667 }],
    assigneeTopPersonShare: 0.5, assigneeShares: [{ actorId: 'a1', count: 3, share: 0.5 }],
    holderTimeCoverage: 0.9, concentrationBasis: ${JSON.stringify(basis)}, degraded: false,
  };
}`,
  );
  writeFileSync(
    join(dir, 'scoring', 'coverage.js'),
    `import { calls } from './concentration.js';
export function computeCoverage(input, window, actorShares) {
  calls.push(['coverage', input, window, actorShares]);
  return {
    value: 0.4, docLinkBasis: 'requestTypeLink',
    checks: { docExists: true, docReviewedWithin12Months: true, docExecutable: false, multipleExecutors: false, deputyNamed: false },
  };
}`,
  );
  const url = (name) => pathToFileURL(join(dir, 'scoring', name)).href;
  const { scoreProcess } = await import(url('score.js'));
  const { calls } = await import(url('concentration.js'));
  return { scoreProcess, calls };
}

test('scoreProcess: Prüfbeispiel Zugang anlegen ergibt Score 0,432', async () => {
  const { scoreProcess } = await loadScoreProcess();
  const result = scoreProcess(zugangAnlegen, window, cohort, '2026-11-29T12:00:00.000Z');
  near(result.criticality, 0.864);
  near(result.concentration, 0.8333);
  near(result.coverage, 0.4);
  near(result.score, 0.432);
  assert.equal(result.processId, 'zugang-anlegen');
  assert.equal(result.computedAt, '2026-11-29T12:00:00.000Z');
});

test('scoreProcess: jede Teilfunktion einmal, Reihenfolge 1 Konzentration, 2 Absicherung', async () => {
  const { scoreProcess, calls } = await loadScoreProcess();
  scoreProcess(zugangAnlegen, window, cohort, '2026-11-29T12:00:00.000Z');
  assert.deepEqual(calls.map((c) => c[0]), ['concentration', 'coverage']);
  assert.equal(calls[0][1], zugangAnlegen.executions);
  assert.equal(calls[0][2], window);
  // Die Gewichte aus Schritt 1 gehen in Schritt 2.
  assert.equal(calls[1][1], zugangAnlegen);
  assert.deepEqual(calls[1][3].map((s) => s.actorId), ['a1', 'a2']);
});

test('scoreProcess: alle Zwischenwerte und Nebensignale landen im ScoreBreakdown', async () => {
  const { scoreProcess } = await loadScoreProcess();
  const { signals } = scoreProcess(monatsabschluss, window, cohort, 'jetzt');
  assert.equal(signals.executionCount, 4);
  assert.equal(signals.rareProcess, true);
  assert.equal(signals.topPersonShare, 0.8333);
  assert.equal(signals.hhi, 0.72);
  assert.equal(signals.effectiveContributors, 1.39);
  assert.equal(signals.actorShares.length, 2);
  assert.equal(signals.assigneeTopPersonShare, 0.5);
  assert.equal(signals.assigneeShares.length, 1);
  assert.equal(signals.holderTimeCoverage, 0.9);
  assert.equal(signals.concentrationBasis, 'holderTime');
  assert.equal(signals.degraded, false);
  assert.equal(signals.automationShare, 0);
  assert.equal(signals.coverageChecks.docExists, true);
});

test('scoreProcess: rareProcess ist true bei vier oder weniger, false bei fünf', async () => {
  const { scoreProcess } = await loadScoreProcess();
  const rare = (count) =>
    scoreProcess(processInput({ executions: executions(count) }), window, cohort, 'jetzt').signals.rareProcess;
  assert.equal(rare(0), true);
  assert.equal(rare(4), true);
  assert.equal(rare(5), false);
  assert.equal(rare(48), false);
});

test('scoreProcess: Ausführungen ausserhalb des Fensters zählen nicht in executionCount', async () => {
  const { scoreProcess } = await loadScoreProcess();
  const input = processInput({
    executions: [...executions(3), execution(9, '2024-01-01T00:00:00.000Z')],
  });
  assert.equal(scoreProcess(input, window, cohort, 'jetzt').signals.executionCount, 3);
});

test('scoreProcess: score ist null, nicht 0, bei concentrationBasis none', async () => {
  const { scoreProcess } = await loadScoreProcess({ basis: 'none' });
  const result = scoreProcess(monatsabschluss, window, cohort, 'jetzt');
  assert.equal(result.score, null);
  assert.equal(result.signals.concentrationBasis, 'none');
  assert.equal(result.signals.degraded, true);
  // Die übrigen Werte bleiben erhalten.
  near(result.criticality, 0.824);
});
