// Ausführungen aus Jira-Vorgängen und ihrem Changelog ableiten (US-24).
//
// Eingabe sind rohe Antworten der Jira Cloud REST API als gewöhnliche Objekte:
// ein Vorgang (`issue`, mit `fields`) und sein Changelog. Ausgabe ist ein
// `Execution`-Objekt nach src/model/types.ts, also genau die Form, die der
// Demo-Datensatz (src/demo/dataset.js) liefert und auf der die Rechenschicht
// beruht.
//
// Reine Funktionen: kein Netzzugriff, kein @forge/*-Import, kein Date.now(),
// keine Änderung an den übergebenen Objekten. Paginierung, Ratenbegrenzung,
// Authentifizierung und das Nachladen abgeschnittener Changelogs sind Sache der
// Datenbeschaffung und kommen nach dem Hackathon. Diese Schicht erkennt nur,
// dass ein Changelog abgeschnitten ist, und meldet es.
//
// Was diese Schicht verlässt, enthält keine accountId, keinen Anzeigenamen und
// keine E-Mail-Adresse. Personen sind ActorIds (siehe pseudonymize.js),
// App-Accounts erscheinen gar nicht als Person.
//
// Erwartete Eingabeformen (Auszug, alle weiteren Felder werden ignoriert):
//
//   issue = {
//     key: 'DESK-1',
//     fields: {
//       created: '2026-01-01T10:00:00.000+0100',
//       resolutiondate: '...' | null,
//       statuscategorychangedate: '...' | undefined,
//       status: { id: '10002', statusCategory: { key: 'done' } },
//       assignee: { accountId, accountType, displayName } | null,
//     },
//   }
//
//   changelog = { startAt, maxResults, total, histories: [...] }   // aus der Suche mit expand=changelog
//            | { startAt, maxResults, total, isLast, values: [...] } // aus /issue/{key}/changelog
//            | [...]                                                 // vom Aufrufer vollständig zusammengesetzt
//
//   history = {
//     id: '100',
//     created: '2026-01-02T09:00:00.000+0000',
//     author: { accountId, accountType: 'atlassian' | 'app' | 'customer', displayName } | undefined,
//     items: [{ field: 'assignee', fieldId: 'assignee', from: accountId | null, to: accountId | null }, ...],
//   }

import { createPseudonymizer } from './pseudonymize.js';

// Schlüssel der Jira-Statuskategorie "Erledigt".
export const DONE_CATEGORY_KEY = 'done';

// Herkunft von resolvedAt. Die Oberfläche und die Datenbeschaffung können
// daran sehen, wie belastbar das Laufzeitende ist.
//   statusChange              Wechsel in die Kategorie Erledigt, aus dem Changelog. Der Normalfall.
//   statusCategoryChangeDate  Feld statuscategorychangedate, wenn der Changelog keinen Wechsel zeigt.
//   resolutionDate            Resolution-Feld, letzter Rückfall.
//   windowEnd                 Vorgang war am Ende des Zeitfensters offen, Laufzeit bis window.to.
export const RESOLVED_AT_SOURCES = [
  'statusChange',
  'statusCategoryChangeDate',
  'resolutionDate',
  'windowEnd',
];

// Gründe, aus denen ein Vorgang keine Ausführung ergibt.
export const SKIP_CREATED_AFTER_WINDOW = 'createdAfterWindow';
export const SKIP_INVALID_CREATED = 'invalidCreated';
export const SKIP_NO_RESOLUTION_TIME = 'noResolutionTime';

// Accounttypen der Jira-API. Nur 'atlassian' ist ein Mensch im Team.
const ACCOUNT_TYPE_APP = 'app';
const ACCOUNT_TYPE_CUSTOMER = 'customer';

// ---------------------------------------------------------------------------
// Zeitstempel
// ---------------------------------------------------------------------------

// Jira liefert Offsets ohne Doppelpunkt, etwa "+0100". Date.parse versteht das
// in V8 zwar, die ECMAScript-Spezifikation garantiert es aber nur für "+01:00".
// Deshalb wird der Offset vor dem Parsen in die Normalform gebracht.
const OFFSET_WITHOUT_COLON = /([+-])(\d{2})(\d{2})$/;

// Liefert Millisekunden seit der Epoche in UTC, oder NaN bei unlesbarer Eingabe.
export function parseJiraTimestamp(value) {
  if (typeof value !== 'string' || value.length === 0) return NaN;
  return Date.parse(value.replace(OFFSET_WITHOUT_COLON, '$1$2:$3'));
}

// Gibt Millisekunden als ISO 8601 in UTC aus, wie im Demo-Datensatz.
function toIso(ms) {
  return new Date(ms).toISOString();
}

// ---------------------------------------------------------------------------
// Changelog lesen
// ---------------------------------------------------------------------------

// Liefert die Einträge des Changelogs, egal in welcher der drei Formen er kommt.
function historiesOf(changelog) {
  if (Array.isArray(changelog)) return changelog;
  if (changelog == null) return [];
  return changelog.histories ?? changelog.values ?? [];
}

// Ist der Changelog abgeschnitten? Die Suche mit expand=changelog liefert nur
// die ersten Einträge bis zu einer Obergrenze, der Rest muss über
// /issue/{key}/changelog nachgeladen werden. Erkennbar ist das an `total`,
// an `isLast` oder an einem Start nach dem ersten Eintrag. Ein vom Aufrufer
// zusammengesetztes Array gilt als vollständig.
export function isChangelogTruncated(changelog) {
  if (changelog == null || Array.isArray(changelog)) return false;
  const entries = historiesOf(changelog);
  if (typeof changelog.startAt === 'number' && changelog.startAt > 0) return true;
  if (changelog.isLast === false) return true;
  if (typeof changelog.total === 'number' && entries.length < changelog.total) return true;
  return false;
}

// Sortiert die Einträge aufsteigend nach Zeit. Die API garantiert keine
// Reihenfolge über beide Endpunkte hinweg. Bei gleicher Zeit entscheidet die
// numerische id, die Jira aufsteigend vergibt.
function sortedHistories(changelog) {
  return historiesOf(changelog)
    .map((history) => ({ history, at: parseJiraTimestamp(history.created) }))
    .filter((entry) => !Number.isNaN(entry.at))
    .sort((a, b) => a.at - b.at || Number(a.history.id ?? 0) - Number(b.history.id ?? 0));
}

// Alle Änderungen eines Feldes, in zeitlicher Reihenfolge, mit Autor.
function fieldChanges(histories, fieldName) {
  const changes = [];
  for (const { history, at } of histories) {
    for (const item of history.items ?? []) {
      if (item.fieldId === fieldName || item.field === fieldName) {
        changes.push({ at, from: item.from ?? null, to: item.to ?? null, author: history.author });
      }
    }
  }
  return changes;
}

// ---------------------------------------------------------------------------
// Accounts einordnen
// ---------------------------------------------------------------------------

// Sammelt die Accounttypen aller Benutzerobjekte, die im Vorgang vorkommen.
// Im Changelog steht bei Assignee-Wechseln nur die nackte accountId, der Typ
// steht nur an Benutzerobjekten (Autoren, aktueller Assignee, Ersteller,
// Melder). Was hier nicht auftaucht, muss der Aufrufer über `appAccountIds`
// mitgeben, sonst gilt der Account als Mensch.
function collectAccountTypes(issue, histories) {
  const types = new Map();
  const remember = (user) => {
    if (user && typeof user.accountId === 'string' && typeof user.accountType === 'string') {
      types.set(user.accountId, user.accountType);
    }
  };
  const fields = issue.fields ?? {};
  remember(fields.assignee);
  remember(fields.creator);
  remember(fields.reporter);
  for (const { history } of histories) remember(history.author);
  return types;
}

// Baut die Einordnung für einen Vorgang: wer ist App, wer ist Kunde.
function accountClassifier(issue, histories, appAccountIds) {
  const types = collectAccountTypes(issue, histories);
  const knownApps = new Set(appAccountIds ?? []);
  return {
    isApp: (accountId) => knownApps.has(accountId) || types.get(accountId) === ACCOUNT_TYPE_APP,
    isCustomer: (accountId) => types.get(accountId) === ACCOUNT_TYPE_CUSTOMER,
  };
}

// ---------------------------------------------------------------------------
// Laufzeitende bestimmen
// ---------------------------------------------------------------------------

// Kategorie eines Status nach der übergebenen Zuordnung statusId -> Kategorie.
// Die Zuordnung kommt aus /rest/api/3/status und wird vom Aufrufer gereicht.
// Ein unbekannter Status gilt nicht als erledigt.
function categoryOf(statusId, statusCategories) {
  if (statusId == null) return undefined;
  if (statusCategories instanceof Map) return statusCategories.get(String(statusId));
  return statusCategories?.[String(statusId)];
}

// Bestimmt, ob der Vorgang am Ende des Zeitfensters erledigt war, und wann er
// in die Kategorie Erledigt gewechselt ist. Grundlage ist der Statusverlauf im
// Changelog, nicht das Resolution-Feld: In einer gemessenen Instanz waren 127
// von 490 erledigten Vorgängen ohne Resolution-Datum (US-24).
//
// Der Verlauf wird bis window.to nachgespielt. Ein Vorgang, der erst nach dem
// Fenster erledigt oder nach dem Fenster wieder geöffnet wurde, wird so
// bewertet, wie er am Fensterende stand.
function resolveEnd(issue, statusChanges, windowEndMs, statusCategories) {
  const fields = issue.fields ?? {};
  const currentIsDone =
    fields.status?.statusCategory?.key === DONE_CATEGORY_KEY ||
    categoryOf(fields.status?.id, statusCategories) === DONE_CATEGORY_KEY;

  if (statusChanges.length > 0) {
    // Startstatus ist das `from` des ersten Wechsels, wie beim Assignee.
    let done = categoryOf(statusChanges[0].from, statusCategories) === DONE_CATEGORY_KEY;
    let doneSince = null;
    let doneBy = undefined;
    for (const change of statusChanges) {
      if (change.at > windowEndMs) break;
      const nowDone = categoryOf(change.to, statusCategories) === DONE_CATEGORY_KEY;
      if (nowDone && !done) {
        doneSince = change.at;
        doneBy = change.author;
      }
      done = nowDone;
    }
    if (done && doneSince !== null) {
      return { resolvedMs: doneSince, source: 'statusChange', resolver: doneBy };
    }
    if (!done) return { resolvedMs: null, source: 'windowEnd' };
    // Schon beim Anlegen erledigt und seither nie gewechselt: kein Zeitpunkt im
    // Verlauf, weiter mit den Rückfallfeldern.
  } else if (!currentIsDone) {
    return { resolvedMs: null, source: 'windowEnd' };
  }

  // Rückfälle, wenn der Changelog keinen Wechsel nach Erledigt zeigt. Liegt der
  // Zeitpunkt nach dem Fenster, war der Vorgang am Fensterende noch offen.
  const fallbacks = [
    ['statusCategoryChangeDate', fields.statuscategorychangedate],
    ['resolutionDate', fields.resolutiondate],
  ];
  for (const [source, value] of fallbacks) {
    const ms = parseJiraTimestamp(value);
    if (Number.isNaN(ms)) continue;
    if (ms > windowEndMs) return { resolvedMs: null, source: 'windowEnd' };
    return { resolvedMs: ms, source, resolver: undefined };
  }
  return { resolvedMs: null, source: null };
}

// ---------------------------------------------------------------------------
// Zuweisungsintervalle
// ---------------------------------------------------------------------------

// Leitet die Intervalle aus den Assignee-Wechseln ab. Arbeitet noch mit rohen
// accountIds, die Abbildung auf ActorIds passiert danach.
//
//   1. Startzustand: das `from` des ersten Assignee-Wechsels. Gibt es keinen
//      Wechsel, galt der heutige Assignee über die ganze Laufzeit.
//   2. Jeder Wechsel schliesst das laufende Intervall und öffnet das nächste.
//   3. Das letzte Intervall endet bei endMs.
//   4. Unzugewiesene Phasen bleiben als Intervall mit `null` erhalten.
//
// Wechsel nach endMs zählen nicht, liefern aber über Regel 1 trotzdem den
// richtigen Startzustand. Wechsel vor createdAt (Uhrenversatz) werden auf
// createdAt gezogen.
function rawIntervals(assigneeChanges, currentAssigneeId, startMs, endMs) {
  let holder = assigneeChanges.length > 0 ? assigneeChanges[0].from : currentAssigneeId;
  let cursor = startMs;
  const intervals = [];

  for (const change of assigneeChanges) {
    if (change.at > endMs) break;
    const at = Math.max(change.at, startMs);
    if (at > cursor) {
      intervals.push({ holder, from: cursor, to: at });
      cursor = at;
    }
    holder = change.to;
  }

  if (endMs > cursor) {
    intervals.push({ holder, from: cursor, to: endMs });
  } else if (intervals.length === 0) {
    // Laufzeit null: genau ein Intervall der Länge null mit dem Halter in
    // diesem Moment. So sieht es auch im Demo-Datensatz aus, und die
    // Rechenschicht nutzt dann finalAssignee.
    intervals.push({ holder, from: startMs, to: endMs });
  }
  return intervals;
}

// Fasst aufeinanderfolgende Intervalle mit demselben Halter zusammen. Nötig,
// weil App-Accounts und unzugewiesene Phasen beide auf null abgebildet werden:
// "App, dann niemand" ist für die Rechenschicht ein einziges null-Intervall.
function mergeAdjacent(intervals) {
  const merged = [];
  for (const interval of intervals) {
    const last = merged[merged.length - 1];
    if (last && last.actorId === interval.actorId && last.to === interval.from) {
      last.to = interval.to;
    } else {
      merged.push({ ...interval });
    }
  }
  return merged;
}

// ---------------------------------------------------------------------------
// Hauptfunktion
// ---------------------------------------------------------------------------

/**
 * Leitet aus einem Vorgang und seinem Changelog eine Ausführung ab.
 *
 * Parameter:
 *   issue      roher Jira-Vorgang (siehe Kopf der Datei)
 *   changelog  roher Changelog in einer der drei Formen
 *   window     TimeWindow nach src/model/types.ts
 *   options    {
 *                salt:             Salt der Installation für die Pseudonymisierung, Pflicht
 *                statusCategories: Map oder Objekt statusId -> Kategorieschlüssel ('new', 'indeterminate', 'done')
 *                appAccountIds:    optionale Liste von accountIds, die als App-Account gelten
 *                pseudonymize:     optional, eine Funktion aus createPseudonymizer, um sie über viele Vorgänge zu teilen
 *              }
 *
 * Rückgabe:
 *   {
 *     execution:          Execution oder null, wenn der Vorgang keine Ausführung ergibt
 *     skipped:            Grund, wenn execution null ist, sonst null
 *     open:               true, wenn der Vorgang am Fensterende nicht erledigt war
 *     resolvedAtSource:   siehe RESOLVED_AT_SOURCES
 *     resolvedByApp:      true, wenn ein App-Account den Wechsel nach Erledigt ausgelöst hat
 *     changelogTruncated: true, wenn der Changelog unvollständig ist und nachgeladen werden muss
 *   }
 *
 * Die Kennzeichen stehen bewusst neben der Execution und nicht in ihr: Die
 * Execution hat genau die Form des Vertrags.
 */
export function deriveExecution(issue, changelog, window, options = {}) {
  const pseudonymize = options.pseudonymize ?? createPseudonymizer(options.salt);
  const changelogTruncated = isChangelogTruncated(changelog);
  const fields = issue.fields ?? {};

  const base = {
    execution: null,
    skipped: null,
    open: false,
    resolvedAtSource: null,
    resolvedByApp: false,
    changelogTruncated,
  };

  const createdMs = parseJiraTimestamp(fields.created);
  const windowEndMs = parseJiraTimestamp(window.to);
  if (Number.isNaN(createdMs)) return { ...base, skipped: SKIP_INVALID_CREATED };
  if (createdMs > windowEndMs) return { ...base, skipped: SKIP_CREATED_AFTER_WINDOW };

  const histories = sortedHistories(changelog);
  const accounts = accountClassifier(issue, histories, options.appAccountIds);

  // Laufzeitende: Wechsel nach Erledigt, sonst Rückfallfelder, sonst Fensterende.
  const end = resolveEnd(issue, fieldChanges(histories, 'status'), windowEndMs, options.statusCategories);
  if (end.source === null) return { ...base, skipped: SKIP_NO_RESOLUTION_TIME };
  const open = end.resolvedMs === null;
  // Ein Wechsel nach Erledigt vor dem Anlegen ist ein Uhrenversatz, keine
  // negative Laufzeit.
  const endMs = open ? windowEndMs : Math.max(end.resolvedMs, createdMs);

  // Abbildung accountId -> ActorId. App-Accounts werden zu null: Sie halten
  // den Vorgang, aber sie sind keine Person, an der Wissen hängt.
  const toActorId = (accountId) => {
    if (accountId == null || accounts.isApp(accountId)) return null;
    return pseudonymize(accountId);
  };

  const assigneeChanges = fieldChanges(histories, 'assignee');
  const intervals = rawIntervals(
    assigneeChanges,
    fields.assignee?.accountId ?? null,
    createdMs,
    endMs,
  ).map((interval) => ({
    actorId: toActorId(interval.holder),
    from: toIso(interval.from),
    to: toIso(interval.to),
  }));
  const assignments = mergeAdjacent(intervals);

  // Wie viel Laufzeit hielt ein App-Account?
  //
  // `resolvedByApp` allein genuegt nicht: es misst, wer den Wechsel nach
  // Erledigt ausgeloest hat, also genau die Lesart, die dieses Produkt der
  // Assignee-Sicht vorwirft. Ein Agent kann die Arbeit halten, waehrend ein
  // Mensch abschliesst, und dann waere die Automation unsichtbar.
  //
  // Gerechnet wird auf den Rohintervallen, vor dem Herausfiltern der
  // App-Accounts: danach sind sie nicht mehr da.
  let appHeldMs = 0;
  let heldMs = 0;
  for (const interval of rawIntervals(
    assigneeChanges,
    fields.assignee?.accountId ?? null,
    createdMs,
    endMs,
  )) {
    const span = Math.max(0, interval.to - interval.from);
    if (interval.holder == null) continue;
    heldMs += span;
    if (accounts.isApp(interval.holder)) appHeldMs += span;
  }

  // Alle Menschen, die bis zum Laufzeitende etwas am Vorgang geändert haben,
  // in der Reihenfolge ihres ersten Auftretens. App-Accounts fallen heraus.
  // JSM-Kunden ebenso: Sie sind Anfragende, keine Ausführenden, und würden
  // sonst jeden Prozess breit verteilt aussehen lassen.
  const changelogActors = [];
  for (const { history, at } of histories) {
    if (at > endMs) break;
    const accountId = history.author?.accountId;
    if (typeof accountId !== 'string') continue;
    if (accounts.isApp(accountId) || accounts.isCustomer(accountId)) continue;
    const actorId = pseudonymize(accountId);
    if (!changelogActors.includes(actorId)) changelogActors.push(actorId);
  }

  const resolverId = end.resolver?.accountId;

  return {
    ...base,
    open,
    resolvedAtSource: end.source,
    resolvedByApp: !open && typeof resolverId === 'string' && accounts.isApp(resolverId),
    appHeldMs,
    heldMs,
    execution: {
      id: String(issue.key ?? issue.id),
      createdAt: toIso(createdMs),
      resolvedAt: toIso(endMs),
      assignments,
      changelogActors,
      finalAssignee: assignments[assignments.length - 1].actorId,
    },
  };
}

// ---------------------------------------------------------------------------
// Über alle Vorgänge eines Request Types
// ---------------------------------------------------------------------------

// Anteil der von App-Accounts erledigten Ausführungen an allen im Fenster
// erledigten Ausführungen, 0..1. Offene Vorgänge zählen nicht mit, sie hat noch
// niemand erledigt. Ohne erledigte Ausführung ist der Anteil 0, wie im
// Demo-Datensatz bei einem Prozess ohne Ausführungen.
//
// Eingabe sind die Ergebnisse von deriveExecution.
/**
 * Der Anteil der Haltezeit, den App-Accounts hielten.
 *
 * Neben `computeAutomationShare` und nicht an seiner Stelle. Die beiden messen
 * verschiedene Dinge, und das Abnahmekriterium aus US-24 definiert
 * `automationShare` als Anteil der **app-geloesten** Ausfuehrungen. Das bleibt
 * so, auch wenn die andere Zahl die bessere ist: ein Abnahmekriterium
 * stillschweigend umzudeuten, weil die neue Lesart besser gefaellt, ist genau
 * die Sorte Verschiebung, die niemand spaeter nachvollziehen kann.
 *
 * Diese Groesse beantwortet die andere Frage: wie viel Arbeit hielt die
 * Automation? Ein Agent kann einen Vorgang die ganze Zeit halten, waehrend ein
 * Mensch ihn abschliesst. Dann ist die app-geloeste Quote null, obwohl die
 * Maschine die Arbeit gemacht hat. Die Oberflaeche zeigt deshalb diese Zahl:
 * es ist dieselbe Groesse, mit der das Produkt auch die Konzentration misst,
 * naemlich gehaltene Zeit und nicht der Abschluss.
 *
 * Null heisst "nichts gemessen" und nicht "keine Automation".
 */
export function computeAutomationHeldShare(derivations, window) {
  const from = parseJiraTimestamp(window.from);
  const to = parseJiraTimestamp(window.to);
  let appHeld = 0;
  let held = 0;
  for (const derivation of derivations) {
    if (derivation.execution === null || derivation.open) continue;
    const resolvedMs = Date.parse(derivation.execution.resolvedAt);
    if (resolvedMs < from || resolvedMs > to) continue;
    appHeld += derivation.appHeldMs ?? 0;
    held += derivation.heldMs ?? 0;
  }
  return held === 0 ? 0 : appHeld / held;
}

export function computeAutomationShare(derivations, window) {
  const from = parseJiraTimestamp(window.from);
  const to = parseJiraTimestamp(window.to);
  let resolved = 0;
  let byApp = 0;
  for (const derivation of derivations) {
    if (derivation.execution === null || derivation.open) continue;
    const resolvedMs = Date.parse(derivation.execution.resolvedAt);
    if (resolvedMs < from || resolvedMs > to) continue;
    resolved += 1;
    if (derivation.resolvedByApp) byApp += 1;
  }
  return resolved === 0 ? 0 : byApp / resolved;
}

/**
 * Leitet alle Ausführungen eines Request Types ab.
 *
 * Eingabe: Liste von { issue, changelog }, Zeitfenster, Optionen wie bei
 * deriveExecution. Ein Pseudonymisierer wird einmal angelegt und geteilt.
 *
 * Rückgabe:
 *   {
 *     executions:          Execution[] für ProcessInput.executions
 *     automationShare:     für ProcessInput.automationShare
 *     truncatedIssueIds:   Vorgänge, deren Changelog nachgeladen werden muss
 *     openIssueIds:        Vorgänge, die am Fensterende offen waren (siehe Pull Request zu US-24)
 *     skipped:             [{ id, reason }]
 *   }
 *
 * Ist die Liste der abgeschnittenen Vorgänge nicht leer, ist das Ergebnis
 * vorläufig. Die Datenbeschaffung muss dann nachladen und erneut ableiten.
 */
export function deriveRequestTypeExecutions(items, window, options = {}) {
  const pseudonymize = options.pseudonymize ?? createPseudonymizer(options.salt);
  const derivations = items.map(({ issue, changelog }) => ({
    id: String(issue.key ?? issue.id),
    ...deriveExecution(issue, changelog, window, { ...options, pseudonymize }),
  }));

  return {
    executions: derivations.filter((d) => d.execution !== null).map((d) => d.execution),
    automationShare: computeAutomationShare(derivations, window),
    automationHeldShare: computeAutomationHeldShare(derivations, window),
    truncatedIssueIds: derivations.filter((d) => d.changelogTruncated).map((d) => d.id),
    openIssueIds: derivations.filter((d) => d.execution !== null && d.open).map((d) => d.id),
    skipped: derivations.filter((d) => d.skipped !== null).map((d) => ({ id: d.id, reason: d.skipped })),
  };
}
