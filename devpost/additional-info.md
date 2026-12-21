# Devpost: Additional info (US-36)

Zum Abschreiben in das Devpost-Formular. Stand 21.12.2026, geprüft gegen
codegeist2026.devpost.com und gegen das ausgelieferte `manifest.yml`.

---

## Category

**Apps for Business Teams**

Begründung, falls jemand fragt: Vicari misst Serviceprozesse, nicht Code.
Die Beispiele im Datensatz sind Offboarding, Zugriffsrechte, Prüfnachweise,
Hardwareanforderungen. Das sind Vorgänge von Service- und Verwaltungsteams.
Die Kategorie "Apps for Software Teams" wäre inhaltlich falsch und ist
erfahrungsgemäss die vollste.

---

## Bonus prizes: genau einen ankreuzen

### Best Agents ✓ ankreuzen

Die Bedingung lautet: die App nutzt `rovo:agent`, `rovo:agentConnector` oder
wiederverwendbare `rovo:skill` und `rovo:action` Module.

Vicari deklariert `rovo:agent` mit dem Schlüssel `vicari-agent` und ein
`action`-Modul `list-unprotected-processes`. Beides steht im Manifest, beides
ist in Production ausgeliefert, und der Agent antwortet in Rovo Chat.

### Best app with Atlassian MCP ✗ nicht ankreuzen

Die App stellt keinen MCP-Server bereit.

### Best apps with Teamwork Graph integration ✗ nicht ankreuzen

Die Bedingung verlangt, Daten in den Graph zu schreiben oder über die
TWG-API zu lesen. Vicari tut beides nicht.

**Das ist eine Entscheidung und kein Versäumnis**, festgehalten in US-32 und
US-33: der Risikobefund stammt aus einem Demo-Datensatz, und ihn in einen
echten Teamwork Graph zu schreiben hiesse, erfundene Zahlen dorthin zu stellen,
wo Suche und Rovo sie als Tatsache ausliefern. Ein Haken an dieser Stelle wäre
eine Falschangabe.

### Best Marketplace published app ✗ nicht ankreuzen

Nicht im Marketplace gelistet und nicht zur Listung eingereicht.

---

## How the project meets the main technology requirement

Zum Einfügen in das Freitextfeld. Englisch, weil die Jury englisch liest.

> Vicari is a Forge app. Everything it does runs inside the Forge runtime on
> Atlassian infrastructure, and its manifest declares no external network
> egress: nothing it computes can leave Atlassian.
>
> It integrates with three Atlassian capabilities, not one.
>
> **Jira.** A `jira:projectPage` module puts the app inside the project it
> measures. With the user's permission it reads work items of that project over
> twelve months, together with their changelog. The changelog is the point:
> Vicari measures how long each person *held* a work item, not who was the
> assignee when it closed, and those holding periods only exist as assignee
> changes in the history. Reading work items runs with app permissions, so the
> app first checks, as the signed-in person, that they may view the project at
> all.
>
> **Confluence.** Vicari reads pages in one space the user picks as their
> knowledge base, to find which pages document which process, and writes a
> handover page into a space the user chooses when they press the button that
> creates it. Confluence is declared optional in the app's compatibility, so
> the app installs and works on a Jira-only site; the documentation search and
> the handover page are what a Confluence connection adds. Confluence is read
> as the user and not as the app, because a knowledge base can hold spaces not
> everyone may see, and a coverage number built from pages the reader cannot
> open would leak what it is not allowed to show.
>
> **Rovo.** A `rovo:agent` module with its own `action` answers questions about
> which processes depend on one person. The agent answers from the bundled
> demonstration dataset and states that in its first sentence, so nobody
> mistakes its figures for a reading of their own site. Pointing it at a stored
> live run is a small step that was deliberately not taken under time pressure.
>
> Forge storage holds the computed result per project, with the time it was
> computed, so the page can say how old a reading is. A score that is read as
> current when it is not is worse than no score.
>
> One thing Vicari deliberately does not do: it stores no names, no email
> addresses and no account ids. People exist in the model as keys derived with
> HMAC-SHA256 from the account id and a salt generated per installation, which
> never leaves that installation. The app evaluates processes, not people, and
> there is no per-person score and no per-person ranking.

---

## Hinweis zum Agenten-Winkel, falls im Formular Platz ist

Nicht verwechseln, es sind zwei verschiedene Dinge, und beide sind wahr:

1. **Die App hat einen Agenten**, und darum geht es beim Bonuspreis.
2. **Die App misst Agenten als Bearbeiter**, und das ist der inhaltlich
   stärkere Punkt für 2026: App- und Agentenkonten werden aus den Personen
   herausgenommen und ihr Anteil getrennt ausgewiesen, weil ein Agent sonst wie
   ein perfektes Kopfmonopol aussieht, das auf niemanden zeigt. Und weil
   Haltezeit Besitz misst und nicht Aufwand, sagt die Oberfläche dazu, was die
   Zahl **nicht** bedeutet.

Der zweite Punkt gehört in die Projektbeschreibung (US-37) und ins Video,
nicht in das Bonuspreis-Feld.
