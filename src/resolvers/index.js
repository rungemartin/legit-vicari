// Resolver der App.
//
// Hält die Funktionen, die das Frontend über die Bridge aufruft. Alles, was
// Netz oder Speicher braucht, gehört hierher und nicht in die Scoring-Schicht:
// die bleibt rein und ohne Seiteneffekte (US-17 bis US-19).
import Resolver from '@forge/resolver';
import { kvs } from '@forge/kvs';
import { seedDemoDataset } from '../demo/storage.js';
import { loadDemoDataset } from '../demo/loadDemoDataset.js';

const resolver = new Resolver();

// Zustand für die Projektseite (US-21).
//
// Liefert bewusst nur, was die Seite heute ehrlich anzeigen kann: dass der
// mitgelieferte Datensatz im Bundle liegt, und dass noch keine Berechnung
// gelaufen ist. Sobald der geplante Lauf (US-26) Ergebnisse in den Speicher
// schreibt (US-27), kommt hier das Datum des letzten Laufs dazu.
//
// Der Aufruf belegt zugleich die Verdrahtung Frontend, Bridge, Resolver,
// Bundle. Das ist das Abnahmekriterium von US-21.
resolver.define('getAppStatus', () => {
  const { processes, window } = loadDemoDataset();
  return {
    demo: {
      processCount: processes.length,
      window,
    },
    // Noch keine Berechnung eingerichtet. Null heisst hier "nie gelaufen" und
    // ist nicht mit einem Score von null zu verwechseln.
    lastComputedAt: null,
  };
});

// Legt den Demo-Datensatz in Forge Storage ab (US-16).
resolver.define('seedDemoDataset', () => seedDemoDataset(kvs));

export const handler = resolver.getDefinitions();
