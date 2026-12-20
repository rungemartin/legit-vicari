// Round-Trip gegen den Demo-Datensatz (US-24).
//
// Aus jeder Ausführung in src/demo/dataset.js wird ein Vorgang mit Changelog
// gebaut, so wie Jira ihn liefern würde. deriveExecution muss daraus wieder
// genau die ursprüngliche Ausführung erzeugen. Damit ist die Ableitung gegen
// die Datenform geprüft, auf der die Rechenschicht und das
// Erwartungswert-Orakel beruhen.
//
// Um den Test nicht zu leicht zu machen, variiert der Bau des Changelogs:
// Zeitstempel teils mit Offset statt in UTC, Einträge teils in umgekehrter
// Reihenfolge, Resolution-Feld teils leer, App-gelöste Ausführungen teils mit
// der App als Assignee.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoDataset } from '../src/demo/dataset.js';
import { computeConcentration } from '../src/scoring/concentration.js';
import { deriveRequestTypeExecutions } from '../src/data/deriveExecution.js';
import { pseudonymizeAccountId } from '../src/data/pseudonymize.js';
import { AUTOMATION, OPTIONS, SALT, STATUS, assigneeItem, changelog, history, labelsItem, statusItem } from './fixtures-jira.mjs';

const { processes, window } = demoDataset;

// Jeder Demo-Schlüssel bekommt eine erfundene accountId. Die Ableitung
// pseudonymisiert diese, die Rückübersetzung macht daraus wieder den
// Demo-Schlüssel, damit der Vergleich direkt möglich ist.
const demoActors = [
  ...new Set(
    processes.flatMap((p) =>
      p.executions.flatMap((e) => [...e.assignments.map((a) => a.actorId), ...e.changelogActors, e.finalAssignee]),
    ),
  ),
].filter((id) => id !== null);

const userOf = new Map(
  demoActors.map((actorId, i) => [
    actorId,
    { accountId: `557058:00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, accountType: 'atlassian', displayName: `Person ${i}` },
  ]),
);
const demoActorOf = new Map(
  [...userOf.entries()].map(([actorId, user]) => [pseudonymizeAccountId(user.accountId, SALT), actorId]),
);

// Gibt einen ISO-Zeitstempel in UTC wahlweise mit +01:00 als "+0100" aus, so
// wie Jira es für einen Nutzer in Berlin täte.
function jiraTime(iso, withOffset) {
  if (!withOffset) return iso;
  const shifted = new Date(Date.parse(iso) + 60 * 60 * 1000).toISOString();
  return shifted.replace('Z', '+0100');
}

// Baut aus einer Demo-Ausführung den rohen Vorgang und seinen Changelog.
function toJira(execution, index, automationShare) {
  const offset = index % 2 === 1;
  const t = (iso) => jiraTime(iso, offset);
  const user = (actorId) => (actorId === null ? null : userOf.get(actorId));
  const a = execution.assignments;
  const automated = automationShare > 0 && execution.changelogActors.length === 0 && execution.finalAssignee === null;
  // Jede zweite App-gelöste Ausführung hatte die App als Assignee statt niemanden.
  const appHeld = automated && index % 2 === 0;

  const histories = [];
  for (let i = 1; i < a.length; i++) {
    const from = user(a[i - 1].actorId);
    const to = user(a[i].actorId);
    histories.push(history(t(a[i].from), to ?? from, [assigneeItem(from, to)]));
  }

  // Weitere Menschen aus dem Verlauf, die nie Halter waren.
  const authors = new Set(histories.map((h) => h.author.accountId));
  for (const actorId of execution.changelogActors) {
    if (!authors.has(user(actorId).accountId)) {
      histories.push(history(t(execution.createdAt), user(actorId), [labelsItem()]));
    }
  }

  // Wechsel nach Erledigt. Ausgelöst vom letzten Halter, sonst vom ersten
  // Menschen im Verlauf, sonst von der App.
  const resolver = automated
    ? AUTOMATION
    : user(execution.finalAssignee) ?? user(execution.changelogActors[0]);
  histories.push(history(t(execution.resolvedAt), resolver, [statusItem(STATUS.inProgress, STATUS.done)]));

  const initialHolder = appHeld ? AUTOMATION : user(a[0].actorId);
  const finalHolder = appHeld ? AUTOMATION : user(execution.finalAssignee);
  const raw = {
    key: execution.id,
    fields: {
      created: t(execution.createdAt),
      status: { id: STATUS.done, statusCategory: { key: 'done' } },
      // Ohne Umzuweisung steht der Halter nur hier. Mit Umzuweisung ist das der
      // Assignee am Ende, der Startzustand kommt dann aus dem Changelog.
      assignee: a.length === 1 ? initialHolder : finalHolder,
      resolutiondate: index % 3 === 0 ? null : t(execution.resolvedAt),
    },
  };
  const ordered = index % 4 === 0 ? [...histories].reverse() : histories;
  return { issue: raw, changelog: changelog(ordered) };
}

// Übersetzt ActorIds der Ableitung zurück in Demo-Schlüssel.
function backToDemo(execution) {
  const back = (id) => (id === null ? null : demoActorOf.get(id));
  return {
    ...execution,
    assignments: execution.assignments.map((i) => ({ ...i, actorId: back(i.actorId) })),
    changelogActors: execution.changelogActors.map(back),
    finalAssignee: back(execution.finalAssignee),
  };
}

const sorted = (list) => [...list].sort();

for (const process of processes) {
  test(`Round-Trip ${process.id}: Changelog ergibt wieder die Demo-Ausführungen`, () => {
    const items = process.executions.map((e, i) => toJira(e, i, process.automationShare));
    const result = deriveRequestTypeExecutions(items, window, OPTIONS);

    assert.equal(result.executions.length, process.executions.length);
    assert.deepEqual(result.truncatedIssueIds, []);
    assert.deepEqual(result.skipped, []);

    result.executions.forEach((derived, i) => {
      const original = process.executions[i];
      const back = backToDemo(derived);
      assert.equal(back.id, original.id);
      assert.equal(back.createdAt, original.createdAt);
      assert.equal(back.resolvedAt, original.resolvedAt);
      assert.deepEqual(back.assignments, original.assignments, original.id);
      assert.equal(back.finalAssignee, original.finalAssignee, original.id);
      // Die Reihenfolge der changelogActors ist im Demo-Datensatz nicht
      // festgelegt, verglichen wird die Menge.
      assert.deepEqual(sorted(back.changelogActors), sorted(original.changelogActors), original.id);
    });

    assert.equal(result.automationShare, process.automationShare);
  });
}

test('Round-Trip: die Rechenschicht liefert auf den abgeleiteten Ausführungen dieselbe Konzentration', () => {
  for (const process of processes) {
    const items = process.executions.map((e, i) => toJira(e, i, process.automationShare));
    const derived = deriveRequestTypeExecutions(items, window, OPTIONS).executions.map(backToDemo);
    const strip = (r) => ({ ...r, actorShares: r.actorShares.map(({ actorId, share }) => ({ actorId, share })) });
    assert.deepEqual(
      strip(computeConcentration(derived, window)),
      strip(computeConcentration(process.executions, window)),
      process.id,
    );
  }
});

test('Round-Trip deckt die Sonderfälle des Demo-Datensatzes ab', () => {
  const all = processes.flatMap((p) => p.executions);
  assert.ok(all.some((e) => e.createdAt === e.resolvedAt), 'Laufzeit null');
  assert.ok(all.some((e) => e.assignments.length > 3), 'mehrfache Umzuweisung');
  assert.ok(all.some((e) => e.finalAssignee === null && e.changelogActors.length > 0), 'nie zugewiesen');
  assert.ok(processes.some((p) => p.automationShare > 0), 'App-gelöst');
});
