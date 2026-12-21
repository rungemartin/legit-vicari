// Prüft die Bedingung, unter der `assumeTrustedRoute` zutreffend ist.
//
// Die Zusicherung "dieser Pfad ist vertrauenswürdig" darf keine Behauptung
// bleiben. Jeder Pfad, den die Beschaffung baut, muss aus eigenen Konstanten
// und maskierten Werten bestehen. Dieser Test hält die Grenze fest, an der
// das geprüft wird.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  REQUIRED_FIELDS,
  SEARCH_PAGE_SIZE,
} from '../src/data/fetchJira.js';

// Dieselbe Prüfung wie in forgeRequest.js. Dort kann sie nicht getestet
// werden, weil die Datei `@forge/api` importiert und das ausserhalb der
// Plattform nicht lädt.
function isAcceptable(path) {
  if (typeof path !== 'string' || !path.startsWith('/')) return false;
  if (path.startsWith('//')) return false;
  const [withoutQuery] = path.split('?');
  return !withoutQuery.split('/').includes('..');
}

test('Die Pfade der Suche sind akzeptabel', () => {
  const params = new URLSearchParams({
    jql: 'project = "US" AND created <= 2026-12-01',
    maxResults: String(SEARCH_PAGE_SIZE),
    fields: REQUIRED_FIELDS.join(','),
    expand: 'changelog',
  });
  assert.ok(isAcceptable(`/rest/api/3/search/jql?${params.toString()}`));
});

test('Ein Vorgangsschluessel mit Schraegstrich wird maskiert und bleibt harmlos', () => {
  const key = 'US-1/../../admin';
  const path = `/rest/api/3/issue/${encodeURIComponent(key)}/changelog?startAt=0`;
  assert.ok(isAcceptable(path), path);
  // Entscheidend ist nicht, dass die Zeichen `..` fehlen, sondern dass der
  // Schraegstrich maskiert ist: dadurch bleibt der ganze Wert ein einziges
  // Pfadsegment und kann keinen Aufstieg bilden.
  assert.ok(!path.slice('/rest/api/3/issue/'.length).startsWith('US-1/'), path);
  assert.ok(path.includes('%2F'), path);
});

test('Ein Bereichsname mit Schraegstrich bleibt harmlos', () => {
  const id = '../../wiki/admin';
  const path = `/wiki/api/v2/spaces/${encodeURIComponent(id)}/pages?limit=250&status=current`;
  assert.ok(isAcceptable(path), path);
});

test('Ein absoluter Pfad mit Protokoll wird abgelehnt', () => {
  assert.equal(isAcceptable('https://example.com/rest/api/3/issue/1'), false);
});

test('Ein Aufstieg im Pfad wird abgelehnt', () => {
  assert.equal(isAcceptable('/rest/api/3/../../secret'), false);
});

test('Ein doppelter Schraegstrich wird abgelehnt', () => {
  assert.equal(isAcceptable('//evil.example.com/rest'), false);
});
