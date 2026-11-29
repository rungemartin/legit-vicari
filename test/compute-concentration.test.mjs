// Tests für computeConcentration (US-17): die Prüfbeispiele A bis D und die
// Randfälle der Fallback-Leiter. Toleranz überall 0,001.
// Aufruf: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeConcentration } from '../src/scoring/computeConcentration.js';
import { loadDemoDataset } from '../src/demo/loadDemoDataset.js';

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.parse('2026-01-01T00:00:00Z');
const WINDOW = { from: '2026-01-01T00:00:00Z', to: '2026-12-31T00:00:00Z' };
const TOLERANCE = 0.001;

const iso = (offsetDays) => new Date(T0 + offsetDays * DAY).toISOString();
const near = (actual, expected, label) =>
  assert.ok(Math.abs(actual - expected) <= TOLERANCE, `${label}: ${actual} statt ${expected}`);

// Baut eine Ausführung aus Segmenten [Tage, actorId | null], lückenlos ab Tag `start`.
let counter = 0;
function execution(segments, { start = 0, changelogActors = [], finalAssignee } = {}) {
  let cursor = start;
  const assignments = segments.map(([days, actorId]) => {
    const interval = { actorId, from: iso(cursor), to: iso(cursor + days) };
    cursor += days;
    return interval;
  });
  return {
    id: `e${counter++}`,
    createdAt: iso(start),
    resolvedAt: iso(cursor),
    assignments,
    changelogActors,
    finalAssignee: finalAssignee === undefined ? assignments[assignments.length - 1].actorId : finalAssignee,
  };
}

const repeat = (n, make) => Array.from({ length: n }, make);

test('Prüfbeispiel A: keine Umzuweisungen, Zeitanteil gleich Assignee-Anteil', () => {
  const executions = [
    ...repeat(40, () => execution([[5, 'A']])),
    ...repeat(5, () => execution([[5, 'B']])),
    ...repeat(3, () => execution([[5, 'C']])),
  ];
  const r = computeConcentration(executions, WINDOW);
  near(r.topPersonShare, 0.8333, 'topPersonShare');
  near(r.assigneeTopPersonShare, 0.8333, 'assigneeTopPersonShare');
  near(r.hhi, 0.7092, 'hhi');
  near(r.effectiveContributors, 1.41, 'effectiveContributors');
  near(r.holderTimeCoverage, 1, 'holderTimeCoverage');
  assert.equal(r.value, r.topPersonShare);
  assert.equal(r.concentrationBasis, 'holderTime');
  assert.equal(r.degraded, false);
});

test('Prüfbeispiel B: verstecktes Kopfmonopol', () => {
  const executions = [];
  // A hält in vier Ausführungen alles und gibt in acht weiteren nach 70 % ab.
  for (let i = 0; i < 4; i++) executions.push(execution([[10, 'A']]));
  for (let i = 0; i < 4; i++) executions.push(execution([[7, 'A'], [3, 'B']]));
  for (let i = 0; i < 4; i++) executions.push(execution([[7, 'A'], [3, 'C']]));
  const r = computeConcentration(executions, WINDOW);
  near(r.topPersonShare, 0.8, 'topPersonShare');
  near(r.assigneeTopPersonShare, 0.3333, 'assigneeTopPersonShare');
  near(r.hhi, 0.66, 'hhi');
  near(r.effectiveContributors, 1 / 0.66, 'effectiveContributors'); // 1,52 gerundet
  assert.deepEqual(r.actorShares.map((s) => s.actorId), ['A', 'B', 'C']);
  near(r.actorShares[0].weight, 9.6, 'Gewicht A');
  near(r.actorShares[1].weight, 1.2, 'Gewicht B');
  near(r.actorShares[2].share, 0.1, 'Anteil C');
});

test('Prüfbeispiel C: keine Halterzeit, Stufe 2 über changelogActors', () => {
  const lists = [['A'], ['A', 'B'], ['A', 'B', 'C'], ['B']];
  const executions = repeat(20, (_, i) =>
    execution([[5, null]], { changelogActors: lists[i % lists.length] }));
  const r = computeConcentration(executions, WINDOW);
  assert.equal(r.concentrationBasis, 'changelogActors');
  assert.equal(r.degraded, true);
  assert.equal(r.holderTimeCoverage, 0);
  assert.ok(r.value > 0);
  assert.equal(r.value, r.topPersonShare);
  // Je Gruppe von vier Ausführungen: A 1 + 0,5 + 1/3, B 0,5 + 1/3 + 1, C 1/3.
  // Fünf Gruppen, Summe 20. A und B liegen gleichauf, A gewinnt über actorId.
  near(r.actorShares.reduce((sum, s) => sum + s.weight, 0), 20, 'Gesamtgewicht');
  near(r.topPersonShare, (5 * (1 + 0.5 + 1 / 3)) / 20, 'topPersonShare');
  assert.deepEqual(r.assigneeShares, []);
  assert.equal(r.assigneeTopPersonShare, 0);
});

test('Prüfbeispiel D: später Abschliesser bei hoher Wartezeit', () => {
  const executions = [
    // 90 Tage unzugewiesen, A übernimmt in den letzten 10 Tagen und schliesst ab.
    ...repeat(5, () => execution([[90, null], [10, 'A']])),
    ...repeat(5, () => execution([[100, 'B']])),
  ];
  const r = computeConcentration(executions, WINDOW);
  near(r.assigneeTopPersonShare, 0.5, 'assigneeTopPersonShare');
  near(r.topPersonShare, 0.9091, 'topPersonShare');
  assert.equal(r.actorShares[0].actorId, 'B');
  near(r.actorShares[1].share, 0.0909, 'Anteil A');
  near(r.holderTimeCoverage, 0.55, 'holderTimeCoverage');
  assert.equal(r.degraded, false);
});

test('Lange und kurze Vorgänge bei gleicher Zuweisungsqualität zählen gleich viel', () => {
  const executions = [execution([[1, 'A']]), execution([[300, 'B']])];
  const r = computeConcentration(executions, WINDOW);
  near(r.actorShares[0].share, 0.5, 'Anteil');
  near(r.actorShares[1].share, 0.5, 'Anteil');
});

test('Unzugewiesene Intervalle fallen aus dem Gewichtspool und senken die Abdeckung', () => {
  const r = computeConcentration([execution([[2, null], [2, 'A'], [4, null], [2, 'B']])], WINDOW);
  near(r.holderTimeCoverage, 0.4, 'holderTimeCoverage');
  near(r.actorShares[0].weight, 0.2, 'Gewicht A');
  near(r.actorShares[1].weight, 0.2, 'Gewicht B');
  near(r.topPersonShare, 0.5, 'topPersonShare');
});

test('Abdeckung unter 0,25 markiert das Ergebnis als degraded', () => {
  const executions = [execution([[90, null], [10, 'A']]), execution([[100, null]])];
  const r = computeConcentration(executions, WINDOW);
  near(r.holderTimeCoverage, 0.05, 'holderTimeCoverage');
  assert.equal(r.concentrationBasis, 'holderTime');
  assert.equal(r.degraded, true);
  // Genau 0,25 ist noch nicht degraded.
  const edge = computeConcentration([execution([[75, null], [25, 'A']])], WINDOW);
  near(edge.holderTimeCoverage, 0.25, 'holderTimeCoverage');
  assert.equal(edge.degraded, false);
});

test('Ausführung ohne Laufzeit: finaler Assignee bekommt 1,0', () => {
  const instant = { ...execution([[0, 'A']]), assignments: [] };
  const r = computeConcentration([instant, execution([[10, 'B']])], WINDOW);
  near(r.actorShares.find((s) => s.actorId === 'A').weight, 1, 'Gewicht A');
  near(r.topPersonShare, 0.5, 'topPersonShare');
  assert.equal(r.holderTimeCoverage, 1);
});

test('Ausführung ohne Laufzeit und ohne Halterzeit anderswo: Stufe 2 statt Stufe 1', () => {
  const instant = { ...execution([[0, 'A']]), assignments: [], changelogActors: ['A'] };
  const r = computeConcentration([instant], WINDOW);
  assert.equal(r.concentrationBasis, 'changelogActors');
  assert.equal(r.value, 1);
});

test('Stufe 3: keine Halterzeit, keine changelogActors: value 0, leere Listen, basis none', () => {
  const r = computeConcentration([execution([[5, null]]), execution([[3, null]])], WINDOW);
  assert.equal(r.concentrationBasis, 'none');
  assert.equal(r.degraded, true);
  assert.equal(r.value, 0);
  assert.equal(r.topPersonShare, 0);
  assert.equal(r.hhi, 0);
  assert.equal(r.effectiveContributors, 0);
  assert.deepEqual(r.actorShares, []);
  assert.deepEqual(r.assigneeShares, []);
  assert.equal(computeConcentration([], WINDOW).concentrationBasis, 'none');
});

test('Nur Ausführungen mit resolvedAt im Zeitfenster zählen, Grenzen eingeschlossen', () => {
  const narrow = { from: iso(10), to: iso(20) };
  const executions = [
    execution([[10, 'A']]), // resolvedAt = Tag 10, genau auf der Grenze
    execution([[5, 'B']], { start: 15 }), // resolvedAt = Tag 20, genau auf der Grenze
    execution([[5, 'C']], { start: 16 }), // resolvedAt = Tag 21, ausserhalb
    execution([[5, 'D']]), // resolvedAt = Tag 5, ausserhalb
  ];
  const r = computeConcentration(executions, narrow);
  assert.deepEqual(r.actorShares.map((s) => s.actorId).sort(), ['A', 'B']);
  assert.equal(r.assigneeShares.length, 2);
});

test('actorShares und assigneeShares sind absteigend sortiert, ungerundet', () => {
  const executions = [
    execution([[3, 'C']]),
    ...repeat(2, () => execution([[3, 'A']])),
    ...repeat(4, () => execution([[3, 'B']])),
  ];
  const r = computeConcentration(executions, WINDOW);
  assert.deepEqual(r.actorShares.map((s) => s.actorId), ['B', 'A', 'C']);
  assert.deepEqual(r.assigneeShares.map((s) => s.actorId), ['B', 'A', 'C']);
  assert.deepEqual(r.assigneeShares.map((s) => s.count), [4, 2, 1]);
  assert.equal(r.topPersonShare, 4 / 7);
});

test('effectiveContributors ist 1 bei einer Person und steigt mit gleichmässiger Verteilung', () => {
  const one = computeConcentration(repeat(5, () => execution([[3, 'A']])), WINDOW);
  near(one.effectiveContributors, 1, 'eine Person');
  near(one.topPersonShare, 1, 'topPersonShare');
  const four = computeConcentration(
    ['A', 'B', 'C', 'D'].map((id) => execution([[3, id]])),
    WINDOW,
  );
  near(four.effectiveContributors, 4, 'vier Personen');
});

test('Reine Funktion: Eingabe bleibt unverändert, gleiche Eingabe gibt gleiches Ergebnis', () => {
  const executions = [execution([[5, null], [5, 'A']]), execution([[10, 'B']])];
  const before = structuredClone(executions);
  const first = computeConcentration(executions, WINDOW);
  assert.deepEqual(executions, before);
  assert.deepEqual(computeConcentration(executions, WINDOW), first);
});

test('Demo-Datensatz: Stufen und Vergleich der Sichten wie im Datensatz beschrieben', () => {
  const { processes, window } = loadDemoDataset();
  const results = new Map(
    processes.map((p) => [p.id, computeConcentration(p.executions, window)]),
  );
  const offboarding = results.get('rt-employee-offboarding');
  assert.equal(offboarding.concentrationBasis, 'changelogActors');
  assert.equal(offboarding.degraded, true);
  assert.ok(offboarding.value > 0);
  assert.equal(results.get('rt-badge-reissue').concentrationBasis, 'none');
  // Verstecktes Kopfmonopol: Zeitanteil deutlich über dem Assignee-Wert.
  const hidden = results.get('rt-database-access');
  assert.equal(hidden.concentrationBasis, 'holderTime');
  assert.ok(hidden.topPersonShare > hidden.assigneeTopPersonShare + 0.1);
  for (const r of results.values()) {
    assert.ok(r.value >= 0 && r.value <= 1);
    assert.ok(r.holderTimeCoverage >= 0 && r.holderTimeCoverage <= 1);
  }
});
