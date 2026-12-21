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
import api, { route } from '@forge/api';
import { loadDemoDataset } from '../demo/loadDemoDataset.js';
import { buildMatrix, buildCohort } from '../matrix/buildMatrix.js';
import { scoreProcess } from '../scoring/score.js';
import { buildHandoverPage, renderStorageHtml } from '../handover/buildHandoverPage.js';
import { fetchProcessInputs } from '../data/fetchJira.js';
import { createJiraRequest, createConfluenceRequest, assertCanViewProject } from '../data/forgeRequest.js';
import { buildDocRefsForProcesses } from '../data/fetchConfluence.js';
import { loadCoverageInput, saveCoverageInput } from '../storage/coverageInput.js';
import { pseudonymizeAccountId } from '../data/pseudonymize.js';
import { createResultStorage } from '../storage/forgeStorage.js';
import { saveRun, loadRun, ageWording, isStale } from '../storage/results.js';
import { installationSalt } from '../storage/salt.js';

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

// Die Bereiche, in die der angemeldete Mensch schreiben darf (US-30).
//
// `asUser` und nicht `asApp`. Der Unterschied ist nicht technisch, sondern
// inhaltlich: mit `asUser` sieht die App genau die Bereiche, die der Mensch
// ohnehin sieht, und kann nur dort anlegen, wo er es selbst duerfte. Mit
// `asApp` haette sie Rechte, die ihr niemand einzeln gegeben hat, und die
// erzeugte Seite truege den App-Namen als Autor statt seinen.
resolver.define('listSpaces', async () => {
  const response = await api
    .asUser()
    .requestConfluence(route`/wiki/api/v2/spaces?limit=100&status=current`, {
      headers: { Accept: 'application/json' },
    });

  if (!response.ok) {
    throw new Error(`Confluence refused the list of spaces (${response.status})`);
  }

  const body = await response.json();
  return (body.results ?? [])
    .map((space) => ({ id: String(space.id), key: space.key, name: space.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
});

// Legt die Uebergabeseite in Confluence an und gibt ihre Adresse zurueck
// (US-30). Der sichtbare Abschluss: der Wert ist die Diagnose, diese Seite ist
// die Behandlung.
resolver.define('createHandoverPage', async ({ payload }) => {
  const spaceId = payload?.spaceId;
  if (!spaceId) {
    throw new Error('No space was chosen.');
  }

  const dataset = loadDemoDataset();
  const cohort = buildCohort(dataset.processes, dataset.window);
  const matrix = buildMatrix(dataset, new Date().toISOString());

  const processId = payload?.processId ?? matrix.points[0]?.processId;
  const process = dataset.processes.find((p) => p.id === processId);
  if (!process) {
    throw new Error(`Unknown process: ${processId}`);
  }

  const computedAt = new Date().toISOString();
  const page = buildHandoverPage({
    process,
    breakdown: scoreProcess(process, dataset.window, cohort),
    window: dataset.window,
    computedAt,
  });

  // Das Datum gehoert in den Titel. Confluence laesst zwei Seiten gleichen
  // Namens im selben Bereich nicht zu, und eine Uebergabe ist ohnehin ein
  // Stand von einem Tag und keine fortgeschriebene Seite.
  const title = `${page.title} (${computedAt.slice(0, 10)})`;

  const response = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      spaceId: String(spaceId),
      status: 'current',
      title,
      body: { representation: 'storage', value: renderStorageHtml(page) },
    }),
  });

  if (!response.ok) {
    // Der haeufigste Fall ist ein Titel, den es im Bereich schon gibt. Das als
    // "etwas ging schief" zu melden, laesst den Leser raten.
    const detail = await response.text();
    if (response.status === 400 && /title/i.test(detail)) {
      throw new Error(`A page called "${title}" already exists in that space.`);
    }
    throw new Error(`Confluence refused to create the page (${response.status}).`);
  }

  const created = await response.json();
  const base = created._links?.base ?? '';
  const webui = created._links?.webui ?? '';
  return { id: created.id, title, url: base && webui ? `${base}${webui}` : null };
});

export const handler = resolver.getDefinitions();

// --- Live-Modus (US-24, US-27) ---------------------------------------------

// Liest das Projekt aus der Instanz, rechnet und legt das Ergebnis ab.
//
// Zwei Rechte-Ebenen, mit Absicht: die Prüfung, ob der Aufrufer das Projekt
// sehen darf, läuft als Nutzer. Das Lesen der Vorgänge läuft als App, weil
// US-24 es so verlangt und weil derselbe Weg später im geplanten Lauf ohne
// angemeldeten Menschen funktionieren muss. Ohne die Prüfung davor würde die
// App für jemanden lesen, der es selbst nicht dürfte.
resolver.define('recomputeFromLive', async ({ payload }) => {
  const projectKey = payload?.projectKey;
  if (!projectKey) throw new Error('No project selected');

  await assertCanViewProject(projectKey);

  const to = new Date();
  const from = new Date(to.getTime() - 365 * 24 * 3_600_000);
  const window = { from: from.toISOString(), to: to.toISOString() };

  const { processes, diagnostics } = await fetchProcessInputs({
    request: createJiraRequest({ asApp: true }),
    projectKey,
    window,
    salt: await installationSalt(),
  });

  // Dokumentation je Prozess, aus dem Bereich, den ein Mensch ausgewaehlt
  // hat (US-25). Ohne Bereich wird nicht gesucht, und das ist etwas anderes
  // als nichts gefunden: `searched: false` reist bis in die Oberflaeche.
  const kbSpaceId = payload?.kbSpaceId ?? null;
  const docResult = await buildDocRefsForProcesses({
    request: createConfluenceRequest({ asApp: false }),
    spaceId: kbSpaceId,
    processes: processes.map((p) => ({ processId: p.processId, label: p.label })),
  });

  // Was weder Jira noch Confluence weiss, hat ein Mensch angegeben oder
  // niemand. Beides ist zulaessig, beides wird unterschieden.
  const stated = await loadCoverageInput(createResultStorage(), projectKey);

  // Was aus Jira nicht zu holen ist, wird nicht geraten.
  //
  // Die Absicherungsachse braucht Dokumentation (US-25), einen benannten
  // Vertreter und eine Einschätzung der Folgen. Nichts davon steht in Jira.
  // Würde hier `docs: []` und `deputyNamed: false` eingesetzt, bekäme jeder
  // Prozess eine Absicherung von null, und die Matrix fiele auf eine Linie
  // zusammen: alles katastrophal. Das wäre keine Messung, sondern eine
  // Behauptung, und genau der Fehler, den diese App vermeiden soll.
  //
  // Deshalb trägt der Lauf `coverageKnown: false`, und die Oberfläche muss
  // das sagen, statt eine Fläche zu zeichnen, die es nicht gibt.
  const inputs = processes.map((p) => {
    const said = stated[p.processId] ?? {};
    return {
      id: p.processId,
      label: p.label,
      executions: p.executions,
      automationShare: p.automationShare,
      automationHeldShare: p.automationHeldShare,
      docs: docResult.byProcessId[p.processId]?.docs ?? [],
      deputyNamed: said.deputyNamed === true,
      slaOrCompliance: said.slaOrCompliance === true,
      impactOnFailure: said.impactOnFailure ?? 'medium',
    };
  });

  const computedAt = new Date().toISOString();

  // Woher jeder Teil der Absicherung kommt, reist mit. Dieselbe Idee wie
  // `concentrationBasis`: ein angegebener Wert zaehlt, aber er sieht anders
  // aus als ein gemessener, und ein fehlender sagt, dass er fehlt.
  const runDiagnostics = {
    ...diagnostics,
    docsSearched: docResult.searched,
    docsReason: docResult.reason,
    docs: docResult.diagnostics,
    statedProcessCount: Object.keys(stated).length,
    // Die Absicherung gilt als bekannt, sobald eine der beiden Quellen
    // etwas beigetragen hat. Ist keine da, zeichnet die Oberflaeche keine
    // Flaeche, weil es dann keine zweite Achse gibt.
    coverageKnown: docResult.searched || Object.keys(stated).length > 0,
  };

  // Derselbe Aufruf wie fuer die Demodaten. Zwei Rechenwege fuer dasselbe
  // Ergebnis waeren zwei Wege, auf denen sie auseinanderlaufen koennen, und
  // niemand wuerde es merken, weil beide fuer sich plausibel aussehen.
  const built = buildMatrix({ processes: inputs, window }, computedAt);

  // Abgelegt wird, was die Oberflaeche ohnehin zeichnet: je Prozess der
  // fertige Punkt oder die fertige Datenluecke. Damit liest der naechste
  // Seitenaufruf das Ergebnis, statt es neu zu rechnen (US-27).
  // Die gehaltene Automationszeit an den Punkt haengen.
  //
  // Nicht ueber `ProcessInput`: dieser Vertrag braucht nach den Projektregeln
  // ein eigenes Ticket, und er ist die Grundlage von allem anderen. Die Zahl
  // gehoert zur Darstellung, nicht zur Bewertung, also reist sie neben dem
  // Punkt und nicht in der Eingabe.
  const heldById = new Map(processes.map((p) => [p.processId, p.automationHeldShare]));

  const scored = [
    ...built.points.map((raw) => ({ ...raw, automationHeldShare: heldById.get(raw.processId) ?? 0 })).map((point) => ({
      processId: point.processId,
      label: point.label,
      score: point.score ?? null,
      degraded: point.degraded ?? false,
      breakdown: { kind: 'point', point },
    })),
    ...built.dataGaps.map((gap) => ({
      processId: gap.processId,
      label: gap.label,
      score: null,
      degraded: true,
      breakdown: { kind: 'dataGap', gap },
    })),
  ];

  await saveRun(createResultStorage(), {
    processes: scored,
    computedAt,
    window,
    projectKey,
    diagnostics: runDiagnostics,
  });

  return { computedAt, projectKey, processCount: scored.length, diagnostics: runDiagnostics };
});

// Der zuletzt abgelegte Lauf, mit seinem Alter.
//
// US-27: ein veralteter Wert, der nicht als veraltet erkennbar ist, wirkt wie
// ein falscher Wert. Deshalb reist der Zeitpunkt der Berechnung mit, und die
// Oberfläche bekommt ihn in Worten statt als rohen Zeitstempel.
// Gibt immer ein Objekt zurueck, nie null, und sagt mit `hasRun`, ob ein Lauf
// darin steckt.
//
// Der Grund ist eine Eigenheit der Bridge: ein `null` aus dem Resolver kommt
// in der Oberflaeche als leeres Objekt an. Ein `if (run)` darauf ist wahr, die
// Seite schaltet auf einen Lauf um, den es nicht gibt, und stirbt beim ersten
// Zugriff auf `points`. Das hat einen halben Vormittag gekostet. Wahrheitswert
// taugt hier nicht als Pruefung, ein benanntes Feld schon.
resolver.define('getStoredRun', async ({ payload }) => {
  // Ein Lauf gehoert zu einem Projekt. Ohne Projektschluessel gibt es nichts
  // zu laden, und irgendeinen anderen Lauf zu zeigen waere falscher als gar
  // keinen: er saehe aus wie eine Messung dieses Projekts.
  const projectKey = payload?.projectKey;
  if (!projectKey) return { hasRun: false };
  await assertCanViewProject(projectKey);

  const run = await loadRun(createResultStorage(), projectKey);
  if (!run) return { hasRun: false };

  // Zurueck in die Form, die die Seite ohnehin zeichnet. Dieselben Felder wie
  // bei getRiskMatrix, damit die Oberflaeche einen Codepfad hat und nicht
  // zwei, die sich langsam auseinanderentwickeln.
  const points = [];
  const dataGaps = [];
  for (const entry of run.processes) {
    if (entry.breakdown?.kind === 'point') points.push(entry.breakdown.point);
    else if (entry.breakdown?.kind === 'dataGap') dataGaps.push(entry.breakdown.gap);
  }

  return {
    hasRun: true,
    source: 'live',
    projectKey: run.projectKey,
    window: run.window,
    computedAt: run.computedAt,
    points,
    dataGaps,
    counts: {
      total: points.length + dataGaps.length,
      scored: points.length,
      dataGaps: dataGaps.length,
    },
    // Ob die Absicherungsachse ueberhaupt eine Grundlage hat. Ohne gesuchte
    // Dokumentation und ohne Angaben ist sie keine Achse, sondern eine Null,
    // und die Oberflaeche muss das sagen statt eine Flaeche zu zeichnen.
    coverageHasDataBasis: run.diagnostics?.coverageKnown === true,
    diagnostics: run.diagnostics ?? {},
    missingProcessIds: run.missingProcessIds ?? [],
    ageWording: ageWording(run.computedAt),
    stale: isStale(run.computedAt),
  };
});

// Was ein Mensch zur Absicherung angibt (Vertreter, SLA, Auswirkung).
//
// Drei Felder, die in keinem Werkzeug stehen. Sie werden gespeichert, sie
// zaehlen, und sie tragen das Datum ihrer Angabe, damit die Oberflaeche sie
// als Angabe zeigen kann und nicht als Messung.
resolver.define('saveCoverageInput', async ({ payload, context }) => {
  const { projectKey, processId, entry } = payload ?? {};
  if (!projectKey || !processId) throw new Error('No process given');
  await assertCanViewProject(projectKey);

  // Der Mensch wird pseudonym festgehalten, wie ueberall sonst im Modell.
  const salt = await installationSalt();
  const statedBy = context?.accountId
    ? pseudonymizeAccountId(context.accountId, salt)
    : null;

  return saveCoverageInput(createResultStorage(), projectKey, processId, entry ?? {}, { statedBy });
});

// Die Angaben eines Projekts, fuer die Formulare in der Detailansicht.
resolver.define('getCoverageInput', async ({ payload }) => {
  const projectKey = payload?.projectKey;
  if (!projectKey) throw new Error('No project given');
  await assertCanViewProject(projectKey);
  return loadCoverageInput(createResultStorage(), projectKey);
});
