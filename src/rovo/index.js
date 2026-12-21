// Die Action hinter dem Rovo-Agenten (US-31).
//
// Beantwortet die Frage "welche Prozesse sind ungesichert" aus denselben
// Zahlen, die die Projektseite zeigt. Nicht aus einer zweiten Rechnung: ein
// Agent, der etwas anderes sagt als die Seite daneben, ist schlimmer als
// keiner, weil niemand mehr weiss, welcher Zahl zu trauen ist.
//
// Die Action ruft keine Produkt-API auf. Darum braucht dieses Modul keinen
// Scope, und die App bleibt bei null Berechtigungen. Das ist der Grund, warum
// US-31 vor dem Live-Modus machbar ist und US-32 und US-33 nicht.
import { loadDemoDataset } from '../demo/loadDemoDataset.js';
import { buildMatrix, GAP_NO_EXECUTIONS } from '../matrix/buildMatrix.js';
import { missingChecks } from '../model/coverageWording.js';

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;

// Dieselbe Definition wie die Überschrift der Seite: viel Konzentration bei
// wenig Absicherung. Eine zweite Schwelle hier würde die beiden Oberflächen
// über dasselbe Wort streiten lassen.
const IN_DANGER_ZONE = (p) => p.concentration >= 0.5 && p.coverage < 0.5;

const asShare = (value) => `${Math.round(value * 100)}%`;
// Auf zwei Stellen wie auf der Seite. Roh gaebe der Agent 0.7808859435794848
// aus, und eine Zahl mit sechzehn Stellen behauptet eine Genauigkeit, die
// weder die Daten noch das Modell haben.
const asScore = (value) => Number(value.toFixed(2));

export async function listUnprotectedProcesses(payload) {
  const requested = Number(payload?.limit);
  const limit = Number.isFinite(requested)
    ? Math.min(Math.max(Math.trunc(requested), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;

  const matrix = buildMatrix(loadDemoDataset(), new Date().toISOString());
  const inDanger = matrix.points.filter(IN_DANGER_ZONE);

  return {
    // Steht bewusst an erster Stelle der Antwort. Der Prompt weist den Agenten
    // an, es zu sagen; hier liegt es noch einmal in den Daten, damit es auch
    // dann mitfährt, wenn jemand die Antwort weiterreicht.
    dataSource:
      'Vicari bundled demonstration dataset. These are not processes from this ' +
      'Atlassian site: the app requests no permissions and reads no instance data.',
    measurementWindow: `twelve months to ${matrix.window.to.slice(0, 10)}`,
    computedAt: matrix.computedAt,

    counts: {
      total: matrix.counts.total,
      scored: matrix.counts.scored,
      withoutScore: matrix.counts.dataGaps,
      inDangerZone: inDanger.length,
    },

    // Rang, Name, Zahlen und was fehlt. Keine Personennamen: die App kennt
    // Anteile, keine Menschen, und das gilt im Chat wie auf der Seite.
    processes: matrix.points.slice(0, limit).map((point, index) => ({
      rank: index + 1,
      process: point.label,
      knowledgeRiskScore: asScore(point.score),
      inDangerZone: IN_DANGER_ZONE(point),
      topPersonShareOfHandlingTime: asShare(point.concentration),
      assigneeViewShare: point.everAssigned ? asShare(point.assigneeTopPersonShare) : null,
      neverAssigned: !point.everAssigned,
      safetyCoverage: asShare(point.coverage),
      missingSafetyChecks: missingChecks(point.coverageChecks),
      executionsInWindow: point.executionCount,
      // Ein Wert auf dünner Grundlage muss sich auch im Chat als solcher zu
      // erkennen geben, sonst liest er sich wie eine Messung.
      restsOnThinData: point.degraded,
    })),

    // Ohne diese Liste klänge "fünf Prozesse sind ungesichert" vollständig.
    // Ein Prozess ohne Wert ist kein Prozess ohne Risiko.
    notScored: matrix.dataGaps.map((gap) => ({
      process: gap.label,
      // Die Konstante importiert statt die Zeichenkette abgeschrieben: beim
      // Abschreiben hiess sie hier zuerst 'noExecutions' und traf nie zu, und
      // jeder Prozess ohne Wert haette den falschen Grund genannt.
      reason:
        gap.reason === GAP_NO_EXECUTIONS
          ? 'No executions in the window, so there is nothing to measure yet.'
          : 'Executions were found, but none of them says who did the work.',
    })),
  };
}
