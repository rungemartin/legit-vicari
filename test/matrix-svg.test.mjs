// Tests für die SVG-Darstellung der Matrix (US-22).
//
// Geprüft wird, dass jeder Punkt gezeichnet wird und dass die Achsen richtig
// herum liegen. Das Aussehen prüft kein Test, das prüft das Auge.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MATRIX_WIDTH,
  MATRIX_HEIGHT,
  MATRIX_PAD,
  renderMatrixSvg,
  matrixDataUri,
  layoutPoints,
  rowMarkerSvg,
  isInDangerZone,
  concentrationBarSvg,
  BAR_WIDTH,
  readingsDisagree,
  rowMarkerDataUri,
  gapMarkerDataUri,
  concentrationBarDataUri,
  coverageChecksDataUri,
} from '../src/frontend/matrixSvg.js';
import { errorDetail, MAX_DETAIL_LENGTH } from '../src/frontend/errorText.js';
import { dangerHeadline, scoreFormula } from '../src/frontend/scoreText.js';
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

// --- Nummerierung und Marke in der Tabelle (US-23) -------------------------

test('Jeder Punkt traegt seine Rangnummer', () => {
  for (let rank = 1; rank <= matrix.points.length; rank += 1) {
    assert.ok(
      new RegExp(`>${rank}</text>`).test(svg),
      `Nummer ${rank} fehlt in der Flaeche`,
    );
  }
});

test('Keine zwei Punkte ueberlappen sich', () => {
  // Vor der Nummerierung lagen "Employee offboarding" und "Legacy system
  // access" zehn Pixel auseinander, der kleinere verschwand im groesseren.
  // Neun Prozesse muessen als neun Punkte sichtbar sein.
  const placed = layoutPoints(matrix.points);
  for (let i = 0; i < placed.length; i += 1) {
    for (let j = i + 1; j < placed.length; j += 1) {
      const a = placed[i];
      const b = placed[j];
      const d = Math.hypot(a.cx - b.cx, a.cy - b.cy);
      assert.ok(
        d >= a.r + b.r,
        `${a.p.label} und ${b.p.label} ueberlappen sich (${d.toFixed(1)} < ${(a.r + b.r).toFixed(1)})`,
      );
    }
  }
});

test('Das Auseinanderruecken verschiebt Punkte nur wenig', () => {
  // Die Lage ist die Aussage. Verschoben wird, damit nichts verdeckt wird,
  // nicht um ein huebscheres Bild zu bekommen. Mehr als der groesste
  // Punktdurchmesser waere keine Darstellungsfrage mehr.
  // Masse aus der Quelle, nicht abgeschrieben: eine abgeschriebene Zahl
  // bricht den Test, sobald sich das Layout aendert, und sagt dann nichts
  // ueber die Sache aus, die er pruefen soll.
  const plotW = MATRIX_WIDTH - MATRIX_PAD.left - MATRIX_PAD.right;
  const plotH = MATRIX_HEIGHT - MATRIX_PAD.top - MATRIX_PAD.bottom;
  const PAD = MATRIX_PAD;
  // Zwei Dinge verschieben einen Punkt, und nur eines davon prueft dieser
  // Test. Ein Punkt in der Ecke wird in den Rahmen hineingezogen, damit er
  // nicht halb heraushaengt, und das ist kein Auseinanderruecken, sondern
  // eine Randbedingung. Verglichen wird deshalb mit der bereits in den
  // Rahmen geholten Sollposition.
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  for (const { p, cx, cy, r } of layoutPoints(matrix.points)) {
    const wantX = clamp(
      PAD.left + p.concentration * plotW,
      PAD.left + r,
      PAD.left + plotW - r,
    );
    const wantY = clamp(
      PAD.top + (1 - p.coverage) * plotH,
      PAD.top + r,
      PAD.top + plotH - r,
    );
    assert.ok(
      Math.hypot(cx - wantX, cy - wantY) <= 2 * r + 6,
      `${p.label} wurde zu weit verschoben`,
    );
  }
});

test('Das Layout ist deterministisch', () => {
  // Gleiche Eingabe, gleiches Bild: sonst ist jeder Screenshot ein anderer.
  assert.deepEqual(layoutPoints(matrix.points), layoutPoints(matrix.points));
});

test('Die Marke der Tabelle traegt Nummer, Farbe und Groesse des Punktes', () => {
  const [first] = matrix.points;
  const marker = rowMarkerSvg(first, 1);
  assert.match(marker, />1<\/text>/, 'die Rangnummer fehlt');
  assert.match(marker, /<circle /, 'der Punkt fehlt');
  // Derselbe Prozess liegt im gefaehrlichen Feld, also dieselbe Farbe wie dort.
  assert.ok(marker.includes('#DE350B'), 'die Marke verwendet eine andere Farbe als die Flaeche');
});

test('Groessenverhaeltnisse zwischen Flaeche und Tabelle bleiben gleich', () => {
  // Die Marke darf die Kritikalitaet nicht anders erzaehlen als das Bild.
  const radiusOf = (svgText) => Number(/<circle[^>]*\br="([0-9.]+)"/.exec(svgText)[1]);
  const sorted = [...matrix.points].sort((a, b) => a.criticality - b.criticality);
  const low = sorted[0];
  const high = sorted[sorted.length - 1];
  const inPlot = layoutPoints(matrix.points);
  const rOf = (p) => inPlot.find((q) => q.p.processId === p.processId).r;
  const plotRatio = rOf(high) / rOf(low);
  const markerRatio = radiusOf(rowMarkerSvg(high, 1)) / radiusOf(rowMarkerSvg(low, 2));
  // Die Marke rundet ihren Radius auf eine Nachkommastelle, damit das SVG
  // lesbar bleibt. Bei Radien um fuenf Pixel sind das bis zu ein Prozent, und
  // genau diese Toleranz steht hier. Enger geprueft wuerde der Test die
  // Rundung messen und nicht das Verhaeltnis.
  assert.ok(
    Math.abs(plotRatio - markerRatio) < 0.05,
    `Verhaeltnis in der Flaeche ${plotRatio.toFixed(3)}, in der Tabelle ${markerRatio.toFixed(3)}`,
  );
});

test('Eine duenne Datengrundlage wird auch in der Tabelle hohl gezeichnet', () => {
  const degraded = matrix.points.find((p) => p.degraded);
  assert.ok(degraded, 'Testfall braucht einen Prozess auf duenner Datengrundlage');
  assert.match(rowMarkerSvg(degraded, 1), /stroke-dasharray/);
});

// --- Fehlertexte (US-51) ---------------------------------------------------

test('Das Praefix "Error:" faellt weg', () => {
  // Dass es ein Fehler war, steht in der Ueberschrift der Meldung.
  assert.equal(errorDetail(new Error('Unknown process: rt-xyz')), 'Unknown process: rt-xyz');
  assert.equal(errorDetail('Error: bridge timeout'), 'bridge timeout');
});

test('Auch was kein Error ist, wird lesbar', () => {
  // Ueber die Bridge kommen Zeichenketten und einfache Objekte an.
  assert.equal(errorDetail('plain string'), 'plain string');
  assert.equal(errorDetail(404), '404');
});

test('Ohne lesbaren Inhalt gibt es keine Einzelheit', () => {
  // Sonst stuende eine leere Zeile unter der Meldung.
  assert.equal(errorDetail(null), null);
  assert.equal(errorDetail(undefined), null);
  assert.equal(errorDetail(new Error('')), null);
  assert.equal(errorDetail('   '), null);
});

test('Lange Meldungen werden gekuerzt', () => {
  // Mit Live-Daten (US-24) kann eine REST-Meldung Teile einer Antwort tragen.
  const long = errorDetail(new Error('x'.repeat(500)));
  assert.equal(long.length, MAX_DETAIL_LENGTH);
  assert.ok(long.endsWith('…'));
});

// --- Ueberschrift und Score-Formel (US-23) --------------------------------

test('Die Ueberschrift zaehlt dasselbe, was die Flaeche rot faerbt', () => {
  // Zwei Zaehlungen nebeneinander waeren frueher oder spaeter zwei Zahlen.
  const expected = matrix.points.filter(isInDangerZone).length;
  assert.match(dangerHeadline(matrix.points), new RegExp(`^${['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'][expected]} of the`));
});

test('Die Ueberschrift bleibt ein Satz, auch in den Randfaellen', () => {
  assert.match(dangerHeadline([]), /No process could be scored/);
  const calm = { concentration: 0.1, coverage: 0.9 };
  assert.match(dangerHeadline([calm, calm]), /None of the two/);
  const bad = { concentration: 0.9, coverage: 0.1 };
  assert.match(dangerHeadline([bad, calm]), /^One of the two scored processes depends on/);
});

test('Die Score-Formel rechnet auf, was in der Zeile steht', () => {
  const point = matrix.points.find((p) => p.label === 'Database access and permissions');
  const text = scoreFormula(point);
  assert.match(text, /Criticality 0\.90/);
  assert.match(text, /concentration 90%/);
  assert.match(text, /unprotected share 80%/);
  assert.match(text, /= 0\.64$/);
});

test('Die Formel erklaert den Fall, der wie ein Fehler aussieht', () => {
  // Platz eins steht bei Konzentration 100 % und Absicherung 0 %, also ist
  // sein Risiko gleich seiner Kritikalitaet. Beide Spalten zeigen 0.78.
  const top = matrix.points[0];
  assert.equal(top.score.toFixed(2), top.criticality.toFixed(2));
  assert.match(scoreFormula(top), /concentration 100% × unprotected share 100%/);
});

// --- Konzentrationsbalken in der Tabelle (US-23) --------------------------

test('Der Balken zeigt die Haltezeit und markiert die Assignee-Stelle', () => {
  const p = matrix.points.find((x) => x.label === 'Database access and permissions');
  const svg = concentrationBarSvg(p);
  const rects = [...svg.matchAll(/<rect[^>]*width="([0-9.]+)"/g)].map((m) => Number(m[1]));
  // Spur, Fuellung, Marke
  assert.equal(rects.length, 3);
  assert.equal(rects[0], BAR_WIDTH, 'die Spur ist so breit wie der Balken');
  assert.ok(Math.abs(rects[1] - 0.9 * BAR_WIDTH) < 1, 'die Fuellung folgt der Haltezeit');
  assert.equal(rects[2], 2.5, 'die Marke ist ein schmaler Strich');
  // Die Marke sitzt bei 25 Prozent, also weit links von der Fuellung.
  const mx = Number(/<rect x="([0-9.]+)" y="0"/.exec(svg)[1]);
  assert.ok(Math.abs(mx + 1.25 - 0.25 * BAR_WIDTH) < 1);
});

test('Ohne je einen Assignee gibt es keine Marke', () => {
  // Eine Marke bei null waere eine Behauptung ueber eine Person, die es nie gab.
  const p = matrix.points.find((x) => x.everAssigned === false);
  assert.ok(p, 'Testfall braucht einen Prozess ohne Assignee');
  assert.equal([...concentrationBarSvg(p).matchAll(/<rect/g)].length, 2);
});

test('Der Widerspruch wird in beide Richtungen erkannt', () => {
  const by = (label) => matrix.points.find((x) => x.label === label);
  // Assignee-Sicht zu niedrig: das Dashboard sieht das Kopfmonopol nicht.
  assert.equal(readingsDisagree(by('Database access and permissions')), true);
  // Assignee-Sicht zu hoch: das Dashboard sieht eines, wo keines ist.
  assert.equal(readingsDisagree(by('Legacy system access')), true);
  // Nie zugewiesen zaehlt immer als Widerspruch.
  assert.equal(readingsDisagree(by('Employee offboarding')), true);
  // Wo beide dasselbe sagen, steht keine zweite Zahl.
  assert.equal(readingsDisagree(by('Password reset and account unlock')), false);
  assert.equal(readingsDisagree(by('VPN and remote access')), false);
});

test('Die Fuellung bleibt sichtbar, auch bei sehr kleinem Anteil', () => {
  const tiny = { concentration: 0.001, assigneeTopPersonShare: 0, coverage: 1, everAssigned: false };
  const rects = [...concentrationBarSvg(tiny).matchAll(/<rect[^>]*width="([0-9.]+)"/g)].map((m) => Number(m[1]));
  assert.ok(rects[1] >= 2, 'ein winziger Anteil darf nicht unsichtbar werden');
});

test('Die Ueberschrift nennt die duenne Datengrundlage mit', () => {
  // Die Seite kennzeichnet duenne Daten an jeder Zeile und an jedem Punkt.
  // Eine Ueberschrift, die mehr Sicherheit ausstrahlt als die Tabelle
  // darunter, untergraebt das Argument des Produkts.
  const inDanger = matrix.points.filter(isInDangerZone);
  const thin = inDanger.filter((p) => p.degraded).length;
  assert.ok(thin > 0, 'Testfall braucht einen Prozess auf duenner Grundlage im Feld');
  assert.match(dangerHeadline(matrix.points), /rest on thin data\.$/);

  // Ohne duenne Daten faellt der Zusatz weg, statt "null" zu schreiben.
  const solid = inDanger.map((p) => ({ ...p, degraded: false }));
  assert.ok(!/thin data/.test(dangerHeadline(solid)));
});

// --- Das Thema muss bis ins Bild durchkommen (21.12.2026) ---

test('die Data-URI-Wrapper reichen das Thema an die Zeichenfunktion weiter', () => {
  // Der Fehler, den dieser Test fängt: die Wrapper nahmen `dark` entgegen und
  // reichten es nicht weiter. Kein Testfehler, keine Lint-Warnung, weil die
  // helle Palette die Voreinstellung ist. Auf dem Bildschirm blieb die Matrix
  // ein weisser Block auf dunkler Seite, obwohl `dark` in der Oberfläche
  // korrekt true war.
  //
  // Geprüft wird nicht die Farbe selbst, sondern dass hell und dunkel sich
  // unterscheiden. Welche Farbe richtig ist, entscheidet das Auge; dass das
  // Argument ankommt, entscheidet dieser Test.
  const point = {
    processId: 'p1',
    label: 'P',
    concentration: 0.9,
    coverage: 0.2,
    criticality: 0.9,
    score: 0.6,
    degraded: false,
    everAssigned: true,
    assigneeTopPersonShare: 0.3,
    executionCount: 10,
    coverageChecks: { docExists: true },
  };
  const matrix = {
    points: [point],
    dataGaps: [],
    window: { from: '2025-12-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' },
    counts: { total: 1, scored: 1, dataGaps: 0 },
  };

  const paare = [
    ['matrixDataUri', matrixDataUri(matrix, false), matrixDataUri(matrix, true)],
    ['rowMarkerDataUri', rowMarkerDataUri(point, 1, false), rowMarkerDataUri(point, 1, true)],
    ['gapMarkerDataUri', gapMarkerDataUri(1, false), gapMarkerDataUri(1, true)],
    [
      'concentrationBarDataUri',
      concentrationBarDataUri(point, false),
      concentrationBarDataUri(point, true),
    ],
    [
      'coverageChecksDataUri',
      coverageChecksDataUri(point.coverageChecks, false),
      coverageChecksDataUri(point.coverageChecks, true),
    ],
  ];

  for (const [name, hell, dunkel] of paare) {
    assert.notEqual(hell, dunkel, `${name} ignoriert das Thema`);
  }
});
