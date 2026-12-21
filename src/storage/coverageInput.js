// Was ein Mensch zur Absicherung angibt, und was die App davon haelt.
//
// Drei der acht Felder in `ProcessInput` stehen in keinem Werkzeug, weil sie
// Wissen sind und keine Spur: ob ein Vertreter benannt ist, ob der Prozess an
// SLA oder Compliance haengt, was ein Ausfall kostet. Danach muss gefragt
// werden.
//
// Die Gefahr dabei ist groesser als sie aussieht. Diese App verkauft sich
// damit, dass sie misst statt zu behaupten. Steht eine Angabe danach
// ununterscheidbar neben einem Messwert, hat sie ihr eigenes Versprechen
// gebrochen, und zwar unsichtbar. Deshalb traegt jede Angabe, wer sie wann
// gemacht hat, und die Oberflaeche zeigt sie anders als eine Messung.
//
// Der Vertrag in `src/model/types.ts` bleibt unberuehrt: diese Angaben liegen
// neben `ProcessInput`, nicht darin. Eine Vertragsaenderung braucht nach
// AGENTS.md ein eigenes Ticket, und sie ist hier auch nicht noetig.

export const COVERAGE_KEY_PREFIX = 'vicari:coverage:';
export const COVERAGE_SCHEMA_VERSION = 1;

export const IMPACT_VALUES = ['low', 'medium', 'high'];

export function coverageKey(projectKey) {
  return `${COVERAGE_KEY_PREFIX}${projectKey}`;
}

// Nimmt nur an, was der Vertrag kennt. Ein unbekannter Wert fuer die
// Auswirkung wird abgelehnt statt stillschweigend auf 'medium' gesetzt: ein
// falsch gespeicherter Wert waere spaeter nicht mehr von einer Angabe zu
// unterscheiden.
export function validateEntry(entry) {
  const errors = [];
  if (entry.impactOnFailure != null && !IMPACT_VALUES.includes(entry.impactOnFailure)) {
    errors.push(`impactOnFailure must be one of ${IMPACT_VALUES.join(', ')}`);
  }
  for (const flag of ['deputyNamed', 'slaOrCompliance']) {
    if (entry[flag] != null && typeof entry[flag] !== 'boolean') {
      errors.push(`${flag} must be true or false`);
    }
  }
  return errors;
}

// Speichert die Angaben zu einem Prozess. `statedBy` ist der pseudonyme
// Schluessel des Menschen, nicht sein Name: auch hier verlaesst keine
// Konto-Id und kein Klartextname die Schicht.
export async function saveCoverageInput(storage, projectKey, processId, entry, { statedBy, now = new Date().toISOString() } = {}) {
  const errors = validateEntry(entry);
  if (errors.length > 0) throw new Error(errors.join('; '));

  const key = coverageKey(projectKey);
  const current = (await storage.get(key)) ?? { schemaVersion: COVERAGE_SCHEMA_VERSION, entries: {} };
  const entries = current.schemaVersion === COVERAGE_SCHEMA_VERSION ? (current.entries ?? {}) : {};

  entries[processId] = {
    ...entries[processId],
    ...pickKnown(entry),
    statedAt: now,
    statedBy: statedBy ?? null,
  };

  await storage.set(key, { schemaVersion: COVERAGE_SCHEMA_VERSION, entries });
  return entries[processId];
}

function pickKnown(entry) {
  const out = {};
  if (entry.deputyNamed != null) out.deputyNamed = entry.deputyNamed;
  if (entry.slaOrCompliance != null) out.slaOrCompliance = entry.slaOrCompliance;
  if (entry.impactOnFailure != null) out.impactOnFailure = entry.impactOnFailure;
  return out;
}

// Alle Angaben eines Projekts, als Objekt nach Prozess-Id. Ein Stand aus
// einer aelteren Fassung wird verworfen, nicht gedeutet.
export async function loadCoverageInput(storage, projectKey) {
  const stored = await storage.get(coverageKey(projectKey));
  if (!stored || stored.schemaVersion !== COVERAGE_SCHEMA_VERSION) return {};
  return stored.entries ?? {};
}

// Loescht die Angaben zu einem Prozess. Entfernt den Eintrag ganz, statt die
// Werte auf false zu setzen: "nicht angegeben" und "mit nein beantwortet"
// sind verschiedene Dinge, und das Loeschen muss zum ersten fuehren.
export async function clearCoverageInput(storage, projectKey, processId) {
  const key = coverageKey(projectKey);
  const current = await storage.get(key);
  if (!current || current.schemaVersion !== COVERAGE_SCHEMA_VERSION) return false;
  const entries = current.entries ?? {};
  if (!(processId in entries)) return false;
  delete entries[processId];
  await storage.set(key, { schemaVersion: COVERAGE_SCHEMA_VERSION, entries });
  return true;
}

// Wie die Oberflaeche eine Angabe benennt. Englisch wie die ganze
// Oberflaeche, und es muss aus dem Satz hervorgehen, dass hier jemand etwas
// gesagt hat und nichts gemessen wurde.
export function statedWording(entry) {
  if (!entry?.statedAt) return 'not stated';
  return `stated on ${entry.statedAt.slice(0, 10)}`;
}
