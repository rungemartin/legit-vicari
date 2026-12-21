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

// Die Verteilung als Satz, nicht als Liste von Zahlen (US-23).
//
// Das Ticket verlangt die anonymisierte Form: "eine Person trägt 80 Prozent
// der Bearbeitungszeit, zwei weitere teilen sich den Rest". Eine Tabelle mit
// Zeilen pro Person wäre die Personenbewertung, die das Produkt vermeidet,
// auch ohne Namen: sie lädt dazu ein, die Zeilen zuzuordnen.
//
// `effectiveContributors` ist 1/HHI und sagt, wie viele Personen den Prozess
// faktisch tragen. 1,0 heisst eine, 2,4 heisst gut zwei. Als Zahl allein ist
// das kryptisch, im Satz trägt es.
// Wovon die Anteile ein Anteil sind.
//
// Auf der Rueckfallstufe sind sie keine Haltezeit, sondern Nennungen im
// Aenderungsverlauf. Der Satz sagte trotzdem immer "of the handling time" und
// behauptete damit eine Messung, die es dort nicht gab.
const SHARE_OF = {
  holderTime: 'of the handling time',
  changelogActors: 'of the changelog activity',
  none: 'of what could be attributed',
};

export function contributorSentence({
  shareDistribution,
  effectiveContributors,
  concentrationBasis,
}) {
  const shares = shareDistribution ?? [];
  const shareOf = SHARE_OF[concentrationBasis] ?? SHARE_OF.none;
  if (shares.length === 0) return `No person could be attributed any ${shareOf}.`;

  const top = Math.round(shares[0] * 100);
  const others = shares.length - 1;

  // Bei genau 1,0 der Satz statt der Zahl: "Effectively 1.0 people carry this
  // process" liest sich wie ein Ausgabefehler, und die Aussage ist gerade dann
  // am wichtigsten, wenn sie eins lautet.
  const effective =
    effectiveContributors.toFixed(1) === '1.0'
      ? 'Effectively one person carries this process.'
      : `Effectively ${effectiveContributors.toFixed(1)} people carry this process.`;

  if (others === 0) {
    return `One person holds all ${shareOf} that could be attributed. ${effective}`;
  }

  const rest = Math.round((1 - shares[0]) * 100);
  const tail =
    others === 1
      ? `one other holds the remaining ${rest}%`
      : `${others} others share the remaining ${rest}%`;
  return `One person holds ${top}% ${shareOf}; ${tail}. ${effective}`;
}

// Woher die Konzentrationszahl stammt. Ohne diesen Satz liest ein Nutzer jede
// Zahl als Messung der Haltezeit, auch die, die aus dem Changelog ersatzweise
// gerechnet wurde.
// Alle drei Fassungen muessen in den Satz "This reading is ..." passen. Die
// erste Fassung von changelogActors begann mit "the assignee field was not
// maintained", und auf dem Bildschirm stand dann "This reading is the assignee
// field was not maintained, so ...".
export const BASIS_WORDING = {
  holderTime: 'measured from how long each person held the work item',
  changelogActors:
    'computed from who appears in the changelog, because the assignee field was not maintained',
  none: 'not available: no basis was found to compute it',
};

// Was ein Live-Lauf tatsaechlich getan hat, in einem Satz.
//
// Diese Zeile ist der Unterschied zwischen einer Behauptung und einem Beleg.
// Sie nennt die Zahlen, an denen sich nachrechnen laesst, dass wirklich
// gelesen wurde: wie viele Vorgaenge, ueber wie viele Seiten, wie oft ein
// abgeschnittener Verlauf nachgeladen werden musste, und was in Confluence
// durchsucht wurde. Ohne sie koennte der Live-Modus auch ein Bild sein.
export function runWording(matrix) {
  const d = matrix.diagnostics ?? {};
  const parts = [];

  if (typeof d.issueCount === 'number') {
    parts.push(`${d.issueCount} work items over ${d.pages ?? 1} page${d.pages === 1 ? '' : 's'}`);
  }
  if (d.refetchedChangelogs > 0) {
    parts.push(
      `${d.refetchedChangelogs} changelog${d.refetchedChangelogs === 1 ? '' : 's'} fetched in full`,
    );
  }
  parts.push(d.groupedBy === 'requestType' ? 'grouped by request type' : 'grouped by issue type');

  if (d.docsSearched) {
    parts.push(`${d.docs?.pageCount ?? 0} pages scanned for documentation`);
  } else {
    parts.push('no space chosen, so documentation was not searched');
  }
  // Welche Kontotypen vorkamen, und welche davon als Automation galten.
  // Ohne diese Angabe ist nicht zu sehen, ob ein Agent als Maschine oder als
  // Mensch gezaehlt wurde, und das veraendert jede Zahl der Zeile darueber.
  if (d.accountTypes && Object.keys(d.accountTypes).length > 0) {
    const known = new Set(d.appAccountTypes ?? []);
    const asMachines = Object.keys(d.accountTypes).filter((t) => known.has(t));
    const asPeople = Object.keys(d.accountTypes).filter((t) => !known.has(t));
    parts.push(
      `account types seen: ${asPeople.join(', ') || 'none'} counted as people` +
        (asMachines.length > 0 ? `, ${asMachines.join(', ')} as automation` : ''),
    );
  }

  if (d.statedProcessCount > 0) {
    parts.push(`${d.statedProcessCount} process${d.statedProcessCount === 1 ? '' : 'es'} with stated coverage`);
  }

  return `${parts.join(', ')}.`;
}

/**
 * Ein Anteil als Prozentzahl.
 *
 * Mit einer Ausnahme, und die ist der Grund, warum diese Funktion hier steht
 * und nicht als Einzeiler in der Seite: ein Anteil, der groesser als null ist
 * und auf null gerundet wuerde, heisst "under 1%" und nicht "0%".
 *
 * Gefunden an einem echten Widerspruch in der Detailansicht: dort stand
 * "0% of the total runtime could be attributed to a person", waehrend
 * daneben stand, die Zahl sei aus der Haltezeit gemessen. Die Leiter waehlt
 * die Haltezeit aber nur, wenn ihre Abdeckung ueber null liegt. Beide Saetze
 * waren richtig, die Rundung hat sie zum Widerspruch gemacht.
 *
 * Null bleibt null. "Keine einzige Minute zuordenbar" und "fast keine" sind
 * verschiedene Befunde, und diese App verwischt solche Unterschiede nicht.
 */
export function asShare(value) {
  if (!Number.isFinite(value)) return 'unknown';
  const percent = value * 100;
  if (value > 0 && percent < 0.5) return 'under 1%';
  if (value < 1 && percent > 99.5) return 'over 99%';
  return `${Math.round(percent)}%`;
}
