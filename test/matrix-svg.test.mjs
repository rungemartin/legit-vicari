// Tests für die SVG-Darstellung der Matrix (US-22).
//
// Geprüft wird, dass jeder Punkt gezeichnet wird und dass die Achsen richtig
// herum liegen. Das Aussehen prüft kein Test, das prüft das Auge.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { renderMatrixSvg, matrixDataUri } from '../src/frontend/matrixSvg.js';
import { buildMatrix } from '../src/matrix/buildMatrix.js';
import { loadDemoDataset } from '../src/demo/loadDemoDataset.js';

const matrix = buildMatrix(loadDemoDataset(), '2026-12-01T00:00:00.000Z');
const svg = renderMatrixSvg(matrix);

test('Jeder bewertbare Prozess wird als Kreis gezeichnet', () => {
  const circles = svg.match(/<circle /g) ?? [];
  assert.equal(circles.length, matrix.points.length);
});

test('Datenlücken kommen nicht in die Fläche', () => {
  // Dieselbe Zusicherung wie in der Datenschicht, hier auf der Zeichenebene:
  // ein Punkt bei null läse sich als "kein Risiko".
  for (const gap of matrix.dataGaps) {
    assert.ok(!svg.includes(gap.label), `${gap.label} darf nicht gezeichnet werden`);
  }
});

test('Die Absicherungsachse wächst nach oben, Gefahr liegt unten rechts', () => {
  // Ein Prozess mit voller Absicherung muss weiter oben liegen (kleineres y)
  // als einer ohne. Umgedreht wäre die Fläche eine Lüge.
  const safe = matrix.points.find((p) => p.coverage === 1);
  const exposed = matrix.points.find((p) => p.coverage === 0);
  assert.ok(safe && exposed, 'Datensatz braucht beide Fälle für diesen Test');

  const yOf = (point) => {
    const svgOne = renderMatrixSvg({ ...matrix, points: [point] });
    return Number(svgOne.match(/<circle cx="[\d.]+" cy="([\d.]+)"/)[1]);
  };
  assert.ok(yOf(safe) < yOf(exposed), 'volle Absicherung muss höher liegen');
});

test('Dünne Datengrundlage wird hohl gezeichnet, nicht gefüllt', () => {
  const degraded = matrix.points.find((p) => p.degraded);
  assert.ok(degraded, 'Datensatz braucht einen degradierten Punkt für diesen Test');
  const svgOne = renderMatrixSvg({ ...matrix, points: [degraded] });
  assert.match(svgOne, /stroke-dasharray/);
  assert.match(svgOne, /fill="#FFFFFF"\s+stroke=/);
});

test('Die Data-URI ist korrekt kodiert und bleibt handhabbar gross', () => {
  const uri = matrixDataUri(matrix);
  assert.ok(uri.startsWith('data:image/svg+xml;charset=utf-8,'));
  assert.equal(decodeURIComponent(uri.slice('data:image/svg+xml;charset=utf-8,'.length)), svg);
  // Keine harte Grenze bekannt, aber eine URI im Megabyte-Bereich wäre ein
  // Warnzeichen. Zehn Prozesse liegen bei etwa sechs Kilobyte.
  assert.ok(uri.length < 100000, `Data-URI ist ${uri.length} Zeichen gross`);
});
