// Pseudonymisierung von Atlassian-Accounts (US-24).
//
// Aus einer accountId wird eine ActorId nach src/model/types.ts: HMAC-SHA256
// der accountId mit einem Salt, hexadezimal kodiert. Das Salt wird pro
// Installation einmal erzeugt und im KVS abgelegt. Das Erzeugen und Lesen des
// Salts gehört nicht hierher, es kommt als Parameter herein. Damit bleibt diese
// Funktion rein: gleiche Eingabe, gleiche Ausgabe, kein Speicherzugriff.
//
// Es wird keine Rückabbildung gespeichert. Aus einer ActorId lässt sich ohne
// das Salt keine accountId zurückgewinnen, und auch mit Salt nur durch
// Durchprobieren bekannter accountIds.
//
// node:crypto ist Teil der Node-Laufzeit, die Forge mit nodejs24.x
// bereitstellt. Es ist kein @forge/*-Import und macht keine Netzaufrufe.

import { createHmac } from 'node:crypto';

// Prüft das Salt. Ein fehlendes oder leeres Salt ist ein Programmierfehler beim
// Aufrufer: Ohne Salt wäre die ActorId ein einfacher Hash der accountId und
// über eine Liste bekannter accountIds sofort umkehrbar.
function assertSalt(salt) {
  if (typeof salt !== 'string' || salt.length === 0) {
    throw new TypeError('A non-empty salt is required to pseudonymize account ids.');
  }
}

// Bildet eine einzelne accountId auf ihre ActorId ab.
export function pseudonymizeAccountId(accountId, salt) {
  assertSalt(salt);
  if (typeof accountId !== 'string' || accountId.length === 0) {
    throw new TypeError('A non-empty account id is required.');
  }
  return createHmac('sha256', salt).update(accountId, 'utf8').digest('hex');
}

// Liefert eine Abbildungsfunktion mit Zwischenspeicher für einen Lauf. Ein
// Vorgang nennt dieselbe Person oft mehrfach, der Speicher spart die erneute
// HMAC-Berechnung. Er lebt nur so lange wie die zurückgegebene Funktion und
// wird nirgends abgelegt.
export function createPseudonymizer(salt) {
  assertSalt(salt);
  const cache = new Map();
  return (accountId) => {
    let actorId = cache.get(accountId);
    if (actorId === undefined) {
      actorId = pseudonymizeAccountId(accountId, salt);
      cache.set(accountId, actorId);
    }
    return actorId;
  };
}
