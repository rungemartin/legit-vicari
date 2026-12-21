// Tests für die Confluence-Beschaffung (US-25).
//
// Die Verknüpfungsleiter selbst ist in data-docs.test.mjs geprüft. Hier geht
// es um das Holen: Blättern, Label nur für Kandidaten, und vor allem um den
// Unterschied zwischen "nichts gefunden" und "nicht gesucht".

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_PAGES,
  buildDocRefsForProcesses,
  fetchPageLabels,
  fetchSpacePages,
  reviewedAtFromLabels,
} from '../src/data/fetchConfluence.js';

function fakeRequest(handler) {
  const calls = [];
  const request = async (path) => {
    calls.push(path);
    return handler(path);
  };
  request.calls = calls;
  return request;
}

function page(id, title, { version = '2026-06-01T10:00:00.000Z', ownerId = 'owner-1' } = {}) {
  return { id, title, spaceId: '100', ownerId, version: { createdAt: version } };
}

test('Ein Ueberpruefungsdatum wird aus dem Label gelesen', () => {
  assert.equal(reviewedAtFromLabels(['reviewed-2026-06']), '2026-06-01T00:00:00.000Z');
  assert.equal(reviewedAtFromLabels(['geprueft_2025_11_14']), '2025-11-14T00:00:00.000Z');
});

test('Das neueste Ueberpruefungslabel gewinnt', () => {
  assert.equal(
    reviewedAtFromLabels(['reviewed-2024-01', 'reviewed-2026-03', 'irgendwas']),
    '2026-03-01T00:00:00.000Z',
  );
});

test('Ohne passendes Label bleibt das Datum leer und wird nicht geraten', () => {
  assert.equal(reviewedAtFromLabels(['howto', 'kb']), null);
  assert.equal(reviewedAtFromLabels([]), null);
});

test('fetchSpacePages blaettert ueber _links.next', async () => {
  let call = 0;
  const request = fakeRequest(() => {
    call += 1;
    return call === 1
      ? { results: [page('1', 'A')], _links: { next: '/api/v2/spaces/100/pages?cursor=zwei' } }
      : { results: [page('2', 'B')], _links: {} };
  });
  const { pages, truncated } = await fetchSpacePages({ request, spaceId: '100' });
  assert.deepEqual(pages.map((p) => p.id), ['1', '2']);
  assert.equal(truncated, false);
  assert.ok(request.calls[1].startsWith('/wiki/'), request.calls[1]);
});

test('Eine zu grosse Wissensdatenbank wird als abgeschnitten gemeldet, nicht still gekuerzt', async () => {
  const many = Array.from({ length: MAX_PAGES }, (_, i) => page(String(i), `Seite ${i}`));
  const request = fakeRequest(() => ({ results: many, _links: { next: '/api/v2/weiter' } }));
  const { truncated } = await fetchSpacePages({ request, spaceId: '100' });
  assert.equal(truncated, true);
});

test('fetchPageLabels gibt die Namen zurueck', async () => {
  const request = fakeRequest(() => ({ results: [{ name: 'kb' }, { name: 'reviewed-2026-06' }, {}] }));
  assert.deepEqual(await fetchPageLabels({ request, pageId: '1' }), ['kb', 'reviewed-2026-06']);
});

test('Ohne gewaehlten Bereich wird nicht gesucht, und das wird so gesagt', async () => {
  const request = fakeRequest(() => {
    throw new Error('Es darf kein Aufruf passieren');
  });
  const result = await buildDocRefsForProcesses({
    request,
    spaceId: null,
    processes: [{ processId: 'p1', label: 'Employee offboarding' }],
  });
  assert.equal(result.searched, false);
  assert.equal(result.reason, 'noKnowledgeBaseSpaceChosen');
  assert.deepEqual(result.byProcessId, {});
  assert.equal(request.calls.length, 0);
});

test('Label werden nur fuer Kandidaten geholt, nicht fuer den ganzen Bereich', async () => {
  const pages = [
    page('1', 'Employee offboarding'),
    page('2', 'Kantinenplan'),
    page('3', 'Urlaubsantrag'),
  ];
  const request = fakeRequest((path) => {
    if (path.includes('/labels')) return { results: [{ name: 'reviewed-2026-06' }] };
    return { results: pages, _links: {} };
  });
  const result = await buildDocRefsForProcesses({
    request,
    spaceId: '100',
    processes: [{ processId: 'p1', label: 'Employee offboarding' }],
  });
  assert.equal(result.searched, true);
  assert.equal(result.diagnostics.labelLookups, 1, 'Es darf nur der Treffer abgefragt werden');
  const labelCalls = request.calls.filter((p) => p.includes('/labels'));
  assert.equal(labelCalls.length, 1);
  assert.ok(labelCalls[0].includes('/pages/1/labels'), labelCalls[0]);
});

test('Das Ueberpruefungsdatum landet im DocRef', async () => {
  const request = fakeRequest((path) => {
    if (path.includes('/labels')) return { results: [{ name: 'reviewed-2026-06' }] };
    return { results: [page('1', 'Employee offboarding')], _links: {} };
  });
  const result = await buildDocRefsForProcesses({
    request,
    spaceId: '100',
    processes: [{ processId: 'p1', label: 'Employee offboarding' }],
  });
  const refs = result.byProcessId.p1;
  assert.equal(refs.docs.length, 1);
  assert.equal(refs.docs[0].lastReviewedAt, '2026-06-01T00:00:00.000Z');
  assert.equal(refs.linkBasis, 'spaceAndTitleMatch');
});

test('Ein Prozess ohne passende Seite bekommt keine Dokumentation und sagt das', async () => {
  const request = fakeRequest((path) => {
    if (path.includes('/labels')) return { results: [] };
    return { results: [page('1', 'Kantinenplan')], _links: {} };
  });
  const result = await buildDocRefsForProcesses({
    request,
    spaceId: '100',
    processes: [{ processId: 'p1', label: 'Employee offboarding' }],
  });
  assert.deepEqual(result.byProcessId.p1.docs, []);
  assert.equal(result.byProcessId.p1.linkBasis, 'none');
  assert.equal(result.searched, true, 'Gesucht wurde, nur nichts gefunden');
});

test('Ein ausdruecklicher Link im Request Type schlaegt den Titeltreffer', async () => {
  const request = fakeRequest((path) => {
    if (path.includes('/labels')) return { results: [] };
    return {
      results: [page('1', 'Employee offboarding'), page('999', 'Ganz anderer Titel')],
      _links: {},
    };
  });
  const result = await buildDocRefsForProcesses({
    request,
    spaceId: '100',
    confluenceHosts: ['example.atlassian.net'],
    processes: [
      {
        processId: 'p1',
        label: 'Employee offboarding',
        description: 'Siehe https://example.atlassian.net/wiki/spaces/KB/pages/999/Anleitung',
      },
    ],
  });
  assert.equal(result.byProcessId.p1.linkBasis, 'requestTypeLink');
  assert.deepEqual(result.byProcessId.p1.docs.map((d) => d.id), ['999']);
});
