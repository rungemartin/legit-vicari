// Ergebnisse in der Forge Key-Value-Ablage speichern und lesen (US-27).
//
// Wie in der Datenschicht steht hier kein `@forge/*`-Import. Die Funktionen
// bekommen ein `storage`-Objekt mit `get`, `set` und `delete` übergeben. Der
// Forge-Adapter sitzt in `src/storage/forgeStorage.js`.
//
// Warum je Prozess ein eigener Schlüssel und nicht ein grosses Objekt: ein
// KVS-Wert ist in der Grösse begrenzt. Zehn Demoprozesse passen bequem, eine
// echte Instanz mit fünfzig Prozessen und ihrer Signalaufschlüsselung würde
// irgendwann anstossen, und zwar genau dann, wenn niemand hinsieht. Ein
// Schlüssel je Prozess wächst nicht mit der Anzahl Prozesse.

// Je Projekt eigene Schluessel.
//
// Vorher lag der Lauf unter einem festen Schluessel. Dadurch zeigte jedes
// Projekt die Zahlen des zuletzt gelesenen: unter der Seite eines Projekts
// standen die Werte eines anderen, und nichts sagte es. Das ist schlimmer als
// keine Zahlen, denn es sieht aus wie eine Messung dieses Projekts.
export const RUN_KEY_PREFIX = 'vicari:run:';
export const PROCESS_KEY_PREFIX = 'vicari:process:';

export function runKey(projectKey) {
  if (!projectKey) throw new Error('A run belongs to a project');
  return `${RUN_KEY_PREFIX}${projectKey}`;
}

// Beim Lesen wird geprüft, ob der abgelegte Stand zum heutigen Code passt.
// Steht dort eine ältere Fassung, wird sie verworfen statt falsch gedeutet.
// 2, weil sich die Form eines Prozesseintrags geaendert hat: frueher lag dort
// die rohe Bewertung, jetzt der fertige Punkt oder die fertige Luecke. Ohne
// diese Erhoehung wurde ein alter Lauf nicht verworfen, sondern still falsch
// gelesen, und die Seite bekam eine Matrix ohne Punkte und ohne Luecken.
// Eine Formatenderung ohne Versionserhoehung ist genau der stille Fehler,
// gegen den dieses Produkt antritt.
export const SCHEMA_VERSION = 2;

export function processKey(projectKey, processId) {
  if (!projectKey) throw new Error('A process entry belongs to a project');
  return `${PROCESS_KEY_PREFIX}${projectKey}:${processId}`;
}

// --- Schreiben -------------------------------------------------------------

// Legt einen vollständigen Lauf ab: je Prozess ein Eintrag, dazu ein
// Kopfeintrag mit dem Zeitpunkt der Berechnung.
//
// Der Kopfeintrag wird **zuletzt** geschrieben. Bricht der Lauf in der Mitte
// ab, zeigt die Oberfläche weiter den alten, vollständigen Stand statt einen
// halben neuen. Ein halb geschriebener Lauf wäre schlimmer als ein alter:
// er sähe aktuell aus.
export async function saveRun(storage, { processes, computedAt, window, projectKey, diagnostics = {} }) {
  if (!computedAt) throw new Error('A run without a computation time cannot be stored');

  for (const process of processes) {
    await storage.set(processKey(projectKey, process.processId), {
      schemaVersion: SCHEMA_VERSION,
      processId: process.processId,
      label: process.label,
      score: process.score ?? null,
      degraded: process.degraded ?? false,
      breakdown: process.breakdown ?? null,
    });
  }

  await storage.set(runKey(projectKey), {
    schemaVersion: SCHEMA_VERSION,
    computedAt,
    window,
    projectKey,
    processIds: processes.map((p) => p.processId),
    diagnostics,
  });

  return { processCount: processes.length, computedAt };
}

// --- Lesen -----------------------------------------------------------------

// Liest den letzten Lauf. Gibt `null` zurück, wenn es keinen gibt oder der
// abgelegte Stand aus einer anderen Fassung stammt.
//
// Fehlt ein Prozesseintrag, auf den der Kopfeintrag zeigt, wird er als
// fehlend gemeldet und nicht übergangen. Ein stillschweigend kürzeres
// Ergebnis wäre eine Rangliste, in der ein Prozess einfach nicht mehr
// vorkommt, ohne dass jemand erfährt warum.
export async function loadRun(storage, projectKey) {
  const head = await storage.get(runKey(projectKey));
  if (!head || head.schemaVersion !== SCHEMA_VERSION) return null;

  const processes = [];
  const missing = [];
  for (const id of head.processIds ?? []) {
    const entry = await storage.get(processKey(projectKey, id));
    if (!entry || entry.schemaVersion !== SCHEMA_VERSION) missing.push(id);
    else processes.push(entry);
  }

  return {
    computedAt: head.computedAt,
    window: head.window,
    projectKey: head.projectKey,
    diagnostics: head.diagnostics ?? {},
    processes,
    missingProcessIds: missing,
  };
}

// Löscht einen Lauf vollständig, Kopfeintrag zuerst. Diese Reihenfolge ist
// die Umkehrung des Schreibens: ab dem ersten Schritt gibt es keinen Lauf
// mehr, statt eines Kopfeintrags, der auf gelöschte Prozesse zeigt.
export async function clearRun(storage, projectKey) {
  const head = await storage.get(runKey(projectKey));
  await storage.delete(runKey(projectKey));
  for (const id of head?.processIds ?? []) {
    await storage.delete(processKey(projectKey, id));
  }
  return { cleared: head?.processIds?.length ?? 0 };
}

// --- Alter -----------------------------------------------------------------

// US-27: "Die Oberfläche muss anzeigen können, wie alt die Daten sind, sonst
// wirkt ein veralteter Score wie ein falscher Score."
//
// Gibt das Alter in Stunden zurück, oder `null`, wenn der Zeitstempel fehlt
// oder unbrauchbar ist. Niemals 0 als Ersatz: das hiesse "gerade berechnet"
// und wäre genau die Verwechslung, die das Ticket ausschliesst.
export function ageInHours(computedAt, now = Date.now()) {
  if (!computedAt) return null;
  const then = Date.parse(computedAt);
  if (Number.isNaN(then)) return null;
  return Math.max(0, (now - then) / 3_600_000);
}

// Ab wann ein Stand als veraltet gilt. Ein Tag, weil die Neuberechnung
// täglich laufen soll: alles darüber heisst, dass mindestens ein Lauf
// ausgefallen ist.
export const STALE_AFTER_HOURS = 24;

export function isStale(computedAt, now = Date.now()) {
  const age = ageInHours(computedAt, now);
  // Ohne Zeitstempel gilt der Stand als veraltet. Die vorsichtige Richtung:
  // lieber einen aktuellen Stand als alt markieren als umgekehrt.
  if (age === null) return true;
  return age >= STALE_AFTER_HOURS;
}

// Formuliert das Alter für die Oberfläche. Englisch, wie die ganze
// Oberfläche, und ohne Gedankenstriche.
export function ageWording(computedAt, now = Date.now()) {
  const age = ageInHours(computedAt, now);
  if (age === null) return 'at an unknown time';
  if (age < 1) return 'less than an hour ago';
  if (age < 2) return 'an hour ago';
  if (age < 24) return `${Math.floor(age)} hours ago`;
  const days = Math.floor(age / 24);
  return days === 1 ? 'a day ago' : `${days} days ago`;
}
