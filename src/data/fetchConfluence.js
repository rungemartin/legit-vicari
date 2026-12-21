// Datenbeschaffung aus Confluence für US-25.
//
// Wie `fetchJira.js` ohne `@forge/*`-Import: `request` kommt von aussen, der
// Adapter sitzt in `forgeRequest.js`. Die Verknüpfungsleiter selbst steht in
// `docLinks.js` und ist dort getestet. Hier wird nur geholt, was sie braucht.
//
// Welcher Bereich die Wissensdatenbank ist, holt diese Datei nicht aus Jira.
// Sie bekommt ihn übergeben, weil ein Mensch ihn einmal auswählt: die
// Bereichsauswahl aus US-30 ist dafür schon da. Eine Ableitung über die
// Service-Desk-API wäre eleganter, kostet aber einen weiteren Scope für genau
// eine Information, die in dreissig Sekunden angeklickt ist.

import { buildDocRefs, matchByTitle, articleMetadata } from './docLinks.js';

// Seiten je Antwortseite. Confluence gibt weniger zurück, wenn die Seiten
// gross sind, und meldet den Rest über `_links.next`.
export const PAGE_LIMIT = 250;

// Schutzgrenze. Eine Wissensdatenbank mit mehr Seiten ist denkbar, aber dann
// ist der Lauf nicht mehr etwas, das nebenbei im Seitenaufruf passiert. Statt
// stillschweigend abzubrechen, meldet der Lauf, dass er abgeschnitten hat.
export const MAX_PAGES = 2000;

// Aus welchen Labeln ein Überprüfungsdatum gelesen wird.
//
// Confluence kennt kein Feld "zuletzt überprüft". Die verbreitete Praxis ist
// ein Label, und das ist auch die einzige Spur, die ein Mensch bewusst setzt.
// Ohne passendes Label bleibt das Datum leer, und der Absicherungscheck
// `docReviewedWithin12Months` scheitert. Das ist richtig so: eine Seite, deren
// Überprüfung niemand festgehalten hat, ist eine Seite, der niemand traut.
export const REVIEWED_LABEL_PATTERN = /^(?:reviewed|geprueft|geprüft)[-_](\d{4})(?:[-_](\d{2}))?(?:[-_](\d{2}))?$/i;

export function reviewedAtFromLabels(labels = []) {
  let newest = null;
  for (const label of labels) {
    const match = String(label).match(REVIEWED_LABEL_PATTERN);
    if (!match) continue;
    const [, year, month = '01', day = '01'] = match;
    const iso = `${year}-${month}-${day}T00:00:00.000Z`;
    const parsed = Date.parse(iso);
    if (Number.isNaN(parsed)) continue;
    if (newest === null || parsed > Date.parse(newest)) newest = new Date(parsed).toISOString();
  }
  return newest;
}

// Alle Seiten eines Bereichs. Blättert über `_links.next`, das Confluence als
// relative URL liefert.
export async function fetchSpacePages({ request, spaceId, limit = PAGE_LIMIT, maxPages = MAX_PAGES }) {
  const pages = [];
  let path = `/wiki/api/v2/spaces/${encodeURIComponent(spaceId)}/pages?limit=${limit}&status=current`;
  let truncated = false;

  while (path) {
    const body = await request(path);
    pages.push(...(body?.results ?? []));
    if (pages.length >= maxPages) {
      truncated = true;
      break;
    }
    const next = body?._links?.next ?? null;
    if (!next) break;
    // Confluence liefert die nächste Adresse relativ, mal mit und mal ohne
    // führendes /wiki. Beides muss hier ankommen.
    path = next.startsWith('/wiki') ? next : `/wiki${next.startsWith('/') ? '' : '/'}${next}`;
  }

  return { pages, truncated };
}

// Die Label einer Seite. Eigener Aufruf, weil die Seitenliste sie nicht
// mitliefert. Deshalb wird er nur für Seiten gemacht, die überhaupt in Frage
// kommen, nicht für den ganzen Bereich.
export async function fetchPageLabels({ request, pageId }) {
  const body = await request(`/wiki/api/v2/pages/${encodeURIComponent(pageId)}/labels?limit=100`);
  return (body?.results ?? []).map((label) => label?.name).filter((n) => typeof n === 'string');
}

/**
 * Baut die DocRefs für eine Liste von Prozessen.
 *
 * `processes` sind Objekte mit `processId` und `label`, und optional
 * `description` und `helpText`. Die beiden letzten füttern Stufe 1 der
 * Verknüpfungsleiter, den ausdrücklichen Link im Request Type. Ohne sie
 * bleibt Stufe 1 dunkel und es wirkt nur Stufe 2, Bereich und Titel. Das ist
 * kein Mangel dieser Funktion: die Texte stehen in der Service-Desk-API, und
 * die kostet einen eigenen Scope. US-25 hält fest, dass Stufe 2 ohnehin die
 * praktisch tragende ist.
 *
 * Zwei Durchgänge, mit Absicht: erst wird ohne Label gesucht, dann werden die
 * Label nur für die Treffer nachgeholt und die Zuordnung mit vollständigen
 * Angaben noch einmal gerechnet. Ein Durchgang mit Labeln für alle Seiten
 * wäre ein Aufruf je Seite der ganzen Wissensdatenbank.
 */
export async function buildDocRefsForProcesses({
  request,
  spaceId,
  processes,
  confluenceHosts = undefined,
}) {
  if (!spaceId) {
    // Kein Bereich gewählt heisst nicht "keine Dokumentation". Es heisst, dass
    // nicht gesucht wurde, und das muss die Oberfläche anders sagen können.
    return {
      byProcessId: {},
      searched: false,
      reason: 'noKnowledgeBaseSpaceChosen',
      diagnostics: { pageCount: 0, labelLookups: 0, truncated: false },
    };
  }

  const { pages, truncated } = await fetchSpacePages({ request, spaceId });
  const bare = pages.map((raw) => articleMetadata(raw, {}));

  // Durchgang eins: welche Seiten kommen überhaupt in Frage?
  const candidateIds = new Set();
  for (const process of processes) {
    for (const article of matchByTitle(process.label, bare)) candidateIds.add(article.id);
  }

  // Label nur für die Kandidaten.
  const labelsById = new Map();
  for (const id of candidateIds) {
    labelsById.set(id, await fetchPageLabels({ request, pageId: id }));
  }

  // Durchgang zwei: dieselben Seiten, jetzt mit Label und Überprüfungsdatum.
  const enriched = pages.map((raw) => {
    const id = String(raw.id);
    const labels = labelsById.get(id);
    return articleMetadata(labels ? { ...raw, labels: { results: labels.map((name) => ({ name })) } } : raw, {
      lastReviewedAt: labels ? reviewedAtFromLabels(labels) : null,
    });
  });

  const byProcessId = {};
  for (const process of processes) {
    byProcessId[process.processId] = buildDocRefs(
      { name: process.label, description: process.description, helpText: process.helpText },
      enriched,
      { kbSpaceIds: [String(spaceId)], confluenceHosts },
    );
  }

  return {
    byProcessId,
    searched: true,
    reason: null,
    diagnostics: {
      pageCount: pages.length,
      labelLookups: labelsById.size,
      truncated,
      spaceId: String(spaceId),
    },
  };
}
