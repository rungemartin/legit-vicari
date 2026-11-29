// Tests für computeConcentration (US-17), Erwartungswerte aus US-20.
//
// Diese Datei entsteht vor der Implementierung. Solange src/scoring/concentration.js
// fehlt, schlägt sie beim Import fehl. Das ist der beabsichtigte Zustand.
// Wer die Funktion implementiert, ändert hier nichts.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { computeConcentration } from '../src/scoring/concentration.js';
import { concentration as expected, TOLERANCE } from './expected-values.mjs';
import {
  WINDOW,
  exampleA,
  exampleB,
  exampleC,
  exampleD,
  largeTeam,
  lowCoverage,
  singleExecution,
  instantOnly,
  halfUnassigned,
  longAndShort,
  noActors,
} from './fixtures.mjs';

function closeTo(actual, target, label) {
  assert.equal(
    typeof actual,
    'number',
    `${label}: erwartet eine Zahl, bekommen ${JSON.stringify(actual)}`,
  );
  assert.ok(
    Math.abs(actual - target) <= TOLERANCE,
    `${label}: erwartet ${target} (Toleranz ${TOLERANCE}), bekommen ${actual}`,
  );
}

test('Prüfbeispiel A: keine Umzuweisungen, Zeitanteil und Assignee stimmen überein', () => {
  const e = expected.exampleA;
  const r = computeConcentration(exampleA, WINDOW);

  closeTo(r.topPersonShare, e.topPersonShare, 'topPersonShare');
  closeTo(r.assigneeTopPersonShare, e.assigneeTopPersonShare, 'assigneeTopPersonShare');
  closeTo(r.hhi, e.hhi, 'hhi');
  closeTo(r.effectiveContributors, e.effectiveContributors, 'effectiveContributors');
  closeTo(r.holderTimeCoverage, e.holderTimeCoverage, 'holderTimeCoverage');
  assert.equal(r.degraded, e.degraded);
  assert.equal(r.concentrationBasis, e.concentrationBasis);
  assert.equal(r.actorShares.length, e.actorCount);
  // value ist topPersonShare, das ist der Wert, der in den Score fliesst.
  closeTo(r.value, e.topPersonShare, 'value');
});

test('Prüfbeispiel B: verstecktes Kopfmonopol, Assignee-Sicht meldet Entwarnung', () => {
  const e = expected.exampleB;
  const r = computeConcentration(exampleB, WINDOW);

  closeTo(r.topPersonShare, e.topPersonShare, 'topPersonShare');
  closeTo(r.assigneeTopPersonShare, e.assigneeTopPersonShare, 'assigneeTopPersonShare');
  closeTo(r.hhi, e.hhi, 'hhi');
  closeTo(r.effectiveContributors, e.effectiveContributors, 'effectiveContributors');
  assert.equal(r.degraded, e.degraded);
  assert.equal(r.concentrationBasis, e.concentrationBasis);

  // Der eigentliche Punkt des Tests: die beiden Sichten müssen auseinanderfallen.
  assert.ok(
    r.topPersonShare - r.assigneeTopPersonShare > 0.4,
    'Zeitanteil muss deutlich über der Assignee-Sicht liegen, sonst zeigt das Modell das versteckte Kopfmonopol nicht',
  );
});

test('Prüfbeispiel C: keine Halterzeit, Stufe 2 der Fallback-Leiter greift', () => {
  const e = expected.exampleC;
  const r = computeConcentration(exampleC, WINDOW);

  assert.equal(r.concentrationBasis, e.concentrationBasis);
  assert.equal(r.degraded, e.degraded);
  closeTo(r.holderTimeCoverage, e.holderTimeCoverage, 'holderTimeCoverage');
  closeTo(r.topPersonShare, e.topPersonShare, 'topPersonShare');
  closeTo(r.hhi, e.hhi, 'hhi');

  // Falsche Entwarnung ist der teuerste Fehler, den dieses Produkt machen kann.
  assert.notEqual(r.value, 0, 'value darf bei fehlender Halterzeit nicht 0 sein');
});

test('Prüfbeispiel D: später Abschliesser bekommt nicht das Gewicht des Bearbeiters', () => {
  const e = expected.exampleD;
  const r = computeConcentration(exampleD, WINDOW);

  closeTo(r.topPersonShare, e.topPersonShare, 'topPersonShare');
  closeTo(r.assigneeTopPersonShare, e.assigneeTopPersonShare, 'assigneeTopPersonShare');
  closeTo(r.hhi, e.hhi, 'hhi');
  closeTo(r.effectiveContributors, e.effectiveContributors, 'effectiveContributors');
  closeTo(r.holderTimeCoverage, e.holderTimeCoverage, 'holderTimeCoverage');
  assert.equal(r.degraded, e.degraded);

  // Gegenprobe auf die alte Normierung. 0,50 bedeutet, dass auf die zugewiesene
  // Zeit statt auf die Laufzeit normiert wurde, siehe US-17 vom 29.11.2026.
  assert.ok(
    Math.abs(r.topPersonShare - e.valueUnderOldNormalisation) > TOLERANCE,
    'topPersonShare liegt bei 0,50: es wird auf die zugewiesene Zeit normiert statt auf die Laufzeit',
  );
});

test('Grosses Team: der Anteil der Top-Person hängt nicht an der Teamgrösse', () => {
  const e = expected.largeTeam;
  const r = computeConcentration(largeTeam, WINDOW);

  closeTo(r.topPersonShare, e.topPersonShare, 'topPersonShare');
  assert.equal(r.actorShares.length, e.actorCount);
  closeTo(r.hhi, e.hhi, 'hhi');

  // Der HHI wäre hier als Konzentrationsmass irreführend niedrig, obwohl eine
  // Person 60 Prozent trägt. Genau deshalb ist topPersonShare der Score-Eingang.
  assert.ok(r.hhi < r.topPersonShare, 'hhi liegt bei grossen Teams unter dem Anteil der Top-Person');
});

test('Geringe Abdeckung setzt degraded, obwohl die Basis holderTime ist', () => {
  const e = expected.lowCoverage;
  const r = computeConcentration(lowCoverage, WINDOW);

  closeTo(r.holderTimeCoverage, e.holderTimeCoverage, 'holderTimeCoverage');
  assert.equal(r.concentrationBasis, e.concentrationBasis);
  assert.equal(r.degraded, e.degraded);
  closeTo(r.topPersonShare, e.topPersonShare, 'topPersonShare');
});

test('Genau eine Ausführung, eine Person', () => {
  const e = expected.singleExecution;
  const r = computeConcentration(singleExecution, WINDOW);

  closeTo(r.topPersonShare, e.topPersonShare, 'topPersonShare');
  closeTo(r.effectiveContributors, e.effectiveContributors, 'effectiveContributors');
  closeTo(r.hhi, e.hhi, 'hhi');
  closeTo(r.holderTimeCoverage, e.holderTimeCoverage, 'holderTimeCoverage');
});

test('createdAt gleich resolvedAt: der finale Assignee erhält Gewicht 1,0', () => {
  const e = expected.instantExecution;
  const r = computeConcentration(instantOnly, WINDOW);

  closeTo(r.topPersonShare, e.topPersonShare, 'topPersonShare');
  assert.equal(r.actorShares[0].actorId, e.topActorId);
});

test('Ausführung ohne jede Halterzeit trägt kein Gewicht bei und senkt die Abdeckung', () => {
  const e = expected.halfUnassigned;
  const r = computeConcentration(halfUnassigned, WINDOW);

  closeTo(r.topPersonShare, e.topPersonShare, 'topPersonShare');
  closeTo(r.holderTimeCoverage, e.holderTimeCoverage, 'holderTimeCoverage');
  assert.equal(r.actorShares.length, e.actorCount);
  assert.equal(r.degraded, e.degraded);
});

test('Lange und kurze Vorgänge zählen bei gleicher Zuweisungsqualität gleich viel', () => {
  const e = expected.longAndShort;
  const r = computeConcentration(longAndShort, WINDOW);

  closeTo(r.topPersonShare, e.topPersonShare, 'topPersonShare');
  closeTo(r.hhi, e.hhi, 'hhi');
  closeTo(r.effectiveContributors, e.effectiveContributors, 'effectiveContributors');
  closeTo(r.holderTimeCoverage, e.holderTimeCoverage, 'holderTimeCoverage');
});

test('Keine Akteure ermittelbar: Stufe 3, leere Listen', () => {
  const e = expected.noActors;
  const r = computeConcentration(noActors, WINDOW);

  assert.equal(r.concentrationBasis, e.concentrationBasis);
  assert.equal(r.value, e.value);
  assert.equal(r.actorShares.length, e.actorCount);
  assert.equal(r.assigneeShares.length, 0);
  assert.equal(r.degraded, e.degraded);
});

test('actorShares und assigneeShares sind absteigend nach share sortiert', () => {
  const r = computeConcentration(exampleA, WINDOW);

  const shares = r.actorShares.map((a) => a.share);
  assert.deepEqual(shares, [...shares].sort((a, b) => b - a), 'actorShares nicht absteigend sortiert');

  const assignees = r.assigneeShares.map((a) => a.share);
  assert.deepEqual(
    assignees,
    [...assignees].sort((a, b) => b - a),
    'assigneeShares nicht absteigend sortiert',
  );
});

test('Die Funktion ist rein: zweimaliger Aufruf liefert identische Werte', () => {
  const first = computeConcentration(exampleB, WINDOW);
  const second = computeConcentration(exampleB, WINDOW);
  assert.deepEqual(first, second);
});
