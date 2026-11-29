// Absicherung eines Prozesses berechnen (US-18).
//
// Fünf Ja-Nein-Prüfungen mit je 0,2 Punkten, ohne Gewichtung untereinander.
// Geprüft wird bewusst Qualität und nicht Existenz: Eine vorhandene Seite genügt
// nicht, sie muss geprüft und ausführbar sein. Sonst entstehen beim Optimieren
// des Scores leere Seiten.
//
// Reine Funktion: kein Netzzugriff, kein Jira- oder Confluence-Zugriff, kein
// LLM-Aufruf. Die Bewertung der Ausführbarkeit (`DocRef.executability`) und die
// Verknüpfung der Doku (`DocRef.linkBasis`) passieren vorgelagert in US-25.
// Die Akteursanteile kommen aus computeConcentration (US-17) und werden hier
// nicht erneut berechnet.

// ---------------------------------------------------------------------------
// Benannte Konstanten. Alles, was man an diesem Modell justieren kann, steht hier.
// ---------------------------------------------------------------------------

// Mindestanteil an der Bearbeitung, ab dem ein Akteur als echter Ausführender
// zählt. Beteiligung ist keine Ausführung: In den Messdaten (US-40) haben in
// einer Quelle 83 % der Vorgänge mehr als eine beteiligte Person, überwiegend
// durch Weiterleitungen. Zehn Prozent trennt echte Zweitbesetzung von
// Durchreichen. Bewusst konservativ: lieber eine Absicherung zu wenig melden
// als eine zu viel, denn falsche Entwarnung ist der teurere Fehler.
// Bei Änderung sind die Tests in US-20 nachzuziehen.
export const MIN_EXECUTOR_SHARE = 0.1;

// Mindestanzahl Akteure über der Schwelle für `multipleExecutors`.
export const MIN_EXECUTOR_COUNT = 2;

// Zeitraum in Monaten vor window.to, in dem eine Doku als geprüft gilt.
export const REVIEW_MAX_AGE_MONTHS = 12;

// Verknüpfungsleiter für die Doku, Stufe 1 zuerst. Die Reihenfolge ist die
// Rangfolge: Je weiter vorn, desto sicherer die Zuordnung. Für den Hackathon
// werden Stufe 1 und 2 befüllt, Stufe 3 (Admin-Konfiguration) kommt später.
//   1 requestTypeLink      Expliziter Link in Beschreibung oder Hilfetext
//   2 spaceAndTitleMatch   Zugeordneter KB-Space plus Titel-/Label-Treffer
//   3 configured           Vom Admin konfigurierte Zuordnung
export const DOC_LINK_LADDER = ['requestTypeLink', 'spaceAndTitleMatch', 'configured'];

// Wert von docLinkBasis, wenn über keine Stufe eine Doku gefunden wurde.
export const DOC_LINK_BASIS_NONE = 'none';

// Die fünf Prüfungen. Jede trägt gleich viel bei, also 1 / Anzahl.
export const COVERAGE_CHECKS = [
  'docExists',
  'docReviewedWithin12Months',
  'docExecutable',
  'multipleExecutors',
  'deputyNamed',
];

// Toleranz für den Schwellenvergleich. Anteile entstehen als Quotient aus
// Gleitkommazahlen, ein rechnerisch exakter Anteil von 0,10 kann als
// 0,0999999999 ankommen und würde sonst knapp verfehlt.
const SHARE_EPSILON = 1e-9;

// ---------------------------------------------------------------------------
// Hilfsfunktionen
// ---------------------------------------------------------------------------

// Frühester Zeitpunkt (in Millisekunden), der noch als "innerhalb von zwölf
// Monaten vor window.to" gilt. Gerechnet wird in UTC, damit das Ergebnis nicht
// von der Zeitzone des Servers abhängt.
function reviewCutoff(windowTo) {
  const cutoff = new Date(windowTo);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - REVIEW_MAX_AGE_MONTHS);
  return cutoff.getTime();
}

// Gilt diese Doku als geprüft? Ohne Review-Datum zählt die letzte Änderung.
// Ein nicht lesbares Datum ergibt NaN, und NaN >= x ist false: im Zweifel
// "nicht geprüft", also keine falsche Entwarnung.
function isReviewedRecently(doc, cutoffMs) {
  const reference = doc.lastReviewedAt ?? doc.lastModifiedAt;
  return Date.parse(reference) >= cutoffMs;
}

// Sicherste Verknüpfungsstufe unter allen gefundenen Dokus.
function bestLinkBasis(docs) {
  for (const basis of DOC_LINK_LADDER) {
    if (docs.some((doc) => doc.linkBasis === basis)) return basis;
  }
  return DOC_LINK_BASIS_NONE;
}

// ---------------------------------------------------------------------------
// Hauptfunktion
// ---------------------------------------------------------------------------

// Liefert { value, checks, docLinkBasis }.
//   value         0..1 in Schritten von 0,2
//   checks        immer alle fünf Schlüssel, auch die nicht erfüllten
//   docLinkBasis  sicherste Stufe, über die Doku gefunden wurde, sonst 'none'
export function computeCoverage(input, window, actorShares) {
  const docs = input.docs;
  const cutoffMs = reviewCutoff(window.to);

  const checks = {
    docExists: docs.length > 0,
    docReviewedWithin12Months: docs.some((doc) => isReviewedRecently(doc, cutoffMs)),
    docExecutable: docs.some((doc) => doc.executability === 'executable'),
    multipleExecutors:
      actorShares.filter((a) => a.share >= MIN_EXECUTOR_SHARE - SHARE_EPSILON).length >=
      MIN_EXECUTOR_COUNT,
    deputyNamed: input.deputyNamed === true,
  };

  // Ganzzahl durch Anzahl teilen statt 0,2 aufzusummieren: 3 / 5 ist 0,6,
  // 3 * 0,2 wäre 0,6000000000000001.
  const passed = COVERAGE_CHECKS.filter((name) => checks[name]).length;

  return {
    value: passed / COVERAGE_CHECKS.length,
    checks,
    docLinkBasis: bestLinkBasis(docs),
  };
}

// Hat die Absicherungsachse in diesem Lauf überhaupt eine Datengrundlage?
// Findet über keine Stufe der Leiter irgendein Prozess eine Doku, sind die drei
// Doku-Prüfungen überall strukturell false. Dann darf die App nicht jeden
// Prozess rot färben, sondern muss ausweisen, dass die Achse in dieser Instanz
// keine Datengrundlage hat (US-23). Eingabe sind die Ergebnisse von
// computeCoverage über alle Prozesse des Laufs.
export function coverageHasDataBasis(coverageResults) {
  return coverageResults.some((result) => result.docLinkBasis !== DOC_LINK_BASIS_NONE);
}
