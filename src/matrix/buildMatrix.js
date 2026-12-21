// Datenschicht der Risiko-Matrix (US-22).
//
// Nimmt einen Satz Prozesse und liefert genau das, was eine Darstellung braucht,
// fertig sortiert und getrennt nach bewertbar und unbewertbar. Was daraus
// gezeichnet wird, entscheidet die Oberfläche: diese Datei ist von der
// Darstellung unabhängig.
//
// Reine Funktion. Kein Netz, kein Jira, kein Speicher, kein Date.now(). Der
// Zeitstempel kommt von aussen herein, wie in US-19 festgelegt.

import { scoreProcess } from '../scoring/score.js';
import { countExecutionsInWindow } from '../scoring/criticality.js';
import { coverageHasDataBasis, DOC_LINK_BASIS_NONE } from '../scoring/coverage.js';

/**
 * Warum ein Prozess keinen Score hat.
 *
 * Beide Fälle enden in concentrationBasis 'none' (Stufe 3 der Leiter aus
 * US-17), bedeuten für den Kunden aber Verschiedenes: im ersten Fall gibt es
 * nichts zu messen, im zweiten liegen Ausführungen vor, aus denen sich keine
 * Person ableiten lässt. Nur der zweite Fall ist ein Hinweis auf ein Problem in
 * der Datenerhebung, und die Oberfläche muss die beiden auseinanderhalten
 * können (US-23).
 */
export const GAP_NO_EXECUTIONS = 'noExecutionsInWindow';
export const GAP_NO_ACTOR_DATA = 'noActorData';

/**
 * Kohortenwerte über alle Prozesse eines Laufs.
 *
 * Die Kritikalität braucht das grösste Volumen im Lauf als Bezugspunkt (US-19).
 * Deshalb muss der Satz vollständig sein, bevor irgendein Score entsteht: ein
 * einzeln berechneter Prozess hätte eine andere Kohorte und damit einen anderen
 * Wert.
 */
export function buildCohort(processes, window) {
  // Die Zahlen werden hier ohnehin gebildet. Sie wegzuwerfen und nur das
  // Maximum zu behalten hiess, dass jeder Prozess danach zweimal neu gezählt
  // wurde, in scoreProcess und in computeCriticality (US-49).
  const executionCountByProcessId = {};
  for (const p of processes) {
    executionCountByProcessId[p.id] = countExecutionsInWindow(p.executions, window);
  }
  const counts = Object.values(executionCountByProcessId);
  return {
    maxExecutionCount: counts.length > 0 ? Math.max(...counts) : 0,
    executionCountByProcessId,
  };
}

/**
 * Baut das Anzeigemodell der Matrix.
 *
 * @param dataset     { processes, window }, wie loadDemoDataset (US-16) und
 *                    später die Datenbeschaffung (US-24, US-25) sie liefern
 * @param computedAt  ISO-Zeitstempel, wird nur durchgereicht
 */
export function buildMatrix(dataset, computedAt) {
  const { processes, window } = dataset;
  const cohort = buildCohort(processes, window);

  const results = processes.map((input) => ({
    input,
    breakdown: scoreProcess(input, window, cohort, computedAt),
  }));

  // Bewertbar und unbewertbar werden getrennt, nicht zusammen sortiert.
  //
  // Ein Prozess ohne Bearbeiterdaten hat score null und gehört nicht in die
  // Fläche: er hätte dort keine ehrliche Position, und ein Punkt bei null wäre
  // als "kein Risiko" zu lesen. Die Oberfläche zeigt ihn als Datenlücke neben
  // der Matrix (US-23).
  const points = [];
  const dataGaps = [];

  for (const { input, breakdown } of results) {
    const common = {
      processId: breakdown.processId,
      label: input.label,
      executionCount: breakdown.signals.executionCount,
      rareProcess: breakdown.signals.rareProcess,
      degraded: breakdown.signals.degraded,
      concentrationBasis: breakdown.signals.concentrationBasis,
      docLinkBasis: breakdown.signals.docLinkBasis,
      holderTimeCoverage: breakdown.signals.holderTimeCoverage,
      automationShare: breakdown.signals.automationShare,
      // Hatte ueberhaupt je eine Ausfuehrung einen Assignee?
      //
      // Ohne das liest sich die Assignee-Spalte falsch. "0 %" heisst dort
      // sonst "die fuehrende Person haelt null Prozent", und das ergibt keinen
      // Sinn. Gemeint ist "es gab nie einen Assignee", und das ist ein
      // Befund und keine Null: genau dieser Prozess zeigt, warum die
      // Assignee-Sicht das Risiko verfehlt.
      everAssigned: input.executions.some((e) => e.finalAssignee !== null),
    };

    if (breakdown.score === null) {
      dataGaps.push({
        ...common,
        reason:
          breakdown.signals.executionCount === 0 ? GAP_NO_EXECUTIONS : GAP_NO_ACTOR_DATA,
      });
      continue;
    }

    points.push({
      ...common,
      // Die beiden Achsen. Waagerecht die Konzentration, senkrecht die
      // Absicherung. Eine einzelne Zahl statt zwei Achsen wäre hier falsch:
      // der Kunde muss sehen, ob er dokumentieren oder Vertretung aufbauen
      // muss (US-22).
      concentration: breakdown.concentration,
      coverage: breakdown.coverage,
      // Bestimmt die Punktgrösse.
      criticality: breakdown.criticality,
      score: breakdown.score,
      // Der Vergleichswert, der die Aussage des Produkts trägt: die
      // Assignee-Sicht gegen die Zeitanteilssicht (US-23).
      assigneeTopPersonShare: breakdown.signals.assigneeTopPersonShare,
      effectiveContributors: breakdown.signals.effectiveContributors,
      coverageChecks: breakdown.signals.coverageChecks,
      // Nur die Anteile, absteigend, ohne die Schlüssel (US-23).
      //
      // `actorShares` trägt `actorId`, und der darf die Oberfläche nicht
      // erreichen: ein 64-stelliger Schlüssel wäre keine Namensnennung, aber
      // eine stabile Kennung, über die zwei Prozesse derselben Person
      // zugeordnet werden könnten. Ein Test prüft genau das. Für die Aussage
      // "eine Person trägt 90 Prozent, zwei weitere teilen sich den Rest"
      // reichen die Zahlen, und ohne Schlüssel kann die Aussage gar nicht
      // erst in eine Personenbewertung kippen.
      shareDistribution: breakdown.signals.actorShares
        .map((a) => a.share)
        .sort((a, b) => b - a),
    });
  }

  // Absteigend nach Score. Bei Gleichstand nach Prozess-ID, damit zwei Läufe
  // über dieselben Daten dieselbe Reihenfolge liefern.
  points.sort((a, b) => b.score - a.score || (a.processId < b.processId ? -1 : 1));
  dataGaps.sort((a, b) => (a.processId < b.processId ? -1 : 1));

  return {
    window,
    computedAt,
    cohort,
    points,
    dataGaps,
    // Hat die Absicherungsachse in diesem Lauf überhaupt eine Datengrundlage?
    // Findet kein einziger Prozess Dokumentation, sind drei der fünf Prüfungen
    // überall strukturell false. Dann darf die Oberfläche nicht jeden Prozess
    // rot färben, sondern muss die fehlende Grundlage ausweisen (US-18, US-23).
    // In zwei der vier in US-40 gemessenen Instanzen war das der Fall.
    coverageHasDataBasis: coverageHasDataBasis(
      results.map(({ breakdown }) => ({ docLinkBasis: breakdown.signals.docLinkBasis })),
    ),
    counts: {
      total: processes.length,
      scored: points.length,
      dataGaps: dataGaps.length,
      degraded: points.filter((p) => p.degraded).length,
      withoutDocumentation: points.filter((p) => p.docLinkBasis === DOC_LINK_BASIS_NONE).length,
    },
  };
}
