// Tests für die Jira-Beschaffung (US-24).
//
// Kein Netz, keine Jira-Instanz: `request` ist eine Funktion, die der Test
// stellt und die aufgezeichneten Antworten liefert. Geprüft wird, was an der
// Beschaffung schiefgehen kann, nicht noch einmal die Ableitung der
// Intervalle. Die hat eigene Tests in data-execution.test.mjs.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  APP_ACCOUNT_TYPES,
  CHANGELOG_EXPAND_SUSPECT_AT,
  REQUIRED_FIELDS,
  changelogNeedsRefetch,
  fetchChangelog,
  fetchProcessInputs,
  fetchStatusCategories,
  findRequestTypeFieldId,
  searchPage,
} from '../src/data/fetchJira.js';

const WINDOW = { from: '2026-01-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' };
const SALT = 'test-salt-us-24-fetch';

const STATUS_RESPONSE = [
  { id: '1', statusCategory: { key: 'new' } },
  { id: '3', statusCategory: { key: 'indeterminate' } },
  { id: '10002', statusCategory: { key: 'done' } },
];

const REQUEST_TYPE_FIELD = {
  id: 'customfield_10010',
  name: 'Request Type',
  schema: { custom: 'com.atlassian.servicedesk:vp-origin' },
};

// Baut eine request-Funktion aus einer Tabelle von Teilpfaden auf Antworten
// und zeichnet auf, was aufgerufen wurde.
function fakeRequest(routes) {
  const calls = [];
  const request = async (path) => {
    calls.push(path);
    for (const [fragment, value] of routes) {
      if (path.includes(fragment)) {
        return typeof value === 'function' ? value(path) : value;
      }
    }
    throw new Error(`Unexpected path in test: ${path}`);
  };
  request.calls = calls;
  return request;
}

function issue(key, { statusId = '10002', created = '2026-03-01T09:00:00.000+0000', resolved = '2026-03-02T09:00:00.000+0000', requestType = null, changelog = undefined } = {}) {
  const fields = {
    created,
    resolutiondate: resolved,
    assignee: null,
    status: { id: statusId },
    issuetype: { id: '10001', name: 'Service Request' },
  };
  if (requestType) fields.customfield_10010 = requestType;
  const built = { key, id: key, fields };
  if (changelog !== undefined) built.changelog = changelog;
  return built;
}

test('Statuskategorien werden auf die Status-Id abgebildet', async () => {
  const request = fakeRequest([['/rest/api/3/status', STATUS_RESPONSE]]);
  const map = await fetchStatusCategories({ request });
  assert.deepEqual(map, { 1: 'new', 3: 'indeterminate', 10002: 'done' });
});

test('Die Request-Type-Feld-Id wird gefunden und nicht fest verdrahtet', async () => {
  const request = fakeRequest([
    ['/rest/api/3/field', [{ id: 'customfield_99', name: 'Irgendwas' }, REQUEST_TYPE_FIELD]],
  ]);
  assert.equal(await findRequestTypeFieldId({ request }), 'customfield_10010');
});

test('Ohne Request-Type-Feld gibt die Suche null zurueck, statt zu raten', async () => {
  const request = fakeRequest([['/rest/api/3/field', [{ id: 'customfield_99', name: 'Irgendwas' }]]]);
  assert.equal(await findRequestTypeFieldId({ request }), null);
});

test('Die Suche fordert die benoetigten Felder an, sonst kaemen nur Ids', async () => {
  const request = fakeRequest([['/rest/api/3/search/jql', { issues: [] }]]);
  await searchPage({ request, jql: 'project = "X"', fields: REQUIRED_FIELDS });
  const path = request.calls[0];
  for (const field of REQUIRED_FIELDS) {
    assert.ok(path.includes(field), `Feld ${field} fehlt in der Anfrage`);
  }
  assert.ok(path.includes('expand=changelog'));
});

test('Fehlt nextPageToken, ist die Seite die letzte', async () => {
  const request = fakeRequest([['/rest/api/3/search/jql', { issues: [issue('X-1')] }]]);
  const page = await searchPage({ request, jql: 'project = "X"', fields: REQUIRED_FIELDS });
  assert.equal(page.nextPageToken, null);
  assert.equal(page.issues.length, 1);
});

test('Ein Changelog mit vielen Eintraegen gilt als verdaechtig', () => {
  const many = { histories: Array.from({ length: CHANGELOG_EXPAND_SUSPECT_AT }, (_, i) => ({ id: String(i) })) };
  assert.equal(changelogNeedsRefetch(many), true);
});

test('Ein kurzer Changelog aus der Suche wird nicht nachgeladen', () => {
  assert.equal(changelogNeedsRefetch({ histories: [{ id: '1' }, { id: '2' }] }), false);
});

test('Ein Changelog mit gesetzter Abschneide-Markierung wird nachgeladen', () => {
  assert.equal(changelogNeedsRefetch({ histories: [{ id: '1' }], total: 40 }), true);
  assert.equal(changelogNeedsRefetch({ histories: [{ id: '1' }], isLast: false }), true);
});

test('fetchChangelog blaettert bis isLast und gibt ein flaches Array zurueck', async () => {
  let call = 0;
  const request = fakeRequest([
    [
      '/changelog',
      () => {
        call += 1;
        return call === 1
          ? { values: [{ id: '1' }, { id: '2' }], isLast: false, total: 3 }
          : { values: [{ id: '3' }], isLast: true, total: 3 };
      },
    ],
  ]);
  const histories = await fetchChangelog({ request, issueKey: 'X-1' });
  assert.ok(Array.isArray(histories));
  assert.deepEqual(histories.map((h) => h.id), ['1', '2', '3']);
});

test('fetchChangelog bricht ab, statt endlos zu blaettern', async () => {
  // Eine Antwort ohne isLast und ohne Fortschritt. Ohne Abbruch waere das
  // eine Endlosschleife im Scheduled Trigger.
  const request = fakeRequest([['/changelog', { values: [] }]]);
  const histories = await fetchChangelog({ request, issueKey: 'X-1' });
  assert.deepEqual(histories, []);
});

test('Ein verdaechtiger Changelog wird nachgeladen und ersetzt den aus der Suche', async () => {
  const suspicious = { histories: Array.from({ length: CHANGELOG_EXPAND_SUSPECT_AT }, (_, i) => ({ id: String(i) })) };
  const request = fakeRequest([
    ['/rest/api/3/status', STATUS_RESPONSE],
    ['/rest/api/3/field', [REQUEST_TYPE_FIELD]],
    ['/rest/api/3/search/jql', { issues: [issue('X-1', { changelog: suspicious })] }],
    ['/changelog', { values: [{ id: '1' }], isLast: true, total: 1 }],
  ]);
  const result = await fetchProcessInputs({ request, projectKey: 'X', window: WINDOW, salt: SALT });
  assert.equal(result.diagnostics.refetchedChangelogs, 1);
  assert.ok(request.calls.some((p) => p.includes('/changelog')));
});

test('Die JQL maskiert Anfuehrungszeichen im Projektschluessel', async () => {
  const request = fakeRequest([
    ['/rest/api/3/status', STATUS_RESPONSE],
    ['/rest/api/3/field', []],
    ['/rest/api/3/search/jql', { issues: [] }],
  ]);
  await fetchProcessInputs({ request, projectKey: 'A" OR key = "B', window: WINDOW, salt: SALT });
  const searchCall = request.calls.find((p) => p.includes('/search/jql'));
  const jql = decodeURIComponent(new URL(`https://x${searchCall}`).searchParams.get('jql'));
  assert.ok(jql.startsWith('project = "A\\" OR key = \\"B"'), jql);
});

test('Offene Vorgaenge bleiben in der Abfrage, ihre Laufzeit endet am Fensterende', async () => {
  const request = fakeRequest([
    ['/rest/api/3/status', STATUS_RESPONSE],
    ['/rest/api/3/field', []],
    ['/rest/api/3/search/jql', { issues: [] }],
  ]);
  await fetchProcessInputs({ request, projectKey: 'X', window: WINDOW, salt: SALT });
  const searchCall = request.calls.find((p) => p.includes('/search/jql'));
  const jql = decodeURIComponent(new URL(`https://x${searchCall}`).searchParams.get('jql'));
  assert.ok(jql.includes('resolved IS EMPTY'), jql);
});

test('Die Suche blaettert ueber alle Seiten', async () => {
  let call = 0;
  const request = fakeRequest([
    ['/rest/api/3/status', STATUS_RESPONSE],
    ['/rest/api/3/field', []],
    [
      '/rest/api/3/search/jql',
      () => {
        call += 1;
        return call === 1
          ? { issues: [issue('X-1')], nextPageToken: 'seite2' }
          : { issues: [issue('X-2')] };
      },
    ],
  ]);
  const result = await fetchProcessInputs({ request, projectKey: 'X', window: WINDOW, salt: SALT });
  assert.equal(result.diagnostics.pages, 2);
  assert.equal(result.diagnostics.issueCount, 2);
});

test('Ohne Request Type wird nach Vorgangstyp gruppiert, und das wird benannt', async () => {
  const request = fakeRequest([
    ['/rest/api/3/status', STATUS_RESPONSE],
    ['/rest/api/3/field', []],
    ['/rest/api/3/search/jql', { issues: [issue('X-1'), issue('X-2')] }],
  ]);
  const result = await fetchProcessInputs({ request, projectKey: 'X', window: WINDOW, salt: SALT });
  assert.equal(result.diagnostics.groupedBy, 'issueType');
  assert.equal(result.processes.length, 1);
  assert.equal(result.processes[0].label, 'Service Request');
});

test('Mit Request Type wird danach gruppiert', async () => {
  const onboarding = { requestType: { id: '77', name: 'Employee offboarding' } };
  const hardware = { requestType: { id: '88', name: 'Hardware request' } };
  const request = fakeRequest([
    ['/rest/api/3/status', STATUS_RESPONSE],
    ['/rest/api/3/field', [REQUEST_TYPE_FIELD]],
    [
      '/rest/api/3/search/jql',
      { issues: [issue('X-1', { requestType: onboarding }), issue('X-2', { requestType: hardware })] },
    ],
  ]);
  const result = await fetchProcessInputs({ request, projectKey: 'X', window: WINDOW, salt: SALT });
  assert.equal(result.diagnostics.groupedBy, 'requestType');
  assert.deepEqual(
    result.processes.map((p) => p.label).sort(),
    ['Employee offboarding', 'Hardware request'],
  );
});

test('Kein Klartextname und keine accountId verlaesst die Beschaffung', async () => {
  const withPerson = issue('X-1');
  withPerson.fields.assignee = {
    accountId: '557058:aaaa-bbbb',
    displayName: 'Alice Agentname',
    emailAddress: 'alice@example.com',
  };
  const request = fakeRequest([
    ['/rest/api/3/status', STATUS_RESPONSE],
    ['/rest/api/3/field', []],
    ['/rest/api/3/search/jql', { issues: [withPerson] }],
  ]);
  const result = await fetchProcessInputs({ request, projectKey: 'X', window: WINDOW, salt: SALT });
  const serialized = JSON.stringify(result);
  assert.ok(!serialized.includes('Alice Agentname'), 'Klartextname ist durchgerutscht');
  assert.ok(!serialized.includes('alice@example.com'), 'E-Mail ist durchgerutscht');
  assert.ok(!serialized.includes('557058'), 'accountId ist durchgerutscht');
});

test('Ohne Projektschluessel oder Fenster bricht die Beschaffung ab, statt alles zu lesen', async () => {
  const request = fakeRequest([]);
  await assert.rejects(() => fetchProcessInputs({ request, window: WINDOW, salt: SALT }));
  await assert.rejects(() => fetchProcessInputs({ request, projectKey: 'X', salt: SALT }));
});

test('Nur App-Konten zaehlen als Automation, Kunden sind Menschen', () => {
  // Ein JSM-Kunde ist eine Person. Ihn als Automation zu fuehren haette
  // seinen Anteil aus der Konzentration genommen und als Automationsanteil
  // ausgewiesen: ein Mensch, als Maschine gemeldet.
  assert.deepEqual(APP_ACCOUNT_TYPES, ['app']);
  assert.ok(!APP_ACCOUNT_TYPES.includes('customer'));
  assert.ok(!APP_ACCOUNT_TYPES.includes('atlassian'));
});
