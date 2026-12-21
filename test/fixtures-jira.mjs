// Fixtures für die Jira-Datenschicht (US-24).
//
// Rohe Jira-Antworten als gewöhnliche Objekte, so wie die REST API sie liefert:
// Vorgang mit `fields`, Changelog mit `histories`. Die Konten tragen bewusst
// Klartextnamen und E-Mail-Adressen, damit die Tests prüfen können, dass davon
// nichts die Schicht verlässt.

import { pseudonymizeAccountId } from '../src/data/pseudonymize.js';

export const SALT = 'test-salt-us-24';

export const WINDOW = { from: '2026-01-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' };

// Status-IDs und ihre Kategorien, wie /rest/api/3/status sie liefern würde.
export const STATUS = {
  open: '1',
  inProgress: '3',
  waiting: '10001',
  done: '10002',
  closed: '6',
};

export const STATUS_CATEGORIES = {
  [STATUS.open]: 'new',
  [STATUS.inProgress]: 'indeterminate',
  [STATUS.waiting]: 'indeterminate',
  [STATUS.done]: 'done',
  [STATUS.closed]: 'done',
};

export const OPTIONS = { salt: SALT, statusCategories: STATUS_CATEGORIES };

// Benutzerobjekte der API.
export const ALICE = {
  accountId: '557058:aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',
  accountType: 'atlassian',
  displayName: 'Alice Agentname',
  emailAddress: 'alice@example.com',
};
export const BOB = {
  accountId: '557058:bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb',
  accountType: 'atlassian',
  displayName: 'Bob Agentname',
  emailAddress: 'bob@example.com',
};
export const CAROL = {
  accountId: '5b10ac8d82e05b22cc7d4ef5',
  accountType: 'atlassian',
  displayName: 'Carol Agentname',
  emailAddress: 'carol@example.com',
};
export const AUTOMATION = {
  accountId: '557058:f58131cb-b67d-43c7-b30d-6b58d40bd077',
  accountType: 'app',
  displayName: 'Automation for Jira',
};
export const CUSTOMER = {
  accountId: 'qm:1a2b3c4d-0000-4000-8000-customer0001',
  accountType: 'customer',
  displayName: 'Customer Requester',
  emailAddress: 'requester@customer.example',
};

export const actorOf = (user) => pseudonymizeAccountId(user.accountId, SALT);

// Ein Status-Objekt im Vorgang.
export function status(id) {
  return { id, statusCategory: { key: STATUS_CATEGORIES[id] } };
}

// Baut einen Vorgang. Nur die Felder, die die Schicht liest, plus Ballast.
export function issue({
  key = 'DESK-1',
  created,
  statusId = STATUS.done,
  assignee = null,
  resolutiondate = null,
  statuscategorychangedate,
  reporter = CUSTOMER,
}) {
  return {
    id: '10' + key.replace(/\D/g, ''),
    key,
    fields: {
      summary: 'Cannot connect to VPN',
      created,
      status: status(statusId),
      assignee,
      reporter,
      creator: reporter,
      resolutiondate,
      ...(statuscategorychangedate ? { statuscategorychangedate } : {}),
    },
  };
}

let historyId = 1000;

// Ein Changelog-Eintrag. `items` in der Form der API.
export function history(created, author, items) {
  historyId += 1;
  return { id: String(historyId), created, author, items };
}

export function assigneeItem(fromUser, toUser) {
  return {
    field: 'assignee',
    fieldtype: 'jira',
    fieldId: 'assignee',
    from: fromUser?.accountId ?? null,
    fromString: fromUser?.displayName ?? null,
    to: toUser?.accountId ?? null,
    toString: toUser?.displayName ?? null,
  };
}

export function statusItem(fromId, toId) {
  return { field: 'status', fieldtype: 'jira', fieldId: 'status', from: fromId, fromString: 'x', to: toId, toString: 'y' };
}

export function labelsItem() {
  return { field: 'labels', fieldtype: 'jira', fieldId: 'labels', from: null, fromString: '', to: null, toString: 'vpn' };
}

// Changelog in der Form der Suche mit expand=changelog.
export function changelog(histories, { total = histories.length, startAt = 0 } = {}) {
  return { startAt, maxResults: Math.max(histories.length, 1), total, histories };
}
