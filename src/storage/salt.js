// Das Salz der Installation (US-24, Pseudonymisierung).
//
// Aus Konto-Id und Salz wird über HMAC-SHA256 ein undurchsichtiger Schlüssel.
// Das Salz wird einmal je Installation erzeugt und verlässt sie nie. Ohne das
// Salz ist die Abbildung nicht umkehrbar, und genau das ist der Zweck: die
// App rechnet mit Personen, ohne zu wissen, wer sie sind.
//
// Es liegt in derselben Ablage wie die Ergebnisse, aber unter eigenem
// Schlüssel: ein Löschen der Ergebnisse darf das Salz nicht mitnehmen, sonst
// bekämen dieselben Personen nach dem nächsten Lauf andere Schlüssel und
// jeder Vergleich über die Zeit wäre dahin.
import { storage } from '@forge/api';
import crypto from 'crypto';

export const SALT_KEY = 'vicari:salt';

export async function installationSalt() {
  const existing = await storage.getSecret(SALT_KEY);
  if (existing) return existing;
  const created = crypto.randomBytes(32).toString('hex');
  await storage.setSecret(SALT_KEY, created);
  return created;
}
