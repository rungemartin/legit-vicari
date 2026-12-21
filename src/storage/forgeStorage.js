// Der Forge-Adapter für die Ergebnisablage (US-27).
//
// `results.js` kennt nur ein Objekt mit `get`, `set` und `delete` und ist
// deshalb ohne Plattform testbar. Hier wird dieses Objekt aus der Forge
// Key-Value-Ablage gebaut.
//
// Die Ablage ist nur aus einem Resolver erreichbar, nicht aus der
// Oberfläche. Das ist keine Einschränkung dieser Datei, sondern der
// Plattform.

// `@forge/kvs` statt der Ablage aus `@forge/api`: die ist abgekuendigt,
// `forge lint` warnt darueber, und das Paket liegt ohnehin schon im Projekt.
import { kvs } from '@forge/kvs';

export function createResultStorage() {
  return {
    get: (key) => kvs.get(key),
    set: (key, value) => kvs.set(key, value),
    delete: (key) => kvs.delete(key),
  };
}
