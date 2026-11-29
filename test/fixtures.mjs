// Bausteine für die Prüffälle aus US-17, US-18 und US-19 (US-20).
//
// Diese Datei erzeugt nur Eingabedaten. Erwartungswerte stehen ausschliesslich in
// expected-values.mjs, so wie es US-20 verlangt. Nichts hier ruft die Rechenlogik
// auf, damit die Erwartungswerte nicht aus der Implementierung abgeleitet werden
// können, die sie prüfen sollen.
//
// Alle Strukturen folgen src/model/types.ts.

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

// Festes Zeitfenster. Kein Test hängt an der aktuellen Uhrzeit (US-20).
export const WINDOW = {
  from: '2026-01-01T00:00:00.000Z',
  to: '2026-12-31T00:00:00.000Z',
};

const START = Date.parse('2026-02-01T00:00:00.000Z');
const iso = (msSinceEpoch) => new Date(msSinceEpoch).toISOString();

/**
 * Baut eine Execution aus Abschnitten der Laufzeit.
 *
 * @param id        Vorgangs-ID
 * @param runtime   Laufzeit in Millisekunden
 * @param segments  Liste von [actorId oder null, Anteil an der Laufzeit].
 *                  Die Anteile müssen sich zu 1 addieren, damit die assignments
 *                  lückenlos von createdAt bis resolvedAt reichen (US-15).
 * @param options.changelogActors  überschreibt die Vorbelegung
 * @param options.finalAssignee    überschreibt die Vorbelegung
 * @param options.offset           verschiebt den Startzeitpunkt
 */
export function execution(id, runtime, segments, options = {}) {
  const createdAt = START + (options.offset ?? 0);
  let cursor = createdAt;
  const assignments = segments.map(([actorId, fraction], index) => {
    // Das letzte Intervall endet exakt auf resolvedAt, auch bei Rundung.
    const to = index === segments.length - 1 ? createdAt + runtime : cursor + Math.round(runtime * fraction);
    const interval = { actorId, from: iso(cursor), to: iso(to) };
    cursor = to;
    return interval;
  });

  const holders = segments.map(([actorId]) => actorId).filter((a) => a !== null);
  const last = segments[segments.length - 1][0];

  return {
    id,
    createdAt: iso(createdAt),
    resolvedAt: iso(createdAt + runtime),
    assignments,
    changelogActors: options.changelogActors ?? [...new Set(holders)],
    // Im Modell ist finalAssignee der Halter des letzten Intervalls (US-16).
    finalAssignee: options.finalAssignee !== undefined ? options.finalAssignee : last,
  };
}

/** Eine Ausführung ohne Laufzeit: createdAt und resolvedAt fallen zusammen. */
export function instantExecution(id, actorId, options = {}) {
  const createdAt = START + (options.offset ?? 0);
  return {
    id,
    createdAt: iso(createdAt),
    resolvedAt: iso(createdAt),
    assignments: [{ actorId, from: iso(createdAt), to: iso(createdAt) }],
    changelogActors: actorId === null ? [] : [actorId],
    finalAssignee: actorId,
  };
}

/**
 * Eine Ausführung ganz ohne Halterzeit, aber mit Akteuren im Änderungsverlauf.
 * Grundlage für Stufe 2 der Fallback-Leiter (US-17).
 */
export function unassignedExecution(id, runtime, changelogActors, options = {}) {
  const createdAt = START + (options.offset ?? 0);
  return {
    id,
    createdAt: iso(createdAt),
    resolvedAt: iso(createdAt + runtime),
    assignments: [{ actorId: null, from: iso(createdAt), to: iso(createdAt + runtime) }],
    changelogActors,
    finalAssignee: null,
  };
}

/** Baut n Ausführungen, die jeweils ganz von einer Person gehalten werden. */
export function heldWholly(prefix, actorId, count, runtime = 3 * DAY, offsetStep = DAY) {
  return Array.from({ length: count }, (_, i) =>
    execution(`${prefix}-${i}`, runtime, [[actorId, 1]], { offset: i * offsetStep }),
  );
}

/** DocRef nach src/model/types.ts, mit sprechenden Vorbelegungen. */
export function doc(overrides = {}) {
  return {
    id: 'doc-1',
    lastModifiedAt: '2026-11-01T00:00:00.000Z',
    lastReviewedAt: '2026-11-01T00:00:00.000Z',
    hasOwner: true,
    inboundLinkCount: 3,
    executability: 'executable',
    linkBasis: 'requestTypeLink',
    ...overrides,
  };
}

/** ProcessInput nach src/model/types.ts, mit sprechenden Vorbelegungen. */
export function processInput(overrides = {}) {
  return {
    id: 'rt-test',
    label: 'Testprozess',
    executions: [],
    docs: [],
    deputyNamed: false,
    slaOrCompliance: false,
    impactOnFailure: 'medium',
    automationShare: 0,
    ...overrides,
  };
}

/** actorShares, wie computeConcentration sie liefert, als Eingabe für US-18. */
export function actorShares(pairs) {
  return pairs.map(([actorId, share]) => ({ actorId, weight: share, share }));
}

// ---------------------------------------------------------------------------
// Prüfbeispiel A (US-17): keine Umzuweisungen.
// 48 Ausführungen, jede ganz vom finalen Assignee gehalten. A 40, B 5, C 3.
// ---------------------------------------------------------------------------
export const exampleA = [
  ...heldWholly('a-A', 'ACTOR_A', 40),
  ...heldWholly('a-B', 'ACTOR_B', 5),
  ...heldWholly('a-C', 'ACTOR_C', 3),
];

// ---------------------------------------------------------------------------
// Prüfbeispiel B (US-17): verstecktes Kopfmonopol.
// 12 Ausführungen. Finale Assignees rotieren gleichmässig, A viermal, B viermal,
// C viermal. A hält in seinen vier Ausführungen 100 Prozent und in den acht
// übrigen 70 Prozent der Laufzeit, bevor abgegeben wird.
// Die Laufzeit ist durchgehend zugewiesen, deshalb liefern beide Normierungen
// dasselbe Ergebnis.
// ---------------------------------------------------------------------------
export const exampleB = [
  ...Array.from({ length: 4 }, (_, i) =>
    execution(`b-a-${i}`, 10 * DAY, [['ACTOR_A', 1]], { offset: i * DAY }),
  ),
  ...Array.from({ length: 4 }, (_, i) =>
    execution(`b-b-${i}`, 10 * DAY, [['ACTOR_A', 0.7], ['ACTOR_B', 0.3]], { offset: (4 + i) * DAY }),
  ),
  ...Array.from({ length: 4 }, (_, i) =>
    execution(`b-c-${i}`, 10 * DAY, [['ACTOR_A', 0.7], ['ACTOR_C', 0.3]], { offset: (8 + i) * DAY }),
  ),
];

// ---------------------------------------------------------------------------
// Prüfbeispiel C (US-17): keine Halterzeit.
// 20 Ausführungen, kein Vorgang hatte je einen Assignee. changelogActors nennt
// pro Vorgang eine bis drei Personen. Die Zusammensetzung ist hier gewählt, die
// erwarteten Anteile folgen aus der in US-17 festgelegten Regel für Stufe 2.
//   10 Vorgänge mit [A]        A + 10
//    6 Vorgänge mit [A, B]     A + 3,    B + 3
//    4 Vorgänge mit [A, B, C]  A + 4/3,  B + 4/3,  C + 4/3
// ---------------------------------------------------------------------------
export const exampleC = [
  ...Array.from({ length: 10 }, (_, i) =>
    unassignedExecution(`c-1-${i}`, 5 * DAY, ['ACTOR_A'], { offset: i * DAY }),
  ),
  ...Array.from({ length: 6 }, (_, i) =>
    unassignedExecution(`c-2-${i}`, 5 * DAY, ['ACTOR_A', 'ACTOR_B'], { offset: (10 + i) * DAY }),
  ),
  ...Array.from({ length: 4 }, (_, i) =>
    unassignedExecution(`c-3-${i}`, 5 * DAY, ['ACTOR_A', 'ACTOR_B', 'ACTOR_C'], { offset: (16 + i) * DAY }),
  ),
];

// ---------------------------------------------------------------------------
// Prüfbeispiel D (US-17, US-20): später Abschliesser bei hoher Wartezeit.
// 10 Ausführungen, je 100 Tage Laufzeit. Fünf liegen 90 Tage unzugewiesen und
// werden von A in den letzten 10 Tagen übernommen und geschlossen, fünf hält B
// durchgehend.
// ---------------------------------------------------------------------------
export const exampleD = [
  ...Array.from({ length: 5 }, (_, i) =>
    execution(`d-late-${i}`, 100 * DAY, [[null, 0.9], ['ACTOR_A', 0.1]], { offset: i * DAY }),
  ),
  ...Array.from({ length: 5 }, (_, i) =>
    execution(`d-full-${i}`, 100 * DAY, [['ACTOR_B', 1]], { offset: (5 + i) * DAY }),
  ),
];

// ---------------------------------------------------------------------------
// Grosses Team: 100 Personen, eine davon mit 60 Prozent der Laufzeit.
// Laufzeit 9900 Minuten, A hält 5940 davon (genau 60 Prozent), die übrigen 99
// Personen je 40 Minuten (zusammen 3960, also 40 Prozent).
// ---------------------------------------------------------------------------
export const largeTeam = [
  execution('big-1', 9900 * MINUTE, [
    ['ACTOR_TOP', 5940 / 9900],
    ...Array.from({ length: 99 }, (_, i) => [`ACTOR_${String(i).padStart(2, '0')}`, 40 / 9900]),
  ]),
];

// ---------------------------------------------------------------------------
// Geringe Abdeckung: eine Ausführung, 15 Prozent der Laufzeit zugewiesen.
// ---------------------------------------------------------------------------
export const lowCoverage = [
  execution('low-1', 100 * DAY, [[null, 0.85], ['ACTOR_A', 0.15]]),
];

// Genau eine Ausführung, eine Person, durchgehend gehalten.
export const singleExecution = [execution('single-1', 7 * DAY, [['ACTOR_A', 1]])];

// Eine Ausführung ohne Laufzeit.
export const instantOnly = [instantExecution('instant-1', 'ACTOR_A')];

// Eine zugewiesene und eine vollständig unzugewiesene Ausführung gleicher Länge.
export const halfUnassigned = [
  execution('hu-1', 100 * DAY, [['ACTOR_A', 1]]),
  execution('hu-2', 100 * DAY, [[null, 1]], { offset: DAY, finalAssignee: null }),
];

// Ein kurzer und ein zehnmal längerer Vorgang, beide durchgehend zugewiesen.
export const longAndShort = [
  execution('ls-short', 10 * DAY, [['ACTOR_A', 1]]),
  execution('ls-long', 100 * DAY, [['ACTOR_B', 1]], { offset: DAY }),
];

// Weder Halterzeit noch Akteure im Änderungsverlauf: Stufe 3 der Fallback-Leiter.
export const noActors = [
  unassignedExecution('none-1', 5 * DAY, []),
  unassignedExecution('none-2', 5 * DAY, [], { offset: DAY }),
];

// ---------------------------------------------------------------------------
// Prüfbeispiel aus US-19, der Rangfolgetest.
//
// "Zugang anlegen": 48 Ausführungen (Prüfbeispiel A), Doku vorhanden aber alt und
// nicht ausführbar, zweiter Bearbeiter über 10 Prozent, keine Vertretung. Damit
// sind docExists und multipleExecutors erfüllt, Absicherung 0,4.
//
// "Monatsabschluss": 4 Ausführungen, alle von derselben Person, keine Doku, keine
// Vertretung. Absicherung 0,0, Konzentration 1,0.
// ---------------------------------------------------------------------------
export const accessRequest = processInput({
  id: 'rt-zugang-anlegen',
  label: 'Zugang anlegen',
  executions: exampleA,
  docs: [
    doc({
      id: 'doc-zugang',
      lastModifiedAt: '2024-06-01T00:00:00.000Z',
      lastReviewedAt: '2024-06-01T00:00:00.000Z',
      executability: 'notes',
    }),
  ],
  deputyNamed: false,
  slaOrCompliance: true,
  impactOnFailure: 'medium',
});

export const monthEndClosing = processInput({
  id: 'rt-monatsabschluss',
  label: 'Monatsabschluss',
  executions: heldWholly('me', 'ACTOR_A', 4, 20 * DAY, 30 * DAY),
  docs: [],
  deputyNamed: false,
  slaOrCompliance: true,
  impactOnFailure: 'high',
});

export const cohort = { maxExecutionCount: 48 };

// Prozess ohne jede Bearbeiterinformation: scoreProcess muss score null liefern.
export const unscorableProcess = processInput({
  id: 'rt-unbewertbar',
  label: 'Nicht bewertbar',
  executions: noActors,
  slaOrCompliance: true,
  impactOnFailure: 'high',
});

// rareProcess: vier Ausführungen gelten als selten, fünf nicht mehr.
export const fourExecutions = processInput({
  id: 'rt-vier',
  executions: heldWholly('r4', 'ACTOR_A', 4, 5 * DAY, 10 * DAY),
});
export const fiveExecutions = processInput({
  id: 'rt-fuenf',
  executions: heldWholly('r5', 'ACTOR_A', 5, 5 * DAY, 10 * DAY),
});
