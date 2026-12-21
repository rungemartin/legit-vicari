// Tests für die Übergabeseite (US-29).
//
// Zwei Ebenen, wie im Rest des Projekts: die Zusicherungen über den Inhalt
// gelten der Struktur, weil die die Quelle ist. Die Darstellung bekommt eigene,
// knappe Tests, die nur prüfen, dass nichts verloren geht und nichts
// unmaskiert durchrutscht.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildHandoverPage, renderStorageHtml } from '../src/handover/buildHandoverPage.js';
import { scoreProcess } from '../src/scoring/score.js';
import { loadDemoDataset } from '../src/demo/loadDemoDataset.js';
import { buildCohort, buildMatrix } from '../src/matrix/buildMatrix.js';
import { renderMatrixSvg } from '../src/frontend/matrixSvg.js';

const dataset = loadDemoDataset();
const cohort = buildCohort(dataset.processes, dataset.window);

const pageFor = (processId) => {
  const process = dataset.processes.find((p) => p.id === processId);
  const breakdown = scoreProcess(process, dataset.window, cohort);
  const page = buildHandoverPage({
    process,
    breakdown,
    window: dataset.window,
    computedAt: '2026-12-20T00:00:00.000Z',
  });
  return { process, breakdown, page };
};

const allText = (page) =>
  page.lead +
  ' ' +
  page.sections
    .flatMap((s) => [
      s.heading,
      ...s.blocks.flatMap((b) => {
        if (b.kind === 'paragraph') return [b.text];
        if (b.kind === 'list') return b.items;
        if (b.kind === 'actions') return b.items.flatMap((i) => [i.finding, i.action]);
        if (b.kind === 'table') return [...b.head, ...b.rows.flat()];
        return [];
      }),
    ])
    .join(' ');

const blocksOfKind = (page, kind) =>
  page.sections.flatMap((s) => s.blocks.filter((b) => b.kind === kind));

test('Der Titel nennt den Prozess', () => {
  assert.equal(pageFor('rt-database-access').page.title, 'Handover: Database access and permissions');
});

test('Die Seite hat die fünf Abschnitte aus US-29', () => {
  const headings = pageFor('rt-database-access').page.sections.map((s) => s.heading);
  assert.deepEqual(headings, [
    'Why this process was flagged',
    'Who is involved',
    'Documentation that exists',
    'What is missing, and what to do about it',
    'What this page does not know',
  ]);
});

test('Jede nicht bestandene Prüfung wird zu einer Massnahme', () => {
  // Eine Seite, die nur Befunde auflistet, ist ein weiterer generierter Text.
  const { breakdown, page } = pageFor('rt-database-access');
  const failed = Object.entries(breakdown.signals.coverageChecks).filter(([, ok]) => !ok);
  assert.ok(failed.length > 0, 'Testfall braucht offene Prüfungen');

  const [actions] = blocksOfKind(page, 'actions');
  assert.ok(actions, 'es muss einen Massnahmenblock geben');
  // Dieser Prozess hat Dokumentation, also wird keine Prüfung als Folgefehler
  // unterdrückt. Der Fall ohne Doku steht im Test darunter.
  assert.equal(breakdown.signals.coverageChecks.docExists, true);
  assert.equal(actions.items.length, failed.length);
  for (const item of actions.items) {
    assert.ok(item.finding.length > 0 && item.action.length > 0);
  }
});

test('Fehlende Dokumentation ergibt eine Massnahme, nicht drei', () => {
  // Ohne Dokumentation scheitern drei der fünf Prüfungen: es gibt keine, sie
  // ist nicht geprüft, sie ist nicht ausführbar. Für die Bewertung ist das
  // richtig. Auf der Seite stand dadurch "None was found" und direkt darunter
  // "The documentation has not been reviewed in the last twelve months", also
  // eine Aussage über ein Dokument, das es nicht gibt.
  const { process, breakdown, page } = pageFor('rt-audit-evidence');
  assert.equal((process.docs ?? []).length, 0, 'Testfall braucht einen Prozess ohne Doku');
  assert.equal(breakdown.signals.coverageChecks.docExists, false);

  const [actions] = blocksOfKind(page, 'actions');
  const findings = actions.items.map((i) => i.finding).join(' ');
  assert.match(findings, /No documentation is linked/);
  assert.ok(
    !/has not been reviewed|does not make it executable/.test(findings),
    'Folgefehler fehlender Doku gehören nicht als eigene Befunde auf die Seite',
  );
});

test('Ein vollständig abgesicherter Prozess bekommt keine Aufgabenliste', () => {
  const { breakdown, page } = pageFor('rt-password-reset');
  assert.equal(breakdown.coverage, 1);
  assert.equal(blocksOfKind(page, 'actions').length, 0);
  assert.match(allText(page), /All five checks pass/);
});

test('Die Gegenüberstellung steht nur da, wo sie etwas aussagt', () => {
  // Bei rt-database-access gehen Haltezeit und Assignee weit auseinander,
  // bei rt-vpn-access kaum. Der Absatz gehört nur in den ersten Fall.
  assert.match(allText(pageFor('rt-database-access').page), /would have shown/);
  assert.ok(!/would have shown/.test(allText(pageFor('rt-vpn-access').page)));
});

test('Namen werden nicht erfunden, sondern als auszufüllen markiert', () => {
  // Die App kennt keine Namen und soll keine behaupten.
  const { page } = pageFor('rt-database-access');
  const text = allText(page);
  assert.match(text, /does not store names/);
  assert.match(text, /fill in/);
  assert.ok(!/ACTOR_/.test(text), 'keine internen Kennungen auf der Seite');
  assert.ok(!/ACTOR_/.test(renderStorageHtml(page)), 'auch nicht im erzeugten HTML');
});

test('Eine dünne Datengrundlage wird auf der Seite benannt', () => {
  const degraded = dataset.processes.find((p) => {
    const b = scoreProcess(p, dataset.window, cohort);
    return b.signals.degraded && b.score !== null;
  });
  assert.ok(degraded, 'Datensatz braucht einen degradierten Prozess');
  assert.match(allText(pageFor(degraded.id).page), /indication, not a measurement/);
});

test('Eine Vermutung bei der Doku-Zuordnung wird als Vermutung ausgewiesen', () => {
  // spaceAndTitleMatch ist Stufe 2 der Leiter und damit unsicher (US-44).
  assert.match(allText(pageFor('rt-database-access').page), /this link is a guess/);
});

test('Die Seite sagt, was sie nicht weiss', () => {
  const text = allText(pageFor('rt-audit-evidence').page);
  assert.match(text, /What this page does not know/);
  assert.match(text, /Open work items/);
});

test('Das Storage-Format gibt jeden Abschnitt und jeden Block wieder', () => {
  const { page } = pageFor('rt-database-access');
  const html = renderStorageHtml(page);
  for (const section of page.sections) {
    assert.ok(html.includes(`<h2>${section.heading}</h2>`), `Abschnitt fehlt: ${section.heading}`);
  }
  assert.equal((html.match(/<table>/g) ?? []).length, blocksOfKind(page, 'table').length);
  assert.equal((html.match(/<ol>/g) ?? []).length, blocksOfKind(page, 'actions').length);
  assert.equal((html.match(/<ul>/g) ?? []).length, blocksOfKind(page, 'list').length);
});

test('Das Storage-Format maskiert, was aus den Daten kommt', () => {
  // Ein Prozessname oder eine Dokumentkennung mit spitzen Klammern darf die
  // Seite nicht zerlegen. Die Daten kommen später aus einer fremden Instanz.
  const { process, breakdown } = pageFor('rt-database-access');
  const page = buildHandoverPage({
    process: { ...process, docs: [{ ...process.docs[0], id: '<script>x</script>' }] },
    breakdown,
    window: dataset.window,
    computedAt: '2026-12-20T00:00:00.000Z',
  });
  const html = renderStorageHtml(page);
  assert.ok(!html.includes('<script>'), 'spitze Klammern aus Daten müssen maskiert sein');
  assert.match(html, /&lt;script&gt;/);
});

// --- Keine Akteurs-Schlüssel in der Oberfläche (US-23, Gegenlesen 20.12.2026) ---

test('Kein Akteurs-Schlüssel erreicht Seite, HTML oder Fläche', () => {
  // Der Test darüber sucht die Zeichenkette ACTOR_. Das ist nur der Name der
  // Konstanten im Generator: im Datensatz stehen 64-stellige Hex-Schlüssel.
  // Gegen die hat bisher nichts geprüft, obwohl genau sie die Pseudonymisierung
  // tragen. Ein Schlüssel auf der Seite wäre keine Namensnennung, aber eine
  // stabile Kennung, über die zwei Prozesse derselben Person zugeordnet werden
  // könnten.
  const keys = [
    ...new Set(
      dataset.processes.flatMap((p) =>
        p.executions.flatMap((e) => [
          ...e.assignments.map((a) => a.actorId),
          ...e.changelogActors,
          e.finalAssignee,
        ]),
      ),
    ),
  ].filter((id) => typeof id === 'string' && id.length > 0);

  assert.ok(keys.length > 0, 'Testfall braucht Akteurs-Schlüssel im Datensatz');

  const matrix = buildMatrix(dataset, '2026-12-20T00:00:00.000Z');
  const surfaces = [
    JSON.stringify(matrix),
    renderMatrixSvg(matrix),
    ...dataset.processes.map((p) => {
      const page = buildHandoverPage({
        process: p,
        breakdown: scoreProcess(p, dataset.window, cohort),
        window: dataset.window,
        computedAt: '2026-12-20T00:00:00.000Z',
      });
      return JSON.stringify(page) + renderStorageHtml(page);
    }),
  ].join('\n');

  for (const key of keys) {
    assert.ok(!surfaces.includes(key), `Akteurs-Schlüssel ${key.slice(0, 12)}… steht in der Ausgabe`);
  }

  // Und keine andere lange Hex-Kette, falls ein Schlüssel je anders gebildet wird.
  assert.ok(
    !/\b[0-9a-f]{32,}\b/.test(surfaces),
    'eine lange Hex-Kette steht in der Ausgabe',
  );
});

test('Die Seite sagt, wohin die Zeit ging, wenn Automation sie hielt', () => {
  // Ohne diesen Satz steht in der Seite, dass kaum etwas einer Person
  // zuzuordnen war, und der Leser erfaehrt nie warum.
  const process = {
    id: 'rt-auto',
    label: 'Mostly automated',
    executions: dataset.processes[0].executions,
    docs: [],
    deputyNamed: false,
    slaOrCompliance: false,
    impactOnFailure: 'medium',
    automationShare: 0.99,
  };
  const breakdown = scoreProcess(process, dataset.window, cohort);
  const page = buildHandoverPage({
    process,
    breakdown,
    window: dataset.window,
    computedAt: '2026-12-21T12:00:00.000Z',
  });
  const why = page.sections.find((s) => s.heading === 'Why this process was flagged');
  const text = JSON.stringify(why);
  assert.ok(text.includes('held the work items'), text.slice(0, 200));
  assert.ok(text.includes('possession, not effort'), text.slice(0, 200));
});

test('Ohne Automation steht der Satz nicht in der Seite', () => {
  const process = {
    ...dataset.processes[0],
    automationShare: 0,
  };
  const breakdown = scoreProcess(process, dataset.window, cohort);
  const page = buildHandoverPage({
    process,
    breakdown,
    window: dataset.window,
    computedAt: '2026-12-21T12:00:00.000Z',
  });
  const why = page.sections.find((s) => s.heading === 'Why this process was flagged');
  assert.ok(!JSON.stringify(why).includes('possession, not effort'));
});
