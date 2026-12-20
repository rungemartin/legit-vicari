// Fixtures für die Doku-Verknüpfung (US-25).
//
// Rohe Antworten der JSM-API (Request Types) und der Confluence-API (Seiten in
// v2- und v1-Form) als gewöhnliche Objekte. Erfundene Inhalte, keine
// Kundendaten.

export const SITE = 'https://example-it.atlassian.net';
export const KB_SPACE_ID = '98305';
export const OTHER_SPACE_ID = '131073';

// Request Types, wie /rest/servicedeskapi/servicedesk/{id}/requesttype sie liefert.
export const requestTypes = {
  // Expliziter Link im Hilfetext, dazu ein passender KB-Artikel: Stufe 1 muss gewinnen.
  vpnLinked: {
    id: '11',
    name: 'VPN and remote access',
    description: 'Request VPN access for working from home.',
    helpText: `Before you ask, check ${SITE}/wiki/spaces/ITKB/pages/700001/VPN+setup+guide.`,
  },
  // Kein Link, aber ein KB-Artikel mit dem Namen im Titel: Stufe 2.
  databaseByTitle: {
    id: '12',
    name: 'Database access',
    description: 'Read or write access to a production database.',
    helpText: '',
  },
  // Kein Link, Treffer nur über ein Label.
  offboardingByLabel: {
    id: '13',
    name: 'Employee offboarding',
    description: 'Remove all access for a leaving employee.',
    helpText: null,
  },
  // Name aus einem Wort: nur exakter Titel oder Label zählt.
  other: {
    id: '14',
    name: 'Access',
    description: 'Anything else.',
    helpText: '',
  },
  // Alte Linkform mit pageId, Kurzlink, und ein Link auf eine fremde Seite.
  mixedLinks: {
    id: '15',
    name: 'Software license',
    description:
      `See ${SITE}/wiki/pages/viewpage.action?pageId=700004 and the short link ${SITE}/wiki/x/AbCdEf. ` +
      'Vendor docs: https://vendor.example.com/docs/license.',
    helpText: `<a href="${SITE}/wiki/spaces/ITKB/pages/700004/License+process">same page again</a>`,
  },
  // Gar nichts.
  nothing: {
    id: '16',
    name: 'Badge reissue',
    description: 'Lost or broken badge.',
    helpText: '',
  },
};

// Seiten in der Form der REST API v2, /wiki/api/v2/pages/{id}?include-labels=true
export const pagesV2 = {
  vpnGuide: {
    id: '700001',
    title: 'VPN setup guide',
    spaceId: KB_SPACE_ID,
    ownerId: '557058:aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',
    authorId: '557058:aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',
    version: { number: 7, createdAt: '2026-10-01T08:00:00.000Z' },
    labels: { results: [{ id: '1', name: 'vpn', prefix: 'global' }] },
  },
  vpnTitleMatch: {
    id: '700002',
    title: 'How to request VPN and remote access',
    spaceId: KB_SPACE_ID,
    ownerId: null,
    version: { number: 2, createdAt: '2026-11-15T08:00:00.000Z' },
    labels: { results: [] },
  },
  databaseAccess: {
    id: '700003',
    title: 'Database Access: request and approval',
    spaceId: KB_SPACE_ID,
    ownerId: '557058:bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb',
    version: { number: 3, createdAt: '2025-03-10T08:00:00.000Z' },
    labels: { results: [] },
  },
  offboardingChecklist: {
    id: '700005',
    title: 'Leaver checklist',
    spaceId: KB_SPACE_ID,
    ownerId: '',
    version: { number: 1, createdAt: '2026-01-05T08:00:00.000Z' },
    labels: { results: [{ id: '2', name: 'employee-offboarding', prefix: 'global' }] },
  },
  accessGeneric: {
    id: '700006',
    title: 'Access to the coffee machine',
    spaceId: KB_SPACE_ID,
    version: { number: 1, createdAt: '2026-01-05T08:00:00.000Z' },
    labels: { results: [] },
  },
  databaseOtherSpace: {
    id: '700007',
    title: 'Database access',
    spaceId: OTHER_SPACE_ID,
    version: { number: 1, createdAt: '2026-01-05T08:00:00.000Z' },
    labels: { results: [] },
  },
};

// Seite in der Form der REST API v1, /wiki/rest/api/content/{id}?expand=version,metadata.labels,space
export const pageV1License = {
  id: '700004',
  type: 'page',
  title: 'License process',
  space: { id: Number(KB_SPACE_ID), key: 'ITKB' },
  version: { number: 12, when: '2024-06-01T10:00:00.000+0200' },
  metadata: { labels: { results: [{ prefix: 'global', name: 'license' }] } },
};
