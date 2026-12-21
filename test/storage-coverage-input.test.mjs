// Tests für die manuell erfasste Absicherung.
//
// Der Kern: "nicht angegeben" und "mit nein beantwortet" müssen
// unterscheidbar bleiben. Sobald das verschwimmt, sieht eine Behauptung aus
// wie eine Messung, und genau das soll diese App nicht tun.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  IMPACT_VALUES,
  clearCoverageInput,
  loadCoverageInput,
  saveCoverageInput,
  statedWording,
  validateEntry,
} from '../src/storage/coverageInput.js';

function fakeStorage() {
  const map = new Map();
  return {
    map,
    async get(key) { return map.has(key) ? structuredClone(map.get(key)) : undefined; },
    async set(key, value) { map.set(key, structuredClone(value)); },
    async delete(key) { map.delete(key); },
  };
}

test('Eine unbekannte Auswirkung wird abgelehnt, nicht auf medium gesetzt', async () => {
  assert.ok(validateEntry({ impactOnFailure: 'katastrophal' }).length > 0);
  const storage = fakeStorage();
  await assert.rejects(() =>
    saveCoverageInput(storage, 'US', 'p1', { impactOnFailure: 'katastrophal' }),
  );
  assert.deepEqual(await loadCoverageInput(storage, 'US'), {});
});

test('Alle Werte des Vertrags werden angenommen', () => {
  for (const value of IMPACT_VALUES) {
    assert.deepEqual(validateEntry({ impactOnFailure: value }), []);
  }
});

test('Ein Schalter muss wahr oder falsch sein', () => {
  assert.ok(validateEntry({ deputyNamed: 'ja' }).length > 0);
  assert.deepEqual(validateEntry({ deputyNamed: false }), []);
});

test('Eine Angabe traegt, wann sie gemacht wurde', async () => {
  const storage = fakeStorage();
  const saved = await saveCoverageInput(storage, 'US', 'p1', { deputyNamed: true }, {
    statedBy: 'actor-key',
    now: '2026-12-21T10:00:00.000Z',
  });
  assert.equal(saved.statedAt, '2026-12-21T10:00:00.000Z');
  assert.equal(saved.statedBy, 'actor-key');
});

test('Zwei Angaben zum selben Prozess ergaenzen sich, statt einander zu loeschen', async () => {
  const storage = fakeStorage();
  await saveCoverageInput(storage, 'US', 'p1', { deputyNamed: true });
  await saveCoverageInput(storage, 'US', 'p1', { impactOnFailure: 'high' });
  const entries = await loadCoverageInput(storage, 'US');
  assert.equal(entries.p1.deputyNamed, true);
  assert.equal(entries.p1.impactOnFailure, 'high');
});

test('Angaben verschiedener Projekte liegen getrennt', async () => {
  const storage = fakeStorage();
  await saveCoverageInput(storage, 'US', 'p1', { deputyNamed: true });
  await saveCoverageInput(storage, 'XX', 'p1', { deputyNamed: false });
  assert.equal((await loadCoverageInput(storage, 'US')).p1.deputyNamed, true);
  assert.equal((await loadCoverageInput(storage, 'XX')).p1.deputyNamed, false);
});

test('Loeschen entfernt den Eintrag, statt ihn auf nein zu setzen', async () => {
  const storage = fakeStorage();
  await saveCoverageInput(storage, 'US', 'p1', { deputyNamed: true });
  assert.equal(await clearCoverageInput(storage, 'US', 'p1'), true);
  const entries = await loadCoverageInput(storage, 'US');
  assert.ok(!('p1' in entries), 'Der Eintrag muss ganz weg sein');
});

test('Ohne Angaben ist das Ergebnis leer und nicht voller Standardwerte', async () => {
  assert.deepEqual(await loadCoverageInput(fakeStorage(), 'US'), {});
});

test('Ein Stand aus einer aelteren Fassung wird verworfen', async () => {
  const storage = fakeStorage();
  await saveCoverageInput(storage, 'US', 'p1', { deputyNamed: true });
  const key = [...storage.map.keys()][0];
  storage.map.set(key, { ...storage.map.get(key), schemaVersion: 0 });
  assert.deepEqual(await loadCoverageInput(storage, 'US'), {});
});

test('Die Formulierung sagt, dass jemand etwas angegeben hat', () => {
  assert.equal(statedWording({ statedAt: '2026-12-21T10:00:00.000Z' }), 'stated on 2026-12-21');
  assert.equal(statedWording(null), 'not stated');
  assert.equal(statedWording({}), 'not stated');
});

test('Keine Gedankenstriche in den Formulierungen', () => {
  for (const entry of [{ statedAt: '2026-12-21T10:00:00.000Z' }, null]) {
    const text = statedWording(entry);
    assert.ok(!text.includes('\u2014') && !text.includes('\u2013'), text);
  }
});
