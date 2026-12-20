// Fehlertexte für die Oberfläche (US-51).
//
// Bis hierher stand `String(cause)` als Hauptaussage in der Seite, also
// `Error: Unknown process: rt-xyz` oder eine Meldung aus der Bridge. Die Seite
// erklärt an jeder anderen Stelle sorgfältig, was sie weiss und was nicht, und
// fiel im Fehlerfall in Maschinensprache.
//
// Die Aufteilung ist deshalb: ein Satz, der sagt, was der Leser tun kann, und
// die technische Einzelheit **daneben**, nicht stattdessen. Weglassen wäre die
// andere falsche Richtung: wer die App betreibt, braucht die Einzelheit, und
// die App protokolliert nichts, wie `PRIVACY.md` zusagt. Steht sie nicht auf
// der Seite, steht sie nirgends.
//
// Mit Live-Daten (US-24) wird das mehr als eine Stilfrage: eine Meldung aus
// einem REST-Aufruf kann Vorgangsschlüssel, Feldnamen oder Teile einer Antwort
// tragen. Deshalb die Länge hier begrenzen und nicht erst dort.

// Mehr als das liest niemand, und eine lange Meldung schöbe die Seite
// auseinander, die unter der Fehlermeldung weitergeht.
export const MAX_DETAIL_LENGTH = 200;

/**
 * Die technische Einzelheit zu einem Fehler, gekürzt und ohne Rauschen.
 *
 * @param {unknown} cause Was im catch ankam. Nicht zwingend ein Error: über
 *   die Bridge kommen auch Zeichenketten und einfache Objekte an.
 * @returns {string|null} null, wenn nichts Lesbares übrig bleibt. Dann zeigt
 *   die Oberfläche nur den Satz und keine leere Zeile darunter.
 */
export function errorDetail(cause) {
  const raw = cause instanceof Error ? cause.message : String(cause ?? '');

  // Das Präfix "Error:" trägt nichts bei: dass es ein Fehler war, steht schon
  // in der Überschrift der Meldung.
  const cleaned = raw.replace(/^Error:\s*/i, '').trim();
  if (cleaned.length === 0) return null;
  if (cleaned.length <= MAX_DETAIL_LENGTH) return cleaned;
  return `${cleaned.slice(0, MAX_DETAIL_LENGTH - 1)}…`;
}
