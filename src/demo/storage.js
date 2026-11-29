import { loadDemoDataset } from './loadDemoDataset.js';

// Ablage des Demo-Datensatzes in Forge Storage (Key-Value Store).
//
// Ein einzelner Wert darf im KVS höchstens 240 KiB gross sein. Der gesamte
// Datensatz liegt darüber, deshalb steht jeder Prozess unter einem eigenen
// Schlüssel. Eine Liste der Prozess-IDs hält die Reihenfolge zusammen.
export const DEMO_WINDOW_KEY = 'demo:window';
export const DEMO_PROCESS_IDS_KEY = 'demo:processIds';
export const demoProcessKey = (processId) => `demo:process:${processId}`;

// Schreibt den Datensatz in den Speicher. `store` ist das kvs-Objekt aus
// '@forge/kvs' (oder ein Ersatz mit set und get, etwa im Test). Das Aufrufen
// ist wiederholbar: bestehende Werte werden überschrieben.
export async function seedDemoDataset(store) {
  const { processes, window } = loadDemoDataset();
  for (const process of processes) {
    await store.set(demoProcessKey(process.id), process);
  }
  await store.set(DEMO_PROCESS_IDS_KEY, processes.map((process) => process.id));
  await store.set(DEMO_WINDOW_KEY, window);
  return { processCount: processes.length };
}

// Liest den Datensatz aus dem Speicher zurück, in derselben Form wie
// loadDemoDataset. Gibt null zurück, wenn noch nichts abgelegt wurde.
export async function readDemoDataset(store) {
  const [window, processIds] = await Promise.all([
    store.get(DEMO_WINDOW_KEY),
    store.get(DEMO_PROCESS_IDS_KEY),
  ]);
  if (!window || !processIds) return null;
  const processes = await Promise.all(processIds.map((id) => store.get(demoProcessKey(id))));
  return { processes, window };
}
