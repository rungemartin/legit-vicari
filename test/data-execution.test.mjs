// Tests für die Ableitung von Ausführungen aus Jira-Vorgängen (US-24).
// Jedes Abnahmekriterium aus US-24 hat mindestens einen Test, gekennzeichnet
// mit "AK". Aufruf: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAutomationShare,
  computeAutomationHeldShare,
  deriveExecution,
  deriveRequestTypeExecutions,
  isChangelogTruncated,
  parseJiraTimestamp,
  SKIP_CREATED_AFTER_WINDOW,
  SKIP_NO_RESOLUTION_TIME,
} from '../src/data/deriveExecution.js';
import { createPseudonymizer, pseudonymizeAccountId } from '../src/data/pseudonymize.js';
import {
  ALICE,
  AUTOMATION,
  BOB,
  CAROL,
  CUSTOMER,
  OPTIONS,
  SALT,
  STATUS,
  WINDOW,
  actorOf,
  assigneeItem,
  changelog,
  history,
  issue,
  labelsItem,
  statusItem,
} from './fixtures-jira.mjs';

const ms = (iso) => Date.parse(iso);
const duration = (interval) => ms(interval.to) - ms(interval.from);

// Prüft die Struktur aus dem Vertrag: lückenlos, ohne Überlappung, von
// createdAt bis resolvedAt.
function assertSeamless(execution) {
  const a = execution.assignments;
  assert.ok(a.length > 0);
  assert.equal(a[0].from, execution.createdAt);
  assert.equal(a[a.length - 1].to, execution.resolvedAt);
  for (let i = 1; i < a.length; i++) {
    assert.equal(a[i].from, a[i - 1].to, `Lücke oder Überlappung bei Intervall ${i}`);
  }
}

// Ein Vorgang mit mehreren Umzuweisungen und einer unzugewiesenen Phase:
// unzugewiesen -> Alice -> niemand -> Bob -> erledigt.
function reassignedCase() {
  const raw = issue({ created: '2026-03-02T08:00:00.000+0000', assignee: BOB });
  const log = changelog([
    history('2026-03-02T09:00:00.000+0000', ALICE, [assigneeItem(null, ALICE)]),
    history('2026-03-02T10:00:00.000+0000', ALICE, [statusItem(STATUS.open, STATUS.inProgress)]),
    history('2026-03-03T08:00:00.000+0000', ALICE, [assigneeItem(ALICE, null)]),
    history('2026-03-04T08:00:00.000+0000', BOB, [assigneeItem(null, BOB)]),
    history('2026-03-05T08:00:00.000+0000', BOB, [statusItem(STATUS.inProgress, STATUS.done)]),
  ]);
  return { raw, log };
}

test('AK: erstes Intervall ab createdAt, letztes bis resolvedAt, keine Lücken, keine Überlappungen', () => {
  const { raw, log } = reassignedCase();
  const { execution } = deriveExecution(raw, log, WINDOW, OPTIONS);
  assertSeamless(execution);
  assert.deepEqual(execution.assignments, [
    { actorId: null, from: '2026-03-02T08:00:00.000Z', to: '2026-03-02T09:00:00.000Z' },
    { actorId: actorOf(ALICE), from: '2026-03-02T09:00:00.000Z', to: '2026-03-03T08:00:00.000Z' },
    { actorId: null, from: '2026-03-03T08:00:00.000Z', to: '2026-03-04T08:00:00.000Z' },
    { actorId: actorOf(BOB), from: '2026-03-04T08:00:00.000Z', to: '2026-03-05T08:00:00.000Z' },
  ]);
  assert.equal(execution.finalAssignee, actorOf(BOB));
});

test('AK: Summe der Intervalldauern entspricht der Gesamtlaufzeit', () => {
  const { raw, log } = reassignedCase();
  const { execution } = deriveExecution(raw, log, WINDOW, OPTIONS);
  const total = execution.assignments.reduce((sum, i) => sum + duration(i), 0);
  assert.equal(total, ms(execution.resolvedAt) - ms(execution.createdAt));
});

test('AK: unzugewiesene Phasen bleiben als Intervall mit actorId null erhalten', () => {
  const { raw, log } = reassignedCase();
  const { execution } = deriveExecution(raw, log, WINDOW, OPTIONS);
  const unassigned = execution.assignments.filter((i) => i.actorId === null);
  assert.equal(unassigned.length, 2);
});

test('AK: ohne Assignee-Eintrag genau ein Intervall über die volle Laufzeit, mit dem heutigen Assignee', () => {
  const raw = issue({ created: '2026-04-01T08:00:00.000Z', assignee: CAROL });
  const log = changelog([
    history('2026-04-02T08:00:00.000Z', CAROL, [statusItem(STATUS.inProgress, STATUS.done)]),
  ]);
  const { execution } = deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.deepEqual(execution.assignments, [
    { actorId: actorOf(CAROL), from: '2026-04-01T08:00:00.000Z', to: '2026-04-02T08:00:00.000Z' },
  ]);
});

test('Startzustand kommt aus dem from des ersten Assignee-Eintrags, nicht aus dem heutigen Assignee', () => {
  // Heute zugewiesen: Bob. Bei Anlage war es Alice, das verrät nur das `from`.
  const raw = issue({ created: '2026-04-01T08:00:00.000Z', assignee: BOB });
  const log = changelog([
    history('2026-04-01T12:00:00.000Z', ALICE, [assigneeItem(ALICE, BOB)]),
    history('2026-04-02T08:00:00.000Z', BOB, [statusItem(STATUS.inProgress, STATUS.done)]),
  ]);
  const { execution } = deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.equal(execution.assignments[0].actorId, actorOf(ALICE));
  assert.equal(execution.assignments[0].from, '2026-04-01T08:00:00.000Z');
});

test('AK: nie zugewiesener Vorgang ergibt ein null-Intervall, finalAssignee null, aber gefüllte changelogActors', () => {
  const raw = issue({ created: '2026-05-01T08:00:00.000Z', assignee: null });
  const log = changelog([
    history('2026-05-01T09:00:00.000Z', ALICE, [labelsItem()]),
    history('2026-05-02T09:00:00.000Z', BOB, [statusItem(STATUS.open, STATUS.done)]),
  ]);
  const { execution } = deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.deepEqual(execution.assignments, [
    { actorId: null, from: '2026-05-01T08:00:00.000Z', to: '2026-05-02T09:00:00.000Z' },
  ]);
  assert.equal(execution.finalAssignee, null);
  assert.deepEqual(execution.changelogActors, [actorOf(ALICE), actorOf(BOB)]);
});

test('AK: erledigter Vorgang ohne Resolution bekommt resolvedAt aus dem Statuswechsel', () => {
  const raw = issue({ created: '2026-06-01T08:00:00.000Z', assignee: ALICE, resolutiondate: null });
  const log = changelog([
    history('2026-06-03T15:30:00.000Z', ALICE, [statusItem(STATUS.inProgress, STATUS.done)]),
  ]);
  const result = deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.equal(result.execution.resolvedAt, '2026-06-03T15:30:00.000Z');
  assert.equal(result.resolvedAtSource, 'statusChange');
  assert.equal(result.open, false);
});

test('Statuswechsel gewinnt gegen ein abweichendes Resolution-Feld', () => {
  const raw = issue({
    created: '2026-06-01T08:00:00.000Z',
    assignee: ALICE,
    resolutiondate: '2026-06-20T08:00:00.000+0000',
  });
  const log = changelog([
    history('2026-06-03T15:30:00.000Z', ALICE, [statusItem(STATUS.inProgress, STATUS.done)]),
  ]);
  const { execution } = deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.equal(execution.resolvedAt, '2026-06-03T15:30:00.000Z');
});

test('Wiedereröffnet und erneut erledigt: der letzte Wechsel nach Erledigt zählt', () => {
  const raw = issue({ created: '2026-06-01T08:00:00.000Z', assignee: ALICE });
  const log = changelog([
    history('2026-06-02T08:00:00.000Z', ALICE, [statusItem(STATUS.inProgress, STATUS.done)]),
    history('2026-06-04T08:00:00.000Z', CUSTOMER, [statusItem(STATUS.done, STATUS.inProgress)]),
    history('2026-06-05T08:00:00.000Z', ALICE, [statusItem(STATUS.inProgress, STATUS.closed)]),
  ]);
  const { execution } = deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.equal(execution.resolvedAt, '2026-06-05T08:00:00.000Z');
});

test('Rückfälle ohne Statuswechsel im Changelog: erst statuscategorychangedate, dann Resolution', () => {
  const base = { created: '2026-06-01T08:00:00.000Z', assignee: ALICE };
  const withCategoryDate = deriveExecution(
    issue({ ...base, statuscategorychangedate: '2026-06-02T08:00:00.000Z', resolutiondate: '2026-06-03T08:00:00.000Z' }),
    changelog([]),
    WINDOW,
    OPTIONS,
  );
  assert.equal(withCategoryDate.execution.resolvedAt, '2026-06-02T08:00:00.000Z');
  assert.equal(withCategoryDate.resolvedAtSource, 'statusCategoryChangeDate');

  const resolutionOnly = deriveExecution(
    issue({ ...base, resolutiondate: '2026-06-03T08:00:00.000Z' }),
    changelog([]),
    WINDOW,
    OPTIONS,
  );
  assert.equal(resolutionOnly.execution.resolvedAt, '2026-06-03T08:00:00.000Z');
  assert.equal(resolutionOnly.resolvedAtSource, 'resolutionDate');

  const nothing = deriveExecution(issue(base), changelog([]), WINDOW, OPTIONS);
  assert.equal(nothing.execution, null);
  assert.equal(nothing.skipped, SKIP_NO_RESOLUTION_TIME);
});

test('Offener Vorgang: Laufzeit bis zum Ende des Zeitfensters, nicht bis heute', () => {
  const raw = issue({ created: '2026-11-20T08:00:00.000Z', assignee: ALICE, statusId: STATUS.inProgress });
  const result = deriveExecution(raw, changelog([]), WINDOW, OPTIONS);
  assert.equal(result.open, true);
  assert.equal(result.resolvedAtSource, 'windowEnd');
  assert.equal(result.execution.resolvedAt, WINDOW.to);
  assertSeamless(result.execution);
});

test('Erst nach dem Fenster erledigt: am Fensterende offen, Änderungen danach zählen nicht', () => {
  const raw = issue({ created: '2026-11-28T08:00:00.000Z', assignee: BOB });
  const log = changelog([
    history('2026-11-29T08:00:00.000Z', ALICE, [assigneeItem(null, ALICE)]),
    history('2026-12-03T08:00:00.000Z', BOB, [assigneeItem(ALICE, BOB)]),
    history('2026-12-04T08:00:00.000Z', BOB, [statusItem(STATUS.inProgress, STATUS.done)]),
  ]);
  const result = deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.equal(result.open, true);
  assert.equal(result.execution.resolvedAt, WINDOW.to);
  assert.equal(result.execution.finalAssignee, actorOf(ALICE));
  assert.deepEqual(result.execution.changelogActors, [actorOf(ALICE)]);
  assertSeamless(result.execution);
});

test('Nach dem Fenster angelegte Vorgänge ergeben keine Ausführung', () => {
  const raw = issue({ created: '2026-12-02T08:00:00.000Z' });
  const result = deriveExecution(raw, changelog([]), WINDOW, OPTIONS);
  assert.equal(result.execution, null);
  assert.equal(result.skipped, SKIP_CREATED_AFTER_WINDOW);
});

test('Zeitzonen: Offsets werden vor jeder Dauer nach UTC normalisiert', () => {
  assert.equal(parseJiraTimestamp('2026-01-01T10:00:00.000+0100'), ms('2026-01-01T09:00:00.000Z'));
  assert.equal(parseJiraTimestamp('2026-01-01T10:00:00.000-0530'), ms('2026-01-01T15:30:00.000Z'));

  // Anlage in Berlin, Umzuweisung in New York, Abschluss in UTC.
  const raw = issue({ created: '2026-02-01T10:00:00.000+0100', assignee: BOB });
  const log = changelog([
    history('2026-02-01T05:00:00.000-0500', ALICE, [assigneeItem(ALICE, BOB)]),
    history('2026-02-01T12:00:00.000+0000', BOB, [statusItem(STATUS.inProgress, STATUS.done)]),
  ]);
  const { execution } = deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.deepEqual(execution.assignments, [
    { actorId: actorOf(ALICE), from: '2026-02-01T09:00:00.000Z', to: '2026-02-01T10:00:00.000Z' },
    { actorId: actorOf(BOB), from: '2026-02-01T10:00:00.000Z', to: '2026-02-01T12:00:00.000Z' },
  ]);
});

test('Reihenfolge der Changelog-Einträge in der Antwort spielt keine Rolle', () => {
  const { raw, log } = reassignedCase();
  const reversed = { ...log, histories: [...log.histories].reverse() };
  assert.deepEqual(
    deriveExecution(raw, reversed, WINDOW, OPTIONS).execution,
    deriveExecution(raw, log, WINDOW, OPTIONS).execution,
  );
});

test('Laufzeit null ergibt ein Intervall der Länge null mit dem Halter, wie im Demo-Datensatz', () => {
  const raw = issue({ created: '2026-07-01T08:00:00.000Z', assignee: ALICE });
  const log = changelog([
    history('2026-07-01T08:00:00.000Z', ALICE, [statusItem(STATUS.open, STATUS.done)]),
  ]);
  const { execution } = deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.deepEqual(execution.assignments, [
    { actorId: actorOf(ALICE), from: '2026-07-01T08:00:00.000Z', to: '2026-07-01T08:00:00.000Z' },
  ]);
  assert.equal(execution.finalAssignee, actorOf(ALICE));
});

// App-Accounts ---------------------------------------------------------------

test('AK: App-Accounts tauchen in keiner Akteursliste auf, Halterzeit einer App ist null', () => {
  // Automation weist sich selbst zu, gibt dann an Alice ab, Automation schliesst.
  const raw = issue({ created: '2026-08-01T08:00:00.000Z', assignee: ALICE });
  const log = changelog([
    history('2026-08-01T08:00:05.000Z', AUTOMATION, [assigneeItem(null, AUTOMATION)]),
    history('2026-08-01T09:00:00.000Z', AUTOMATION, [assigneeItem(AUTOMATION, ALICE)]),
    history('2026-08-01T10:00:00.000Z', ALICE, [labelsItem()]),
    history('2026-08-01T11:00:00.000Z', AUTOMATION, [statusItem(STATUS.inProgress, STATUS.done)]),
  ]);
  const result = deriveExecution(raw, log, WINDOW, OPTIONS);
  const automationActor = actorOf(AUTOMATION);
  const all = [...result.execution.assignments.map((i) => i.actorId), ...result.execution.changelogActors, result.execution.finalAssignee];
  assert.ok(!all.includes(automationActor));
  // "niemand" und "App" fallen zu einem null-Intervall zusammen.
  assert.deepEqual(result.execution.assignments, [
    { actorId: null, from: '2026-08-01T08:00:00.000Z', to: '2026-08-01T09:00:00.000Z' },
    { actorId: actorOf(ALICE), from: '2026-08-01T09:00:00.000Z', to: '2026-08-01T11:00:00.000Z' },
  ]);
  assert.deepEqual(result.execution.changelogActors, [actorOf(ALICE)]);
  assert.equal(result.resolvedByApp, true);
});

test('App-Account nur über appAccountIds bekannt: wird trotzdem gefiltert', () => {
  // Ein Assignee-Wechsel nennt nur die nackte accountId. Ohne Hinweis des
  // Aufrufers wäre ein solcher Bot ein Mensch.
  const bot = { accountId: '712020:bot-only-seen-in-assignee-items' };
  const raw = issue({ created: '2026-08-01T08:00:00.000Z', assignee: null });
  const log = changelog([
    history('2026-08-01T09:00:00.000Z', ALICE, [assigneeItem(null, bot)]),
    history('2026-08-01T10:00:00.000Z', ALICE, [statusItem(STATUS.inProgress, STATUS.done)]),
  ]);
  const unknown = deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.equal(unknown.execution.assignments[1].actorId, pseudonymizeAccountId(bot.accountId, SALT));

  const known = deriveExecution(raw, log, WINDOW, { ...OPTIONS, appAccountIds: [bot.accountId] });
  assert.deepEqual(known.execution.assignments.map((i) => i.actorId), [null]);
});

test('JSM-Kunden zählen nicht als changelogActors', () => {
  const raw = issue({ created: '2026-08-01T08:00:00.000Z', assignee: ALICE });
  const log = changelog([
    history('2026-08-01T09:00:00.000Z', CUSTOMER, [statusItem(STATUS.waiting, STATUS.inProgress)]),
    history('2026-08-01T10:00:00.000Z', ALICE, [statusItem(STATUS.inProgress, STATUS.done)]),
  ]);
  const { execution } = deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.deepEqual(execution.changelogActors, [actorOf(ALICE)]);
});

test('AK: Anteil der App-gelösten Ausführungen steht in automationShare', () => {
  const human = (key, created, done) => ({
    issue: issue({ key, created, assignee: ALICE }),
    changelog: changelog([history(done, ALICE, [statusItem(STATUS.inProgress, STATUS.done)])]),
  });
  const robot = (key, created, done) => ({
    issue: issue({ key, created, assignee: AUTOMATION }),
    changelog: changelog([history(done, AUTOMATION, [statusItem(STATUS.inProgress, STATUS.done)])]),
  });
  const items = [
    robot('DESK-1', '2026-02-01T08:00:00.000Z', '2026-02-01T08:01:00.000Z'),
    robot('DESK-2', '2026-02-02T08:00:00.000Z', '2026-02-02T08:01:00.000Z'),
    robot('DESK-3', '2026-02-03T08:00:00.000Z', '2026-02-03T08:01:00.000Z'),
    human('DESK-4', '2026-02-04T08:00:00.000Z', '2026-02-05T08:00:00.000Z'),
    // Offen: zählt weder im Zähler noch im Nenner.
    { issue: issue({ key: 'DESK-5', created: '2026-11-30T08:00:00.000Z', assignee: AUTOMATION, statusId: STATUS.inProgress }), changelog: changelog([]) },
  ];
  const result = deriveRequestTypeExecutions(items, WINDOW, OPTIONS);
  assert.equal(result.automationShare, 0.75);
  assert.deepEqual(result.openIssueIds, ['DESK-5']);
  // Die App-gelösten Ausführungen tragen keinen Menschen.
  for (const execution of result.executions.slice(0, 3)) {
    assert.deepEqual(execution.changelogActors, []);
    assert.equal(execution.finalAssignee, null);
    assert.deepEqual(execution.assignments.map((i) => i.actorId), [null]);
  }
});

test('automationShare ohne erledigte Ausführung ist 0, wie im Demo-Datensatz', () => {
  assert.equal(computeAutomationShare([], WINDOW), 0);
});

// Abgeschnittene Changelogs -------------------------------------------------

test('AK: abgeschnittene Changelogs werden erkannt und gemeldet', () => {
  const entries = [history('2026-03-01T08:00:00.000Z', ALICE, [labelsItem()])];
  assert.equal(isChangelogTruncated(changelog(entries, { total: 1 })), false);
  assert.equal(isChangelogTruncated(changelog(entries, { total: 57 })), true);
  assert.equal(isChangelogTruncated(changelog(entries, { startAt: 40, total: 41 })), true);
  assert.equal(isChangelogTruncated({ startAt: 0, maxResults: 100, total: 120, isLast: false, values: entries }), true);
  assert.equal(isChangelogTruncated({ startAt: 0, maxResults: 100, total: 1, isLast: true, values: entries }), false);
  assert.equal(isChangelogTruncated(entries), false);

  const raw = issue({ key: 'DESK-9', created: '2026-03-01T07:00:00.000Z', assignee: ALICE, resolutiondate: '2026-03-02T07:00:00.000Z' });
  const result = deriveRequestTypeExecutions([{ issue: raw, changelog: changelog(entries, { total: 57 }) }], WINDOW, OPTIONS);
  assert.deepEqual(result.truncatedIssueIds, ['DESK-9']);
});

// Pseudonymisierung ----------------------------------------------------------

test('AK: keine accountId und kein Klartextname verlässt diese Schicht', () => {
  const { raw, log } = reassignedCase();
  const extra = history('2026-03-02T11:00:00.000+0000', CAROL, [labelsItem()]);
  const withCustomer = history('2026-03-02T12:00:00.000+0000', CUSTOMER, [labelsItem()]);
  const fullLog = { ...log, histories: [...log.histories, extra, withCustomer] };
  const output = JSON.stringify(
    deriveRequestTypeExecutions([{ issue: raw, changelog: fullLog }], WINDOW, OPTIONS),
  );
  for (const user of [ALICE, BOB, CAROL, CUSTOMER, AUTOMATION]) {
    assert.ok(!output.includes(user.accountId), `accountId von ${user.displayName} im Ergebnis`);
    assert.ok(!output.includes(user.displayName), `Name ${user.displayName} im Ergebnis`);
    if (user.emailAddress) assert.ok(!output.includes(user.emailAddress));
  }
  // Teil-accountIds wie die UUID hinter "557058:" ebenfalls nicht.
  assert.ok(!output.includes('aaaaaaaa-1111'));
});

test('Pseudonymisierung: stabil, saltabhängig, 64 Hex-Zeichen, kein Lauf ohne Salt', () => {
  const a = pseudonymizeAccountId(ALICE.accountId, SALT);
  assert.equal(a, pseudonymizeAccountId(ALICE.accountId, SALT));
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, pseudonymizeAccountId(ALICE.accountId, 'other-salt'));
  assert.notEqual(a, pseudonymizeAccountId(BOB.accountId, SALT));
  assert.equal(createPseudonymizer(SALT)(ALICE.accountId), a);
  assert.throws(() => pseudonymizeAccountId(ALICE.accountId, ''), TypeError);
  assert.throws(() => deriveExecution(issue({ created: '2026-01-02T00:00:00.000Z' }), [], WINDOW, {}), TypeError);
});

test('Eingabeobjekte werden nicht verändert', () => {
  const { raw, log } = reassignedCase();
  const rawCopy = structuredClone(raw);
  const logCopy = structuredClone(log);
  deriveExecution(raw, log, WINDOW, OPTIONS);
  assert.deepEqual(raw, rawCopy);
  assert.deepEqual(log, logCopy);
});

test('Gehaltene Automationszeit zaehlt, auch wenn ein Mensch abschliesst', () => {
  // Der Fall aus Martins Instanz: ein Agent haelt den Vorgang, ein Mensch
  // setzt ihn auf Erledigt. `automationShare` ist dann null, weil es den
  // Abschluss misst. Genau die Lesart, die dieses Produkt der Assignee-Sicht
  // vorwirft, und deshalb gibt es die zweite Zahl.
  assert.equal(typeof computeAutomationHeldShare, 'function');
  const window = { from: '2026-01-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' };

  const derivation = {
    open: false,
    resolvedByApp: false,
    appHeldMs: 3 * 3600e3,
    heldMs: 4 * 3600e3,
    execution: { resolvedAt: '2026-06-01T00:00:00.000Z' },
  };
  assert.equal(computeAutomationHeldShare([derivation], window), 0.75);
  assert.equal(computeAutomationShare([derivation], window), 0);
});

test('Ohne zugeordnete Haltezeit ist die gehaltene Automationszeit null', () => {
  // Null heisst hier "nichts gemessen", nicht "keine Automation". Die
  // Oberflaeche zeigt die Marke dann nicht an, statt eine Null zu behaupten.
  const window = { from: '2026-01-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' };
  const derivation = {
    open: false,
    resolvedByApp: true,
    appHeldMs: 0,
    heldMs: 0,
    execution: { resolvedAt: '2026-06-01T00:00:00.000Z' },
  };
  assert.equal(computeAutomationHeldShare([derivation], window), 0);
  assert.equal(computeAutomationShare([derivation], window), 1);
});
