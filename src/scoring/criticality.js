// Kritikalität eines Prozesses (US-19).
//
// Reine Funktion: kein Netz, kein Jira, kein Confluence, kein @forge/*-Import,
// kein Zugriff auf die Uhr. Alles, was gebraucht wird, kommt als Argument herein.
//
// Warum es die Kritikalität braucht: Ohne sie produziert der Score Rauschen. Ein
// Kopfmonopol auf einem irrelevanten Prozess ist kein Risiko.

// Gewichte der drei Faktoren. Sie ergeben zusammen 1, damit die Kritikalität
// zwischen 0 und 1 bleibt. Wer sie ändert, muss die Prüfbeispiele in
// test/criticality.test.mjs neu rechnen (US-19, Prüfbeispiel).
//
// Volumen bekommt nur 30 Prozent, und zwar logarithmisch. Die Kopfmonopole sitzen
// in den volumenschwachen Prozessen (US-40). Bei höherem Volumengewicht würde das
// Modell genau diese Prozesse nach unten sortieren. Compliance (0,3) und
// Auswirkung (0,4) zusammen müssen das Volumen übersteuern können.
const VOLUME_WEIGHT = 0.3;
const COMPLIANCE_WEIGHT = 0.3;
const IMPACT_WEIGHT = 0.4;

// Auswirkung bei Ausfall als Zahl.
const IMPACT_FACTORS = { low: 0.33, medium: 0.66, high: 1.0 };

// Ab dieser Anzahl Ausführungen (einschliesslich) gilt ein Prozess als selten.
export const RARE_PROCESS_MAX_EXECUTIONS = 4;

// Zählt die Ausführungen, die im Zeitfenster liegen.
//
// Massgeblich ist resolvedAt (Statuswechsel nach Erledigt, siehe US-24), nicht
// createdAt: Ein Vorgang, der vor dem Fensterbeginn angelegt und im Fenster
// erledigt wurde, gehört zum Fenster. Beide Fensterränder zählen mit.
export function countExecutionsInWindow(executions, window) {
  const from = Date.parse(window.from);
  const to = Date.parse(window.to);
  return executions.filter((execution) => {
    const resolvedAt = Date.parse(execution.resolvedAt);
    return resolvedAt >= from && resolvedAt <= to;
  }).length;
}

// Volumenfaktor: logarithmisch relativ zum grössten Prozess der Kohorte.
// Null Ausführungen ergeben 0, der grösste Prozess der Kohorte ergibt 1.
function computeVolumeFactor(count, maxExecutionCount) {
  if (count === 0) return 0;
  const denominator = Math.log(1 + maxExecutionCount);
  // Kohortenmaximum 0 (oder kleiner) bei gleichzeitig vorhandenen Ausführungen
  // widerspricht sich. Der Prozess ist dann der grösste, also 1, statt durch 0 zu teilen.
  if (!(denominator > 0)) return 1;
  return Math.min(1, Math.log(1 + count) / denominator);
}

// Kritikalität zwischen 0 und 1.
//
//   criticality = 0.3 * volumeFactor + 0.3 * complianceFactor + 0.4 * impactFactor
//
// Ein Prozess ohne Ausführungen im Fenster hat volumeFactor 0, aber nicht
// zwingend Kritikalität 0: Compliance und Auswirkung zählen weiter.
// executionCount ist die bereits ermittelte Zahl der Ausfuehrungen im Fenster
// (US-49). Fehlt sie, zaehlt die Funktion selbst: ein Aufrufer soll die
// Vorfilterung nicht kennen muessen.
export function computeCriticality(input, window, cohort, executionCount) {
  const count = executionCount ?? countExecutionsInWindow(input.executions, window);
  const volumeFactor = computeVolumeFactor(count, cohort.maxExecutionCount);
  const complianceFactor = input.slaOrCompliance ? 1 : 0;
  const impactFactor = IMPACT_FACTORS[input.impactOnFailure];

  const criticality =
    VOLUME_WEIGHT * volumeFactor +
    COMPLIANCE_WEIGHT * complianceFactor +
    IMPACT_WEIGHT * impactFactor;

  // Die Klammer fängt nur Gleitkomma-Ungenauigkeit ab (z. B. 1.0000000000000002).
  return Math.min(1, Math.max(0, criticality));
}
