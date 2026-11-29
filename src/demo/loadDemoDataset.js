import { demoDataset } from './dataset.js';

// Liefert den mitgelieferten Demo-Datensatz (US-16).
//
// Die Form ist dieselbe wie bei der Datenbeschaffung im Live-Modus (US-24, US-25):
// { processes: ProcessInput[], window: TimeWindow }, siehe src/model/types.ts.
// Es gibt kein eigenes Demo-Format und keine Konvertierungsschicht, die
// Rechenfunktion bekommt in beiden Modi dieselbe Struktur.
//
// Die Funktion ist synchron und braucht keinen Netzzugriff: der Datensatz liegt
// als einzelne Datei im Bundle der App.
export function loadDemoDataset() {
  // Tiefe Kopie, damit ein Aufrufer, der die Daten verändert, den Datensatz für
  // alle späteren Aufrufe nicht beschädigt.
  return structuredClone(demoDataset);
}
