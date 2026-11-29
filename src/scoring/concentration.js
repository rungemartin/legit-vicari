// Konzentration berechnen (US-17).
//
// Misst, wie stark die tatsächliche Bearbeitung eines Prozesses an einer Person
// hängt. Primäre Grösse ist `topPersonShare`, der Anteil der Top-Person. Der HHI
// bleibt als Nebensignal erhalten, er hängt von der Teamgrösse ab.
//
// Reine Funktion: kein Netzzugriff, kein Date.now(), keine Seiteneffekte, keine
// Änderung an den übergebenen Daten. App-Accounts sind in der Datenbeschaffung
// (US-24) bereits herausgefiltert, hier wird nicht erneut gefiltert.
//
// Eingabe und Ausgabe folgen den Typen in src/model/types.ts (Execution,
// TimeWindow, ActorShare, ConcentrationBasis).

// Unterhalb dieser Halterzeit-Abdeckung gilt ein Ergebnis als `degraded`.
const DEGRADED_COVERAGE_THRESHOLD = 0.25;

// Länge eines Intervalls in Millisekunden. Die Einheit kürzt sich in jeder
// Verwendung heraus, es zählt nur das Verhältnis.
function durationOf(interval) {
  return Date.parse(interval.to) - Date.parse(interval.from);
}

// Sortiert absteigend nach share. Bei Gleichstand nach actorId, damit das
// Ergebnis bei gleicher Eingabe immer gleich aussieht.
function bySharesDescending(a, b) {
  return b.share - a.share || (a.actorId < b.actorId ? -1 : a.actorId > b.actorId ? 1 : 0);
}

// Macht aus einer Map actorId -> Gewicht die Kennzahlen der Verteilung.
// Rundet nicht, gerundet wird erst bei der Anzeige.
function summarizeWeights(weights) {
  let totalWeight = 0;
  for (const weight of weights.values()) totalWeight += weight;

  if (totalWeight === 0) {
    return { actorShares: [], topPersonShare: 0, hhi: 0, effectiveContributors: 0 };
  }

  const actorShares = [...weights.entries()]
    .map(([actorId, weight]) => ({ actorId, weight, share: weight / totalWeight }))
    .sort(bySharesDescending);

  const topPersonShare = actorShares[0].share;
  const hhi = actorShares.reduce((sum, entry) => sum + entry.share * entry.share, 0);
  return { actorShares, topPersonShare, hhi, effectiveContributors: 1 / hhi };
}

// Vergleichswert: Anteil je finalem Assignee, nach Anzahl der Vorgänge.
// Ausführungen ohne finalen Assignee zählen hier nicht mit.
function summarizeAssignees(executions) {
  const counts = new Map();
  for (const execution of executions) {
    if (execution.finalAssignee == null) continue;
    counts.set(execution.finalAssignee, (counts.get(execution.finalAssignee) ?? 0) + 1);
  }

  let total = 0;
  for (const count of counts.values()) total += count;

  const assigneeShares = [...counts.entries()]
    .map(([actorId, count]) => ({ actorId, count, share: count / total }))
    .sort(bySharesDescending);

  return {
    assigneeShares,
    assigneeTopPersonShare: assigneeShares.length > 0 ? assigneeShares[0].share : 0,
  };
}

// Stufe 1: Halterzeit. Jede Ausführung wird auf ihre Laufzeit normiert.
// Liefert die Gewichte je Person und die Summen für holderTimeCoverage.
function holderTimeWeights(executions) {
  const weights = new Map();
  let totalAssignedTime = 0;
  let totalRuntime = 0;

  const addWeight = (actorId, weight) => {
    weights.set(actorId, (weights.get(actorId) ?? 0) + weight);
  };

  for (const execution of executions) {
    const runtime = Date.parse(execution.resolvedAt) - Date.parse(execution.createdAt);
    // Eine Laufzeit unter null ist keine gültige Ausführung, sie bleibt aussen vor.
    if (runtime < 0) continue;

    const heldIntervals = execution.assignments.filter((interval) => interval.actorId != null);
    const assignedTime = heldIntervals.reduce((sum, interval) => sum + durationOf(interval), 0);

    totalRuntime += runtime;
    totalAssignedTime += assignedTime;

    if (runtime > 0 && assignedTime > 0) {
      // Die Laufzeit steht im Nenner, nicht die zugewiesene Zeit. Wer einen
      // Vorgang erst kurz vor dem Abschluss übernimmt, bekommt so nur den
      // Bruchteil, den er tatsächlich gehalten hat. Der unzugewiesene Rest
      // fällt aus dem Gewichtspool, bleibt aber in der Abdeckung sichtbar.
      for (const interval of heldIntervals) {
        addWeight(interval.actorId, durationOf(interval) / runtime);
      }
    } else if (runtime === 0 && execution.finalAssignee != null) {
      // Ohne Laufzeit gibt es keine Wartezeit abzuziehen.
      addWeight(execution.finalAssignee, 1);
    }
    // runtime > 0 und assignedTime == 0: kein Gewicht, nur niedrigere Abdeckung.
  }

  return {
    weights,
    holderTimeCoverage: totalRuntime > 0 ? totalAssignedTime / totalRuntime : 0,
  };
}

// Stufe 2: gleichgewichtete Zählung. Jede Ausführung verteilt 1,0 gleichmässig
// auf ihre changelogActors.
function changelogActorWeights(executions) {
  const weights = new Map();
  for (const execution of executions) {
    const actors = new Set(execution.changelogActors);
    for (const actorId of actors) {
      weights.set(actorId, (weights.get(actorId) ?? 0) + 1 / actors.size);
    }
  }
  return weights;
}

export function computeConcentration(executions, window) {
  const from = Date.parse(window.from);
  const to = Date.parse(window.to);

  // Nur Ausführungen, die im Zeitfenster erledigt wurden (Grenzen eingeschlossen).
  const inWindow = executions.filter((execution) => {
    const resolved = Date.parse(execution.resolvedAt);
    return resolved >= from && resolved <= to;
  });

  const { weights, holderTimeCoverage } = holderTimeWeights(inWindow);
  const assignees = summarizeAssignees(inWindow);

  // Baut das Ergebnis aus den Gewichten. `value` ist immer topPersonShare.
  const buildResult = (actorWeights, concentrationBasis, degraded) => {
    const summary = summarizeWeights(actorWeights);
    return {
      value: summary.topPersonShare,
      ...summary,
      ...assignees,
      holderTimeCoverage,
      concentrationBasis,
      degraded,
    };
  };

  // Stufe 1: es gibt überhaupt Halterzeit.
  if (holderTimeCoverage > 0) {
    return buildResult(weights, 'holderTime', holderTimeCoverage < DEGRADED_COVERAGE_THRESHOLD);
  }

  // Stufe 2: keine Halterzeit, aber der Änderungsverlauf nennt Personen.
  const changelogWeights = changelogActorWeights(inWindow);
  if (changelogWeights.size > 0) {
    return buildResult(changelogWeights, 'changelogActors', true);
  }

  // Stufe 3: keine Datengrundlage. value 0 ist hier kein Score: scoreProcess
  // setzt bei 'none' den score auf null, nicht auf 0. Alle Listen sind leer.
  return {
    ...buildResult(new Map(), 'none', true),
    assigneeShares: [],
    assigneeTopPersonShare: 0,
  };
}
