// Der einzige Ort in der Datenschicht mit Plattformbezug.
//
// `fetchJira.js` bekommt eine Funktion `request(path)` und weiss nichts von
// Forge. Hier wird diese Funktion gebaut. Dadurch bleibt die Beschaffung
// testbar, ohne eine Jira-Instanz oder `@forge/api` zu brauchen.

import api, { route } from '@forge/api';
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
    const response = await client.requestJira(route`${path}`, {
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
    const response = await client.requestConfluence(route`${path}`, {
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
