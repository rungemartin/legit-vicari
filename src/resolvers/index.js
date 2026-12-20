// Resolver der App.
//
// Hält die Funktionen, die das Frontend über die Bridge aufruft. Alles, was
// Netz oder Speicher braucht, gehört hierher und nicht in die Scoring-Schicht:
// die bleibt rein und ohne Seiteneffekte (US-17 bis US-19).
//
// Hier ist nur definiert, was das Frontend auch aufruft (US-50). Ein Resolver,
// den nichts aufruft, ist kein toter Code: er ist über die Bridge erreichbar,
// für jeden, der die Seite öffnen kann. `seedDemoDataset` war so einer und
// schrieb in den Speicher. Die Ablage selbst bleibt in `src/demo/storage.js`
// samt Tests, sie wird für den geplanten Lauf (US-26, US-27) gebraucht. Nur
// angeschlossen ist sie nicht mehr, und damit braucht die App keinen Scope.
import Resolver from '@forge/resolver';
import { loadDemoDataset } from '../demo/loadDemoDataset.js';
import { buildMatrix, buildCohort } from '../matrix/buildMatrix.js';
import { scoreProcess } from '../scoring/score.js';
import { buildHandoverPage } from '../handover/buildHandoverPage.js';

const resolver = new Resolver();

// Daten für die Risiko-Matrix (US-22).
//
// Rechnet bei jedem Aufruf neu. Das ist für den Demo-Datensatz mit zehn
// Prozessen die einfachste ehrliche Lösung: kein Zwischenstand, der veralten
// kann. Sobald der geplante Lauf (US-26) Ergebnisse ablegt (US-27), liest diese
// Funktion sie von dort und rechnet nicht mehr selbst.
//
// 'source' sagt der Oberfläche, woher die Zahlen kommen. Solange nur der
// mitgelieferte Datensatz existiert, steht hier immer 'demo', und die Seite
// kann das sichtbar machen, statt Demo-Werte wie Messwerte auszugeben.
resolver.define('getRiskMatrix', () => {
  const dataset = loadDemoDataset();
  return {
    source: 'demo',
    ...buildMatrix(dataset, new Date().toISOString()),
  };
});

// Die Übergabeseite zu einem Prozess (US-29, US-30).
//
// Gibt die Seite als Struktur zurück, nicht als fertigen Text. Die Oberfläche
// zeigt sie damit als Vorschau an, und derselbe Aufruf trägt später das
// Anlegen in Confluence: dann kommt hier `renderStorageHtml` dazu und ein
// Schreibaufruf, die Struktur bleibt dieselbe.
//
// Ohne processId wird der Prozess auf Platz eins genommen. Das ist der Fall,
// den die Oberfläche heute braucht: der riskanteste Prozess, ein Klick.
resolver.define('getHandoverPage', ({ payload }) => {
  const dataset = loadDemoDataset();
  const cohort = buildCohort(dataset.processes, dataset.window);
  const matrix = buildMatrix(dataset, new Date().toISOString());

  const processId = payload?.processId ?? matrix.points[0]?.processId;
  const process = dataset.processes.find((p) => p.id === processId);
  if (!process) {
    throw new Error(`Unknown process: ${processId}`);
  }

  return buildHandoverPage({
    process,
    breakdown: scoreProcess(process, dataset.window, cohort),
    window: dataset.window,
    computedAt: new Date().toISOString(),
  });
});

export const handler = resolver.getDefinitions();
