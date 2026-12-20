# Auftrag für eine parallele Sitzung: US-24 und US-25 vorbereiten

Dieser Text ist für eine zweite Claude-Sitzung gedacht, die ohne Kontext aus der
laufenden Arbeit startet. Er ist vollständig: lies ihn ganz, bevor du etwas tust.

---

## Die Lage, in drei Sätzen

Vicari ist eine Atlassian-Forge-App für Codegeist 2026. Die Einreichung ist am
**Dienstag, 22. Dezember 2026, 21:00 deutscher Zeit**. Die eingereichte Fassung
ist fertig und darf sich nicht mehr ändern.

Du baust deshalb **nichts, was in die Einreichung gelangt**. Du baust die reine
Rechenschicht für die Live-Daten-Anbindung, die nach dem Hackathon gebraucht
wird. Sie hat keine Netzzugriffe, keine neuen Berechtigungen und keinen Einfluss
auf die laufende App.

## Harte Grenzen

Diese Liste ist wichtiger als das Ergebnis. Eine Verletzung kann die Einreichung
kosten.

1. **Ändere `manifest.yml` nicht.** Kein neuer Scope, keine Egress-URL, kein
   neues Modul. Die App fragt heute genau eine Berechtigung ab, `storage:app`,
   und das steht so auf der Einwilligungsseite, die die Juroren sehen, und in
   `JUDGES.md`, `PRIVACY.md` und der Devpost-Story. Jede Änderung daran macht
   einen erneuten `forge install --upgrade` nötig und erzeugt einen neuen
   Installationslink.
2. **Deploye nicht und installiere nicht.** `forge deploy`, `forge install`,
   `forge tunnel` sind tabu. Du hast dafür ohnehin keine Anmeldung.
3. **Fass keine Datei an, die es schon gibt**, mit zwei Ausnahmen, die unten
   stehen. Besonders nicht `src/frontend/`, `src/matrix/`, `src/scoring/`,
   `src/demo/`, `src/resolvers/`, `JUDGES.md`, `README.md`, `PRIVACY.md`,
   `devpost/`. An diesen Dateien wird parallel gearbeitet, und ein Konflikt
   kostet Zeit, die nicht da ist.
4. **Merge nicht.** Arbeite auf einem Zweig, öffne einen Pull Request, und lass
   ihn offen. Martin merged nach dem Hackathon.
5. **Importiere nichts aus `@forge/*`** in dem Code, den du schreibst, und
   mach keine Netzaufrufe. Siehe Architektur unten.

Wenn eine Aufgabe sich nicht ohne Verletzung einer dieser Grenzen lösen lässt:
nicht lösen, sondern im Pull Request beschreiben, was fehlt.

## Einrichtung

```
git clone https://github.com/rungemartin/legit-vicari
cd legit-vicari
npm install
npm test
npm run lint
npm run typecheck
```

Alle drei müssen grün sein, bevor du anfängst. Zum Zeitpunkt dieses Auftrags
sind es 150 Tests.

**Lies zuerst, in dieser Reihenfolge:**

- `AGENTS.md`, die Projektregeln. Sie gehen allen allgemeinen Gewohnheiten vor.
- `README.md`, besonders der Abschnitt über die zwei Testebenen.
- `src/model/types.ts`, der Vertrag. Das ist die einzige TypeScript-Datei im
  Repository und die Schnittstelle, auf die du hin baust.
- `src/scoring/concentration.js`, damit du siehst, wie die Rechenschicht die
  Intervalle verwendet, die du erzeugen sollst.
- `src/demo/dataset.js`, die einzige heutige Quelle von `Execution`-Objekten.
  Dein Code muss dieselbe Form erzeugen.

## Architektur, die du einhalten musst

Steht in `AGENTS.md` und gilt ohne Ausnahme:

> Scoring-Funktionen bleiben rein. Keine Netzaufrufe, kein Jira- oder
> Confluence-Zugriff, keine `@forge/*`-Importe. Was Daten braucht, lebt in der
> Datenbeschaffung und reicht die typisierte Eingabe herein.

Für dich heisst das: Du schreibst **reine Funktionen, die rohe API-Antworten als
gewöhnliche Objekte entgegennehmen** und den Vertrag aus `src/model/types.ts`
zurückgeben. Die REST-Aufrufe selbst, also Paginierung, Ratenbegrenzung,
Authentifizierung, sind **nicht** Teil dieses Auftrags. Sie brauchen Scopes und
kommen nach dem Hackathon.

Genau diese Trennung macht deine Arbeit testbar ohne Jira-Instanz, und sie ist
der Grund, warum du nichts kaputtmachen kannst.

Neue Dateien gehören nach `src/data/`. Tests nach `test/`, benannt wie die
bestehenden, also `data-*.test.mjs`. Fixtures nach `test/fixtures-jira.mjs` und
`test/fixtures-confluence.mjs`, nicht in die bestehende `test/fixtures.mjs`.

**Code-Kommentare auf Deutsch, Bezeichner und alle Texte für Nutzer auf
Englisch.** So ist das ganze Repository gehalten.

---

# Aufgabe 1, zuerst: US-24, Zuweisungsintervalle aus dem Changelog

Das ist der wertvollere und schwierigere Teil. Mach ihn vollständig, bevor du
Aufgabe 2 anfängst.

Das vollständige Ticket steht in Jira unter US-24. Falls du keinen Zugriff hast,
reicht das Folgende.

## Was entstehen soll

Eine reine Funktion, etwa `deriveExecution(issue, changelog, window)`, die aus
einem rohen Jira-Vorgang und seinem Changelog ein `Execution`-Objekt nach dem
Vertrag in `src/model/types.ts` erzeugt. Dazu eine Funktion, die über alle
Vorgänge eines Request Types den `automationShare` bestimmt.

## Die Ableitung der Intervalle

Aus den Changelog-Einträgen mit `field: "assignee"`:

1. **Startzustand.** Wer war bei `createdAt` zugewiesen? Das steht **nicht** im
   Changelog. Der erste Assignee-Eintrag nennt im Feld `from` den vorherigen
   Wert, und das ist der Startzustand. Gibt es gar keinen Assignee-Eintrag, galt
   der heutige Assignee über die gesamte Laufzeit.
2. Jeder Eintrag schliesst das laufende Intervall bei seinem `created`-Zeitstempel
   und öffnet das nächste.
3. Das letzte Intervall endet bei `resolvedAt`.
4. **Unzugewiesene Phasen werden als Intervall mit `actorId: null` geführt**,
   nicht weggelassen. Das ist keine Kosmetik: die Rechenschicht unterscheidet
   zugewiesene von unzugewiesener Laufzeit, und ein weggelassenes Intervall
   würde jemandem Zeit zuschreiben, in der der Vorgang niemandem gehörte.

## Laufzeitende: Statuswechsel, nicht Resolution

In einer gemessenen Instanz sind 127 von 490 Vorgängen erledigt, haben aber
**kein Resolution-Datum**. Über das Resolution-Feld sind sie unsichtbar und
fehlen in jeder Laufzeitverteilung, was Volumen und damit Kritikalität
unterschätzt.

`resolvedAt` ist deshalb der Zeitpunkt des Wechsels in die Statuskategorie
Erledigt, ermittelt aus dem Changelog. Das Resolution-Feld ist nur Fallback.

## App-Accounts filtern

App- und Bot-Accounts dürfen nicht als Personen in die Konzentration eingehen.
In einer Quelle waren 62 Prozent aller Vorgänge App-gelöst, in einer anderen 25
Prozent mit einem Request Type zu 95 Prozent automatisch. Ungefiltert erscheint
jeder automatisierte Prozess als perfektes Kopfmonopol.

Also: App-Accounts aus `assignments` und `changelogActors` entfernen und ihren
Anteil als `automationShare` je Prozess ausweisen. Dass niemand im Team die
Automation versteht, ist ein eigenes Risiko und wird getrennt gezeigt, nicht als
Konzentration.

## Weitere Fallstricke, alle gemessen

- **Abgeschnittene Changelogs.** Die Suchantwort liefert den Changelog nur bis zu
  einer Obergrenze. Diesen Fall **erkennen und melden**, nicht stillschweigend
  einen unvollständigen Verlauf verrechnen. Das Nachladen selbst ist nicht dein
  Teil, aber die Erkennung schon: gib das Ergebnis als Kennzeichen zurück.
- **Pseudonymisierung.** Die `accountId` darf nicht als `ActorId`
  durchgereicht werden. Stabile Abbildung auf undurchsichtige Schlüssel, HMAC
  mit einem Salz, das **als Parameter hereinkommt**, damit die Funktion rein
  bleibt.
- **Zeitzonen.** Alle Zeitstempel nach UTC normalisieren, bevor Dauern gerechnet
  werden.
- **Offene Vorgänge.** Laufzeit bis zum Ende des Zeitfensters, nicht bis heute.

## Abnahmekriterien

Jedes davon braucht mindestens einen Test:

- Erstes Intervall beginnt bei `createdAt`, letztes endet bei `resolvedAt`,
  keine Lücken, keine Überlappungen
- Die Summe der Intervalldauern entspricht der Gesamtlaufzeit
- Ein Vorgang ohne Assignee-Eintrag im Changelog ergibt genau **ein** Intervall
  über die volle Laufzeit
- Ein nie zugewiesener Vorgang ergibt ein Intervall mit `actorId: null` und
  `finalAssignee: null`, aber gefüllte `changelogActors`
- Erledigte Vorgänge ohne Resolution haben ein `resolvedAt` aus dem Statuswechsel
- App-Accounts tauchen in keiner Akteursliste auf, ihr Anteil steht in
  `automationShare`
- Abgeschnittene Changelogs werden erkannt
- Keine `accountId` und kein Klartextname verlässt diese Schicht

## Ein Test, der nicht im Ticket steht, aber der wichtigste ist

Nimm einen Prozess aus `src/demo/dataset.js`, baue aus seinen `assignments` einen
Changelog, wie Jira ihn liefern würde, und lass deine Funktion daraus wieder
`assignments` erzeugen. Das Ergebnis muss dem Ausgangswert entsprechen.

Damit prüfst du die Ableitung gegen genau die Datenform, auf der die gesamte
bestehende Rechenschicht und das Erwartungswert-Orakel beruhen. Wenn dieser Test
grün ist, passt deine Schicht ohne Überraschung an den Rest.

---

# Aufgabe 2: US-25, Dokumentation finden und bewerten

Erst anfangen, wenn Aufgabe 1 vollständig ist und als Pull Request steht.

Nur der **reine** Teil. Keine Confluence-Aufrufe, kein Sprachmodell.

## Das Problem, das diese Aufgabe lösen muss

In zwei von vier gemessenen Instanzen hat **kein einziger Request Type** einen
Confluence-Link: null von 38 und null von 22. In der dritten war es 1 von 13.

Wäre Verknüpfung nur über den Link im Request Type definiert, hätte die
Absicherungsachse in echten Instanzen keine Datengrundlage, und die Matrix
kollabierte auf eine Linie. Deshalb die Leiter.

## Verknüpfungsleiter

| Stufe | Regel | `linkBasis` |
| --- | --- | --- |
| 1 | Expliziter Link in Beschreibung oder Hilfetext des Request Types | `requestTypeLink` |
| 2 | Dem Projekt zugeordneter KB-Space, Treffer über Artikeltitel oder Label gegen den Request-Type-Namen | `spaceAndTitleMatch` |
| 3 | Vom Admin konfigurierte Zuordnung | `configured` |

**Nur Stufe 1 und 2 umsetzen.** Stufe 3 ist ein Einrichtungsschritt, den im
Hackathon niemand leistet, und der Wert darf im Demo-Datensatz nicht vorkommen,
das ist in US-43 ausdrücklich entschieden.

Die höchste erreichte Stufe gehört in `DocRef.linkBasis`. Die Oberfläche zeigt
`spaceAndTitleMatch` als Vermutung an, deshalb muss der Wert stimmen.

## Was entstehen soll

Reine Funktionen, etwa:

- `extractDocLinks(requestType)`: Confluence-Links aus Beschreibung und
  Hilfetext ziehen, Stufe 1
- `matchByTitle(requestTypeName, articles)`: Treffer über Titel oder Label,
  Stufe 2
- `buildDocRefs(requestType, articles)`: beides zusammen, höchste Stufe gewinnt

Dazu die Metadaten je Artikel aus einer rohen Confluence-Antwort:
`lastModifiedAt`, `lastReviewedAt`, `hasOwner`, `inboundLinkCount`.

Die Ausführbarkeitsbewertung mit Sprachmodell ist **nicht** Teil dieses
Auftrags. Lass `executability` als Parameter herein oder gib sie als offen
zurück.

## Abnahmekriterien

- `linkBasis` ist immer gesetzt, wenn ein `DocRef` existiert
- Stufe 1 gewinnt gegen Stufe 2, wenn beide greifen
- Findet der gesamte Lauf über keine Stufe Verknüpfungen, wird das als Befund
  zurückgegeben, nicht als "alle Prozesse undokumentiert". Im Vertrag heisst das
  `coverageHasDataBasis`, siehe `src/matrix/buildMatrix.js`, wie es heute
  berechnet wird
- Ein Titeltreffer ist eine Vermutung und wird nie als Stufe 1 ausgegeben

---

## Fertig ist es, wenn

- `npm test`, `npm run lint`, `npm run typecheck` grün sind
- Jedes Abnahmekriterium einen Test hat, der fehlschlägt, wenn man die
  zugehörige Zeile kaputtmacht
- `manifest.yml` unverändert ist. Prüf das mit `git diff main -- manifest.yml`,
  die Ausgabe muss leer sein
- Keine bestehende Datei ausserhalb von `src/data/` und `test/` geändert ist
- Ein Pull Request offen steht, der beschreibt, **was nicht gebaut wurde und
  warum**: die REST-Aufrufe, das Nachladen abgeschnittener Changelogs, die
  Ausführbarkeitsbewertung

## Zwei Ausnahmen zur Regel "keine bestehende Datei anfassen"

Wenn du eine Lücke oder einen Fehler im Vertrag `src/model/types.ts` findest:
**nicht ändern**, sondern im Pull Request beschreiben. `AGENTS.md` sagt, dass
Änderungen an dieser Datei einen eigenen Vorgang und eine bewusste Entscheidung
brauchen, weil alles andere darauf aufbaut.

Wenn du in der bestehenden Rechenschicht einen echten Fehler findest: ebenfalls
nicht beheben, sondern im Pull Request beschreiben, mit dem Fall, der ihn zeigt.
Zwei Tage vor einer Abgabe ist ein ungeprüfter Eingriff in die Rechenschicht
teurer als ein bekannter Fehler.

## Wenn du nicht weiterkommst

Nicht raten und nicht die Grenzen oben dehnen. Schreib auf, was du brauchst, und
lass den Stand als Pull Request stehen. Ein halber, sauberer Pull Request ist
nach dem Hackathon mehr wert als ein ganzer, bei dem niemand weiss, was geprüft
ist.
