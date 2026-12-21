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
