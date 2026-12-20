// Tests für die Datenschicht der Risiko-Matrix (US-22).
//
// Geprüft werden Struktur und Zusicherungen, nicht die Rechenwerte: die stehen
// im Orakel aus US-20 und werden dort gegen die Tickets geprüft. Hier geht es
// darum, dass jeder Prozess genau einmal vorkommt, dass unbewertbare Prozesse
// nicht in der Fläche landen und dass zwei Läufe dasselbe liefern.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildMatrix,
  buildCohort,
  GAP_NO_EXECUTIONS,
  GAP_NO_ACTOR_DATA,
} from '../src/matrix/buildMatrix.js';
import { loadDemoDataset } from '../src/demo/loadDemoDataset.js';
import { scoreProcess } from '../src/scoring/score.js';

const COMPUTED_AT = '2026-12-01T00:00:00.000Z';
const dataset = loadDemoDataset();
const matrix = buildMatrix(dataset, COMPUTED_AT);

test('Jeder Prozess kommt genau einmal vor, entweder als Punkt oder als Datenlücke', () => {
  const ids = [...matrix.points, ...matrix.dataGaps].map((entry) => entry.processId);
  assert.equal(ids.length, dataset.processes.length);
  assert.equal(new Set(ids).size, ids.length, 'ein Prozess taucht doppelt auf');
  assert.deepEqual([...ids].sort(), dataset.processes.map((p) => p.id).sort());
});

test('Unbewertbare Prozesse landen nicht in der Fläche', () => {
  // Ein Punkt bei null wäre als "kein Risiko" zu lesen. Genau das soll die
  // Trennung verhindern (US-19, US-23).
  for (const point of matrix.points) {
    assert.notEqual(point.score, null, `${point.processId} hat score null und gehört nicht in points`);
    assert.equal(typeof point.concentration, 'number');
    assert.equal(typeof point.coverage, 'number');
    assert.equal(typeof point.criticality, 'number');
  }
  for (const gap of matrix.dataGaps) {
    assert.ok(!('concentration' in gap), `${gap.processId} darf keine Achsenwerte tragen`);
    assert.ok(!('score' in gap), `${gap.processId} darf keinen Score tragen`);
  }
});

test('Im Demo-Datensatz ist genau ein Prozess unbewertbar', () => {
  // rt-badge-reissue hat keine Ausführung im Zeitfenster, damit greift Stufe 3
  // der Fallback-Leiter und der Score ist null (US-16, US-17).
  assert.equal(matrix.dataGaps.length, 1);
  assert.equal(matrix.dataGaps[0].processId, 'rt-badge-reissue');
  assert.equal(matrix.dataGaps[0].concentrationBasis, 'none');
  assert.equal(matrix.dataGaps[0].reason, GAP_NO_EXECUTIONS);
});

test('Die beiden Gründe für eine Datenlücke werden unterschieden', () => {
  // Nichts zu messen gegen Ausführungen ohne ableitbare Person. Beide enden in
  // Basis 'none', nur der zweite ist ein Hinweis auf ein Problem in der
  // Datenerhebung.
  const vorhanden = dataset.processes.find((p) => p.id === 'rt-hardware-request');

  const ohneAusfuehrungen = buildMatrix(
    { window: dataset.window, processes: [{ ...vorhanden, executions: [] }] },
    COMPUTED_AT,
  );
  assert.equal(ohneAusfuehrungen.dataGaps[0].reason, GAP_NO_EXECUTIONS);
  assert.equal(ohneAusfuehrungen.dataGaps[0].executionCount, 0);

  const ohnePersonen = buildMatrix(
    {
      window: dataset.window,
      processes: [
        {
          ...vorhanden,
          executions: vorhanden.executions.map((e) => ({
            ...e,
            assignments: [],
            changelogActors: [],
            finalAssignee: null,
          })),
        },
      ],
    },
    COMPUTED_AT,
  );
  assert.equal(ohnePersonen.dataGaps[0].reason, GAP_NO_ACTOR_DATA);
  assert.ok(
    ohnePersonen.dataGaps[0].executionCount > 0,
    'hier liegen Ausführungen vor, nur keine Personen daran',
  );
});

test('Punkte sind absteigend nach Score sortiert', () => {
  const scores = matrix.points.map((p) => p.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
});

test('Der seltene Compliance-Prozess steht oben, nicht der Massenprozess', () => {
  // Dieselbe Aussage wie der Rangfolgetest in US-20, hier über den ganzen
  // Datensatz statt über zwei konstruierte Prozesse.
  const top = matrix.points[0];
  assert.equal(top.processId, 'rt-audit-evidence');
  assert.equal(top.rareProcess, true);

  const vpn = matrix.points.find((p) => p.processId === 'rt-vpn-access');
  assert.ok(
    top.score > vpn.score,
    `Der Prozess mit 3 Ausführungen muss vor dem mit ${vpn.executionCount} stehen`,
  );
});

test('Die Kohorte nimmt das grösste Volumen im Lauf', () => {
  const largest = Math.max(...dataset.processes.map((p) => p.executions.length));
  assert.equal(matrix.cohort.maxExecutionCount, largest);
  assert.equal(matrix.cohort.maxExecutionCount, 170);
});

test('Eine leere Kohorte ergibt 0 und wirft nicht', () => {
  assert.deepEqual(buildCohort([], dataset.window), {
    maxExecutionCount: 0,
    executionCountByProcessId: {},
  });
});

test('Die Absicherungsachse hat im Demo-Datensatz eine Datengrundlage', () => {
  // Findet im ganzen Lauf kein Prozess Dokumentation, darf die Oberfläche nicht
  // jeden Prozess rot färben (US-18, US-23). Der Demo-Datensatz hat Doku, also
  // ist die Grundlage da.
  assert.equal(matrix.coverageHasDataBasis, true);

  const ohneDoku = buildMatrix(
    {
      window: dataset.window,
      processes: dataset.processes.map((p) => ({ ...p, docs: [] })),
    },
    COMPUTED_AT,
  );
  assert.equal(ohneDoku.coverageHasDataBasis, false);
});

test('Die Zählwerte stimmen mit den Listen überein', () => {
  assert.equal(matrix.counts.total, dataset.processes.length);
  assert.equal(matrix.counts.scored, matrix.points.length);
  assert.equal(matrix.counts.dataGaps, matrix.dataGaps.length);
  assert.equal(matrix.counts.scored + matrix.counts.dataGaps, matrix.counts.total);
  assert.equal(matrix.counts.degraded, matrix.points.filter((p) => p.degraded).length);
});

test('Jeder Punkt trägt die Gegenüberstellung der beiden Sichten', () => {
  // Assignee-Sicht gegen Zeitanteilssicht ist der stärkste Einzelbefund und
  // muss ohne weitere Abfrage verfügbar sein (US-23).
  for (const point of matrix.points) {
    assert.equal(typeof point.assigneeTopPersonShare, 'number');
    assert.equal(typeof point.concentration, 'number');
  }
  const hidden = matrix.points.find((p) => p.processId === 'rt-database-access');
  assert.ok(
    hidden.concentration - hidden.assigneeTopPersonShare > 0.4,
    'das versteckte Kopfmonopol muss in der Gegenüberstellung sichtbar bleiben',
  );
});

test('Datenqualität reist mit: degraded, Basis und Doku-Herkunft an jedem Eintrag', () => {
  for (const entry of [...matrix.points, ...matrix.dataGaps]) {
    assert.equal(typeof entry.degraded, 'boolean');
    assert.ok(['holderTime', 'changelogActors', 'none'].includes(entry.concentrationBasis));
    assert.ok(
      ['requestTypeLink', 'spaceAndTitleMatch', 'configured', 'none'].includes(entry.docLinkBasis),
    );
  }
});

test('computedAt und Zeitfenster werden unverändert durchgereicht', () => {
  assert.equal(matrix.computedAt, COMPUTED_AT);
  assert.deepEqual(matrix.window, dataset.window);
});

test('Reproduzierbarkeit: zweimaliger Lauf liefert identische Werte', () => {
  assert.deepEqual(buildMatrix(loadDemoDataset(), COMPUTED_AT), buildMatrix(loadDemoDataset(), COMPUTED_AT));
});

// --- Kennzeichen in der Tabelle (US-23) -----------------------------------

test('Jeder Punkt traegt eine bekannte Doku-Grundlage', () => {
  // Die Tabelle zeigt je Zeile genau ein Doku-Kennzeichen: "No docs",
  // "Docs guessed" oder "Docs linked". Eine Zeile ohne Kennzeichen waere
  // niedriger als ihre Nachbarn und liesse sich als "nicht geprueft" lesen.
  // Kommt eine vierte Grundlage dazu, faellt sie in den Zweig "Docs linked",
  // und dieser Test sagt, dass jemand entscheiden muss, ob das stimmt.
  const known = ['none', 'spaceAndTitleMatch', 'requestTypeLink', 'configured'];
  const matrix = buildMatrix(loadDemoDataset(), '2026-12-01T00:00:00.000Z');
  for (const point of matrix.points) {
    assert.ok(
      known.includes(point.docLinkBasis),
      `${point.label}: unbekannte Doku-Grundlage ${point.docLinkBasis}`,
    );
  }
});

test('Die unsichere Doku-Zuordnung kommt im Datensatz vor', () => {
  // Sonst waere das Kennzeichen "Docs guessed" ungetesteter Code, den kein
  // Juror je sieht. Es ist der sichtbare Teil von US-44.
  const matrix = buildMatrix(loadDemoDataset(), '2026-12-01T00:00:00.000Z');
  assert.ok(
    matrix.points.some((p) => p.docLinkBasis === 'spaceAndTitleMatch'),
    'kein Prozess mit geratener Doku-Zuordnung',
  );
  assert.ok(
    matrix.points.some((p) => p.docLinkBasis === 'requestTypeLink'),
    'kein Prozess mit gesetztem Doku-Link',
  );
});

// --- Einmal zählen je Prozess und Lauf (US-49) -----------------------------

// Zählt, wie oft die Ausführungsliste eines Prozesses durchlaufen wird.
// countExecutionsInWindow filtert sie, also schlägt jeder Aufruf hier an.
// Ein Zähler am Modulrand wäre genauer, lässt sich bei ES-Modulen aber nicht
// einhängen, ohne die Quelle für den Test umzubauen.
const countingProcess = (process, tally) => ({
  ...process,
  executions: new Proxy(process.executions, {
    get(target, prop, receiver) {
      if (prop === 'filter') tally.count += 1;
      return Reflect.get(target, prop, receiver);
    },
  }),
});

test('Ein Matrixlauf filtert die Ausführungsliste je Prozess zweimal, nicht öfter', () => {
  // Vor US-49 waren es vier Durchläufe je Prozess. Übrig sind zwei, und sie
  // haben verschiedene Zwecke:
  //
  //   1. countExecutionsInWindow in criticality.js, einmal in buildCohort,
  //      danach durchgereicht statt neu gezählt
  //   2. der eigene Fensterfilter in concentration.js, der die gefilterte
  //      Liste braucht und nicht nur ihre Länge
  //
  // Die zwei zusammenzulegen wäre eine eigene Entscheidung: die Konzentration
  // müsste dann eine Liste von aussen entgegennehmen, und damit könnte ein
  // Aufrufer ihr eine andere Menge unterschieben als die, über die gezählt
  // wurde. Steigt diese Zahl wieder, hat jemand einen dritten Durchlauf
  // eingeführt und sollte das hier begründen.
  const tally = { count: 0 };
  const watched = dataset.processes[0];
  const processes = dataset.processes.map((p) =>
    p.id === watched.id ? countingProcess(p, tally) : p,
  );

  buildMatrix({ processes, window: dataset.window }, '2026-12-01T00:00:00.000Z');

  assert.equal(
    tally.count,
    2,
    `Die Liste von ${watched.label} wurde ${tally.count} mal gefiltert statt zweimal`,
  );
});

test('Ohne vorberechnete Zahlen zählt scoreProcess selbst', () => {
  // scoreProcess muss einzeln aufrufbar bleiben, ohne dass der Aufrufer die
  // Vorfilterung kennt. Beide Wege müssen dasselbe liefern, sonst hinge das
  // Ergebnis daran, wie der Aufrufer die Kohorte gebaut hat.
  const process = dataset.processes[0];
  const full = buildCohort(dataset.processes, dataset.window);
  const stripped = { maxExecutionCount: full.maxExecutionCount };

  const withCounts = scoreProcess(process, dataset.window, full, '2026-12-01T00:00:00.000Z');
  const withoutCounts = scoreProcess(
    process,
    dataset.window,
    stripped,
    '2026-12-01T00:00:00.000Z',
  );

  assert.deepEqual(withoutCounts, withCounts);
});
