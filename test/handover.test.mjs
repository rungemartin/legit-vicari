// Tests für die Vorlage der Übergabeseite (US-29).
//
// Geprüft wird, dass jede Lücke zu einer Massnahme wird und dass die Seite
// nichts behauptet, was sie nicht weiss. Das Aussehen prüft kein Test.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildHandoverPage } from '../src/handover/buildHandoverPage.js';
import { scoreProcess } from '../src/scoring/score.js';
import { loadDemoDataset } from '../src/demo/loadDemoDataset.js';
import { buildCohort } from '../src/matrix/buildMatrix.js';

const dataset = loadDemoDataset();
const cohort = buildCohort(dataset.processes, dataset.window);

const pageFor = (processId) => {
  const process = dataset.processes.find((p) => p.id === processId);
  const breakdown = scoreProcess(process, dataset.window, cohort);
  return {
    process,
    breakdown,
    page: buildHandoverPage({
      process,
      breakdown,
      window: dataset.window,
      computedAt: '2026-12-20T00:00:00.000Z',
    }),
  };
};

test('Der Titel nennt den Prozess', () => {
  const { page } = pageFor('rt-database-access');
  assert.equal(page.title, 'Handover: Database access and permissions');
});

test('Jede nicht bestandene Prüfung wird zu einer Massnahme', () => {
  // Eine Seite, die nur Befunde auflistet, ist ein weiterer generierter Text.
  const { breakdown, page } = pageFor('rt-database-access');
  const failed = Object.entries(breakdown.signals.coverageChecks).filter(([, ok]) => !ok);
  assert.ok(failed.length > 0, 'Testfall braucht offene Prüfungen');

  const items = page.body.match(/<li><p><strong>/g) ?? [];
  assert.equal(items.length, failed.length);
});

test('Ein vollständig abgesicherter Prozess bekommt keine Aufgabenliste', () => {
  const { breakdown, page } = pageFor('rt-password-reset');
  assert.equal(breakdown.coverage, 1);
  assert.match(page.body, /All five checks pass/);
  assert.ok(!page.body.includes('<ol>'), 'ohne offene Punkte keine nummerierte Liste');
});

test('Die Gegenüberstellung steht nur da, wo sie etwas aussagt', () => {
  // Bei rt-database-access gehen Haltezeit und Assignee weit auseinander,
  // bei rt-vpn-access kaum. Der Absatz gehört nur in den ersten Fall.
  assert.match(pageFor('rt-database-access').page.body, /would have shown/);
  assert.ok(!pageFor('rt-vpn-access').page.body.includes('would have shown'));
});

test('Namen werden nicht erfunden, sondern als auszufüllen markiert', () => {
  // Die App kennt keine Namen und soll keine behaupten.
  const { page } = pageFor('rt-database-access');
  assert.match(page.body, /does not store names/);
  assert.match(page.body, /<em>fill in<\/em>/);
  assert.ok(!/ACTOR_/.test(page.body), 'keine internen Kennungen auf der Seite');
});

test('Eine dünne Datengrundlage wird auf der Seite benannt', () => {
  const degraded = dataset.processes.find((p) => {
    const b = scoreProcess(p, dataset.window, cohort);
    return b.signals.degraded && b.score !== null;
  });
  assert.ok(degraded, 'Datensatz braucht einen degradierten Prozess');
  const { page } = pageFor(degraded.id);
  assert.match(page.body, /indication, not a measurement/);
});

test('Eine Vermutung bei der Doku-Zuordnung wird als Vermutung ausgewiesen', () => {
  // spaceAndTitleMatch ist Stufe 2 der Leiter und damit unsicher (US-44).
  const { page } = pageFor('rt-database-access');
  assert.match(page.body, /this link is a guess/);
});

test('Die Seite sagt, was sie nicht weiss', () => {
  const { page } = pageFor('rt-audit-evidence');
  assert.match(page.body, /What this page does not know/);
  assert.match(page.body, /Open work items/);
});
