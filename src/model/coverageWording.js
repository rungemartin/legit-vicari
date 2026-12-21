// Die fünf Absicherungsprüfungen in Worten, an einer Stelle.
//
// Gebraucht von zwei Seiten, die sich sonst auseinanderentwickeln: die
// Projektseite zeichnet sie als Felder und nennt die fehlenden im Hinweis
// (US-23), der Rovo-Agent nennt sie im Chat (US-31). Stünden die Texte zweimal
// da, würde einer von beiden irgendwann etwas anderes behaupten als die
// Oberfläche, und für den Leser wäre nicht erkennbar, welcher recht hat.
//
// Die Reihenfolge ist Teil der Aussage: die Felder auf der Seite stehen in
// genau dieser Folge, und der Erklärtext unter der Matrix nennt sie so.
export const CHECK_ORDER = [
  'docExists',
  'docReviewedWithin12Months',
  'docExecutable',
  'multipleExecutors',
  'deputyNamed',
];

export const CHECK_WORDING = {
  docExists: 'documentation exists',
  docReviewedWithin12Months: 'reviewed in the last twelve months',
  docExecutable: 'executable',
  multipleExecutors: 'a second person carries a share',
  deputyNamed: 'a deputy is named',
};

export function missingChecks(checks) {
  return CHECK_ORDER.filter((name) => !checks?.[name]).map((name) => CHECK_WORDING[name]);
}

export function checksWording(checks) {
  const missing = missingChecks(checks);
  if (missing.length === 0) return 'All five safety checks are met.';
  return `Missing: ${missing.join(', ')}.`;
}
