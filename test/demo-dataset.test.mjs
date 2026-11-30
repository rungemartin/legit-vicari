// Tests für den Demo-Datensatz (US-16). Sie prüfen die Abnahmekriterien und die
// wichtigsten Generatorparameter aus US-40 am eingecheckten Datensatz.
// Aufruf: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadDemoDataset } from '../src/demo/loadDemoDataset.js';
import { buildMatrix } from '../src/matrix/buildMatrix.js';
import {
  DEMO_PROCESS_IDS_KEY,
  DEMO_WINDOW_KEY,
  demoProcessKey,
  readDemoDataset,
  seedDemoDataset,
} from '../src/demo/storage.js';

const DAY = 24 * 60 * 60 * 1000;
const ms = (iso) => Date.parse(iso);
const { processes, window } = loadDemoDataset();
const byId = (id) => processes.find((p) => p.id === id);
const allExecutions = processes.flatMap((p) => p.executions);

// Anteil des häufigsten Halters an der gehaltenen Zeit (ohne unzugewiesene Phasen).
function holderTimeShares(process) {
  const time = new Map();
  let total = 0;
  for (const execution of process.executions) {
    for (const a of execution.assignments) {
      if (a.actorId === null) continue;
      const length = ms(a.to) - ms(a.from);
      time.set(a.actorId, (time.get(a.actorId) ?? 0) + length);
      total += length;
    }
  }
  return { time, total, top: total === 0 ? null : Math.max(...time.values()) / total };
}

// Anteil des häufigsten finalen Assignees an den Ausführungen.
function topFinalAssigneeShare(process) {
  const counts = new Map();
  for (const e of process.executions) {
    if (e.finalAssignee) counts.set(e.finalAssignee, (counts.get(e.finalAssignee) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  return Math.max(...counts.values()) / total;
}

const isReassigned = (e) => e.assignments.filter((a) => a.actorId !== null).length > 1;

// Weicht der finale Assignee vom Halter mit der längsten Haltezeit ab?
function finalDiffersFromLongestHolder(execution) {
  const held = new Map();
  for (const a of execution.assignments) {
    if (a.actorId) held.set(a.actorId, (held.get(a.actorId) ?? 0) + ms(a.to) - ms(a.from));
  }
  const longest = [...held.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return longest !== execution.finalAssignee;
}

test('Form: ProcessInput und TimeWindow nach src/model/types.ts', () => {
  assert.deepEqual(Object.keys(loadDemoDataset()).sort(), ['processes', 'window']);
  assert.equal(typeof window.from, 'string');
  assert.equal(typeof window.to, 'string');
  const impacts = ['low', 'medium', 'high'];
  const executabilities = ['executable', 'partial', 'notes', 'unknown'];
  const bases = ['requestTypeLink', 'spaceAndTitleMatch', 'configured'];
  for (const p of processes) {
    assert.deepEqual(
      Object.keys(p).sort(),
      ['automationShare', 'deputyNamed', 'docs', 'executions', 'id', 'impactOnFailure', 'label', 'slaOrCompliance'],
    );
    assert.ok(impacts.includes(p.impactOnFailure));
    assert.ok(p.automationShare >= 0 && p.automationShare <= 1);
    for (const doc of p.docs) {
      assert.deepEqual(
        Object.keys(doc).sort(),
        ['executability', 'hasOwner', 'id', 'inboundLinkCount', 'lastModifiedAt', 'lastReviewedAt', 'linkBasis'],
      );
      assert.ok(executabilities.includes(doc.executability));
      assert.ok(bases.includes(doc.linkBasis));
    }
    for (const e of p.executions) {
      assert.deepEqual(
        Object.keys(e).sort(),
        ['assignments', 'changelogActors', 'createdAt', 'finalAssignee', 'id', 'resolvedAt'],
      );
    }
  }
  assert.equal(new Set(allExecutions.map((e) => e.id)).size, allExecutions.length, 'Vorgangs-IDs sind eindeutig');
  assert.equal(new Set(processes.map((p) => p.id)).size, processes.length, 'Prozess-IDs sind eindeutig');
});

test('loadDemoDataset liefert Kopien, Änderungen wirken nicht auf spätere Aufrufe', () => {
  const first = loadDemoDataset();
  first.processes[0].label = 'verändert';
  first.processes.pop();
  assert.notEqual(loadDemoDataset().processes[0].label, 'verändert');
  assert.equal(loadDemoDataset().processes.length, processes.length);
});

test('Zeitfenster: zwölf Monate, alle resolvedAt darin', () => {
  assert.equal(ms(window.to) - ms(window.from) >= 365 * DAY, true);
  assert.equal(ms(window.to) - ms(window.from) <= 366 * DAY, true);
  for (const e of allExecutions) {
    assert.ok(ms(e.resolvedAt) >= ms(window.from) && ms(e.resolvedAt) <= ms(window.to), e.id);
    assert.ok(ms(e.createdAt) <= ms(e.resolvedAt), e.id);
  }
});

test('assignments sind lückenlos von createdAt bis resolvedAt, ohne Überlappung', () => {
  for (const e of allExecutions) {
    assert.ok(e.assignments.length >= 1, e.id);
    assert.equal(e.assignments[0].from, e.createdAt, e.id);
    assert.equal(e.assignments[e.assignments.length - 1].to, e.resolvedAt, e.id);
    e.assignments.forEach((a, i) => {
      assert.ok(ms(a.from) <= ms(a.to), e.id);
      if (i > 0) assert.equal(a.from, e.assignments[i - 1].to, e.id);
    });
    const last = e.assignments[e.assignments.length - 1];
    assert.equal(e.finalAssignee, last.actorId, `finalAssignee ist der letzte Halter, ${e.id}`);
  }
});

test('Zielbild: 8 Personen, 10 Prozesse, 400 bis 600 Ausführungen', () => {
  assert.equal(processes.length, 10);
  assert.ok(allExecutions.length >= 400 && allExecutions.length <= 600);
  const actors = new Set();
  for (const e of allExecutions) {
    e.assignments.forEach((a) => a.actorId && actors.add(a.actorId));
    e.changelogActors.forEach((a) => actors.add(a));
  }
  assert.equal(actors.size, 8);
});

test('Volumenform: Top-Prozess 30 bis 50 %, Top 3 60 bis 85 %, untere 30 % unter 1 %', () => {
  const counts = processes.map((p) => p.executions.length).sort((a, b) => b - a);
  const total = counts.reduce((a, b) => a + b, 0);
  assert.ok(counts[0] / total >= 0.3 && counts[0] / total <= 0.5);
  const top3 = (counts[0] + counts[1] + counts[2]) / total;
  assert.ok(top3 >= 0.6 && top3 <= 0.85);
  const bottom = counts.slice(-3).reduce((a, b) => a + b, 0) / total;
  assert.ok(bottom < 0.01);
});

test('Seltene Prozesse: 2 mit 1 bis 4 Ausführungen, 1 ohne Ausführung, 10 bis 100 Tage Laufzeit', () => {
  const rare = processes.filter((p) => p.executions.length >= 1 && p.executions.length <= 4);
  assert.equal(rare.length, 2);
  assert.equal(processes.filter((p) => p.executions.length === 0).length, 1);
  for (const p of rare) {
    for (const e of p.executions) {
      const days = (ms(e.resolvedAt) - ms(e.createdAt)) / DAY;
      assert.ok(days >= 10 && days <= 100, `${p.id} ${days}`);
    }
  }
});

test('Laufzeiten sind gestreut und folgen den Perzentilen volumenstarker Prozesse', () => {
  const days = (p) => p.executions.map((e) => (ms(e.resolvedAt) - ms(e.createdAt)) / DAY).sort((a, b) => a - b);
  const pct = (sorted, q) => sorted[Math.floor(q * sorted.length)];
  for (const id of ['rt-vpn-access', 'rt-password-reset']) {
    const d = days(byId(id));
    assert.ok(new Set(d).size > d.length / 2, 'nicht alle gleich lang');
    assert.ok(pct(d, 0.5) >= 0.6 && pct(d, 0.5) <= 1.6, `${id} p50 ${pct(d, 0.5)}`);
    assert.ok(pct(d, 0.75) >= 3 && pct(d, 0.75) <= 8, `${id} p75 ${pct(d, 0.75)}`);
    assert.ok(pct(d, 0.9) >= 10 && pct(d, 0.9) <= 22, `${id} p90 ${pct(d, 0.9)}`);
  }
});

test('Saisonalität: konstante Grundlast, zwei Spitzenmonate mit dem 1,3- bis 3-fachen', () => {
  const perMonth = new Map();
  for (const e of allExecutions) {
    const key = e.resolvedAt.slice(0, 7);
    perMonth.set(key, (perMonth.get(key) ?? 0) + 1);
  }
  assert.equal(perMonth.size, 12);
  const sorted = [...perMonth.values()].sort((a, b) => a - b);
  const base = sorted[5] + (sorted[6] - sorted[5]) / 2; // Median
  const peaks = sorted.filter((n) => n / base >= 1.3);
  assert.ok(peaks.length >= 1 && peaks.length <= 2);
  for (const n of peaks) assert.ok(n / base <= 3);
  // Alle übrigen Monate liegen nahe an der Grundlast.
  for (const n of sorted.filter((n) => n / base < 1.3)) assert.ok(n / base >= 0.8);
});

test('Umzuweisungen: Rate etwa 15 %, finaler Assignee ungleich längstem Halter bei 5 bis 15 % aller und 25 bis 45 % der umgewiesenen Ausführungen', () => {
  const reassigned = allExecutions.filter(isReassigned);
  const rate = reassigned.length / allExecutions.length;
  assert.ok(rate >= 0.1 && rate <= 0.2, `Rate ${rate}`);
  const mismatch = reassigned.filter(finalDiffersFromLongestHolder).length;
  // Korridor aus US-40, gemessen in drei Instanzen: 4 / 17 / 5 %.
  const ofAll = mismatch / allExecutions.length;
  assert.ok(ofAll >= 0.05 && ofAll <= 0.15, `Anteil an allen Ausführungen ${ofAll}`);
  // Korridor aus US-40, gemessen in drei Instanzen: 25 / 44 / 40 %. Liegt der
  // Datensatz darüber, übertreibt die Demo die Aussage des Produkts (US-43).
  const ofReassigned = mismatch / reassigned.length;
  assert.ok(ofReassigned >= 0.25 && ofReassigned <= 0.45, `Anteil an umgewiesenen Ausführungen ${ofReassigned}`);
});

test('Unzugewiesene Phasen: ein Teil ohne Wartezeit, ein Teil fast vollständig unzugewiesen', () => {
  const timed = allExecutions.filter((e) => ms(e.resolvedAt) > ms(e.createdAt) && e.assignments.some((a) => a.actorId));
  const unassignedFraction = (e) =>
    e.assignments.filter((a) => a.actorId === null).reduce((s, a) => s + ms(a.to) - ms(a.from), 0) /
    (ms(e.resolvedAt) - ms(e.createdAt));
  const fractions = timed.map(unassignedFraction);
  const noWait = fractions.filter((f) => f === 0).length / fractions.length;
  const almost = fractions.filter((f) => f >= 0.85).length / fractions.length;
  assert.ok(noWait >= 0.2 && noWait <= 0.4, `ohne Wartezeit ${noWait}`);
  assert.ok(almost >= 0.15 && almost <= 0.35, `fast unzugewiesen ${almost}`);
  assert.ok(fractions.some((f) => f > 0 && f < 0.85), 'auch Werte dazwischen');
});

test('Abdeckung: Doku an 0 bis 40 % der Prozesse, Alter und nie überarbeitet nach Vorgabe', () => {
  const linked = processes.filter((p) => p.docs.length > 0);
  assert.ok(linked.length / processes.length <= 0.4);
  const docs = linked.flatMap((p) => p.docs);
  const ageMonths = (doc) => (ms(window.to) - ms(doc.lastModifiedAt)) / (30.44 * DAY);
  assert.ok(docs.some((d) => ageMonths(d) < 6));
  assert.ok(docs.some((d) => ageMonths(d) >= 12 && ageMonths(d) < 24));
  assert.ok(docs.some((d) => ageMonths(d) >= 24));
  const neverReviewed = docs.filter((d) => d.lastReviewedAt === null).length / docs.length;
  assert.ok(neverReviewed >= 0.4 && neverReviewed <= 0.7, `nie überarbeitet ${neverReviewed}`);
});

test('Verknüpfungsleiter: nur Stufe 1 und 2, beide kommen vor, Stufe 3 nicht (US-18, US-43)', () => {
  // Stufe 3 ist eine Admin-Konfiguration. Die App setzt sie im Hackathon nicht
  // um, der Datensatz darf keinen Zustand zeigen, den sie nicht erzeugen kann.
  const bases = processes.flatMap((p) => p.docs).map((d) => d.linkBasis);
  assert.ok(!bases.includes('configured'));
  assert.ok(bases.includes('requestTypeLink'));
  assert.ok(bases.includes('spaceAndTitleMatch'));
});

test('Absicherungsachse der Risiko-Matrix: mindestens fünf verschiedene Stufen, auch 0,6 oder 0,8 (US-22, US-43)', () => {
  const matrix = buildMatrix(loadDemoDataset(), '2026-12-01T00:00:00.000Z');
  const levels = new Set(matrix.points.map((point) => point.coverage));
  assert.ok(levels.size >= 5, `Stufen ${[...levels].sort()}`);
  assert.ok(levels.has(0.6) || levels.has(0.8));
});

test('actorId sind undurchsichtige Schlüssel, keine Namen und keine accountIds', () => {
  const ids = new Set();
  for (const e of allExecutions) {
    e.assignments.forEach((a) => a.actorId && ids.add(a.actorId));
    e.changelogActors.forEach((a) => ids.add(a));
    if (e.finalAssignee) ids.add(e.finalAssignee);
  }
  for (const id of ids) {
    // 64 Hex-Zeichen wie ein HMAC-SHA256. accountIds sehen anders aus
    // (24 Hex-Zeichen oder Ziffern, Doppelpunkt, UUID).
    assert.match(id, /^[0-9a-f]{64}$/);
  }
});

test('Pflichtfall: klares Kopfmonopol bei hohem Volumen', () => {
  const p = byId('rt-vpn-access');
  assert.ok(p.executions.length >= 100);
  assert.ok(holderTimeShares(p).top > 0.85);
  assert.ok(topFinalAssigneeShare(p) > 0.8);
});

test('Pflichtfall: verstecktes Kopfmonopol, finale Assignees rotieren, eine Person hält die Zeit', () => {
  const p = byId('rt-database-access');
  const { top, time } = holderTimeShares(p);
  assert.ok(top > 0.85, `Zeitanteil ${top}`);
  const finals = new Map();
  for (const e of p.executions) finals.set(e.finalAssignee, (finals.get(e.finalAssignee) ?? 0) + 1);
  assert.equal(finals.size, 4);
  for (const count of finals.values()) {
    assert.ok(count / p.executions.length >= 0.2 && count / p.executions.length <= 0.3, 'gleichmässig rotiert');
  }
  // Der Zeithalter ist einer der rotierenden finalen Assignees, aber nicht der häufigste Grund.
  const main = [...time.entries()].sort((a, b) => b[1] - a[1])[0][0];
  assert.ok(finals.has(main));
  assert.ok(topFinalAssigneeShare(p) < 0.35);
});

test('Pflichtfall: Prozess ohne jede Halterzeit, Menschen nur im Änderungsverlauf', () => {
  const p = byId('rt-employee-offboarding');
  assert.ok(p.executions.length > 0);
  for (const e of p.executions) {
    assert.equal(e.finalAssignee, null);
    assert.ok(e.assignments.every((a) => a.actorId === null));
    assert.ok(e.changelogActors.length >= 1);
  }
  assert.equal(holderTimeShares(p).total, 0);
});

test('Pflichtfall: gut abgesicherter Prozess', () => {
  const p = byId('rt-password-reset');
  assert.ok(p.deputyNamed);
  assert.equal(p.docs.length, 1);
  const [doc] = p.docs;
  assert.equal(doc.executability, 'executable');
  assert.ok(doc.hasOwner);
  assert.ok(ms(window.to) - ms(doc.lastReviewedAt) < 365 * DAY);
  const { top } = holderTimeShares(p);
  assert.ok(top >= 0.2 && top <= 0.3, `Zeitanteil ${top}`);
});

test('Pflichtfall: seltener Prozess mit Compliance-Bezug und höchstem Konzentrationswert', () => {
  const p = byId('rt-audit-evidence');
  assert.ok(p.executions.length >= 2 && p.executions.length <= 4);
  assert.ok(p.slaOrCompliance);
  assert.equal(p.impactOnFailure, 'high');
  assert.equal(p.docs.length, 0);
  assert.equal(p.deputyNamed, false);
  assert.equal(holderTimeShares(p).top, 1);
});

test('Pflichtfall: vorhandene, aber veraltete Doku', () => {
  const p = byId('rt-software-license');
  assert.equal(p.docs.length, 1);
  const [doc] = p.docs;
  assert.ok((ms(window.to) - ms(doc.lastModifiedAt)) / DAY > 24 * 30);
  assert.equal(doc.lastReviewedAt, null);
});

test('Störfall für den Filter aus US-24: Prozess überwiegend von einem App-Account gelöst', () => {
  const p = byId('rt-account-provisioning');
  assert.ok(p.automationShare >= 0.7 && p.automationShare < 1);
  const automated = p.executions.filter((e) => e.assignments.every((a) => a.actorId === null));
  assert.equal(automated.length / p.executions.length, p.automationShare);
  for (const e of automated) {
    assert.equal(e.finalAssignee, null);
    assert.deepEqual(e.changelogActors, []);
  }
  // Nur dieser Prozess hat Automation.
  for (const other of processes.filter((o) => o !== p)) assert.equal(other.automationShare, 0);
});

test('Randfälle: unzugewiesene Phasen, createdAt == resolvedAt, ohne Ausführung, ohne Umzuweisung', () => {
  assert.ok(allExecutions.some((e) => e.assignments.some((a) => a.actorId === null) && e.assignments.some((a) => a.actorId)));
  const instant = allExecutions.filter((e) => e.createdAt === e.resolvedAt);
  assert.ok(instant.length >= 1);
  for (const e of instant) assert.equal(e.assignments.length, 1);
  assert.ok(processes.some((p) => p.executions.length === 0));
  assert.ok(processes.some((p) => p.executions.length > 0 && !p.executions.some(isReassigned) && holderTimeShares(p).total > 0));
});

test('Kopfmonopole: 2 bis 3 Prozesse über 85 %, mindestens einer mit niedrigem Volumen; 2 verteilte mit 20 bis 30 %', () => {
  const shares = processes.map((p) => ({ p, top: holderTimeShares(p).top })).filter((x) => x.top !== null);
  const monopolies = shares.filter((x) => x.top > 0.85 && x.p.automationShare < 0.5);
  assert.ok(monopolies.length >= 2 && monopolies.length <= 3, `Kopfmonopole ${monopolies.length}`);
  assert.ok(monopolies.some((x) => x.p.executions.length <= 4));
  const distributed = shares.filter((x) => x.top >= 0.2 && x.top <= 0.3);
  assert.equal(distributed.length, 2);
});

test('Der Datensatz passt in Forge Storage: kein Prozess über 240 KiB', () => {
  for (const p of processes) {
    assert.ok(Buffer.byteLength(JSON.stringify(p)) < 240 * 1024, p.id);
  }
});

test('Forge Storage: Ablage und Rücklesen liefern denselben Datensatz', async () => {
  const stored = new Map();
  const store = {
    set: async (key, value) => stored.set(key, JSON.parse(JSON.stringify(value))),
    get: async (key) => stored.get(key),
  };
  assert.equal(await readDemoDataset(store), null, 'vor dem Ablegen leer');
  const result = await seedDemoDataset(store);
  assert.equal(result.processCount, processes.length);
  assert.ok(stored.has(DEMO_WINDOW_KEY));
  assert.ok(stored.has(DEMO_PROCESS_IDS_KEY));
  assert.ok(stored.has(demoProcessKey('rt-vpn-access')));
  assert.deepEqual(await readDemoDataset(store), loadDemoDataset());
});
