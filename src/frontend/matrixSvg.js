// Zeichnet die Risiko-Matrix als SVG (US-22).
//
// Warum hier und nicht in einem Frame: ein Frame waere ein zweites npm-Projekt
// mit eigenem Build im selben Repository. Das ist zwei Tage vor der Abgabe die
// teuerste Variante. Stattdessen erzeugen wir das SVG als Zeichenkette und
// geben es der UI-Kit-Komponente Image als Data-URI.
//
// Achtung, ungeprueft: Atlassian dokumentiert Data-URIs fuer das icon-Attribut
// der Seitenleiste, nicht fuer Image. Ob die Content Security Policy sie
// durchlaesst, zeigt erst der Deploy. Faellt es durch, bleibt die Tabelle das
// Hauptbild und diese Datei fliegt raus.
//
// Die Achsen stehen so wie im Konzept: Konzentration waagerecht, Absicherung
// senkrecht, und das gefaehrliche Feld liegt rechts unten. Eine Person, kein
// Netz. Deshalb waechst die Absicherung nach oben: unten heisst ungeschuetzt.

// Das SVG wird in genau dieser Groesse angezeigt, nicht skaliert. Ein
// hochskaliertes SVG zieht seine Schriften mit, und aus 11 Pixel werden auf
// voller Seitenbreite 24: das sah aus wie ein Plakat. Deshalb Festbreite, und
// die Image-Komponente bekommt dieselbe Zahl.
// Die Worte der fünf Prüfungen stehen in einem geteilten Modul, weil der
// Rovo-Agent dieselben braucht (US-31). Hier nur weitergereicht, damit die
// Oberfläche ihre Importe an einer Stelle hat.
import { CHECK_ORDER, CHECK_WORDING, checksWording } from '../model/coverageWording.js';

export { CHECK_ORDER, CHECK_WORDING, checksWording };

// Eine Breite fuer alles: Matrix, Fliesstext und Tabelle teilen sich dasselbe
// Mass, damit die Seite eine Kante hat statt drei.
export const MATRIX_WIDTH = 1200;

const W = MATRIX_WIDTH;
// Die Hoehe waechst mit der Breite. Bliebe sie bei 500, waere die Zeichen-
// flaeche 2,7 zu 1 statt 1,9 zu 1, und der gefaehrliche Quadrant wuerde zu
// einem flachen Band. Beide Achsen laufen von 0 bis 100 Prozent: wer sie
// unterschiedlich staucht, laesst dieselbe Verschiebung auf der einen Achse
// groesser aussehen als auf der anderen.
export const MATRIX_HEIGHT = 655;
const H = MATRIX_HEIGHT;
export const MATRIX_PAD = { top: 28, right: 34, bottom: 62, left: 76 };
const PAD = MATRIX_PAD;
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

// Zwei Paletten, hell und dunkel.
//
// Ein SVG als Bild erbt keine Themefarben: es traegt seine Farben selbst. Mit
// nur einer Palette stand die Matrix als weisser Block mitten auf einer
// dunklen Seite, waehrend sich alles andere ringsum anpasste. Das war der
// auffaelligste Teil der Seite und der einzige, der nicht mitging.
//
// Eine Medienabfrage im SVG waere der naheliegende Weg und der falsche: sie
// folgt dem Betriebssystem, nicht Jiras Einstellung. Die beiden koennen
// auseinanderliegen. `useTheme` aus UI Kit beantwortet die Frage richtig, und
// die Antwort kommt als `dark` in jede Zeichenfunktion.
//
// Die Namen sind in beiden Paletten gleich, damit die Rumpfe der Funktionen
// unveraendert bleiben: jede holt sich ihre Farben per Destrukturierung.
const LIGHT = {
  INK: '#172B4D',
  // Grau fuer das Kreuz der nicht bewerteten Zeilen: sichtbar, aber ohne die
  // Dringlichkeit der farbigen Punkte. Hier gibt es nichts zu alarmieren.
  GAP_MARK: '#8590A2',
  // Erfuellte Pruefung gefuellt, nicht erfuellte als leerer Umriss.
  CHECK_PASS: '#44546F',
  CHECK_FAIL: '#B3B9C4',
  MUTED: '#626F86',
  GRID: '#DFE1E6',
  DANGER_FILL: '#FFF0EB',
  DANGER_EDGE: '#FFBDAD',
  POINT: '#DE350B',
  POINT_CALM: '#5E6C84',
  // Die Flaeche, auf der gezeichnet wird. Traegt auch die Fuellung hohler
  // Punkte und die Ziffern in gefuellten: beide muessen die Flaeche treffen,
  // sonst stehen sie als Fremdkoerper darin.
  SURFACE: '#FFFFFF',
  BAR_TRACK: '#EBECF0',
  BAR_MARKER: '#172B4D',
};

const DARK = {
  INK: '#B6C2CF',
  GAP_MARK: '#738496',
  CHECK_PASS: '#9FADBC',
  CHECK_FAIL: '#454F59',
  MUTED: '#9FADBC',
  GRID: '#38414A',
  DANGER_FILL: '#42221F',
  DANGER_EDGE: '#AE2E24',
  // Heller als im hellen Thema: das kraeftige Rot verschwindet auf dunklem
  // Grund, statt zu alarmieren.
  POINT: '#F87462',
  POINT_CALM: '#8C9BAB',
  SURFACE: '#1D2125',
  BAR_TRACK: '#2C333A',
  BAR_MARKER: '#B6C2CF',
};

export const colors = (dark) => (dark ? DARK : LIGHT);

// Zwei Abbildungen, und der Unterschied ist Absicht.
//
// `axis` setzt Gitter, Achsenbeschriftung und das gefaehrliche Feld auf ihre
// wahren Werte: die Haelfte muss bei 50 Prozent liegen.
//
// `plot` setzt die Punkte in einen leicht eingerueckten Bereich. Ohne das
// klebt ein Prozess bei 0 oder 100 Prozent am Rahmen und wird angeschnitten,
// und genau dort liegen im Demo-Datensatz die beiden hoechsten Risiken. Die
// Einrueckung verschiebt die Lage um wenige Pixel, nicht die Aussage, und die
// Zahlen stehen daneben in der Tabelle.
const INSET = 0.035;
const axisX = (t) => PAD.left + t * PLOT_W;
const axisY = (t) => PAD.top + (1 - t) * PLOT_H;
const x = (concentration) => axisX(INSET + concentration * (1 - 2 * INSET));
const y = (coverage) => axisY(INSET + coverage * (1 - 2 * INSET));

// Punktgroesse nach Kritikalitaet. Die Untergrenze ist nicht Geschmack: in den
// Punkt gehoert seine Rangnummer, und auf einem Kreis von 14 Pixeln war die
// weisse Ziffer kaum lesbar. 20 Pixel Durchmesser tragen eine Ziffer.
const radius = (criticality) => 10 + criticality * 11;

/**
 * Liegt der Punkt im gefaehrlichen Feld: viel Konzentration, wenig Absicherung.
 *
 * Eine Quelle fuer drei Stellen: die Farbe in der Flaeche, die Farbe der Marke
 * in der Tabelle und die Zahl in der Ueberschrift der Seite. Drei Prueffungen
 * nebeneinander waeren frueher oder spaeter drei verschiedene Antworten.
 */
export const isInDangerZone = (point) => point.concentration >= 0.5 && point.coverage < 0.5;

// Groesster moeglicher Punkt, also Kritikalitaet 1. Die Marke in der Tabelle
// rechnet damit auf ihre eigene Groesse um, damit die Groessenverhaeltnisse
// zwischen Flaeche und Tabelle dieselben bleiben.
const MAX_RADIUS = radius(1);

/**
 * Farbe und Fuellung eines Punktes. Eine Stelle, zwei Darstellungen: die
 * Flaeche und die Marke in der Tabelle. Zwei Erzeuger nebeneinander waeren
 * frueher oder spaeter zwei verschiedene Punkte, und dann zeigt die Tabelle
 * eine andere Farbe als das Bild.
 */
const pointColor = (p, C) => (isInDangerZone(p) ? C.POINT : C.POINT_CALM);

// Punkte am Rand des Feldes werden nach innen geholt, damit sie nicht halb
// auf der Achse liegen. Das verschiebt die Lage um wenige Pixel und ist eine
// Darstellungsfrage, keine Verfaelschung: die Zahlen stehen in der Tabelle.
const clampX = (cx, r) => Math.min(Math.max(cx, PAD.left + r + 2), PAD.left + PLOT_W - r - 2);
const clampY = (cy, r) => Math.min(Math.max(cy, PAD.top + r + 2), PAD.top + PLOT_H - r - 2);

/**
 * Lage, Groesse und Rangnummer jedes Punktes.
 *
 * **Warum ueberlappende Punkte auseinandergerueckt werden.** Zwei Prozesse
 * koennen in beiden Achsen fast gleich liegen. Im Demo-Datensatz trifft das auf
 * "Employee offboarding" und "Legacy system access" zu: zehn Pixel Abstand, der
 * kleinere Punkt verschwindet im groesseren. Das Bild zeigte damit acht Punkte
 * fuer neun Prozesse, und der verdeckte war ausgerechnet ein seltener Prozess
 * ohne Dokumentation. Ein Befund, den niemand sieht, ist kein Befund.
 *
 * Die Verschiebung ist klein und geht nur so weit, bis sich die Raender nicht
 * mehr beruehren. Sie aendert nichts an den Zahlen: die stehen in der Tabelle,
 * und die Nummer im Punkt sagt, welche Zeile gemeint ist. Dieselbe Abwaegung
 * wie beim Hereinholen vom Rand eine Zeile weiter oben.
 *
 * Deterministisch, ohne Zufall: gleiche Eingabe, gleiches Bild. Sonst waere
 * jeder Testlauf und jeder Screenshot ein anderer.
 */
export function layoutPoints(points) {
  const placed = points.map((p, index) => {
    const r = radius(p.criticality);
    return {
      p,
      rank: index + 1,
      r,
      cx: clampX(x(p.concentration), r),
      cy: clampY(y(p.coverage), r),
    };
  });

  const GAP = 7;
  for (let pass = 0; pass < 80; pass += 1) {
    let moved = false;
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i];
        const b = placed[j];
        const need = a.r + b.r + GAP;
        let dx = b.cx - a.cx;
        let dy = b.cy - a.cy;
        let d = Math.hypot(dx, dy);
        // Exakt deckungsgleich: in eine feste Richtung aufbrechen, damit das
        // Ergebnis reproduzierbar bleibt.
        if (d === 0) {
          dx = 1;
          dy = 0;
          d = 1;
        }
        if (d >= need) continue;
        const push = (need - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.cx = clampX(a.cx - ux * push, a.r);
        a.cy = clampY(a.cy - uy * push, a.r);
        b.cx = clampX(b.cx + ux * push, b.r);
        b.cy = clampY(b.cy + uy * push, b.r);
        moved = true;
      }
    }
    if (!moved) break;
  }

  return placed;
}

/**
 * Baut das SVG als Zeichenkette.
 *
 * @param {object} matrix Ergebnis von buildMatrix
 */
export function renderMatrixSvg(matrix, dark = false) {
  const C = colors(dark);
  const points = matrix.points ?? [];

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => {
      const gx = axisX(t);
      const gy = axisY(t);
      return (
        `<line x1="${gx}" y1="${PAD.top}" x2="${gx}" y2="${PAD.top + PLOT_H}" stroke="${C.GRID}" stroke-width="1"/>` +
        `<line x1="${PAD.left}" y1="${gy}" x2="${PAD.left + PLOT_W}" y2="${gy}" stroke="${C.GRID}" stroke-width="1"/>`
      );
    })
    .join('');

  // Das gefaehrliche Feld: viel Konzentration, wenig Absicherung.
  // Die Beschriftung sitzt oben im Feld, nicht unten: unten rechts liegen die
  // Punkte, auf die es ankommt, und eine Beschriftung dort verdeckt genau sie.
  const danger =
    `<rect x="${axisX(0.5)}" y="${axisY(0.5)}" width="${PLOT_W / 2}" height="${PLOT_H / 2}" ` +
    `fill="${C.DANGER_FILL}" stroke="${C.DANGER_EDGE}" stroke-width="1"/>` +
    `<text x="${axisX(0.98)}" y="${axisY(0.46)}" text-anchor="end" font-size="12" font-weight="600" fill="#AE2E24" ` +
    `font-family="-apple-system, system-ui, sans-serif">One person, no safety net</text>`;

  const axisLabels =
    `<text x="${PAD.left + PLOT_W / 2}" y="${H - 18}" text-anchor="middle" font-size="13" fill="${C.INK}" ` +
    `font-family="-apple-system, system-ui, sans-serif">Concentration: share held by the top person</text>` +
    `<text x="20" y="${PAD.top + PLOT_H / 2}" text-anchor="middle" font-size="13" fill="${C.INK}" ` +
    `transform="rotate(-90 20 ${PAD.top + PLOT_H / 2})" ` +
    `font-family="-apple-system, system-ui, sans-serif">Coverage: the five safety checks</text>` +
    [0, 0.5, 1]
      .map(
        (t) =>
          `<text x="${axisX(t)}" y="${PAD.top + PLOT_H + 20}" text-anchor="middle" font-size="11" fill="${C.MUTED}" ` +
          `font-family="-apple-system, system-ui, sans-serif">${Math.round(t * 100)}%</text>` +
          `<text x="${PAD.left - 12}" y="${axisY(t) + 3}" text-anchor="end" font-size="11" fill="${C.MUTED}" ` +
          `font-family="-apple-system, system-ui, sans-serif">${Math.round(t * 100)}%</text>`,
      )
      .join('');

  // Punkte am Rand des Feldes werden nach innen geholt, damit sie nicht halb
  // auf der Achse liegen. Das verschiebt die Lage um wenige Pixel und ist eine
  // Darstellungsfrage, keine Verfaelschung: die Zahlen stehen in der Tabelle.
  const placed = layoutPoints(points);

  // Kein Prozessname im Bild. Bis zur Nummerierung trug der oberste Punkt
  // seinen Namen, weil sonst gar nichts beschriftet war. Jetzt steht die
  // Rangnummer in jedem Punkt und dieselbe Marke neben jeder Tabellenzeile,
  // und der Name im Bild saesse nur zwischen zwei Punkten und sagte nicht
  // sicher, zu welchem er gehoert. Die Flaeche zeigt die Lage, die Tabelle
  // die Namen.
  const dots = placed
    .map(({ p, cx, cy, r, rank }) => {
      const fill = pointColor(p, C);
      // Ein Punkt auf duenner Datengrundlage wird hohl gezeichnet: die Lage
      // stimmt, die Sicherheit nicht. Gefuellt hiesse gemessen.
      const body = p.degraded
        ? `fill="${C.SURFACE}" stroke="${fill}" stroke-width="2" stroke-dasharray="3 2"`
        : `fill="${fill}" fill-opacity="0.85" stroke="${C.SURFACE}" stroke-width="1.5"`;
      // Die Nummer steht im Punkt, nicht daneben. Daneben braucht sie Platz,
      // den es unten rechts nicht gibt, und zeigt bei engen Punkten auf den
      // Nachbarn. Auf dem hohlen Punkt waere Weiss unsichtbar, dort traegt die
      // Nummer die Farbe des Randes.
      const fontSize = Math.max(10, Math.min(13, r * 0.95));
      const numberFill = p.degraded ? fill : C.SURFACE;
      return (
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" ${body}/>` +
        `<text x="${cx.toFixed(1)}" y="${(cy + fontSize * 0.36).toFixed(1)}" text-anchor="middle" ` +
        `font-size="${fontSize.toFixed(1)}" font-weight="700" fill="${numberFill}" ` +
        `font-family="-apple-system, system-ui, sans-serif">${rank}</text>`
      );
    })
    .join('');


  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" ` +
    `aria-label="Risk matrix: concentration against coverage, point size is criticality">` +
    `<rect width="${W}" height="${H}" fill="${C.SURFACE}"/>` +
    danger +
    gridLines +
    `<rect x="${PAD.left}" y="${PAD.top}" width="${PLOT_W}" height="${PLOT_H}" fill="none" stroke="#C1C7D0" stroke-width="1"/>` +
    axisLabels +
    dots +
    `</svg>`
  );
}

/**
 * Das SVG als Data-URI fuer die Image-Komponente.
 *
 * encodeURIComponent statt base64: kein btoa noetig, und das Ergebnis bleibt
 * im Fehlerfall lesbar, was beim Debuggen der CSP hilft.
 */
export function matrixDataUri(matrix, dark = false) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderMatrixSvg(matrix, dark))}`;
}

// Breite und Hoehe der Marke in der Tabelle, in Pixeln.
export const MARKER_WIDTH = 46;
const MARKER_HEIGHT = 26;

// Groesster Punkt in der Marke. Alles andere wird im selben Verhaeltnis
// verkleinert wie in der Flaeche, sonst sagt die Tabelle etwas anderes ueber
// die Kritikalitaet als das Bild.
const MARKER_MAX_RADIUS = 11;

/**
 * Die Marke fuer eine Tabellenzeile: Rangnummer und derselbe Punkt wie in der
 * Flaeche, in Farbe, Fuellung und Groessenverhaeltnis.
 *
 * Nummer und Punkt stehen zusammen in einem SVG und nicht als Text neben einem
 * Bild. Zwei Elemente nebeneinander richten sich an verschiedenen Grundlinien
 * aus, und bei Punkten von vier bis elf Pixeln Radius sieht man das sofort.
 *
 * @param {object} point Ein Eintrag aus matrix.points
 * @param {number} rank  Platz in der Rangfolge, beginnend bei 1
 */
// Ein Kreuz statt eines Punktes fuer die Prozesse ohne Wert.
//
// Ein grauer Punkt wuerde eine Stelle in der Flaeche behaupten, die es nicht
// gibt: diese Prozesse stehen nirgends in der Matrix, weil nichts zu messen
// war. Gar keine Marke waere auch falsch, dann ruecken die Zeilen gegenueber
// der Tabelle darueber ein. Die Nummer laeuft durch, das Kreuz sagt, dass zu
// dieser Nummer kein Punkt gehoert.
// Die fuenf Absicherungspruefungen als Reihe kleiner Felder (US-23).
//
// Das Ticket verlangt, dass nicht erfuellte Pruefungen genauso sichtbar sind
// wie erfuellte. Eine Prozentzahl leistet das nicht: "20%" sagt, dass etwas
// fehlt, aber nicht was. Fuenf Felder in fester Reihenfolge sagen es, und die
// Reihenfolge steht bereits im Erklaertext unter der Matrix.
//
// Quadrate, keine Kreise: in der Flaeche bedeutet ein hohler Kreis "duenne
// Datenlage", und dieselbe Form hier mit anderer Bedeutung waere eine Falle.
// Gefuellt heisst erfuellt, leer heisst nicht erfuellt. Kein Rot: das Fehlen
// einer Pruefung ist ein Befund, kein Alarm, und die Zeile traegt ihre
// Dringlichkeit schon im Risikowert.
const CHECK_BOX = 13;
const CHECK_GAP = 4;
export const CHECKS_WIDTH = CHECK_ORDER.length * CHECK_BOX + (CHECK_ORDER.length - 1) * CHECK_GAP;
export const CHECKS_HEIGHT = CHECK_BOX;

export function coverageChecksSvg(checks, dark = false) {
  const C = colors(dark);
  const boxes = CHECK_ORDER.map((name, i) => {
    const x = i * (CHECK_BOX + CHECK_GAP);
    return checks?.[name]
      ? `<rect x="${x}" y="0" width="${CHECK_BOX}" height="${CHECK_BOX}" rx="2.5" ` +
          `fill="${C.CHECK_PASS}"/>`
      : `<rect x="${x + 0.75}" y="0.75" width="${CHECK_BOX - 1.5}" height="${CHECK_BOX - 1.5}" ` +
          `rx="2" fill="none" stroke="${C.CHECK_FAIL}" stroke-width="1.5"/>`;
  }).join('');

  const passed = CHECK_ORDER.filter((n) => checks?.[n]).length;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CHECKS_WIDTH} ${CHECKS_HEIGHT}" ` +
    `width="${CHECKS_WIDTH}" height="${CHECKS_HEIGHT}" role="img" ` +
    `aria-label="${passed} of ${CHECK_ORDER.length} safety checks met">${boxes}</svg>`
  );
}

export function coverageChecksDataUri(checks, dark = false) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(coverageChecksSvg(checks, dark))}`;
}

export function gapMarkerSvg(rank, dark = false) {
  const C = colors(dark);
  const cy = MARKER_HEIGHT / 2;
  const cx = MARKER_WIDTH - MARKER_MAX_RADIUS - 2;
  const arm = 5;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MARKER_WIDTH} ${MARKER_HEIGHT}" ` +
    `width="${MARKER_WIDTH}" height="${MARKER_HEIGHT}" role="img" ` +
    `aria-label="Row ${rank}, no point in the matrix">` +
    `<text x="16" y="${cy + 4}" text-anchor="end" font-size="12" font-weight="700" fill="${C.INK}" ` +
    `font-family="-apple-system, system-ui, sans-serif">${rank}</text>` +
    `<path d="M ${cx - arm} ${cy - arm} L ${cx + arm} ${cy + arm} ` +
    `M ${cx + arm} ${cy - arm} L ${cx - arm} ${cy + arm}" ` +
    `stroke="${C.GAP_MARK}" stroke-width="2" stroke-linecap="round"/>` +
    `</svg>`
  );
}

export function gapMarkerDataUri(rank, dark = false) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(gapMarkerSvg(rank, dark))}`;
}

export function rowMarkerSvg(point, rank, dark = false) {
  const C = colors(dark);
  const fill = pointColor(point, C);
  const r = (radius(point.criticality) * MARKER_MAX_RADIUS) / MAX_RADIUS;
  const cy = MARKER_HEIGHT / 2;
  const cx = MARKER_WIDTH - MARKER_MAX_RADIUS - 2;

  // Kein weisser Rand wie in der Flaeche: dort trennt er sich beruehrende
  // Punkte, hier steht die Marke allein auf weissem Grund und der Rand wuerde
  // den Punkt nur kleiner wirken lassen, als er ist.
  const body = point.degraded
    ? `fill="${C.SURFACE}" stroke="${fill}" stroke-width="1.6" stroke-dasharray="2.5 1.8"`
    : `fill="${fill}" fill-opacity="0.85"`;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MARKER_WIDTH} ${MARKER_HEIGHT}" ` +
    `width="${MARKER_WIDTH}" height="${MARKER_HEIGHT}" role="img" ` +
    `aria-label="Point ${rank} in the matrix">` +
    `<text x="16" y="${cy + 4}" text-anchor="end" font-size="12" font-weight="700" fill="${C.INK}" ` +
    `font-family="-apple-system, system-ui, sans-serif">${rank}</text>` +
    `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" ${body}/>` +
    `</svg>`
  );
}

export function rowMarkerDataUri(point, rank, dark = false) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rowMarkerSvg(point, rank, dark))}`;
}

// --- Der Konzentrationsbalken in der Tabelle (US-23) -----------------------

export const BAR_WIDTH = 150;
export const BAR_HEIGHT = 16;

// Ab welchem Abstand die beiden Lesarten einander widersprechen. Darunter sagen
// sie dasselbe, und eine Zahl danebenzuschreiben waere Rauschen in acht von
// neun Zeilen. Darueber ist es der Befund, um den es diesem Produkt geht.
export const DISAGREEMENT_THRESHOLD = 0.3;

/**
 * Widersprechen sich Haltezeit- und Assignee-Sicht bei diesem Prozess?
 *
 * Gilt in beide Richtungen. Der Fall, dass die Assignee-Sicht zu **hoch**
 * liegt, ist nicht harmloser: dort sieht ein Dashboard ein Kopfmonopol, wo in
 * Wahrheit mehrere Leute gearbeitet haben.
 */
export const readingsDisagree = (point) =>
  !point.everAssigned ||
  Math.abs(point.concentration - point.assigneeTopPersonShare) >= DISAGREEMENT_THRESHOLD;

/**
 * Ein Balken fuer die Haltezeit, mit einer Marke an der Assignee-Stelle.
 *
 * Bis hierher standen die zwei Lesarten als zwei stille Zahlenspalten
 * nebeneinander. Die Seite behauptete im Text, dass sie auseinandergehen, und
 * ueberliess es dem Leser, das aus zwei Prozentangaben selbst auszurechnen. Der
 * Abstand zwischen Fuellung und Marke zeigt ihn ohne Rechnen.
 *
 * Die Zahl selbst bleibt daneben als Text stehen und wandert nicht ins Bild:
 * im Demo-Video wird sie vorgelesen, und ein Balken laesst sich nicht vorlesen.
 */
export function concentrationBarSvg(point, dark = false) {
  const C = colors(dark);
  const fill = pointColor(point, C);
  const w = Math.max(2, point.concentration * BAR_WIDTH);
  const parts = [
    `<rect x="0" y="3" width="${BAR_WIDTH}" height="${BAR_HEIGHT - 6}" rx="3" fill="${C.BAR_TRACK}"/>`,
    `<rect x="0" y="3" width="${w.toFixed(1)}" height="${BAR_HEIGHT - 6}" rx="3" fill="${fill}" fill-opacity="0.85"/>`,
  ];

  // Ohne je einen Assignee gibt es nichts zu vergleichen, und eine Marke bei
  // null waere eine Behauptung ueber eine Person, die es nicht gab.
  if (point.everAssigned) {
    const mx = Math.min(BAR_WIDTH - 1.5, Math.max(1.5, point.assigneeTopPersonShare * BAR_WIDTH));
    parts.push(
      `<rect x="${(mx - 1.25).toFixed(1)}" y="0" width="2.5" height="${BAR_HEIGHT}" rx="1" fill="${C.BAR_MARKER}"/>`,
    );
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BAR_WIDTH} ${BAR_HEIGHT}" ` +
    `width="${BAR_WIDTH}" height="${BAR_HEIGHT}" role="img" aria-label="Share held by the top person">` +
    parts.join('') +
    `</svg>`
  );
}

export function concentrationBarDataUri(point, dark = false) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(concentrationBarSvg(point, dark))}`;
}
