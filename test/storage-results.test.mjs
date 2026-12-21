// Tests für die Ergebnisablage (US-27).
//
// Die Forge Key-Value-Ablage ist hier eine Map. Geprüft wird die Reihenfolge
// beim Schreiben und Löschen, der Umgang mit einem halben Lauf und das Alter,
// denn genau daran hängt die Aussage der Oberfläche.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  runKey,
  SCHEMA_VERSION,
  ageInHours,
  ageWording,
  clearRun,
  isStale,
  loadRun,
  processKey,
  saveRun,
  STALE_AFTER_HOURS,
} from '../src/storage/results.js';

// Eine Ablage, die aufzeichnet, in welcher Reihenfolge geschrieben wurde,
// und die auf Wunsch bei einem bestimmten Schlüssel scheitert.
function fakeStorage({ failOn = null } = {}) {
  const map = new Map();
  const writes = [];
  return {
    map,
    writes,
    async get(key) {
      return map.has(key) ? structuredClone(map.get(key)) : undefined;
    },
    async set(key, value) {
      if (failOn && key === failOn) throw new Error(`storage refused ${key}`);
      writes.push(key);
      map.set(key, structuredClone(value));
    },
    async delete(key) {
      writes.push(`delete ${key}`);
      map.delete(key);
    },
  };
}

const PROCESSES = [
  { processId: 'p1', label: 'Employee offboarding', score: 0.78, breakdown: { signals: {} } },
  { processId: 'p2', label: 'Hardware request', score: null, degraded: true, breakdown: null },
];

const RUN = {
  processes: PROCESSES,
  computedAt: '2026-12-21T09:00:00.000Z',
  window: { from: '2025-12-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' },
  projectKey: 'US',
  diagnostics: { issueCount: 42 },
};

test('Ein Lauf wird abgelegt und vollstaendig wieder gelesen', async () => {
  const storage = fakeStorage();
  await saveRun(storage, RUN);
  const loaded = await loadRun(storage, 'US');
  assert.equal(loaded.computedAt, RUN.computedAt);
  assert.equal(loaded.projectKey, 'US');
  assert.equal(loaded.processes.length, 2);
  assert.deepEqual(loaded.missingProcessIds, []);
  assert.equal(loaded.diagnostics.issueCount, 42);
});

test('Ein Prozess ohne Wert behaelt null und wird nicht zu einer Null', async () => {
  const storage = fakeStorage();
  await saveRun(storage, RUN);
  const loaded = await loadRun(storage, 'US');
  const degraded = loaded.processes.find((p) => p.processId === 'p2');
  assert.equal(degraded.score, null);
  assert.equal(degraded.degraded, true);
});

test('Der Kopfeintrag wird zuletzt geschrieben', async () => {
  const storage = fakeStorage();
  await saveRun(storage, RUN);
  assert.equal(storage.writes.at(-1), runKey('US'));
  assert.deepEqual(storage.writes.slice(0, 2), [processKey('US', 'p1'), processKey('US', 'p2')]);
});

test('Bricht der Lauf vor dem Kopfeintrag ab, bleibt der alte Stand sichtbar', async () => {
  const storage = fakeStorage();
  await saveRun(storage, RUN);
  const first = await loadRun(storage, 'US');

  // Zweiter Lauf, der beim zweiten Prozess scheitert.
  const failing = {
    ...storage,
    async set(key, value) {
      if (key === processKey('US', 'p2')) throw new Error('storage refused');
      return storage.set(key, value);
    },
  };
  await assert.rejects(() =>
    saveRun(failing, { ...RUN, computedAt: '2026-12-21T12:00:00.000Z' }),
  );

  const after = await loadRun(storage, 'US');
  assert.equal(after.computedAt, first.computedAt, 'Der Kopfeintrag darf sich nicht bewegt haben');
});

test('Ein fehlender Prozesseintrag wird gemeldet, nicht uebergangen', async () => {
  const storage = fakeStorage();
  await saveRun(storage, RUN);
  storage.map.delete(processKey('US', 'p2'));
  const loaded = await loadRun(storage, 'US');
  assert.equal(loaded.processes.length, 1);
  assert.deepEqual(loaded.missingProcessIds, ['p2']);
});

test('Ein Stand aus einer aelteren Fassung wird verworfen, nicht gedeutet', async () => {
  const storage = fakeStorage();
  await saveRun(storage, RUN);
  storage.map.set(runKey('US'), { ...storage.map.get(runKey('US')), schemaVersion: SCHEMA_VERSION - 1 });
  assert.equal(await loadRun(storage, 'US'), null);
});

test('Ohne Lauf gibt loadRun null zurueck', async () => {
  assert.equal(await loadRun(fakeStorage(), 'US'), null);
});

test('Ein Lauf ohne Zeitstempel wird abgelehnt', async () => {
  const storage = fakeStorage();
  await assert.rejects(() => saveRun(storage, { ...RUN, computedAt: null }));
});

test('clearRun loescht den Kopfeintrag zuerst', async () => {
  const storage = fakeStorage();
  await saveRun(storage, RUN);
  storage.writes.length = 0;
  const result = await clearRun(storage, 'US');
  assert.equal(result.cleared, 2);
  assert.equal(storage.writes[0], `delete ${runKey('US')}`);
  assert.equal(storage.map.size, 0);
});

test('Das Alter wird in Stunden gerechnet', () => {
  const now = Date.parse('2026-12-21T12:00:00.000Z');
  assert.equal(ageInHours('2026-12-21T09:00:00.000Z', now), 3);
});

test('Ohne Zeitstempel ist das Alter null und nicht null Stunden', () => {
  assert.equal(ageInHours(null), null);
  assert.equal(ageInHours('kein Datum'), null);
});

test('Ohne Zeitstempel gilt ein Stand als veraltet', () => {
  assert.equal(isStale(null), true);
});

test('Genau an der Schwelle gilt ein Stand als veraltet', () => {
  const now = Date.parse('2026-12-21T12:00:00.000Z');
  const exactly = new Date(now - STALE_AFTER_HOURS * 3_600_000).toISOString();
  assert.equal(isStale(exactly, now), true);
  const justUnder = new Date(now - (STALE_AFTER_HOURS - 1) * 3_600_000).toISOString();
  assert.equal(isStale(justUnder, now), false);
});

test('Das Alter wird fuer die Oberflaeche formuliert', () => {
  const now = Date.parse('2026-12-21T12:00:00.000Z');
  assert.equal(ageWording('2026-12-21T11:40:00.000Z', now), 'less than an hour ago');
  assert.equal(ageWording('2026-12-21T10:30:00.000Z', now), 'an hour ago');
  assert.equal(ageWording('2026-12-21T04:00:00.000Z', now), '8 hours ago');
  assert.equal(ageWording('2026-12-20T10:00:00.000Z', now), 'a day ago');
  assert.equal(ageWording('2026-12-18T10:00:00.000Z', now), '3 days ago');
  assert.equal(ageWording(null, now), 'at an unknown time');
});

test('Keine Gedankenstriche in den Formulierungen', () => {
  const now = Date.parse('2026-12-21T12:00:00.000Z');
  for (const at of ['2026-12-21T11:40:00.000Z', '2026-12-20T10:00:00.000Z', null]) {
    const text = ageWording(at, now);
    assert.ok(!text.includes('\u2014') && !text.includes('\u2013'), text);
  }
});

test('Ein Lauf im alten Format wird verworfen, nicht halb gelesen', async () => {
  // Der Fehler, der eine Stunde gekostet hat: das Format eines
  // Prozesseintrags hat sich geaendert, die Schemaversion nicht. Ein alter
  // Lauf wurde daraufhin nicht verworfen, sondern still falsch gelesen, und
  // die Seite bekam eine Matrix ohne Punkte und ohne Luecken.
  const storage = fakeStorage();
  await storage.set(runKey('US'), {
    schemaVersion: SCHEMA_VERSION - 1,
    computedAt: '2026-12-21T09:00:00.000Z',
    processIds: ['p1'],
  });
  assert.equal(await loadRun(storage, 'US'), null);
});

test('Laeufe verschiedener Projekte liegen getrennt', async () => {
  // Der Fehler, den Martin gefunden hat: der Lauf lag unter einem festen
  // Schluessel, also zeigte jedes Projekt die Zahlen des zuletzt gelesenen.
  // Unter der Seite eines Projekts standen die Werte eines anderen, und
  // nichts sagte es.
  const storage = fakeStorage();
  await saveRun(storage, { ...RUN, projectKey: 'US' });
  await saveRun(storage, {
    ...RUN,
    projectKey: 'MELUMA',
    computedAt: '2026-12-21T11:00:00.000Z',
    processes: [{ processId: 'm1', label: 'Anderes', score: 0.1, breakdown: null }],
  });

  const us = await loadRun(storage, 'US');
  const meluma = await loadRun(storage, 'MELUMA');
  assert.equal(us.projectKey, 'US');
  assert.equal(meluma.projectKey, 'MELUMA');
  assert.equal(us.processes.length, 2);
  assert.equal(meluma.processes.length, 1);
  assert.equal(meluma.processes[0].label, 'Anderes');
});

test('Ein Projekt ohne Lauf bekommt keinen fremden', async () => {
  const storage = fakeStorage();
  await saveRun(storage, { ...RUN, projectKey: 'US' });
  assert.equal(await loadRun(storage, 'MELUMA'), null);
});

test('Loeschen trifft nur das eigene Projekt', async () => {
  const storage = fakeStorage();
  await saveRun(storage, { ...RUN, projectKey: 'US' });
  await saveRun(storage, { ...RUN, projectKey: 'MELUMA' });
  await clearRun(storage, 'US');
  assert.equal(await loadRun(storage, 'US'), null);
  assert.ok(await loadRun(storage, 'MELUMA'));
});

test('Ohne Projektschluessel wird nicht gespeichert', async () => {
  const storage = fakeStorage();
  await assert.rejects(() => saveRun(storage, { ...RUN, projectKey: null }));
});
