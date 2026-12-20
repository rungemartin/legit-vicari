// Saetze und Formeln fuer die Projektseite (US-23).
//
// Rein und ohne Komponenten, damit beides testbar ist: die Ueberschrift, die
// die Seite mit einer Aussage beginnen laesst statt mit einem Modultitel, und
// die Rechnung hinter einem Risikowert.
import { isInDangerZone } from './matrixSvg.js';

const WORDS = [
  'No', 'One', 'Two', 'Three', 'Four', 'Five',
  'Six', 'Seven', 'Eight', 'Nine', 'Ten',
];
const word = (n) => WORDS[n] ?? String(n);
const lower = (n) => (WORDS[n] ?? String(n)).toLowerCase();

/**
 * Die Ueberschrift der Seite: das Ergebnis, nicht der Name des Moduls.
 *
 * Bis hierher stand oben der Modultitel und darunter eine Zeile mit Zeitfenster
 * und Anzahl. Wer die Seite oeffnet, musste sich die Antwort aus der Tabelle
 * selbst zusammensuchen. Die Antwort gehoert zuerst hin.
 *
 * Gezaehlt wird mit derselben Funktion, die die Punkte in der Flaeche einfaerbt
 * (`isInDangerZone`). Zwei Zaehlungen nebeneinander waeren frueher oder spaeter
 * zwei verschiedene Zahlen, und dann widerspricht die Ueberschrift dem Bild.
 *
 * @param {Array<object>} points matrix.points
 * @returns {string} ein vollstaendiger Satz
 */
export function dangerHeadline(points) {
  const total = points.length;
  const inDanger = points.filter(isInDangerZone).length;

  if (total === 0) return 'No process could be scored in this window.';
  if (inDanger === 0) {
    return `None of the ${lower(total)} scored processes depends on one person without a safety net.`;
  }

  // Wie viele davon stehen auf duenner Datengrundlage?
  //
  // Die Seite kennzeichnet das an jeder Zeile und an jedem Punkt, und die
  // Ueberschrift behauptete die Zahl bisher ohne diesen Vorbehalt. Eine
  // Ueberschrift, die mehr Sicherheit ausstrahlt als die Tabelle darunter,
  // untergraebt genau das Argument, mit dem dieses Produkt antritt.
  const thin = points.filter((p) => isInDangerZone(p) && p.degraded).length;
  const caveat =
    thin === 0
      ? ''
      : ` ${word(thin)} of the ${lower(inDanger)} ${thin === 1 ? 'rests' : 'rest'} on thin data.`;

  return (
    `${word(inDanger)} of the ${lower(total)} scored processes ` +
    `${inDanger === 1 ? 'depends' : 'depend'} on one person with no safety net.${caveat}`
  );
}

/**
 * Die Rechnung hinter einem Risikowert, als Zeichenkette.
 *
 * Der Score ist kein Orakel, er ist ein Produkt aus drei Zahlen, die alle in
 * derselben Zeile stehen. Das sichtbar zu machen kostet einen Tooltip und
 * nimmt der Zahl das Geheimnisvolle. Es erklaert nebenbei den Fall, der wie
 * ein Fehler aussieht: steht ein Prozess bei Konzentration 100 Prozent und
 * Absicherung 0, ist sein Risiko gleich seiner Kritikalitaet.
 */
export function scoreFormula({ criticality, concentration, coverage, score }) {
  return (
    `Criticality ${criticality.toFixed(2)} ` +
    `× concentration ${Math.round(concentration * 100)}% ` +
    `× unprotected share ${Math.round((1 - coverage) * 100)}% ` +
    `= ${score.toFixed(2)}`
  );
}
