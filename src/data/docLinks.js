// Dokumentation zu einem Request Type finden und beschreiben (US-25).
//
// Nur der reine Teil: Eingabe sind rohe Antworten der JSM- und Confluence-API
// als gewöhnliche Objekte, Ausgabe sind DocRef-Objekte nach src/model/types.ts.
// Keine Confluence-Aufrufe, kein Sprachmodell, kein @forge/*-Import. Welche
// Seiten geladen werden müssen, meldet diese Schicht zurück, laden muss die
// Datenbeschaffung.
//
// Verknüpfungsleiter (US-18), Stufe 1 zuerst:
//   1 requestTypeLink     Expliziter Link in Beschreibung oder Hilfetext des Request Types
//   2 spaceAndTitleMatch  Dem Projekt zugeordneter KB-Space, Treffer über Titel oder Label
//   3 configured          Vom Admin konfigurierte Zuordnung. Hier bewusst nicht
//                         umgesetzt, der Wert entsteht in dieser Schicht nie (US-43).
//
// Warum es Stufe 2 überhaupt braucht: In zwei von vier gemessenen Instanzen
// hatte kein einziger Request Type einen Confluence-Link (0 von 38, 0 von 22),
// in der dritten 1 von 13. Mit Stufe 1 allein hätte die Absicherungsachse in
// echten Instanzen keine Datengrundlage.

import { coverageHasDataBasis, DOC_LINK_BASIS_NONE } from '../scoring/coverage.js';
import { parseJiraTimestamp } from './deriveExecution.js';

export const LINK_BASIS_REQUEST_TYPE_LINK = 'requestTypeLink';
export const LINK_BASIS_SPACE_AND_TITLE_MATCH = 'spaceAndTitleMatch';

// Erlaubte Werte für DocRef.executability. 'unknown' heisst: nicht bewertet.
// Die Bewertung mit Sprachmodell gehört nicht in diese Schicht.
const EXECUTABILITY_VALUES = ['executable', 'partial', 'notes', 'unknown'];
const EXECUTABILITY_UNKNOWN = 'unknown';

// Ein Titeltreffer über enthaltene Wortfolge braucht mindestens so viele Wörter
// im Request-Type-Namen. Ein Name aus einem Wort wie "Other" oder "Access"
// stünde sonst in halb so vielen Artikeltiteln. Mit einem Wort zählt nur ein
// exakt gleicher Titel oder ein gleiches Label.
export const MIN_PHRASE_TOKENS = 2;

// ---------------------------------------------------------------------------
// Stufe 1: Links aus Beschreibung und Hilfetext
// ---------------------------------------------------------------------------

// Grobe URL-Erkennung in Freitext, Markdown oder HTML. Endet vor Leerzeichen,
// spitzen Klammern, Anführungszeichen und schliessenden Klammern.
const URL_PATTERN = /https?:\/\/[^\s<>"'`)\]|]+/g;

// Formen einer Confluence-Seiten-URL, aus denen die Seiten-ID direkt lesbar ist.
//   /wiki/spaces/KEY/pages/123456/Title
//   /wiki/pages/viewpage.action?pageId=123456
//   /wiki/spaces/KEY/pages/edit-v2/123456
const PAGE_PATH_ID = /\/pages\/(?:edit-v2\/)?(\d+)(?:[/?#]|$)/;
const PAGE_QUERY_ID = /[?&]pageId=(\d+)/;

// Satzzeichen am Ende einer URL gehören meist zum Satz, nicht zur URL.
function trimTrailingPunctuation(url) {
  return url.replace(/[.,;:!?]+$/, '');
}

// Gehört die URL zu Confluence? Mit `confluenceHosts` nur zu diesen Hosts,
// sonst zu jedem Host mit einem /wiki/-Pfad (Confluence Cloud).
function isConfluenceUrl(url, confluenceHosts) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (!parsed.pathname.startsWith('/wiki/') && parsed.pathname !== '/wiki') return false;
  if (confluenceHosts && confluenceHosts.length > 0) {
    return confluenceHosts.map((h) => h.toLowerCase()).includes(parsed.hostname.toLowerCase());
  }
  return true;
}

/**
 * Zieht Confluence-Links aus Beschreibung und Hilfetext eines Request Types.
 *
 * Eingabe: roher Request Type aus /rest/servicedeskapi/servicedesk/{id}/requesttype,
 * gelesen werden `description` und `helpText`. Optionen: { confluenceHosts }.
 *
 * Rückgabe:
 *   pageIds          Seiten-IDs in der Reihenfolge des ersten Auftretens, ohne Doppelte
 *   unresolvedLinks  Confluence-Links ohne lesbare Seiten-ID, etwa Kurzlinks /wiki/x/AbCd
 *                    oder /wiki/display/KEY/Title. Sie auflösen kann nur ein API-Aufruf.
 */
export function extractDocLinks(requestType, options = {}) {
  const texts = [requestType?.description, requestType?.helpText].filter((t) => typeof t === 'string');
  const pageIds = [];
  const unresolvedLinks = [];

  for (const text of texts) {
    for (const match of text.matchAll(URL_PATTERN)) {
      const url = trimTrailingPunctuation(match[0]);
      if (!isConfluenceUrl(url, options.confluenceHosts)) continue;
      const id = url.match(PAGE_PATH_ID)?.[1] ?? url.match(PAGE_QUERY_ID)?.[1];
      if (id) {
        if (!pageIds.includes(id)) pageIds.push(id);
      } else if (!unresolvedLinks.includes(url)) {
        unresolvedLinks.push(url);
      }
    }
  }
  return { pageIds, unresolvedLinks };
}

// ---------------------------------------------------------------------------
// Stufe 2: Treffer über Titel oder Label
// ---------------------------------------------------------------------------

// Normalform für den Vergleich: Kleinbuchstaben, Akzente entfernt, alles
// ausser Buchstaben und Ziffern wird zu einem Leerzeichen.
function normalize(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Findet Artikel, deren Titel oder Label zum Namen des Request Types passt.
 *
 * Ein Treffer liegt vor, wenn
 *   - der normalisierte Titel gleich dem normalisierten Namen ist, oder
 *   - ein Label in Normalform gleich dem Namen ist ("vpn-and-remote-access"), oder
 *   - der Name aus mindestens MIN_PHRASE_TOKENS Wörtern besteht und als
 *     zusammenhängende Wortfolge im Titel steht.
 *
 * Ein Treffer ist eine Vermutung. Er wird in buildDocRefs immer als
 * spaceAndTitleMatch ausgegeben, nie als Stufe 1.
 *
 * Eingabe `articles`: Objekte mit mindestens { id, title, labels }, etwa aus
 * articleMetadata. Rückgabe: die passenden Artikel in Eingabereihenfolge.
 */
export function matchByTitle(requestTypeName, articles) {
  const name = normalize(requestTypeName);
  if (name.length === 0) return [];
  const tokenCount = name.split(' ').length;

  return articles.filter((article) => {
    const title = normalize(article.title);
    if (title === name) return true;
    if ((article.labels ?? []).some((label) => normalize(label) === name)) return true;
    if (tokenCount < MIN_PHRASE_TOKENS) return false;
    // Wortgrenzen über umschliessende Leerzeichen: "vpn access" passt nicht in "openvpn accessory".
    return ` ${title} `.includes(` ${name} `);
  });
}

// ---------------------------------------------------------------------------
// Metadaten je Artikel
// ---------------------------------------------------------------------------

// Labels aus den beiden Antwortformen: v2 { labels: { results: [{ name }] } },
// v1 { metadata: { labels: { results: [{ name }] } } }.
function labelsOf(raw) {
  const results = raw.labels?.results ?? raw.metadata?.labels?.results ?? [];
  return results.map((label) => label.name).filter((name) => typeof name === 'string');
}

function isoOrNull(value) {
  const ms = parseJiraTimestamp(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/**
 * Liest die Metadaten eines Artikels aus einer rohen Confluence-Antwort.
 *
 * Unterstützt die REST API v2 (/wiki/api/v2/pages/{id}, mit Labels) und v1
 * (/wiki/rest/api/content/{id}?expand=version,metadata.labels,space).
 *
 * Zwei Werte stehen in keiner Seitenantwort und kommen über `extras` herein:
 *   lastReviewedAt    Confluence kennt kein Review-Datum. Woher es kommt (Seiteneigenschaft,
 *                     Label, Inhaltseigenschaft), ist offen. Ohne Angabe null, die
 *                     Rechenschicht nimmt dann lastModifiedAt (src/scoring/coverage.js).
 *   inboundLinkCount  Eingehende Links liefert nur eine eigene Suche. Ohne Angabe 0 und
 *                     inboundLinkCountKnown false, siehe Pull Request zu US-25.
 *
 * Rückgabe: { id, title, labels, spaceId, spaceKey, lastModifiedAt, lastReviewedAt,
 *             hasOwner, inboundLinkCount, inboundLinkCountKnown }
 */
export function articleMetadata(raw, extras = {}) {
  const inboundKnown = Number.isInteger(extras.inboundLinkCount) && extras.inboundLinkCount >= 0;
  return {
    id: String(raw.id),
    title: raw.title ?? '',
    labels: labelsOf(raw),
    spaceId: raw.spaceId != null ? String(raw.spaceId) : raw.space?.id != null ? String(raw.space.id) : null,
    spaceKey: raw.space?.key ?? null,
    // v2: version.createdAt ist der Zeitpunkt der letzten Version. v1: version.when.
    lastModifiedAt: isoOrNull(raw.version?.createdAt ?? raw.version?.when),
    lastReviewedAt: isoOrNull(extras.lastReviewedAt),
    // Besitzer gibt es nur in v2 (ownerId). Ob der Besitzer noch aktiv ist,
    // lässt sich hier nicht sehen.
    hasOwner: typeof raw.ownerId === 'string' && raw.ownerId.length > 0,
    inboundLinkCount: inboundKnown ? extras.inboundLinkCount : 0,
    inboundLinkCountKnown: inboundKnown,
  };
}

// ---------------------------------------------------------------------------
// Zusammenführen
// ---------------------------------------------------------------------------

// Ausführbarkeit eines Artikels: aus der optionalen Zuordnung id -> Wert, sonst offen.
function executabilityOf(articleId, executability) {
  const value = executability instanceof Map ? executability.get(articleId) : executability?.[articleId];
  return EXECUTABILITY_VALUES.includes(value) ? value : EXECUTABILITY_UNKNOWN;
}

// Baut einen DocRef nach dem Vertrag, genau mit dessen Feldern.
function toDocRef(article, linkBasis, executability) {
  return {
    id: article.id,
    lastModifiedAt: article.lastModifiedAt,
    lastReviewedAt: article.lastReviewedAt,
    hasOwner: article.hasOwner,
    inboundLinkCount: article.inboundLinkCount,
    executability: executabilityOf(article.id, executability),
    linkBasis,
  };
}

/**
 * Ermittelt die Dokumentation eines Request Types über Stufe 1 und 2.
 *
 * Parameter:
 *   requestType  roher Request Type (name, description, helpText)
 *   articles     Metadaten aus articleMetadata: die verlinkten Seiten und die
 *                Seiten der KB-Spaces des Projekts. Woher sie kommen, ist Sache des Aufrufers.
 *   options      {
 *                  kbSpaceIds:      IDs oder Schlüssel der dem Projekt zugeordneten KB-Spaces.
 *                                   Ohne sie greift Stufe 2 nicht.
 *                  confluenceHosts: optional, nur Links auf diese Hosts zählen
 *                  executability:   optional, Map oder Objekt articleId -> Bewertung
 *                }
 *
 * Höchste Stufe gewinnt: Liefert Stufe 1 mindestens einen Artikel, wird
 * Stufe 2 nicht befragt. Eine Vermutung soll keine sichere Zuordnung ergänzen
 * und mit einer frischen Seite einen Check bestehen, den die verlinkte Seite
 * nicht besteht.
 *
 * Rückgabe:
 *   docs             DocRef[] für ProcessInput.docs
 *   linkBasis        höchste erreichte Stufe, 'none' wenn keine
 *   missingPageIds   verlinkte Seiten, deren Metadaten fehlen. Nicht leer heisst: nachladen und erneut aufrufen.
 *   unresolvedLinks  Confluence-Links ohne lesbare Seiten-ID
 */
export function buildDocRefs(requestType, articles, options = {}) {
  const byId = new Map(articles.map((article) => [article.id, article]));
  const { pageIds, unresolvedLinks } = extractDocLinks(requestType, options);

  // Stufe 1: verlinkte Seiten, soweit ihre Metadaten vorliegen.
  const linked = pageIds.filter((id) => byId.has(id)).map((id) => byId.get(id));
  const missingPageIds = pageIds.filter((id) => !byId.has(id));
  if (linked.length > 0) {
    return {
      docs: linked.map((a) => toDocRef(a, LINK_BASIS_REQUEST_TYPE_LINK, options.executability)),
      linkBasis: LINK_BASIS_REQUEST_TYPE_LINK,
      missingPageIds,
      unresolvedLinks,
    };
  }

  // Stufe 2: nur Artikel aus den KB-Spaces des Projekts.
  const kbSpaces = new Set((options.kbSpaceIds ?? []).map(String));
  const candidates = articles.filter(
    (a) => (a.spaceId !== null && kbSpaces.has(a.spaceId)) || (a.spaceKey !== null && kbSpaces.has(a.spaceKey)),
  );
  const matched = kbSpaces.size > 0 ? matchByTitle(requestType?.name, candidates) : [];
  if (matched.length > 0) {
    return {
      docs: matched.map((a) => toDocRef(a, LINK_BASIS_SPACE_AND_TITLE_MATCH, options.executability)),
      linkBasis: LINK_BASIS_SPACE_AND_TITLE_MATCH,
      missingPageIds,
      unresolvedLinks,
    };
  }

  return { docs: [], linkBasis: DOC_LINK_BASIS_NONE, missingPageIds, unresolvedLinks };
}

/**
 * Befund über einen ganzen Lauf.
 *
 * Findet über alle Request Types hinweg keine Stufe eine Doku, ist das kein
 * "alle Prozesse undokumentiert", sondern eine fehlende Datengrundlage. Die
 * Entscheidung trifft dieselbe Funktion wie in src/matrix/buildMatrix.js, damit
 * Datenschicht und Matrix nie auseinanderlaufen.
 *
 * Eingabe: Ergebnisse von buildDocRefs. Rückgabe:
 *   { coverageHasDataBasis, linkedCount, total, byBasis: { requestTypeLink, spaceAndTitleMatch, none } }
 */
export function summarizeDocLinking(results) {
  const byBasis = { [LINK_BASIS_REQUEST_TYPE_LINK]: 0, [LINK_BASIS_SPACE_AND_TITLE_MATCH]: 0, [DOC_LINK_BASIS_NONE]: 0 };
  for (const result of results) byBasis[result.linkBasis] += 1;
  return {
    coverageHasDataBasis: coverageHasDataBasis(results.map((r) => ({ docLinkBasis: r.linkBasis }))),
    linkedCount: results.length - byBasis[DOC_LINK_BASIS_NONE],
    total: results.length,
    byBasis,
  };
}
