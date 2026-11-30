// Erzeugt src/demo/dataset.js (US-16).
//
// Aufruf: node scripts/generate-demo-dataset.mjs
//
// Das Skript ist deterministisch (fester Seed) und läuft nur lokal bei der
// Entwicklung. Zur Laufzeit der App wird es nicht gebraucht: die App liest
// ausschliesslich die erzeugte, eingecheckte Datei. Wer Parameter ändert,
// erzeugt die Datei neu und committet beides.
//
// Warum ein Generator? Die Jira Cloud REST API erlaubt kein Setzen des
// Erstellungsdatums, zwölf Monate Historie lassen sich also nicht über das
// Anlegen von Vorgängen herstellen. Die Parameter stammen aus US-40.

import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const OUTPUT = new URL('../src/demo/dataset.js', import.meta.url);

// ---------------------------------------------------------------------------
// Zufall: mulberry32 mit festem Seed, damit jeder Lauf dieselbe Datei liefert.
// Der dokumentierte Seed ist 146. Er blieb in US-43 unverändert, die Datei
// ändert sich dort nur durch die Parameter, nicht durch einen anderen Seed.
// ---------------------------------------------------------------------------
const SEED = Number(process.env.SEED ?? 146);
let state = SEED;
function random() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a, b) => a + (b - a) * random();

// Wählt einen Schlüssel aus einem Objekt { schlüssel: gewicht }.
function pickWeighted(weights, exclude = null) {
  const entries = Object.entries(weights).filter(([key]) => key !== exclude);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = random() * total;
  for (const [key, w] of entries) {
    r -= w;
    if (r <= 0) return key;
  }
  return entries[entries.length - 1][0];
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ---------------------------------------------------------------------------
// Zeitfenster: zwölf Monate, fest. Ein fester Zeitraum hält den Datensatz
// reproduzierbar, die Doku-Alter unten sind relativ zum Fensterende gesetzt.
// ---------------------------------------------------------------------------
const WINDOW = { from: '2025-12-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' };
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const iso = (ms) => new Date(ms).toISOString();

// Monatsgewichte: konstante Grundlast, zwei Spitzenmonate (März 2,4-fach,
// September 1,6-fach).
const MONTHS = [
  { year: 2025, month: 11, weight: 1 }, // Dezember 2025
  { year: 2026, month: 0, weight: 1 },
  { year: 2026, month: 1, weight: 1 },
  { year: 2026, month: 2, weight: 2.4 },
  { year: 2026, month: 3, weight: 1 },
  { year: 2026, month: 4, weight: 1 },
  { year: 2026, month: 5, weight: 1 },
  { year: 2026, month: 6, weight: 1 },
  { year: 2026, month: 7, weight: 1 },
  { year: 2026, month: 8, weight: 1.6 },
  { year: 2026, month: 9, weight: 1 },
  { year: 2026, month: 10, weight: 1 },
];

// Verteilt n Ausführungen deterministisch nach Monatsgewicht auf die Monate
// (Hamilton-Verfahren), damit die Spitzen bei kleiner Stichprobe erhalten
// bleiben und nicht dem Zufall überlassen sind.
function allocateMonths(n) {
  const total = MONTHS.reduce((sum, m) => sum + m.weight, 0);
  const quotas = MONTHS.map((m) => (n * m.weight) / total);
  const counts = quotas.map(Math.floor);
  let rest = n - counts.reduce((a, b) => a + b, 0);
  const byRemainder = quotas
    .map((q, i) => ({ i, rem: q - Math.floor(q) + random() * 1e-6 }))
    .sort((a, b) => b.rem - a.rem);
  for (let k = 0; k < rest; k++) counts[byRemainder[k].i]++;
  return counts;
}

// Zufälliger Werktag im Monat, 07:00 bis 17:00 UTC, auf Sekunden gerundet.
function randomResolvedAt({ year, month }) {
  const days = [];
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const weekday = new Date(Date.UTC(year, month, d)).getUTCDay();
    if (weekday !== 0 && weekday !== 6) days.push(d);
  }
  const day = days[Math.floor(random() * days.length)];
  const offset = Math.floor(between(7 * HOUR, 17 * HOUR) / 1000) * 1000;
  return Date.UTC(year, month, day) + offset;
}

// ---------------------------------------------------------------------------
// Personen: acht erfundene, undurchsichtige Schlüssel. Sie haben die Form der
// späteren HMAC-SHA256-Werte (64 Hex-Zeichen), sind aber aus einem Fantasiewert
// abgeleitet und gehören zu keiner accountId. Bewusst nicht kürzer: 24 Hex-Zeichen
// sähen aus wie eine alte Atlassian accountId.
// ---------------------------------------------------------------------------
const TEAM = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'];
const ACTOR = {};
TEAM.forEach((slot, i) => {
  ACTOR[slot] = createHash('sha256').update(`vicari-demo-actor-${i + 1}`).digest('hex');
});
const ACTOR_CONSTANT = Object.fromEntries(TEAM.map((slot, i) => [ACTOR[slot], `ACTOR_${i + 1}`]));

// ---------------------------------------------------------------------------
// Laufzeit: Quantilsfunktion durch p50 / p75 / p90, log-linear interpoliert.
// ---------------------------------------------------------------------------
function sampleDuration([p50, p75, p90], u = random()) {
  const points = [
    [0, p50 * 0.04],
    [0.5, p50],
    [0.75, p75],
    [0.9, p90],
    [1, p90 * 3],
  ];
  for (let i = 1; i < points.length; i++) {
    const [u1, v1] = points[i];
    const [u0, v0] = points[i - 1];
    if (u <= u1) {
      const f = (u - u0) / (u1 - u0);
      return Math.exp(Math.log(v0) + f * (Math.log(v1) - Math.log(v0))) * DAY;
    }
  }
  return p90 * 3 * DAY;
}

// Anteil der Laufzeit, in dem der Vorgang noch niemandem gehört. Zweigipflig:
// 30 % ohne Wartezeit, 25 % fast vollständig unzugewiesen, 10 % wird erst beim
// Abschluss zugewiesen, der Rest liegt dazwischen (Median etwa 30 %).
function sampleUnassignedFraction() {
  const r = random();
  if (r < 0.3) return 0;
  if (r < 0.55) return between(0.85, 0.98);
  if (r < 0.65) return 1; // Assignee erst beim Abschluss
  return between(0.05, 0.6);
}

// Anzahl Umzuweisungen, wenn umgewiesen wird: 1: 70 %, 2: 20 %, 3: 5 %, 4+: 5 %.
function sampleReassignCount() {
  const r = random();
  if (r < 0.7) return 1;
  if (r < 0.9) return 2;
  if (r < 0.95) return 3;
  return 4 + Math.floor(random() * 2);
}

// Zeitpunkt einer Umzuweisung als Anteil der gehaltenen Spanne (vom ersten
// Halter bis zum Abschluss): 55 % in den ersten 10 %, 40 % im frühen bis
// mittleren Bereich, 5 % im letzten Viertel.
//
// Nachgeregelt in US-43. Die ursprüngliche Verteilung (20 % früh, 40 % Mitte,
// 40 % letztes Viertel) hob den Anteil "finaler Assignee ungleich längstem
// Halter" bei den umgewiesenen Ausführungen auf etwa 61 %, gemessen wurden 25
// bis 44 % (US-40). Eine Umzuweisung im letzten Viertel lässt dem neuen Halter
// weniger als ein Viertel der Zeit und erzeugt fast immer eine Abweichung. Dazu
// kommt: die Pflichtfälle rt-database-access (21 von 21) und rt-software-license
// (7 von 7) weichen konstruktionsbedingt immer ab. Sie machen gut ein Drittel
// aller Umzuweisungen aus und lassen sich nicht stellen. Die Verteilung der
// übrigen Prozesse muss deshalb deutlich früher liegen, damit der Gesamtwert
// im Korridor von 25 bis 45 % landet.
function sampleReassignFraction() {
  const r = random();
  if (r < 0.55) return between(0, 0.1);
  if (r < 0.95) return between(0.15, 0.4);
  return between(0.75, 1);
}

const roundToSecond = (ms) => Math.round(ms / 1000) * 1000;

// Baut die Zuweisungsintervalle aus Wechselpunkten. Jeder Punkt gilt ab seinem
// Zeitpunkt bis zum nächsten, der letzte bis resolvedAt. Intervalle sind damit
// lückenlos und überlappungsfrei. Nachbarn mit gleichem Halter werden verschmolzen.
function toIntervals(createdMs, resolvedMs, changes) {
  const intervals = [];
  changes.forEach((change, i) => {
    const from = createdMs + change.at;
    const to = i + 1 < changes.length ? createdMs + changes[i + 1].at : resolvedMs;
    const last = intervals[intervals.length - 1];
    if (last && last.actorId === change.actor) {
      last.to = iso(to);
    } else {
      intervals.push({ actorId: change.actor, from: iso(from), to: iso(to) });
    }
  });
  return intervals;
}

// ---------------------------------------------------------------------------
// Ausführungen
// ---------------------------------------------------------------------------
// Normalfall: Wartezeit, erster Halter, optional Umzuweisungen.
function buildOrdinary(spec, durationMs) {
  const unassigned = sampleUnassignedFraction();
  // Beim Abschluss zugewiesen: der Halter bekommt nur die letzten Minuten.
  const closeSlice = Math.max(1000, roundToSecond(Math.min(5 * MINUTE, durationMs * 0.05)));
  const firstAt = unassigned === 1 ? durationMs - closeSlice : roundToSecond(durationMs * unassigned);

  const holders = [pickWeighted(spec.weights)];
  const changes = firstAt > 0 ? [{ at: 0, actor: null }] : [];
  changes.push({ at: firstAt, actor: holders[0] });

  const reassigned = random() < spec.reassignRate;
  const remaining = durationMs - firstAt;
  // Umzuweisung braucht nach der ersten Zuweisung noch Luft bis zum Abschluss.
  if (reassigned && remaining > 10 * MINUTE) {
    const times = [];
    for (let k = sampleReassignCount(); k > 0; k--) {
      // Gerechnet ab der ersten Zuweisung: so liegt jeder Zeitpunkt hinter dem
      // ersten Halter und der Anteil trifft auch bei langer Wartezeit zu.
      times.push(roundToSecond(firstAt + remaining * sampleReassignFraction()));
    }
    times.sort((a, b) => a - b);
    let previous = firstAt;
    for (const at of times) {
      // Mindestens eine Minute je Intervall, sonst bleibt die Umzuweisung weg.
      if (at - previous < MINUTE || durationMs - at < MINUTE) continue;
      const next = pickWeighted(spec.weights, holders[holders.length - 1]);
      holders.push(next);
      changes.push({ at, actor: next });
      previous = at;
    }
  }
  return { changes, holders };
}

// Verstecktes Kopfmonopol: Die finalen Assignees rotieren gleichmässig durch
// den Pool. Der Hauptbearbeiter hält die Vorgänge bis kurz vor Schluss und
// reicht sie dann an den rotierenden Kollegen weiter.
function buildHidden(spec, durationMs, finalActor) {
  const unassigned = random() < 0.4 ? 0 : between(0.05, 0.5);
  const firstAt = roundToSecond(durationMs * unassigned);
  const changes = firstAt > 0 ? [{ at: 0, actor: null }] : [];
  changes.push({ at: firstAt, actor: spec.mainHolder });
  const holders = [spec.mainHolder];
  if (finalActor !== spec.mainHolder) {
    const tail = roundToSecond((durationMs - firstAt) * between(0.05, 0.2));
    changes.push({ at: durationMs - tail, actor: finalActor });
    holders.push(finalActor);
  }
  return { changes, holders };
}

// Zufällige Zusatzperson im Änderungsverlauf (kommentiert, Felder gepflegt),
// ohne dass sie den Vorgang je gehalten hat.
// Hauptbearbeiter mit Weitergabe: Er beginnt einen Teil der Vorgänge und reicht
// manche kurz vor Schluss weiter. Dadurch liegt sein Zeitanteil deutlich über
// seinem Anteil als finaler Assignee (volumenschwache Prozesse).
function buildDominant(spec, durationMs) {
  const unassigned = sampleUnassignedFraction();
  const firstAt = unassigned === 1 ? 0 : roundToSecond(durationMs * Math.min(unassigned, 0.5));
  const starter = random() < spec.dominant.share ? spec.dominant.actor : pickWeighted(spec.weights, spec.dominant.actor);
  const changes = firstAt > 0 ? [{ at: 0, actor: null }] : [];
  changes.push({ at: firstAt, actor: starter });
  const holders = [starter];
  if (starter === spec.dominant.actor && random() < spec.dominant.handoffRate) {
    const next = pickWeighted(spec.weights, starter);
    const tail = roundToSecond((durationMs - firstAt) * between(0.05, 0.2));
    changes.push({ at: durationMs - tail, actor: next });
    holders.push(next);
  }
  return { changes, holders };
}

function withChangelogExtras(holders, spec) {
  const actors = [...new Set(holders)];
  if (spec.extraActors && random() < 0.2) {
    const extra = pickWeighted(spec.extraActors);
    if (!actors.includes(extra)) actors.push(extra);
  }
  return actors;
}

function buildExecution(spec, ctx) {
  const resolvedMs = ctx.resolvedMs;

  // Sonderform: Ausführung durch einen App-Account. Der Halter ist null, es
  // gibt keinen Menschen im Verlauf (US-24 filtert App-Accounts heraus).
  if (ctx.automated) {
    const durationMs = roundToSecond(sampleDuration(spec.duration, ctx.u));
    const createdMs = resolvedMs - durationMs;
    return {
      createdAt: iso(createdMs),
      resolvedAt: iso(resolvedMs),
      assignments: [{ actorId: null, from: iso(createdMs), to: iso(resolvedMs) }],
      changelogActors: [],
      finalAssignee: null,
    };
  }

  // Prozess ohne jede Halterzeit: nie ein Assignee, nur Menschen im Verlauf.
  if (spec.neverAssigned) {
    const durationMs = roundToSecond(sampleDuration(spec.duration, ctx.u));
    const createdMs = resolvedMs - durationMs;
    const actors = [pickWeighted(spec.changelogWeights)];
    if (random() < 0.3) {
      const second = pickWeighted(spec.changelogWeights, actors[0]);
      actors.push(second);
    }
    return {
      createdAt: iso(createdMs),
      resolvedAt: iso(resolvedMs),
      assignments: [{ actorId: null, from: iso(createdMs), to: iso(resolvedMs) }],
      changelogActors: actors,
      finalAssignee: null,
    };
  }

  // Seltener Prozess: 10 bis 100 Tage, gleichverteilt.
  const durationMs = ctx.instant
    ? 0
    : roundToSecond(spec.rare ? between(10 * DAY, 100 * DAY) : sampleDuration(spec.duration, ctx.u));
  const createdMs = resolvedMs - durationMs;

  let built;
  if (ctx.instant) {
    // createdAt == resolvedAt: ein Intervall der Länge null, direkt zugewiesen.
    const holder = pickWeighted(spec.weights);
    built = { changes: [{ at: 0, actor: holder }], holders: [holder] };
  } else if (spec.mainHolder) {
    built = buildHidden(spec, durationMs, ctx.finalActor);
  } else if (spec.dominant) {
    built = buildDominant(spec, durationMs);
  } else if (spec.scripted) {
    built = spec.scripted(durationMs);
  } else {
    built = buildOrdinary(spec, durationMs);
  }

  const assignments = toIntervals(createdMs, resolvedMs, built.changes);
  const finalAssignee = assignments[assignments.length - 1].actorId;
  return {
    createdAt: iso(createdMs),
    resolvedAt: iso(resolvedMs),
    assignments,
    changelogActors: withChangelogExtras(built.holders, spec),
    finalAssignee,
  };
}

// ---------------------------------------------------------------------------
// Prozesse. Gewichte sind Anteile am ersten Halter, die Umzuweisung wählt aus
// denselben Gewichten ohne den aktuellen Halter.
// ---------------------------------------------------------------------------
const P = ACTOR;
const SPECS = [
  {
    // Pflichtfall 1: klares Kopfmonopol bei hohem Volumen.
    id: 'rt-vpn-access',
    label: 'VPN and remote access',
    count: 170,
    duration: [1, 5, 15],
    // US-43: 0,12 -> 0,06. Eine frühe Umzuweisung gibt dem neuen Halter den
    // Grossteil der Zeit. Bei 12 % fiel der Zeitanteil von ACTOR_1 unter 85 %.
    reassignRate: 0.06,
    weights: { [P.P1]: 0.91, [P.P2]: 0.05, [P.P3]: 0.015, [P.P4]: 0.015, [P.P5]: 0.01 },
    docs: [],
    deputyNamed: false,
    slaOrCompliance: false,
    impactOnFailure: 'medium',
  },
  {
    // Pflichtfall 4: gut abgesicherter Prozess, verteilt, frische Doku, Vertretung benannt.
    id: 'rt-password-reset',
    label: 'Password reset and account unlock',
    count: 130,
    duration: [1, 5, 15],
    reassignRate: 0.15,
    instantCount: 3,
    weights: {
      [P.P2]: 0.27, [P.P3]: 0.22, [P.P4]: 0.18, [P.P5]: 0.14, [P.P6]: 0.1, [P.P7]: 0.06, [P.P8]: 0.03,
    },
    extraActors: { [P.P2]: 1, [P.P3]: 1 },
    docs: [
      {
        id: 'doc-password-reset-runbook',
        lastModifiedAt: '2026-10-05T09:12:00.000Z',
        lastReviewedAt: '2026-10-05T09:12:00.000Z',
        hasOwner: true,
        inboundLinkCount: 7,
        executability: 'executable',
        linkBasis: 'requestTypeLink',
      },
    ],
    deputyNamed: true,
    slaOrCompliance: true,
    impactOnFailure: 'medium',
  },
  {
    // Störfall für den App-Account-Filter (US-24): überwiegend automatisch gelöst.
    id: 'rt-account-provisioning',
    label: 'Standard account provisioning',
    count: 70,
    duration: [1, 5, 15],
    // US-43: 0,15 -> 0,30, hält die Gesamtrate bei etwa 15 % (siehe rt-vpn-access).
    reassignRate: 0.3,
    automationShare: 0.8,
    weights: { [P.P3]: 0.3, [P.P4]: 0.25, [P.P5]: 0.15, [P.P2]: 0.3 },
    docs: [],
    deputyNamed: false,
    slaOrCompliance: false,
    impactOnFailure: 'low',
  },
  {
    // Pflichtfall 2: verstecktes Kopfmonopol (P3 hält die Zeit, die finalen
    // Assignees rotieren gleichmässig durch P3, P2, P4, P5).
    id: 'rt-database-access',
    label: 'Database access and permissions',
    count: 28,
    duration: [7, 25, 50],
    mainHolder: P.P3,
    rotation: [P.P3, P.P2, P.P4, P.P5],
    docs: [
      {
        id: 'doc-database-access',
        lastModifiedAt: '2025-08-14T13:40:00.000Z',
        lastReviewedAt: null,
        hasOwner: true,
        inboundLinkCount: 2,
        executability: 'partial',
        // US-43: war 'configured' (Stufe 3). US-18 setzt für den Hackathon nur
        // Stufe 1 und 2 um, die App kann Stufe 3 nicht erzeugen. Der unsichere
        // Fall bleibt damit in der Detailansicht (US-23) sichtbar.
        linkBasis: 'spaceAndTitleMatch',
      },
    ],
    deputyNamed: false,
    slaOrCompliance: true,
    impactOnFailure: 'high',
  },
  {
    // Pflichtfall 3: nie ein Assignee, nur Menschen im Änderungsverlauf.
    id: 'rt-employee-offboarding',
    label: 'Employee offboarding',
    count: 26,
    duration: [7, 25, 50],
    neverAssigned: true,
    changelogWeights: { [P.P6]: 0.6, [P.P7]: 0.25, [P.P8]: 0.15 },
    docs: [],
    deputyNamed: false,
    slaOrCompliance: false,
    impactOnFailure: 'medium',
  },
  {
    // Pflichtfall 6: Doku vorhanden, aber veraltet und nie überarbeitet.
    id: 'rt-software-license',
    label: 'Software license request',
    count: 30,
    duration: [7, 25, 50],
    // P4 beginnt 60 % der Vorgänge und gibt 40 % davon kurz vor Schluss weiter:
    // etwa 36 % als finaler Assignee, aber deutlich mehr Zeitanteil (kein Kopfmonopol).
    dominant: { actor: P.P4, share: 0.6, handoffRate: 0.4 },
    weights: { [P.P4]: 0.45, [P.P5]: 0.25, [P.P6]: 0.12, [P.P2]: 0.1, [P.P3]: 0.08 },
    docs: [
      {
        id: 'doc-software-license',
        lastModifiedAt: '2024-06-18T08:05:00.000Z',
        lastReviewedAt: null,
        hasOwner: false,
        inboundLinkCount: 1,
        executability: 'notes',
        linkBasis: 'spaceAndTitleMatch',
      },
    ],
    deputyNamed: false,
    slaOrCompliance: false,
    impactOnFailure: 'low',
  },
  {
    // Zweiter verteilter Prozess, ohne Doku.
    id: 'rt-hardware-request',
    label: 'Hardware request',
    count: 24,
    duration: [7, 25, 50],
    // US-43: 0,2 -> 0,3, hält die Gesamtrate bei etwa 15 % (siehe rt-vpn-access).
    reassignRate: 0.3,
    weights: { [P.P2]: 0.26, [P.P3]: 0.24, [P.P4]: 0.2, [P.P5]: 0.16, [P.P6]: 0.1, [P.P7]: 0.04 },
    // US-43: Doku ergänzt, damit die Absicherungsachse der Risiko-Matrix den Wert
    // 0,6 annimmt (Doku vorhanden, geprüft, mehrere Ausführende; nur teilweise
    // ausführbar, keine Vertretung). Vier von zehn Prozessen haben damit Doku,
    // die Obergrenze von 40 % ist erreicht.
    docs: [
      {
        id: 'doc-hardware-request',
        lastModifiedAt: '2026-03-09T10:20:00.000Z',
        lastReviewedAt: '2026-03-09T10:20:00.000Z',
        hasOwner: true,
        inboundLinkCount: 3,
        executability: 'partial',
        linkBasis: 'requestTypeLink',
      },
    ],
    deputyNamed: false,
    slaOrCompliance: false,
    impactOnFailure: 'low',
  },
  {
    // Pflichtfall 5: seltener Prozess mit Compliance-Bezug. Drei Ausführungen,
    // immer dieselbe Person, nie umgewiesen, keine Doku, keine Vertretung.
    id: 'rt-audit-evidence',
    label: 'Audit evidence request',
    count: 3,
    rare: true,
    reassignRate: 0,
    weights: { [P.P7]: 1 },
    docs: [],
    deputyNamed: false,
    slaOrCompliance: true,
    impactOnFailure: 'high',
  },
  {
    // Seltener Prozess ohne Compliance-Bezug: eine Ausführung, einmal umgewiesen.
    id: 'rt-legacy-system-access',
    label: 'Legacy system access',
    count: 1,
    rare: true,
    scripted: (durationMs) => {
      const firstAt = roundToSecond(durationMs * 0.1);
      // US-43: 0,55 -> 0,4. Bei 0,55 hielten beide Personen gleich lang (je 45 %),
      // "längster Halter" war Zufall. Jetzt hält der finale Assignee eindeutig am längsten.
      const secondAt = roundToSecond(durationMs * 0.4);
      return {
        changes: [
          { at: 0, actor: null },
          { at: firstAt, actor: P.P8 },
          { at: secondAt, actor: P.P5 },
        ],
        holders: [P.P8, P.P5],
      };
    },
    docs: [],
    deputyNamed: false,
    slaOrCompliance: false,
    impactOnFailure: 'low',
  },
  {
    // Prozess ohne Ausführung im Zeitfenster.
    id: 'rt-badge-reissue',
    label: 'Physical access badge',
    count: 0,
    docs: [],
    deputyNamed: false,
    slaOrCompliance: false,
    impactOnFailure: 'low',
  },
];

function buildProcess(spec) {
  // Auflösezeitpunkte: bei Prozessen mit mehr als zwölf Ausführungen nach
  // Monatsgewicht verteilt, sonst gleichverteilt über die Monate.
  const resolvedList = [];
  if (spec.count > 12) {
    allocateMonths(spec.count).forEach((n, i) => {
      for (let k = 0; k < n; k++) resolvedList.push(randomResolvedAt(MONTHS[i]));
    });
  } else {
    const months = shuffle(MONTHS.map((_, i) => i));
    for (let k = 0; k < spec.count; k++) resolvedList.push(randomResolvedAt(MONTHS[months[k]]));
  }

  const automatedCount = Math.round((spec.automationShare ?? 0) * spec.count);
  const automatedFlags = shuffle(resolvedList.map((_, i) => i < automatedCount));
  const instantFlags = shuffle(resolvedList.map((_, i) => i < (spec.instantCount ?? 0)));
  const rotation = spec.rotation ? shuffle(resolvedList.map((_, i) => spec.rotation[i % spec.rotation.length])) : [];

  // Geschichtete Quantile statt reinem Zufall: bei kleinen Stichproben treffen
  // die Perzentile die Vorgabe sonst nur grob.
  const quantiles = shuffle(resolvedList.map((_, i) => (i + random()) / resolvedList.length));

  const executions = resolvedList.map((resolvedMs, i) =>
    buildExecution(spec, {
      resolvedMs,
      u: quantiles[i],
      automated: automatedFlags[i],
      instant: instantFlags[i],
      finalActor: rotation[i],
    }),
  );

  return {
    id: spec.id,
    label: spec.label,
    executions,
    docs: spec.docs,
    deputyNamed: spec.deputyNamed,
    slaOrCompliance: spec.slaOrCompliance,
    impactOnFailure: spec.impactOnFailure,
    automationShare: spec.count === 0 ? 0 : automatedCount / spec.count,
  };
}

const processes = SPECS.map(buildProcess);

// Vorgangsnummern nach createdAt über alle Prozesse, wie ein Service Desk sie vergibt.
const everything = processes.flatMap((p) => p.executions).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
everything.forEach((execution, i) => {
  execution.id = `DESK-${1001 + i}`;
});
// Reihenfolge der Schlüssel im Ausgabeobjekt: id zuerst.
processes.forEach((p) => {
  p.executions = p.executions
    .map((e) => ({ id: e.id, createdAt: e.createdAt, resolvedAt: e.resolvedAt, assignments: e.assignments, changelogActors: e.changelogActors, finalAssignee: e.finalAssignee }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
});

// ---------------------------------------------------------------------------
// Ausgabe als JavaScript-Quelltext. Personen erscheinen als Konstanten
// ACTOR_1 bis ACTOR_8, Ausführungen stehen je eine pro Zeile.
// ---------------------------------------------------------------------------
const quote = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
function literal(value, indent = 0, compact = false) {
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'string') return ACTOR_CONSTANT[value] ?? quote(value);
  const pad = '  '.repeat(indent + 1);
  const closePad = '  '.repeat(indent);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    if (compact) return `[${value.map((v) => literal(v, 0, true)).join(', ')}]`;
    return `[\n${value.map((v) => pad + literal(v, indent + 1)).join(',\n')},\n${closePad}]`;
  }
  const entries = Object.entries(value);
  if (compact) return `{ ${entries.map(([k, v]) => `${k}: ${literal(v, 0, true)}`).join(', ')} }`;
  return `{\n${entries.map(([k, v]) => `${pad}${k}: ${literal(v, indent + 1)}`).join(',\n')},\n${closePad}}`;
}

function processSource(p) {
  const executions = p.executions.length === 0
    ? '[]'
    : `[\n${p.executions.map((e) => `        ${literal(e, 0, true)},`).join('\n')}\n      ]`;
  return [
    '    {',
    `      id: ${quote(p.id)},`,
    `      label: ${quote(p.label)},`,
    `      executions: ${executions},`,
    `      docs: ${literal(p.docs, 3)},`,
    `      deputyNamed: ${p.deputyNamed},`,
    `      slaOrCompliance: ${p.slaOrCompliance},`,
    `      impactOnFailure: ${quote(p.impactOnFailure)},`,
    `      automationShare: ${p.automationShare},`,
    '    },',
  ].join('\n');
}

const HEADER = `// Demo-Datensatz (US-16). Erzeugt von scripts/generate-demo-dataset.mjs, nicht von Hand ändern.
//
// Struktur: { processes: ProcessInput[], window: TimeWindow } nach src/model/types.ts,
// dieselbe Form, die die Datenbeschaffung (US-24, US-25) für den Live-Modus liefert.
// Die Rechenfunktion kennt keinen Unterschied zwischen Demo und Live.
//
// Die Jira Cloud REST API erlaubt kein Setzen des Erstellungsdatums, zwölf Monate
// Historie lassen sich also nicht durch Anlegen von Vorgängen erzeugen. Daher
// dieser mitgelieferte Datensatz. Er enthält keine echten Daten: Verteilungen
// folgen den Parametern aus US-40, die Personen sind erfundene Schlüssel.
//
// Zielbild: 8 Personen, 10 Prozesse, 12 Monate (Dezember 2025 bis November 2026).
//
// Die sechs Pflichtfälle sind bewusst konstruiert, nicht statistisch abgeleitet.
// Sie tragen die Demo und die Tests:
//
//   1. Klares Kopfmonopol bei hohem Volumen    rt-vpn-access
//      ACTOR_1 hält deutlich über 85 % der Bearbeitungszeit bei 170 Ausführungen.
//   2. Verstecktes Kopfmonopol                 rt-database-access
//      Die finalen Assignees rotieren gleichmässig (ACTOR_3, 2, 4, 5), ACTOR_3 hält
//      den Grossteil der Bearbeitungszeit. Passt zu Prüfbeispiel B in US-17.
//   3. Prozess ohne jede Halterzeit            rt-employee-offboarding
//      Kein Vorgang hatte je einen Assignee, nur der Änderungsverlauf nennt
//      Menschen. Löst Stufe 2 der Fallback-Leiter aus.
//   4. Gut abgesicherter Prozess               rt-password-reset
//      Verteilte Last, frische und geprüfte Doku, Vertretung benannt.
//   5. Seltener Prozess mit Compliance-Bezug   rt-audit-evidence
//      Drei Ausführungen, immer ACTOR_7, keine Doku, keine Vertretung.
//   6. Vorhandene, aber veraltete Doku         rt-software-license
//      Artikel seit 30 Monaten nicht angefasst, nie überarbeitet, ohne Besitzer.
//
// Weitere Eigenschaften, auf die sich Tests stützen:
//   - rt-account-provisioning wird zu 80 % von einem App-Account gelöst. Diese
//     Ausführungen haben nur Intervalle mit actorId null und keinen Menschen im
//     Änderungsverlauf (Filter aus US-24).
//   - rt-password-reset enthält drei Ausführungen mit createdAt == resolvedAt.
//   - rt-audit-evidence hat keine Umzuweisung, rt-badge-reissue keine Ausführung.
//   - Zuweisungen enthalten unzugewiesene Phasen (actorId null).
//   - Spitzenmonate nach resolvedAt: März 2026 (2,4-fach) und September 2026 (1,6-fach).
//   - Finaler Assignee ungleich längstem Halter: 5 bis 15 % aller Ausführungen und
//     25 bis 45 % der umgewiesenen Ausführungen (Korridore aus US-40, US-43).
//   - Doku-Verknüpfung nur auf Stufe 1 und 2 (requestTypeLink, spaceAndTitleMatch).
//     Stufe 3 (configured) setzt die App im Hackathon nicht um (US-18).
`;

const actorLines = TEAM.map((slot, i) => `const ACTOR_${i + 1} = ${quote(ACTOR[slot])};`).join('\n');
const source = `${HEADER}
// Erfundene, undurchsichtige Schlüssel. Keine Namen, keine accountIds.
${actorLines}

export const demoDataset = {
  window: ${literal(WINDOW, 1)},
  processes: [
${processes.map(processSource).join('\n')}
  ],
};
`;

writeFileSync(OUTPUT, source);
console.log(`Wrote ${OUTPUT.pathname}: ${processes.length} processes, ${everything.length} executions`);
