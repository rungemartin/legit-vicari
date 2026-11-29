// Tests für computeCoverage (US-18). Prüfbeispiele und Abnahmekriterien aus dem Ticket.
// Aufruf: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COVERAGE_CHECKS,
  MIN_EXECUTOR_SHARE,
  computeCoverage,
  coverageHasDataBasis,
} from '../src/scoring/computeCoverage.js';
import { loadDemoDataset } from '../src/demo/loadDemoDataset.js';

const WINDOW = { from: '2025-12-01T00:00:00.000Z', to: '2026-11-30T00:00:00.000Z' };

// Doku mit Standardwerten: geprüft vor sechs Monaten, nicht ausführbar, über Stufe 1.
const doc = (overrides = {}) => ({
  id: 'doc-1',
  lastModifiedAt: '2026-05-01T00:00:00.000Z',
  lastReviewedAt: '2026-05-01T00:00:00.000Z',
  hasOwner: true,
  inboundLinkCount: 0,
  executability: 'notes',
  linkBasis: 'requestTypeLink',
  ...overrides,
});

const processWith = (overrides = {}) => ({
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

const shares = (...values) => values.map((share, i) => ({ actorId: 'ACTOR_' + i, weight: share, share }));

test('Prüfbeispiel: Doku veraltet, nicht ausführbar, Zweitakteur 25 %, keine Vertretung ergibt 0,4', () => {
  const input = processWith({
    docs: [doc({ lastReviewedAt: '2024-01-01T00:00:00.000Z', lastModifiedAt: '2024-01-01T00:00:00.000Z' })],
  });
  const result = computeCoverage(input, WINDOW, shares(0.75, 0.25));
  assert.equal(result.value, 0.4);
  assert.deepEqual(result.checks, {
    docExists: true,
    docReviewedWithin12Months: false,
    docExecutable: false,
    multipleExecutors: true,
    deputyNamed: false,
  });
});

test('Gegenprobe: Zweitakteur nur mit 3 % ergibt 0,2 und multipleExecutors false', () => {
  const input = processWith({
    docs: [doc({ lastReviewedAt: '2024-01-01T00:00:00.000Z', lastModifiedAt: '2024-01-01T00:00:00.000Z' })],
  });
  const result = computeCoverage(input, WINDOW, shares(0.97, 0.03));
  assert.equal(result.value, 0.2);
  assert.equal(result.checks.multipleExecutors, false);
});

test('Titeltreffer im KB-Space ohne Request-Type-Link: docExists true, Basis spaceAndTitleMatch', () => {
  const input = processWith({ docs: [doc({ linkBasis: 'spaceAndTitleMatch' })] });
  const result = computeCoverage(input, WINDOW, shares(1));
  assert.equal(result.checks.docExists, true);
  assert.equal(result.docLinkBasis, 'spaceAndTitleMatch');
});

test('Keine Doku: docLinkBasis none und die drei Doku-Prüfungen false', () => {
  const result = computeCoverage(processWith({ deputyNamed: true }), WINDOW, shares(0.5, 0.5));
  assert.equal(result.docLinkBasis, 'none');
  assert.equal(result.checks.docExists, false);
  assert.equal(result.checks.docReviewedWithin12Months, false);
  assert.equal(result.checks.docExecutable, false);
  assert.equal(result.value, 0.4);
});

test('checks enthält immer alle fünf Schlüssel, auch bei leerer Eingabe', () => {
  const result = computeCoverage(processWith(), WINDOW, []);
  assert.deepEqual(Object.keys(result.checks).sort(), [...COVERAGE_CHECKS].sort());
  assert.equal(result.value, 0);
});

test('Jede Prüfung steuert genau 0,2 bei, alle fünf ergeben 1', () => {
  const full = processWith({ docs: [doc({ executability: 'executable' })], deputyNamed: true });
  assert.equal(computeCoverage(full, WINDOW, shares(0.6, 0.4)).value, 1);

  // Jeweils genau eine Prüfung erfüllt, der Wert ist exakt 0,2.
  const oldDoc = doc({ lastReviewedAt: null, lastModifiedAt: '2020-01-01T00:00:00.000Z' });
  assert.equal(computeCoverage(processWith({ docs: [oldDoc] }), WINDOW, []).value, 0.2);
  assert.equal(computeCoverage(processWith({ deputyNamed: true }), WINDOW, []).value, 0.2);
  assert.equal(computeCoverage(processWith(), WINDOW, shares(0.5, 0.5)).value, 0.2);
  // Frisch geprüfte, ausführbare Doku trägt drei Prüfungen bei: 0,6.
  const good = processWith({ docs: [doc({ executability: 'executable' })] });
  assert.equal(computeCoverage(good, WINDOW, []).value, 0.6);
});

test('Schwellwert: genau 10 % zählt, knapp darunter nicht', () => {
  assert.equal(MIN_EXECUTOR_SHARE, 0.1);
  assert.equal(computeCoverage(processWith(), WINDOW, shares(0.9, 0.1)).checks.multipleExecutors, true);
  assert.equal(computeCoverage(processWith(), WINDOW, shares(0.9, 0.0999)).checks.multipleExecutors, false);
  // Gleitkommarauschen knapp unter 0,1 darf die Schwelle nicht verfehlen.
  assert.equal(computeCoverage(processWith(), WINDOW, shares(0.9, 0.3 / 3 - 1e-12)).checks.multipleExecutors, true);
});

test('multipleExecutors braucht zwei Akteure über der Schwelle, ein Akteur genügt nicht', () => {
  assert.equal(computeCoverage(processWith(), WINDOW, shares(1)).checks.multipleExecutors, false);
  assert.equal(computeCoverage(processWith(), WINDOW, shares(0.95, 0.03, 0.02)).checks.multipleExecutors, false);
  assert.equal(computeCoverage(processWith(), WINDOW, shares(0.8, 0.1, 0.1)).checks.multipleExecutors, true);
});

test('Review: lastReviewedAt zählt, bei null zählt lastModifiedAt', () => {
  const reviewed = (d) => computeCoverage(processWith({ docs: [d] }), WINDOW, []).checks.docReviewedWithin12Months;
  // Review jung, Änderung alt: geprüft.
  assert.equal(reviewed(doc({ lastReviewedAt: '2026-06-01T00:00:00.000Z', lastModifiedAt: '2020-01-01T00:00:00.000Z' })), true);
  // Review alt, Änderung jung: nicht geprüft, die Änderung ersetzt kein Review.
  assert.equal(reviewed(doc({ lastReviewedAt: '2024-01-01T00:00:00.000Z', lastModifiedAt: '2026-06-01T00:00:00.000Z' })), false);
  // Nie geprüft, junge Änderung: Änderung zählt.
  assert.equal(reviewed(doc({ lastReviewedAt: null, lastModifiedAt: '2026-06-01T00:00:00.000Z' })), true);
  // Nie geprüft, alte Änderung: nicht geprüft.
  assert.equal(reviewed(doc({ lastReviewedAt: null, lastModifiedAt: '2025-06-01T00:00:00.000Z' })), false);
});

test('Review: Zwölf-Monats-Grenze liegt relativ zu window.to', () => {
  const reviewed = (iso) =>
    computeCoverage(processWith({ docs: [doc({ lastReviewedAt: iso })] }), WINDOW, []).checks.docReviewedWithin12Months;
  assert.equal(reviewed('2025-11-30T00:00:00.000Z'), true); // genau zwölf Monate
  assert.equal(reviewed('2025-11-29T23:59:59.000Z'), false); // eine Sekunde davor
});

test('Review und Ausführbarkeit können an verschiedenen Dokus hängen', () => {
  const input = processWith({
    docs: [
      doc({ id: 'a', executability: 'executable', lastReviewedAt: '2023-01-01T00:00:00.000Z', lastModifiedAt: '2023-01-01T00:00:00.000Z' }),
      doc({ id: 'b', executability: 'notes' }),
    ],
  });
  const { checks } = computeCoverage(input, WINDOW, []);
  assert.equal(checks.docExecutable, true);
  assert.equal(checks.docReviewedWithin12Months, true);
});

test('docLinkBasis meldet die sicherste Stufe unter den gefundenen Dokus', () => {
  const basisOf = (...linkBases) =>
    computeCoverage(processWith({ docs: linkBases.map((linkBasis, i) => doc({ id: 'd' + i, linkBasis })) }), WINDOW, []).docLinkBasis;
  assert.equal(basisOf('spaceAndTitleMatch', 'requestTypeLink'), 'requestTypeLink');
  assert.equal(basisOf('configured', 'spaceAndTitleMatch'), 'spaceAndTitleMatch');
  assert.equal(basisOf('configured'), 'configured');
});

test('Eingabe wird nicht verändert', () => {
  const input = processWith({ docs: [doc()] });
  const actorShares = shares(0.7, 0.3);
  const before = JSON.stringify([input, actorShares]);
  computeCoverage(input, WINDOW, actorShares);
  assert.equal(JSON.stringify([input, actorShares]), before);
});

test('Ganze Instanz ohne Doku: Achse hat keine Datengrundlage, sonst schon', () => {
  const noDocs = [processWith(), processWith({ id: 'rt-2', deputyNamed: true })].map((p) =>
    computeCoverage(p, WINDOW, []),
  );
  assert.equal(coverageHasDataBasis(noDocs), false);
  const oneLinked = [...noDocs, computeCoverage(processWith({ docs: [doc({ linkBasis: 'spaceAndTitleMatch' })] }), WINDOW, [])];
  assert.equal(coverageHasDataBasis(oneLinked), true);
  assert.equal(coverageHasDataBasis([]), false);
});

test('Demo-Datensatz: Absicherung liegt immer auf der Schrittweite 0,2 und hat Datengrundlage', () => {
  const { processes, window } = loadDemoDataset();
  const results = processes.map((p) => computeCoverage(p, window, []));
  for (const r of results) {
    assert.ok([0, 0.2, 0.4, 0.6, 0.8, 1].includes(r.value));
    assert.equal(r.docLinkBasis === 'none', r.checks.docExists === false);
  }
  assert.equal(coverageHasDataBasis(results), true);
});
