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
export const MATRIX_WIDTH = 900;

const W = MATRIX_WIDTH;
const H = 500;
const PAD = { top: 28, right: 34, bottom: 62, left: 76 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

// Atlassian-nahe Farben, fest verdrahtet. Ein SVG als Bild erbt keine
// Themefarben, also sieht es im Dark Mode falsch aus. Fuer das Demo-Video ist
// das hinnehmbar, fuer die Marketplace-Version nicht: dann braucht es zwei
// Fassungen oder doch den Frame.
const INK = '#172B4D';
const MUTED = '#626F86';
const GRID = '#DFE1E6';
const DANGER_FILL = '#FFF0EB';
const DANGER_EDGE = '#FFBDAD';
const POINT = '#DE350B';
const POINT_CALM = '#5E6C84';

const x = (concentration) => PAD.left + concentration * PLOT_W;
const y = (coverage) => PAD.top + (1 - coverage) * PLOT_H;

// Punktgroesse nach Kritikalitaet. Untergrenze 5, damit ein unkritischer
// Prozess sichtbar bleibt und nicht aus der Flaeche verschwindet.
const radius = (criticality) => 7 + criticality * 12;

const escapeText = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/**
 * Baut das SVG als Zeichenkette.
 *
 * @param {object} matrix Ergebnis von buildMatrix
 * @param {number} labelCount Wie viele der obersten Punkte beschriftet werden.
 *   Neun Beschriftungen auf 680 Pixel ueberlappen sich, drei nicht.
 */
export function renderMatrixSvg(matrix, labelCount = 3) {
  const points = matrix.points ?? [];

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => {
      const gx = x(t);
      const gy = y(t);
      return (
        `<line x1="${gx}" y1="${PAD.top}" x2="${gx}" y2="${PAD.top + PLOT_H}" stroke="${GRID}" stroke-width="1"/>` +
        `<line x1="${PAD.left}" y1="${gy}" x2="${PAD.left + PLOT_W}" y2="${gy}" stroke="${GRID}" stroke-width="1"/>`
      );
    })
    .join('');

  // Das gefaehrliche Feld: viel Konzentration, wenig Absicherung.
  // Die Beschriftung sitzt oben im Feld, nicht unten: unten rechts liegen die
  // Punkte, auf die es ankommt, und eine Beschriftung dort verdeckt genau sie.
  const danger =
    `<rect x="${x(0.5)}" y="${y(0.5)}" width="${PLOT_W / 2}" height="${PLOT_H / 2}" ` +
    `fill="${DANGER_FILL}" stroke="${DANGER_EDGE}" stroke-width="1"/>` +
    `<text x="${x(0.98)}" y="${y(0.46)}" text-anchor="end" font-size="12" font-weight="600" fill="#AE2E24" ` +
    `font-family="-apple-system, system-ui, sans-serif">One person, no safety net</text>`;

  const axisLabels =
    `<text x="${PAD.left + PLOT_W / 2}" y="${H - 18}" text-anchor="middle" font-size="13" fill="${INK}" ` +
    `font-family="-apple-system, system-ui, sans-serif">Concentration: share held by the top person</text>` +
    `<text x="20" y="${PAD.top + PLOT_H / 2}" text-anchor="middle" font-size="13" fill="${INK}" ` +
    `transform="rotate(-90 20 ${PAD.top + PLOT_H / 2})" ` +
    `font-family="-apple-system, system-ui, sans-serif">Coverage</text>` +
    [0, 0.5, 1]
      .map(
        (t) =>
          `<text x="${x(t)}" y="${PAD.top + PLOT_H + 20}" text-anchor="middle" font-size="11" fill="${MUTED}" ` +
          `font-family="-apple-system, system-ui, sans-serif">${Math.round(t * 100)}%</text>` +
          `<text x="${PAD.left - 12}" y="${y(t) + 3}" text-anchor="end" font-size="11" fill="${MUTED}" ` +
          `font-family="-apple-system, system-ui, sans-serif">${Math.round(t * 100)}%</text>`,
      )
      .join('');

  // Punkte am Rand des Feldes werden nach innen geholt, damit sie nicht halb
  // auf der Achse liegen. Das verschiebt die Lage um wenige Pixel und ist eine
  // Darstellungsfrage, keine Verfaelschung: die Zahlen stehen in der Tabelle.
  const clampX = (cx, r) => Math.min(Math.max(cx, PAD.left + r + 2), PAD.left + PLOT_W - r - 2);
  const clampY = (cy, r) => Math.min(Math.max(cy, PAD.top + r + 2), PAD.top + PLOT_H - r - 2);

  const dots = points
    .map((p) => {
      const inDanger = p.concentration >= 0.5 && p.coverage < 0.5;
      const fill = inDanger ? POINT : POINT_CALM;
      // Ein Punkt auf duenner Datengrundlage wird hohl gezeichnet: die Lage
      // stimmt, die Sicherheit nicht. Gefuellt hiesse gemessen.
      const body = p.degraded
        ? `fill="#FFFFFF" stroke="${fill}" stroke-width="2" stroke-dasharray="3 2"`
        : `fill="${fill}" fill-opacity="0.85" stroke="#FFFFFF" stroke-width="1.5"`;
      const r = radius(p.criticality);
      return `<circle cx="${clampX(x(p.concentration), r).toFixed(1)}" cy="${clampY(y(p.coverage), r).toFixed(1)}" r="${r.toFixed(1)}" ${body}/>`;
    })
    .join('');

  // Beschriftet wird nur der Prozess auf Platz eins. Mehrere Namen in der
  // Flaeche kollidieren, sobald zwei Punkte nah beieinander liegen, und die
  // Namen aller Prozesse stehen ohnehin in der Tabelle direkt darunter. Die
  // Flaeche beantwortet "ist das gefaehrliche Feld besetzt", nicht "womit".
  const labels = points
    .slice(0, Math.min(labelCount, 1))
    .map((p) => {
      const r = radius(p.criticality);
      const cx = clampX(x(p.concentration), r);
      const cy = clampY(y(p.coverage), r);

      // Die Beschriftung steht ueber dem Punkt, nicht daneben. Daneben zeigt
      // sie bei dicht beieinanderliegenden Punkten scheinbar auf den Nachbarn:
      // genau das ist unten rechts passiert, wo zwei Prozesse nebeneinander
      // auf der Nulllinie sitzen.
      const nearRight = cx > PAD.left + PLOT_W * 0.78;
      const nearLeft = cx < PAD.left + PLOT_W * 0.22;
      const anchor = nearRight ? 'end' : nearLeft ? 'start' : 'middle';
      const tx = nearRight ? cx + r : nearLeft ? cx - r : cx;
      return (
        `<text x="${tx.toFixed(1)}" y="${(cy - r - 9).toFixed(1)}" text-anchor="${anchor}" ` +
        `font-size="12" font-weight="700" fill="${INK}" ` +
        `font-family="-apple-system, system-ui, sans-serif">${escapeText(p.label)}</text>`
      );
    })
    .join('');

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" ` +
    `aria-label="Risk matrix: concentration against coverage, point size is criticality">` +
    `<rect width="${W}" height="${H}" fill="#FFFFFF"/>` +
    danger +
    gridLines +
    `<rect x="${PAD.left}" y="${PAD.top}" width="${PLOT_W}" height="${PLOT_H}" fill="none" stroke="#C1C7D0" stroke-width="1"/>` +
    axisLabels +
    dots +
    labels +
    `</svg>`
  );
}

/**
 * Das SVG als Data-URI fuer die Image-Komponente.
 *
 * encodeURIComponent statt base64: kein btoa noetig, und das Ergebnis bleibt
 * im Fehlerfall lesbar, was beim Debuggen der CSP hilft.
 */
export function matrixDataUri(matrix, labelCount = 3) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderMatrixSvg(matrix, labelCount))}`;
}
