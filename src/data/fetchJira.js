// Datenbeschaffung aus Jira für US-24.
//
// Diese Datei enthält keinen `@forge/*`-Import. Sie bekommt eine Funktion
// `request` übergeben und ist damit ohne Jira-Instanz testbar, genau wie
// `src/scoring/` und `src/data/deriveExecution.js`. Der Forge-Adapter sitzt
// in `src/data/forgeRequest.js` und ist die einzige Stelle mit Plattformbezug.
//
// Die Ableitung der Intervalle steht nicht hier, sondern in
// `deriveExecution.js`. Diese Datei beschafft nur Rohdaten und entscheidet,
// wann ein Changelog nachgeladen werden muss.

import { deriveRequestTypeExecutions, isChangelogTruncated } from './deriveExecution.js';

// Die Suche mit `expand=changelog` liefert nur die neuesten Einträge und sagt
// nicht, wie viele es insgesamt gibt: keine `total`, kein `isLast`. Damit
// greift `isChangelogTruncated` nicht, und ein abgeschnittener Verlauf würde
// stillschweigend verrechnet. Das ist der Fehler, den US-24 ausdrücklich
// ausschliesst.
//
// Deshalb diese Heuristik: ab dieser Anzahl Einträge gilt der Verlauf als
// verdächtig und wird über `/issue/{key}/changelog` vollständig nachgeladen.
// Lieber ein überflüssiger Aufruf als eine falsche Konzentrationszahl.
export const CHANGELOG_EXPAND_SUSPECT_AT = 100;

// Jira beantwortet eine Suchseite mit höchstens so vielen Vorgängen. Der Wert
// ist eine Obergrenze, die API darf weniger liefern.
export const SEARCH_PAGE_SIZE = 100;

// Die Felder, die das Modell braucht. Ohne diese Liste liefert die Suche nur
// Vorgangs-IDs: `fields` hat als Standardwert `id`, anders als beim Lesen
// eines einzelnen Vorgangs.
export const REQUIRED_FIELDS = ['created', 'resolutiondate', 'assignee', 'status', 'issuetype'];

// Ein Konto, das keine Person im Team ist. Jira kennzeichnet das über
// `accountType`. Hier steht nur `app`: Automation, Integrationen und Agenten
// laufen darunter.
//
// `customer` gehoerte nicht hierher und stand hier faelschlich: ein Kunde in
// JSM ist ein Mensch. Ihn als Automation zu zaehlen haette seinen Anteil aus
// der Konzentration genommen und als Automationsanteil ausgewiesen, also
// einen Menschen als Maschine gemeldet.
export const APP_ACCOUNT_TYPES = ['app'];

export class JiraRequestError extends Error {
  constructor(message, { status = null, path = null } = {}) {
    super(message);
    this.name = 'JiraRequestError';
    this.status = status;
    this.path = path;
  }
}

// --- Hilfen ----------------------------------------------------------------

function quoteJql(value) {
  // JQL kennt kein Escaping über Parameter. Anführungszeichen und Backslashes
  // müssen maskiert werden, sonst lässt sich über einen Projektschlüssel die
  // Abfrage umschreiben.
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function jqlDate(iso) {
  // JQL vergleicht Datumsangaben in der Form "yyyy-MM-dd HH:mm" und rechnet
  // sie in der Zeitzone des Nutzers aus. Deshalb wird das Fenster hier
  // grosszügig gewählt und die genaue Grenze erst in der Ableitung gezogen,
  // die mit UTC-Zeitstempeln rechnet.
  return new Date(iso).toISOString().slice(0, 10);
}

// --- Einzelne Abrufe -------------------------------------------------------

// Statuskategorien, damit das Laufzeitende aus dem Statuswechsel bestimmt
// werden kann statt aus dem Resolution-Feld. US-24: in einer gemessenen
// Instanz hatten 127 von 490 erledigten Vorgängen kein Resolution-Datum.
export async function fetchStatusCategories({ request }) {
  const statuses = await request('/rest/api/3/status');
  const map = {};
  for (const status of statuses ?? []) {
    const key = status?.statusCategory?.key;
    if (status?.id != null && key) map[String(status.id)] = key;
  }
  return map;
}

// Die Feld-ID des Request Types. Sie ist je Instanz verschieden, darf also
// nicht fest verdrahtet werden. Gibt es sie nicht, ist das Projekt kein
// Service-Projekt, und der Aufrufer fällt auf den Vorgangstyp zurück.
export async function findRequestTypeFieldId({ request }) {
  const fields = await request('/rest/api/3/field');
  const match = (fields ?? []).find(
    (f) => f?.schema?.custom === 'com.atlassian.servicedesk:vp-origin' || f?.name === 'Request Type',
  );
  return match?.id ?? null;
}

// Eine Seite der Suche. Gibt die Vorgänge und das Token der nächsten Seite
// zurück. Auf der letzten Seite fehlt `nextPageToken` in der Antwort.
export async function searchPage({ request, jql, fields, pageToken = null }) {
  const params = new URLSearchParams({
    jql,
    maxResults: String(SEARCH_PAGE_SIZE),
    fields: fields.join(','),
    expand: 'changelog',
  });
  if (pageToken) params.set('nextPageToken', pageToken);
  const body = await request(`/rest/api/3/search/jql?${params.toString()}`);
  return { issues: body?.issues ?? [], nextPageToken: body?.nextPageToken ?? null };
}

// Der vollständige Changelog eines Vorgangs, über alle Seiten. Dieser
// Endpunkt meldet `isLast` und `total` ehrlich, anders als der Verlauf aus
// der Suche.
export async function fetchChangelog({ request, issueKey }) {
  const histories = [];
  let startAt = 0;
  for (;;) {
    const page = await request(
      `/rest/api/3/issue/${encodeURIComponent(issueKey)}/changelog?startAt=${startAt}&maxResults=100`,
    );
    const values = page?.values ?? page?.histories ?? [];
    histories.push(...values);
    const isLast = page?.isLast === true || values.length === 0;
    const total = typeof page?.total === 'number' ? page.total : null;
    if (isLast || (total !== null && histories.length >= total)) break;
    startAt += values.length;
    // Schutz gegen eine Antwort, die weder `isLast` noch Fortschritt liefert.
    if (values.length === 0) break;
  }
  // Als Array übergeben gilt der Verlauf in `deriveExecution` als vollständig,
  // und genau das ist er hier.
  return histories;
}

// Gilt der aus der Suche mitgelieferte Verlauf als verdächtig? Siehe die
// Begründung bei CHANGELOG_EXPAND_SUSPECT_AT.
export function changelogNeedsRefetch(changelog, suspectAt = CHANGELOG_EXPAND_SUSPECT_AT) {
  if (changelog == null) return false;
  if (isChangelogTruncated(changelog)) return true;
  const entries = Array.isArray(changelog) ? changelog : (changelog.histories ?? changelog.values ?? []);
  return entries.length >= suspectAt;
}

// --- Der ganze Lauf --------------------------------------------------------

// Holt alle Vorgänge eines Projekts im Fenster, gruppiert sie nach Prozess
// und übergibt jede Gruppe an die Ableitung aus US-24.
//
// Rückgabe:
//   {
//     processes:   [{ processId, label, executions, automationShare, skipped, openIssueIds }]
//     diagnostics: { issueCount, refetchedChangelogs, requestTypeFieldId, groupedBy, pages }
//   }
//
// `diagnostics` ist nicht Beiwerk: die Oberfläche muss sagen können, worauf
// eine Zahl beruht, und ein Lauf ohne Request Types ist ein Befund, kein
// Fehler.
export async function fetchProcessInputs({
  request,
  projectKey,
  window,
  salt,
  suspectAt = CHANGELOG_EXPAND_SUSPECT_AT,
  onProgress = null,
}) {
  if (!projectKey) throw new JiraRequestError('No project key given');
  if (!window?.from || !window?.to) throw new JiraRequestError('No measurement window given');

  const [statusCategories, requestTypeFieldId] = await Promise.all([
    fetchStatusCategories({ request }),
    findRequestTypeFieldId({ request }),
  ]);

  const fields = [...REQUIRED_FIELDS];
  if (requestTypeFieldId) fields.push(requestTypeFieldId);

  // Vorgänge, die im Fenster erstellt wurden oder darin noch liefen. Offene
  // Vorgänge gehören dazu: ihre Laufzeit endet am Fensterende, nicht heute.
  const jql =
    `project = ${quoteJql(projectKey)} AND created <= ${jqlDate(window.to)} ` +
    `AND (resolved >= ${jqlDate(window.from)} OR resolved IS EMPTY) ` +
    `ORDER BY created ASC`;

  const items = [];
  let pageToken = null;
  let pages = 0;
  let refetchedChangelogs = 0;

  for (;;) {
    const { issues, nextPageToken } = await searchPage({ request, jql, fields, pageToken });
    pages += 1;
    for (const issue of issues) {
      let changelog = issue.changelog ?? null;
      if (changelogNeedsRefetch(changelog, suspectAt)) {
        changelog = await fetchChangelog({ request, issueKey: issue.key ?? issue.id });
        refetchedChangelogs += 1;
      }
      items.push({ issue, changelog });
    }
    if (onProgress) onProgress({ pages, issueCount: items.length, refetchedChangelogs });
    if (!nextPageToken) break;
    pageToken = nextPageToken;
  }

  // Gruppierung. Der Request Type ist die fachlich richtige Einheit: ein
  // Serviceprozess. Fehlt er, ist das Projekt kein Service-Projekt, und der
  // Vorgangstyp ist die nächstbeste Einheit. Welche es war, steht in
  // `groupedBy`, damit die Oberfläche es benennen kann.
  // Welche Kontotypen ueberhaupt vorkommen.
  //
  // Die Liste der Nicht-Personen oben ist eine Annahme ueber Jira, und
  // Annahmen ueber fremde Systeme gehoeren gemessen. Taucht hier ein Typ auf,
  // den die App nicht kennt, zaehlt sie ihn als Person, und ein Agent saehe
  // aus wie ein Mensch mit einem Kopfmonopol. Die Zahl steht deshalb in den
  // Diagnosedaten und damit auf der Seite.
  const accountTypes = {};
  let unassigned = 0;
  // Nur vorhandene Konten zaehlen. Ein fehlender Bearbeiter ist kein
  // unbekannter Kontotyp, sondern ein unzugewiesener Vorgang, und den als
  // "unknown" zu fuehren liest sich wie ein Konto, das die App nicht
  // einordnen kann. Das ist ein Befund fuer sich und steht getrennt.
  const seen = (account) => {
    if (!account) {
      unassigned += 1;
      return;
    }
    const key = account.accountType ?? 'no account type';
    accountTypes[key] = (accountTypes[key] ?? 0) + 1;
  };
  for (const { issue, changelog } of items) {
    seen(issue.fields?.assignee);
    const histories = Array.isArray(changelog)
      ? changelog
      : (changelog?.histories ?? changelog?.values ?? []);
    for (const history of histories) seen(history?.author);
  }

  const groupedBy = requestTypeFieldId ? 'requestType' : 'issueType';
  const groups = new Map();
  for (const item of items) {
    const raw = requestTypeFieldId ? item.issue.fields?.[requestTypeFieldId] : null;
    const id = raw?.requestType?.id ?? raw?.id ?? item.issue.fields?.issuetype?.id ?? 'unknown';
    const label =
      raw?.requestType?.name ?? raw?.name ?? item.issue.fields?.issuetype?.name ?? 'Unknown';
    const key = String(id);
    if (!groups.has(key)) groups.set(key, { processId: key, label, items: [] });
    groups.get(key).items.push(item);
  }

  const processes = [...groups.values()].map((group) => {
    const derived = deriveRequestTypeExecutions(group.items, window, {
      salt,
      statusCategories,
      appAccountTypes: APP_ACCOUNT_TYPES,
    });
    return {
      processId: group.processId,
      label: group.label,
      executions: derived.executions,
      automationShare: derived.automationShare,
      automationHeldShare: derived.automationHeldShare,
      openIssueIds: derived.openIssueIds,
      skipped: derived.skipped,
      // Nach dem Nachladen darf hier nichts mehr offen sein. Steht hier
      // trotzdem etwas, ist das Ergebnis vorläufig und muss es auch sagen.
      stillTruncated: derived.truncatedIssueIds,
    };
  });

  return {
    processes,
    diagnostics: {
      issueCount: items.length,
      pages,
      refetchedChangelogs,
      requestTypeFieldId,
      groupedBy,
      accountTypes,
      appAccountTypes: APP_ACCOUNT_TYPES,
      unassignedActors: unassigned,
      statusCategoryCount: Object.keys(statusCategories).length,
    },
  };
}
