// Erwartungswerte für die Rechenlogik (US-20).
//
// Diese Datei ist das Orakel. Sie entsteht VOR der Implementierung von US-17,
// US-18 und US-19, damit ein Agent ein objektives Bestanden oder Nicht-Bestanden
// hat statt eines Urteils über die eigene Arbeit.
//
// Regel für jede Zahl hier: sie stammt aus einem Ticket, und dahinter steht aus
// welchem. Wo eine Zahl im Ticket nicht steht, folgt sie aus einer dort
// festgelegten Regel, und die Rechnung ist im Kommentar ausgeschrieben. Nichts
// hier wird aus der Implementierung abgeleitet.
//
// Wer eine Zahl ändert, ändert eine Produktentscheidung. Das geht über das
// jeweilige Ticket, nicht über diese Datei.

/** Toleranz für alle Fliesskommavergleiche. Festgelegt in US-17 und US-19. */
export const TOLERANCE = 0.001;

export const concentration = {
  // US-17, Prüfbeispiel A: 48 Ausführungen, A 40, B 5, C 3, jede ganz gehalten.
  exampleA: {
    topPersonShare: 0.8333, // US-17
    assigneeTopPersonShare: 0.8333, // US-17, identisch mit dem Zeitanteil
    hhi: 0.7092, // US-17
    effectiveContributors: 1.41, // US-17
    holderTimeCoverage: 1.0, // US-17
    degraded: false, // US-17
    concentrationBasis: 'holderTime',
    actorCount: 3,
  },

  // US-17, Prüfbeispiel B: verstecktes Kopfmonopol.
  // Gewichte laut Ticket: A = 4 + 8 x 0,7 = 9,6. B = 1,2. C = 1,2. Summe 12.
  exampleB: {
    topPersonShare: 0.8, // US-17
    assigneeTopPersonShare: 0.3333, // US-17, 4 von 12
    hhi: 0.66, // US-17
    // US-17 nennt 1,52. Das ist der auf zwei Stellen gerundete Wert von
    // 1 / 0,66 = 1,515151... Bei einer Toleranz von 0,001 wird der genaue Wert
    // geprüft, sonst schlüge der Test an der Rundung fehl.
    effectiveContributors: 1 / 0.66,
    holderTimeCoverage: 1.0, // durchgehend zugewiesen
    degraded: false,
    concentrationBasis: 'holderTime',
  },

  // US-17, Prüfbeispiel C: keine Halterzeit, Stufe 2 der Fallback-Leiter.
  // Das Ticket legt nur die Regel fest ("jede Ausführung verteilt 1,0
  // gleichmässig auf ihre changelogActors") und verlangt value ungleich 0. Die
  // Zusammensetzung der Fixture steht in fixtures.mjs, daraus folgt:
  //   A = 10 + 6/2 + 4/3 = 14,33333...   Anteil 0,7166666...
  //   B =      6/2 + 4/3 =  4,33333...   Anteil 0,2166666...
  //   C =            4/3 =  1,33333...   Anteil 0,0666666...
  //   Summe 20
  //   hhi = 0,716667² + 0,216667² + 0,066667² = 0,565
  exampleC: {
    topPersonShare: 43 / 60, // 14,33333 / 20 = 0,7166666...
    hhi: 0.565,
    holderTimeCoverage: 0, // US-17
    degraded: true, // US-17
    concentrationBasis: 'changelogActors', // US-17
  },

  // US-17 und US-20, Prüfbeispiel D: später Abschliesser bei hoher Wartezeit.
  // A trägt je Ausführung 10/100 = 0,1 bei, also 0,5. B je 1,0, also 5,0.
  // Summe 5,5. Anteile B = 10/11, A = 1/11.
  exampleD: {
    topPersonShare: 0.9091, // US-20
    assigneeTopPersonShare: 0.5, // US-20, A und B schliessen je fünf Vorgänge ab
    hhi: 0.8347, // US-20, = 101/121
    effectiveContributors: 1.198, // US-20, = 121/101
    holderTimeCoverage: 0.55, // US-20, (5 x 10 + 5 x 100) / (10 x 100)
    degraded: false, // US-20, 0,55 liegt über der Schwelle von 0,25
    concentrationBasis: 'holderTime',
    // Der Wert, den die frühere Normierung auf die zugewiesene Zeit geliefert
    // hätte. Steht hier als Gegenprobe: liefert die Implementierung diesen Wert,
    // ist die alte Normierung zurück im Code.
    valueUnderOldNormalisation: 0.5,
  },

  // US-20: grosses Team, 100 Personen, eine davon mit 60 Prozent Zeitanteil.
  // Belegt die Teamgrössenunabhängigkeit, der HHI wäre hier irreführend niedrig.
  largeTeam: {
    topPersonShare: 0.6, // US-20
    actorCount: 100,
    // Nebensignal, folgt aus den Anteilen: 0,6² + 99 x (0,4/99)² = 0,3616161...
    hhi: 0.36 + 99 * (0.4 / 99) ** 2,
  },

  // US-20: geringe Abdeckung setzt degraded, obwohl die Basis holderTime ist.
  lowCoverage: {
    holderTimeCoverage: 0.15, // US-20
    degraded: true, // US-20
    concentrationBasis: 'holderTime', // US-20
    topPersonShare: 1.0, // nur ein Akteur in der Fixture
  },

  // US-20: genau eine Ausführung, eine Person.
  singleExecution: {
    topPersonShare: 1.0, // US-20
    effectiveContributors: 1.0, // US-20
    hhi: 1.0,
    holderTimeCoverage: 1.0,
  },

  // US-20: createdAt == resolvedAt, der finale Assignee erhält Gewicht 1,0.
  // Geprüft wird nur diese Aussage. Was holderTimeCoverage bei einer Laufzeit
  // von null bedeutet, legt US-17 nicht fest, deshalb steht hier kein Wert.
  instantExecution: {
    topPersonShare: 1.0, // US-20
    topActorId: 'ACTOR_A',
  },

  // US-20: assignedTime == 0 bei Laufzeit grösser null trägt kein Gewicht bei
  // und senkt die Abdeckung. Fixture: eine ganz gehaltene und eine ganz
  // unzugewiesene Ausführung gleicher Länge.
  halfUnassigned: {
    topPersonShare: 1.0, // nur ACTOR_A bekommt Gewicht
    holderTimeCoverage: 0.5, // 100 von 200 Tagen zugewiesen
    actorCount: 1,
    degraded: false,
  },

  // US-17, Abnahmekriterium: lange und kurze Vorgänge zählen bei gleicher
  // Zuweisungsqualität gleich viel. Zehn Tage gegen hundert Tage, beide
  // durchgehend zugewiesen, ergibt eine Gleichverteilung.
  longAndShort: {
    topPersonShare: 0.5, // US-17
    hhi: 0.5,
    effectiveContributors: 2.0,
    holderTimeCoverage: 1.0,
  },

  // US-17, Stufe 3 der Fallback-Leiter: weder Halterzeit noch Akteure.
  noActors: {
    concentrationBasis: 'none', // US-17
    value: 0, // US-17, value 0 und leere Listen
    actorCount: 0,
    degraded: true, // US-17, degraded bei Stufe 2 und 3
  },
};

export const coverage = {
  // US-18, erstes Prüfbeispiel: Doku vorhanden, Review älter als zwölf Monate,
  // nicht ausführbar, Zweitakteur mit 25 Prozent, keine Vertretung.
  docOldSecondActor25: {
    value: 0.4, // US-18
    checks: {
      docExists: true, // US-18
      docReviewedWithin12Months: false,
      docExecutable: false,
      multipleExecutors: true, // US-18
      deputyNamed: false,
    },
  },

  // US-18, Gegenprobe: Zweitakteur nur mit 3 Prozent.
  docOldSecondActor3: {
    value: 0.2, // US-18
    checks: {
      docExists: true,
      docReviewedWithin12Months: false,
      docExecutable: false,
      multipleExecutors: false, // US-18, unter dem Schwellwert von 10 Prozent
      deputyNamed: false,
    },
  },

  // US-18, Abnahmekriterium: keine Doku gefunden.
  noDocs: {
    docLinkBasis: 'none', // US-18
    docChecksFalse: ['docExists', 'docReviewedWithin12Months', 'docExecutable'], // US-18
  },

  // US-18, drittes Prüfbeispiel: Doku nur über Titeltreffer im KB-Space.
  titleMatchOnly: {
    docExists: true, // US-18
    docLinkBasis: 'spaceAndTitleMatch', // US-18
  },

  // US-18, Abnahmekriterium: checks enthält immer alle fünf Schlüssel.
  allCheckKeys: [
    'docExists',
    'docReviewedWithin12Months',
    'docExecutable',
    'multipleExecutors',
    'deputyNamed',
  ],

  // US-18: Schwellwert für multipleExecutors. Benannte Stellschraube, bei
  // Änderung sind diese Erwartungswerte nachzuziehen.
  multipleExecutorsThreshold: 0.1,
};

export const criticality = {
  // US-19, Prüfbeispiel, zugleich der Rangfolgetest. Kohorte maxExecutionCount 48.
  accessRequest: {
    executionCount: 48, // US-19
    volumeFactor: 1.0, // US-19, ln(49) / ln(49)
    criticality: 0.864, // US-19, 0,3 x 1,0 + 0,3 x 1 + 0,4 x 0,66
    concentration: 0.8333, // aus Prüfbeispiel A
    coverage: 0.4, // docExists und multipleExecutors erfüllt
    score: 0.432, // US-19, 0,864 x 0,8333 x 0,6
    rareProcess: false,
    // US-44: die Fixture trägt eine Doku, gefunden über den Link im Request Type.
    docLinkBasis: 'requestTypeLink',
  },
  monthEndClosing: {
    executionCount: 4, // US-19
    volumeFactor: 0.4136, // US-19, ln(5) / ln(49)
    criticality: 0.824, // US-19, 0,3 x 0,4136 + 0,3 x 1 + 0,4 x 1,0
    concentration: 1.0, // alle vier Ausführungen von derselben Person
    coverage: 0.0, // keine Doku, keine Zweitbesetzung, keine Vertretung
    score: 0.824, // US-19
    rareProcess: true, // vier oder weniger Ausführungen
    // US-44: keine Doku, also über keine Stufe der Leiter gefunden.
    docLinkBasis: 'none',
  },

  // US-19 und US-20: der seltene Compliance-Prozess muss den Massenprozess
  // deutlich überholen. Dreht sich diese Rangfolge, ist die Gewichtung kaputt.
  rankOrder: ['rt-monatsabschluss', 'rt-zugang-anlegen'],

  // US-19, Abnahmekriterium: rareProcess bei vier oder weniger Ausführungen.
  rareProcessThreshold: { four: true, five: false },

  // US-19: score ist null, nicht 0, wenn keine Bearbeiterdaten existieren.
  unscorable: { score: null, concentrationBasis: 'none' },
};
