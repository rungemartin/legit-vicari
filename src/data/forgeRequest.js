// Der einzige Ort in der Datenschicht mit Plattformbezug.
//
// `fetchJira.js` bekommt eine Funktion `request(path)` und weiss nichts von
// Forge. Hier wird diese Funktion gebaut. Dadurch bleibt die Beschaffung
// testbar, ohne eine Jira-Instanz oder `@forge/api` zu brauchen.

import api, { route, assumeTrustedRoute } from '@forge/api';

// Warum `assumeTrustedRoute` und nicht `route`.
//
// Das `route`-Tag ist dafuer gebaut, einzelne Werte in einen literalen Pfad
// einzusetzen, und maskiert sie dabei. Ein ganzer Pfad als eine Einsetzung
// wird abgelehnt: "Disallowing path manipulation attempt". Das ist richtig so,
// denn ein ungeprueft zusammengebauter Pfad ist genau der Weg, auf dem eine
// App Daten liest, die sie nicht lesen sollte.
//
// Diese Schicht baut ihre Pfade aber selbst und ausschliesslich aus eigenen
// Konstanten, `encodeURIComponent` fuer einzelne Werte und `URLSearchParams`
// fuer Abfragen. Es gibt keine Stelle, an der ein Wert aus der Oberflaeche
// oder aus einer API-Antwort ungeprueft in den Pfad geraet. Deshalb ist die
// Zusicherung hier zutreffend und keine Umgehung.
//
// Die Bedingung dafuer steht in `buildPath` weiter unten und wird geprueft,
// nicht nur behauptet.
export function isAcceptablePath(path) {
  if (typeof path !== 'string' || !path.startsWith('/')) return false;
  // `//` am Anfang waere eine protokollrelative Adresse und damit ein
  // fremder Host.
  if (path.startsWith('//')) return false;
  // Ein Aufstieg zaehlt nur als eigenes Pfadsegment. `..` innerhalb eines
  // maskierten Wertes ist harmlos, und eine Regel, die es trotzdem ablehnt,
  // wuerde gueltige Vorgangsschluessel verwerfen. Das hat ein Test gefunden,
  // nicht das Nachdenken darueber.
  const [withoutQuery] = path.split('?');
  return !withoutQuery.split('/').includes('..');
}

function trusted(path) {
  if (!isAcceptablePath(path)) {
    throw new JiraRequestError(`Refusing to build a request from ${path}`, { path });
  }
  return assumeTrustedRoute(path);
}
import { JiraRequestError } from './fetchJira.js';

// US-24 verlangt ausdrücklich "als App lesen, nicht als Nutzer": die
// Neuberechnung soll später in einem Scheduled Trigger laufen, und dort gibt
// es keinen angemeldeten Menschen.
//
// Damit liegt die Berechtigungsprüfung bei uns, nicht bei Jira. Jeder
// Resolver, der diesen Weg benutzt, muss vorher prüfen, dass der Aufrufer das
// Projekt überhaupt sehen darf. Sonst liest die App für jemanden, der es
// selbst nicht dürfte. Siehe `assertCanViewProject` weiter unten.
export function createJiraRequest({ asApp = true } = {}) {
  const client = asApp ? api.asApp() : api.asUser();
  return async function request(path) {
    // `route` erwartet ein Template-Literal. Der Pfad ist hier bereits
    // zusammengesetzt und URL-kodiert, deshalb die einfache Form.
    const response = await client.requestJira(trusted(path), {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new JiraRequestError(`Jira refused ${path} (${response.status})`, {
        status: response.status,
        path,
      });
    }
    return response.json();
  };
}

// Prüft im Namen des angemeldeten Menschen, ob er das Projekt sehen darf.
// Schlägt der Aufruf fehl, bricht die Neuberechnung ab, bevor irgendetwas
// mit App-Rechten gelesen wird.
export async function assertCanViewProject(projectKey) {
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/project/${projectKey}`, {
      headers: { Accept: 'application/json' },
    });
  if (!response.ok) {
    throw new JiraRequestError(
      `You do not have access to project ${projectKey} (${response.status})`,
      { status: response.status, path: `/rest/api/3/project/${projectKey}` },
    );
  }
  return true;
}

// Derselbe Bau für Confluence (US-25).
//
// Hier `asUser`, nicht `asApp`: die Wissensdatenbank kann Bereiche enthalten,
// die nicht jeder sehen darf. Liest die App als App, bekäme der Aufrufer
// Treffer aus Seiten, die ihm verschlossen sind, und die Absicherungszahl
// würde Wissen verraten, das die Zahl selbst nicht preisgeben soll.
//
// Der Preis: läuft die Neuberechnung später im geplanten Lauf ohne
// angemeldeten Menschen, muss dieser Teil auf `asApp` wechseln, und dann
// braucht es eine bewusste Entscheidung darüber, wessen Sicht gilt.
export function createConfluenceRequest({ asApp = false } = {}) {
  const client = asApp ? api.asApp() : api.asUser();
  return async function request(path) {
    const response = await client.requestConfluence(trusted(path), {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new JiraRequestError(`Confluence refused ${path} (${response.status})`, {
        status: response.status,
        path,
      });
    }
    return response.json();
  };
}
