// Tests für die Doku-Verknüpfung (US-25). Jedes Abnahmekriterium aus US-25
// hat mindestens einen Test, gekennzeichnet mit "AK". Aufruf: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  articleMetadata,
  buildDocRefs,
  extractDocLinks,
  matchByTitle,
  summarizeDocLinking,
} from '../src/data/docLinks.js';
import { computeCoverage } from '../src/scoring/coverage.js';
import { KB_SPACE_ID, SITE, pageV1License, pagesV2, requestTypes } from './fixtures-confluence.mjs';

const articles = [...Object.values(pagesV2).map((p) => articleMetadata(p)), articleMetadata(pageV1License)];
const OPTIONS = { kbSpaceIds: [KB_SPACE_ID] };
const DOC_REF_KEYS = ['executability', 'hasOwner', 'id', 'inboundLinkCount', 'lastModifiedAt', 'lastReviewedAt', 'linkBasis'];

// Stufe 1 ---------------------------------------------------------------------

test('Stufe 1: Seiten-IDs aus Pfad- und Query-Form, ohne Doppelte, Kurzlinks als ungelöst', () => {
  assert.deepEqual(extractDocLinks(requestTypes.vpnLinked), { pageIds: ['700001'], unresolvedLinks: [] });
  assert.deepEqual(extractDocLinks(requestTypes.mixedLinks), {
    pageIds: ['700004'],
    unresolvedLinks: [`${SITE}/wiki/x/AbCdEf`],
  });
  assert.deepEqual(extractDocLinks(requestTypes.nothing), { pageIds: [], unresolvedLinks: [] });
  assert.deepEqual(extractDocLinks({ name: 'x', description: null, helpText: undefined }), { pageIds: [], unresolvedLinks: [] });
});

test('Stufe 1: mit confluenceHosts zählen nur Links auf diese Hosts', () => {
  const foreign = { description: 'https://someone-else.atlassian.net/wiki/spaces/X/pages/123/Foo' };
  assert.deepEqual(extractDocLinks(foreign).pageIds, ['123']);
  assert.deepEqual(extractDocLinks(foreign, { confluenceHosts: ['example-it.atlassian.net'] }).pageIds, []);
});

// Stufe 2 ---------------------------------------------------------------------

test('Stufe 2: Titel enthält den Namen als Wortfolge, auch mit anderer Schreibweise', () => {
  const hits = matchByTitle('Database access', articles).map((a) => a.id);
  assert.ok(hits.includes('700003'));
});

test('Stufe 2: Treffer über ein Label in Normalform', () => {
  assert.deepEqual(matchByTitle('Employee offboarding', articles).map((a) => a.id), ['700005']);
});

test('Stufe 2: Name aus einem Wort trifft nur exakten Titel oder Label', () => {
  assert.deepEqual(matchByTitle('Access', articles), []);
  assert.deepEqual(matchByTitle('License', articles).map((a) => a.id), ['700004']);
});

test('Stufe 2: Wortgrenzen gelten, Teilwörter treffen nicht', () => {
  const tricky = [{ id: '1', title: 'OpenVPN accessory list', labels: [] }];
  assert.deepEqual(matchByTitle('VPN access', tricky), []);
});

// Zusammenführen ---------------------------------------------------------------

test('AK: Stufe 1 gewinnt gegen Stufe 2, wenn beide greifen', () => {
  // vpnLinked verlinkt 700001, und 700002 trägt den Namen im Titel.
  assert.equal(matchByTitle(requestTypes.vpnLinked.name, articles).length > 0, true);
  const result = buildDocRefs(requestTypes.vpnLinked, articles, OPTIONS);
  assert.equal(result.linkBasis, 'requestTypeLink');
  assert.deepEqual(result.docs.map((d) => [d.id, d.linkBasis]), [['700001', 'requestTypeLink']]);
});

test('AK: ein Titeltreffer ist eine Vermutung und wird nie als Stufe 1 ausgegeben', () => {
  const result = buildDocRefs(requestTypes.databaseByTitle, articles, OPTIONS);
  assert.equal(result.linkBasis, 'spaceAndTitleMatch');
  assert.ok(result.docs.length > 0);
  for (const doc of result.docs) assert.equal(doc.linkBasis, 'spaceAndTitleMatch');
});

test('Stufe 2 nur im KB-Space des Projekts, ohne zugeordneten Space greift sie nicht', () => {
  const result = buildDocRefs(requestTypes.databaseByTitle, articles, OPTIONS);
  assert.deepEqual(result.docs.map((d) => d.id), ['700003']); // nicht 700007 aus dem fremden Space
  const withoutSpace = buildDocRefs(requestTypes.databaseByTitle, articles, {});
  assert.equal(withoutSpace.linkBasis, 'none');
  assert.deepEqual(withoutSpace.docs, []);
});

test('KB-Space lässt sich auch über den Schlüssel zuordnen (v1-Antwort)', () => {
  const result = buildDocRefs({ name: 'License' }, [articleMetadata(pageV1License)], { kbSpaceIds: ['ITKB'] });
  assert.equal(result.linkBasis, 'spaceAndTitleMatch');
});

test('Verlinkte Seite ohne Metadaten wird zum Nachladen gemeldet', () => {
  const result = buildDocRefs(requestTypes.vpnLinked, articles.filter((a) => a.id !== '700001'), OPTIONS);
  assert.deepEqual(result.missingPageIds, ['700001']);
  // Bis dahin greift Stufe 2 als Vermutung, ausdrücklich gekennzeichnet.
  assert.equal(result.linkBasis, 'spaceAndTitleMatch');
});

test('AK: linkBasis ist an jedem DocRef gesetzt, configured entsteht nie', () => {
  for (const requestType of Object.values(requestTypes)) {
    for (const options of [OPTIONS, {}, { kbSpaceIds: ['ITKB', KB_SPACE_ID] }]) {
      const result = buildDocRefs(requestType, articles, options);
      for (const doc of result.docs) {
        assert.ok(['requestTypeLink', 'spaceAndTitleMatch'].includes(doc.linkBasis), `${requestType.name}: ${doc.linkBasis}`);
        assert.deepEqual(Object.keys(doc).sort(), DOC_REF_KEYS);
      }
      assert.equal(result.docs.length > 0, result.linkBasis !== 'none');
    }
  }
});

test('AK: keine Verknüpfung im ganzen Lauf ist ein Befund, nicht "alle undokumentiert"', () => {
  // Wie in zwei der vier gemessenen Instanzen: kein Link, kein KB-Space.
  const results = Object.values(requestTypes)
    .filter((rt) => rt !== requestTypes.vpnLinked && rt !== requestTypes.mixedLinks)
    .map((rt) => buildDocRefs(rt, articles, {}));
  const summary = summarizeDocLinking(results);
  assert.equal(summary.coverageHasDataBasis, false);
  assert.equal(summary.linkedCount, 0);

  const withData = summarizeDocLinking(Object.values(requestTypes).map((rt) => buildDocRefs(rt, articles, OPTIONS)));
  assert.equal(withData.coverageHasDataBasis, true);
  assert.deepEqual(withData.byBasis, { requestTypeLink: 2, spaceAndTitleMatch: 2, none: 2 });
});

test('Die Ergebnisse passen direkt in computeCoverage, docLinkBasis stimmt überein', () => {
  const window = { from: '2025-12-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' };
  for (const requestType of Object.values(requestTypes)) {
    const result = buildDocRefs(requestType, articles, OPTIONS);
    const coverage = computeCoverage({ docs: result.docs, deputyNamed: false }, window, []);
    assert.equal(coverage.docLinkBasis, result.linkBasis);
  }
});

// Metadaten ------------------------------------------------------------------

test('Metadaten aus v2: Änderung, Besitzer, Labels, Space', () => {
  const meta = articleMetadata(pagesV2.vpnGuide);
  assert.equal(meta.lastModifiedAt, '2026-10-01T08:00:00.000Z');
  assert.equal(meta.hasOwner, true);
  assert.deepEqual(meta.labels, ['vpn']);
  assert.equal(meta.spaceId, KB_SPACE_ID);
  assert.equal(articleMetadata(pagesV2.vpnTitleMatch).hasOwner, false);
  assert.equal(articleMetadata(pagesV2.offboardingChecklist).hasOwner, false);
});

test('Metadaten aus v1: Zeitstempel mit Offset nach UTC, Space-Schlüssel', () => {
  const meta = articleMetadata(pageV1License);
  assert.equal(meta.lastModifiedAt, '2024-06-01T08:00:00.000Z');
  assert.equal(meta.spaceKey, 'ITKB');
  assert.equal(meta.hasOwner, false);
});

test('Review-Datum und eingehende Links nur über extras, sonst null und als unbekannt markiert', () => {
  const plain = articleMetadata(pagesV2.vpnGuide);
  assert.equal(plain.lastReviewedAt, null);
  assert.equal(plain.inboundLinkCount, 0);
  assert.equal(plain.inboundLinkCountKnown, false);
  const rich = articleMetadata(pagesV2.vpnGuide, { lastReviewedAt: '2026-09-01T10:00:00.000+0200', inboundLinkCount: 4 });
  assert.equal(rich.lastReviewedAt, '2026-09-01T08:00:00.000Z');
  assert.equal(rich.inboundLinkCount, 4);
  assert.equal(rich.inboundLinkCountKnown, true);
});

test('Ausführbarkeit bleibt offen, wenn sie nicht hereingereicht wird, ungültige Werte werden offen', () => {
  const open = buildDocRefs(requestTypes.vpnLinked, articles, OPTIONS);
  assert.equal(open.docs[0].executability, 'unknown');
  const rated = buildDocRefs(requestTypes.vpnLinked, articles, { ...OPTIONS, executability: { 700001: 'executable' } });
  assert.equal(rated.docs[0].executability, 'executable');
  const invalid = buildDocRefs(requestTypes.vpnLinked, articles, { ...OPTIONS, executability: new Map([['700001', 'great']]) });
  assert.equal(invalid.docs[0].executability, 'unknown');
});
