// Tests für den Satz, der beschreibt, was ein Live-Lauf getan hat.
//
// Dieser Satz ist der Beleg dafür, dass gelesen wurde. Ein Fehler darin wäre
// eine falsche Aussage über die Herkunft der Zahlen, und das ist genau die
// Sorte Fehler, die dieses Produkt nicht machen darf.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { runWording, asShare, contributorSentence } from '../src/frontend/scoreText.js';

test('Der Satz nennt Vorgaenge, Seiten und die Gruppierung', () => {
  const text = runWording({
    diagnostics: { issueCount: 412, pages: 5, groupedBy: 'requestType', docsSearched: true, docs: { pageCount: 128 } },
  });
  assert.ok(text.includes('412 work items over 5 pages'), text);
  assert.ok(text.includes('grouped by request type'), text);
  assert.ok(text.includes('128 pages scanned'), text);
});

test('Ohne gewaehlten Bereich sagt der Satz, dass nicht gesucht wurde', () => {
  const text = runWording({ diagnostics: { issueCount: 10, pages: 1, docsSearched: false } });
  assert.ok(text.includes('not searched'), text);
  assert.ok(!text.includes('scanned for documentation'), text);
});

test('Nachgeladene Verlaeufe werden nur genannt, wenn es welche gab', () => {
  const without = runWording({ diagnostics: { issueCount: 10, pages: 1, refetchedChangelogs: 0 } });
  assert.ok(!without.includes('changelog'), without);
  const with1 = runWording({ diagnostics: { issueCount: 10, pages: 1, refetchedChangelogs: 1 } });
  assert.ok(with1.includes('1 changelog fetched in full'), with1);
  const many = runWording({ diagnostics: { issueCount: 10, pages: 1, refetchedChangelogs: 7 } });
  assert.ok(many.includes('7 changelogs fetched in full'), many);
});

test('Einzahl und Mehrzahl stimmen bei den Seiten', () => {
  assert.ok(runWording({ diagnostics: { issueCount: 3, pages: 1 } }).includes('over 1 page,'));
  assert.ok(runWording({ diagnostics: { issueCount: 3, pages: 2 } }).includes('over 2 pages,'));
});

test('Angegebene Absicherung wird genannt, wenn es welche gibt', () => {
  const text = runWording({ diagnostics: { issueCount: 3, pages: 1, statedProcessCount: 2 } });
  assert.ok(text.includes('2 processes with stated coverage'), text);
  const none = runWording({ diagnostics: { issueCount: 3, pages: 1, statedProcessCount: 0 } });
  assert.ok(!none.includes('stated coverage'), none);
});

test('Ohne Diagnose bricht der Satz nicht, er sagt nur weniger', () => {
  const text = runWording({});
  assert.ok(text.length > 0);
  assert.ok(text.endsWith('.'), text);
});

test('Keine Gedankenstriche im Satz', () => {
  const text = runWording({
    diagnostics: { issueCount: 412, pages: 5, groupedBy: 'requestType', docsSearched: true, docs: { pageCount: 128 }, refetchedChangelogs: 7, statedProcessCount: 2 },
  });
  assert.ok(!text.includes('\u2014') && !text.includes('\u2013'), text);
});

test('Die Zeile sagt, welche Kontotypen als Menschen und welche als Automation zaehlten', () => {
  const text = runWording({
    diagnostics: {
      issueCount: 43,
      pages: 1,
      accountTypes: { atlassian: 30, app: 12, agent: 1 },
      appAccountTypes: ['app'],
    },
  });
  assert.ok(text.includes('atlassian'), text);
  assert.ok(text.includes('agent'), text);
  assert.ok(text.includes('as automation'), text);
  // Der entscheidende Punkt: ein unbekannter Typ steht bei den Menschen,
  // damit sichtbar ist, dass er als Person gezaehlt wurde.
  const peoplePart = text.slice(text.indexOf('account types seen'), text.indexOf('counted as people'));
  assert.ok(peoplePart.includes('agent'), peoplePart);
  assert.ok(!peoplePart.includes('app,'), peoplePart);
});

test('Ohne Kontotypen bleibt die Zeile unveraendert', () => {
  const text = runWording({ diagnostics: { issueCount: 5, pages: 1 } });
  assert.ok(!text.includes('account types'), text);
});

test('Ein Anteil knapp ueber null heisst nicht null', () => {
  // Der Widerspruch, den Martin in der Detailansicht gesehen hat: daneben
  // stand, die Zahl sei aus der Haltezeit gemessen, und die Leiter waehlt
  // die Haltezeit nur bei einer Abdeckung ueber null.
  assert.equal(asShare(0.004), 'under 1%');
  assert.equal(asShare(0.0001), 'under 1%');
});

test('Null bleibt null', () => {
  // "Keine einzige Minute zuordenbar" und "fast keine" sind verschiedene
  // Befunde.
  assert.equal(asShare(0), '0%');
});

test('Ein Anteil knapp unter eins heisst nicht eins', () => {
  assert.equal(asShare(0.999), 'over 99%');
  assert.equal(asShare(1), '100%');
});

test('Gewoehnliche Anteile werden gerundet', () => {
  assert.equal(asShare(0.49), '49%');
  assert.equal(asShare(0.655), '66%');
});

test('Ein unbrauchbarer Wert wird nicht als Zahl ausgegeben', () => {
  assert.equal(asShare(NaN), 'unknown');
  assert.equal(asShare(undefined), 'unknown');
});

test('Der Beitragssatz nennt, wovon die Anteile ein Anteil sind', () => {
  // Auf der Rueckfallstufe sind die Anteile keine Haltezeit, sondern
  // Nennungen im Aenderungsverlauf. Der Satz behauptete trotzdem eine
  // Messung der Haltezeit.
  const base = { shareDistribution: [0.49, 0.3, 0.21], effectiveContributors: 2.6 };
  const held = contributorSentence({ ...base, concentrationBasis: 'holderTime' });
  assert.ok(held.includes('of the handling time'), held);

  const changelog = contributorSentence({ ...base, concentrationBasis: 'changelogActors' });
  assert.ok(changelog.includes('of the changelog activity'), changelog);
  assert.ok(!changelog.includes('handling time'), changelog);
});

test('Ohne Grundlage behauptet der Satz keine Messung', () => {
  const text = contributorSentence({
    shareDistribution: [],
    effectiveContributors: 0,
    concentrationBasis: 'none',
  });
  assert.ok(!text.includes('handling time'), text);
});
