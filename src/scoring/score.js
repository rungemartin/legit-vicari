// Gesamtscore eines Prozesses (US-19).
//
//   score = criticality * concentration * (1 - coverage)
//
// Reine Funktion: kein Netz, kein Jira, kein @forge/*-Import. computedAt kommt
// von aussen, die Uhr wird hier nicht gelesen.
import { computeConcentration } from './concentration.js'; // US-17
import { computeCoverage } from './coverage.js'; // US-18
import {
  computeCriticality,
  countExecutionsInWindow,
  RARE_PROCESS_MAX_EXECUTIONS,
} from './criticality.js';

// Setzt das ScoreBreakdown (src/model/types.ts) zusammen.
//
// Aufrufreihenfolge, jede Teilfunktion genau einmal:
//   1. computeConcentration liefert die Konzentration und alle Nebensignale
//   2. computeCoverage braucht die Gewichte (actorShares) aus Schritt 1
//   3. computeCriticality braucht die Kohortenwerte
//   4. Zusammenbau. Die Teilfunktionen liefern `value`, erst hier wird es nach
//      `concentration` bzw. `coverage` umbenannt.
export function scoreProcess(input, window, cohort, computedAt) {
  const concentration = computeConcentration(input.executions, window);
  const coverage = computeCoverage(input, window, concentration.actorShares);
  // Einmal zaehlen, zweimal verwenden (US-49). Die Kohorte hat die Zahl beim
  // Bilden ihres Maximums schon bestimmt; fehlt sie, zaehlt diese Funktion
  // selbst, damit scoreProcess einzeln aufrufbar bleibt.
  const executionCount =
    cohort?.executionCountByProcessId?.[input.id] ??
    countExecutionsInWindow(input.executions, window);

  const criticality = computeCriticality(input, window, cohort, executionCount);
  const noConcentrationData = concentration.concentrationBasis === 'none';

  // Ohne Bearbeiterdaten ist der Prozess nicht risikofrei, sondern unbewertbar.
  // Eine 0 hiesse in der Matrix "kein Risiko", deshalb null (US-23 zeigt es als
  // Datenlücke).
  const score = noConcentrationData
    ? null
    : criticality * concentration.value * (1 - coverage.value);

  return {
    processId: input.id,
    concentration: concentration.value,
    coverage: coverage.value,
    criticality,
    score,
    signals: {
      executionCount,
      rareProcess: executionCount <= RARE_PROCESS_MAX_EXECUTIONS,
      // topPersonShare ist die primäre Konzentrationsgrösse und damit derselbe Wert.
      topPersonShare: concentration.value,
      hhi: concentration.hhi,
      effectiveContributors: concentration.effectiveContributors,
      actorShares: concentration.actorShares,
      assigneeTopPersonShare: concentration.assigneeTopPersonShare,
      assigneeShares: concentration.assigneeShares,
      holderTimeCoverage: concentration.holderTimeCoverage,
      concentrationBasis: concentration.concentrationBasis,
      // Ein Ergebnis ohne Konzentrationsbasis ist immer degradiert.
      degraded: concentration.degraded || noConcentrationData,
      automationShare: input.automationShare,
      coverageChecks: coverage.checks,
      // Woher die Doku-Zuordnung stammt. Ohne dieses Signal sieht eine Instanz
      // ohne jede Doku-Verknüpfung wie eine gemessene schlechte Absicherung aus,
      // und das hebt jeden Score (US-44).
      docLinkBasis: coverage.docLinkBasis,
    },
    computedAt,
  };
}
