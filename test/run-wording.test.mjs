// Tests für den Satz, der beschreibt, was ein Live-Lauf getan hat.
//
// Dieser Satz ist der Beleg dafür, dass gelesen wurde. Ein Fehler darin wäre
// eine falsche Aussage über die Herkunft der Zahlen, und das ist genau die
// Sorte Fehler, die dieses Produkt nicht machen darf.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { runWording } from '../src/frontend/scoreText.js';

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
