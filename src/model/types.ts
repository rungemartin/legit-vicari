// Datenmodell für Prozesse und Signale (US-15).
// Eingabe und Ausgabe der Rechenlogik, unabhängig davon, ob die Daten aus dem
// Demo-Datensatz oder aus Jira stammen. Bewertungseinheit für den
// Hackathon-Umfang ist der JSM Request Type.
//
// Diese Datei ist ein Vertrag. Änderungen nur bewusst und mit Ticket.
// Keine Atlassian-spezifischen Typen, keine Klartextnamen.

export type ProcessId = string;

// Undurchsichtiger Schlüssel, niemals eine Atlassian accountId.
// Entstehung (US-24): HMAC-SHA256 der accountId mit einem Salt, das pro
// Installation einmalig erzeugt und im KVS abgelegt wird. Stabil über Läufe
// hinweg. Es wird keine Rückabbildung gespeichert, aus gespeicherten Scores
// ist niemand re-identifizierbar. Folge: Namen sind auch mit Berechtigung
// nicht auflösbar, die Detailansicht (US-23) zeigt nur anonymisierte Aussagen.
// Nur Menschen: App-Accounts bekommen nie eine ActorId.
export type ActorId = string;

export interface AssignmentInterval {
  actorId: ActorId | null; // null = in diesem Zeitraum unzugewiesen oder von einem App-Account gehalten
  from: string; // ISO 8601
  to: string; // ISO 8601
}

export interface Execution {
  id: string;
  createdAt: string;
  resolvedAt: string; // Statuswechsel nach Erledigt, nicht Resolution-Feld, siehe US-24
  assignments: AssignmentInterval[]; // lückenlos von createdAt bis resolvedAt, keine Überlappungen
  changelogActors: ActorId[]; // alle Menschen, die am Vorgang etwas geändert haben. App-Accounts filtert die Datenbeschaffung (US-24) heraus, das Scoring filtert nicht erneut
  finalAssignee: ActorId | null;
}

export interface DocRef {
  id: string;
  lastModifiedAt: string;
  lastReviewedAt: string | null;
  hasOwner: boolean;
  inboundLinkCount: number;
  executability: 'executable' | 'partial' | 'notes' | 'unknown';
  linkBasis: 'requestTypeLink' | 'spaceAndTitleMatch' | 'configured'; // siehe US-18
}

export interface ProcessInput {
  id: ProcessId;
  label: string;
  executions: Execution[];
  docs: DocRef[];
  deputyNamed: boolean;
  slaOrCompliance: boolean;
  impactOnFailure: 'low' | 'medium' | 'high';
  automationShare: number; // 0..1, Anteil durch App-Accounts gelöster Ausführungen. Einziger Ort, an dem App-Accounts im Modell auftauchen
}

export interface TimeWindow {
  from: string;
  to: string;
}

export type CoverageCheck =
  | 'docExists'
  | 'docReviewedWithin12Months'
  | 'docExecutable'
  | 'multipleExecutors'
  | 'deputyNamed';

export type ConcentrationBasis = 'holderTime' | 'changelogActors' | 'none';

export interface ActorShare {
  actorId: ActorId;
  weight: number;
  share: number; // 0..1
}

export interface ScoreBreakdown {
  processId: ProcessId;
  concentration: number; // = topPersonShare, siehe unten
  coverage: number; // 0..1
  criticality: number; // 0..1
  score: number | null; // null wenn concentrationBasis === 'none'. Niemals 0 als Ersatz: 0 heisst "kein Risiko"
  signals: {
    executionCount: number;
    rareProcess: boolean;
    topPersonShare: number; // primäre Konzentrationsgrösse
    hhi: number; // Nebensignal, Form der Verteilung
    effectiveContributors: number; // 1 / hhi, "so viele Personen tragen den Prozess"
    actorShares: ActorShare[];
    assigneeTopPersonShare: number; // Vergleichswert, nicht im Score
    assigneeShares: Array<{ actorId: ActorId; count: number; share: number }>;
    holderTimeCoverage: number; // 0..1, Anteil der Laufzeit mit Assignee
    concentrationBasis: ConcentrationBasis;
    degraded: boolean; // true ausser bei basis 'holderTime' und coverage >= 0,25
    automationShare: number;
    coverageChecks: Record<CoverageCheck, boolean>;
  };
  computedAt: string;
}

// Kritikalität ist nicht prozessweise isoliert berechenbar, daher Kohortenwerte.
// Nur was die Formel in US-19 tatsächlich nutzt. Neue Felder nur mit Verwendung.
export interface CohortStats {
  maxExecutionCount: number;
}
