// Der Forge-Adapter für die Ergebnisablage (US-27).
//
// `results.js` kennt nur ein Objekt mit `get`, `set` und `delete` und ist
// deshalb ohne Plattform testbar. Hier wird dieses Objekt aus der Forge
// Key-Value-Ablage gebaut.
//
// Die Ablage ist nur aus einem Resolver erreichbar, nicht aus der
// Oberfläche. Das ist keine Einschränkung dieser Datei, sondern der
// Plattform.

import { storage } from '@forge/api';

export function createResultStorage() {
  return {
    get: (key) => storage.get(key),
    set: (key, value) => storage.set(key, value),
    delete: (key) => storage.delete(key),
  };
}
