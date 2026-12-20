# Auftrag: Drehbuch für das Demo-Video

Für eine Sitzung ohne Kontext aus der laufenden Arbeit. Lies den Text ganz,
bevor du anfängst.

## Die Lage

Vicari ist eine Atlassian-Forge-App für Codegeist 2026. Das Demo-Video ist ein
Pflichtfeld der Einreichung und das Einzige, was noch fehlt.

**Aufgenommen wird Dienstag, 22.12.2026, mittags. Abgabe ist Dienstag 21:00
deutscher Zeit.** Es gibt also einen Anlauf, vielleicht zwei. Dein Drehbuch
entscheidet, ob daraus fünfundvierzig Minuten oder drei Stunden werden.

Sprecher ist Martin Runge, Head of Atlassian Practice bei einem Atlassian
Solution Partner und Atlassian Community Champion. Er kennt das Produkt, er
braucht keine Erklärung, er braucht eine Reihenfolge und Sätze, die er sprechen
kann, ohne abzulesen.

**Sprache: Englisch.** Die Oberfläche der App ist englisch, die Juroren sind es
auch.

## Zuerst prüfen

Die Regeln des Hackathons nennen eine Höchstlänge und möglicherweise
Anforderungen an die Plattform. Schau auf https://codegeist2026.devpost.com
nach, bevor du schreibst, und schreib die gefundene Grenze oben ins Drehbuch.
Rechne mit etwa drei Minuten, aber verlass dich nicht darauf.

Plane das Drehbuch zehn bis fünfzehn Prozent unter der Grenze. Ein Video, das
abgeschnitten wird, verliert seinen Schluss, und der Schluss ist die Stelle, an
der steht, was das Ding soll.

## Was auf dem Bildschirm zu sehen ist

Installieren und selbst ansehen kannst du es über
https://github.com/rungemartin/legit-vicari/blob/main/JUDGES.md, dort steht der
Installationslink. Wenn du das nicht tun kannst oder willst, reicht das
Folgende. `JUDGES.md` beschreibt dieselbe Oberfläche aus der Sicht eines
Juroren, lies sie auf jeden Fall.

Die App hat genau eine Ansicht, eine Projektseite in Jira namens **Knowledge
risk**. Von oben nach unten:

1. Ein Kennzeichen **Demo data** und die Zeile mit Zeitfenster und Anzahl:
   zehn Prozesse, neun bewertet, einer ohne Score.
2. Ein Satz, der sagt, dass die Konzentration aus der Haltezeit kommt und nicht
   daraus, wer den Vorgang geschlossen hat.
3. Die **Risiko-Matrix** als Bild. Konzentration waagerecht, Absicherung
   senkrecht, Punktgrösse ist Kritikalität. Das gefährliche Feld liegt rechts
   unten und ist rot hinterlegt, mit der Beschriftung "One person, no safety
   net". Jeder Punkt trägt seine Rangnummer. Hohle, gestrichelte Punkte stehen
   auf dünner Datengrundlage.
4. Die **Rangliste** als Tabelle. Links je Zeile dieselbe Marke wie in der
   Matrix, also Nummer, Farbe und Punktgrösse. Dann der Prozessname mit
   Kennzeichen, dann die Spalten: Risk, **Top person by handling time**, **Top
   person by assignee**, Coverage, Criticality, Executions.
5. Ein Knopf **Draft a handover page for Audit evidence request**. Ein Klick
   öffnet einen Dialog mit der fertigen Übergabeseite: warum der Prozess
   auffällt, wer beteiligt ist, welche Dokumentation existiert, was fehlt und
   was dagegen zu tun ist.
6. Darunter ein Block **Not scored** für den Prozess ohne Ausführungen.

## Die Aussage, um die herum alles gebaut ist

Es gibt genau einen Befund, der das Produkt trägt, und das Video muss ihn in
den ersten dreissig Sekunden zeigen:

**Wer einen Vorgang abschliesst, ist nicht, wer ihn bearbeitet hat.**

Zwei Zeilen belegen das in der Tabelle:

- `Database access and permissions`: **25 Prozent** nach Assignee, **90
  Prozent** nach Bearbeitungszeit. Ein Dashboard, das zählt, wer geschlossen
  hat, sieht hier gar nichts.
- `Employee offboarding`: **0 Prozent** nach Assignee, **65 Prozent** nach
  Bearbeitungszeit. Es schliesst immer jemand anders ab als der, der gearbeitet
  hat.

Alles andere im Video stützt diese eine Aussage oder fällt weg.

## Drei weitere Stellen, die sich lohnen

**Der seltene Prozess auf Platz eins.** `Audit evidence request` steht ganz
oben mit **drei** Ausführungen in zwölf Monaten. Seltene Prozesse werden nie
dokumentiert, weil der Schmerz zu selten auftritt, und sie sind in jedem
Volumen-Dashboard unsichtbar.

**Die Null, die eine Messung ist.** `Password reset and account unlock` steht
bei **0.00** bei 130 Ausführungen und hoher Kritikalität. Diese Null ist echt:
der Prozess ist vollständig abgesichert. Daneben steht der Block **Not scored**
für einen Prozess, der gar nicht bewertet werden kann. Eine Null aus Messung
und eine Null aus Unwissen sind verschiedene Dinge, und die App hält sie
auseinander. Das ist das stärkste Vertrauensargument, das sie hat.

**Die Übergabeseite.** Der Score ist die Diagnose, die Übergabeseite ist die
Behandlung. Sie lässt die Namensspalte absichtlich leer: die App kennt keine
Namen, sie rechnet mit pseudonymen Kennungen. Sie benennt den Prozess, der
Mensch benennt die Person.

## Eine Ehrlichkeit, die ins Video gehört

**Die App zeigt immer den mitgelieferten Datensatz und liest die Instanz nie.**

Der Grund ist gut und gehört in einem Satz gesagt: die Jira-REST-Schnittstelle
lässt kein Anlegedatum setzen, zwölf Monate Historie lassen sich also nicht
erzeugen. Auf einer frischen Juroren-Instanz stünde jeder Prozess bei null, und
die App sähe kaputt aus.

Die Verteilungsparameter des Datensatzes sind nicht erfunden, sondern über vier
Service Desks auf drei echten Atlassian-Instanzen gemessen, über
fünfzigtausend Vorgänge.

Pack das früh hin, nicht ans Ende. Ein Juror, der es selbst merkt, hält es für
einen Mangel. Ein Sprecher, der es nennt, bevor es auffällt, hat eine
Entscheidung getroffen.

## Was das Drehbuch enthalten muss

Eine Tabelle oder Liste, Einstellung für Einstellung, je Eintrag:

- Laufende Nummer und Dauer in Sekunden
- Was auf dem Bildschirm passiert, als Anweisung: was zeigen, worauf zeigen,
  wohin scrollen, was klicken
- Der gesprochene Text, wörtlich und so, wie ein Mensch spricht
- Was vor der Aufnahme bereitstehen muss: welcher Tab offen, welche
  Scrollposition, welches Fenster

Dazu, vor der Tabelle:

- Die geprüfte Höchstlänge und die geplante Gesamtlänge
- Eine Vorbereitungsliste: was vor dem ersten Klick offen sein muss
- Die Reihenfolge der Aufnahme, falls sie von der Reihenfolge im Film abweicht

Und danach:

- Zwei oder drei Sätze, die weggelassen werden können, wenn es zu lang wird,
  mit dem Hinweis, was dadurch verloren geht

## Was nicht hineingehört

Keine Aufzählung von Funktionen. Keine Architektur, kein Forge-Modul, keine
Testanzahl: das steht in der Projektbeschreibung und im Repository, und wer es
wissen will, liest es dort.

Nichts, was die App nicht tut. Kein Confluence-Schreiben, kein Rovo-Agent,
keine Live-Daten, keine Teamwork-Graph-Anbindung. Das steht auf der
Projektseite unter "What's next" und gehört dorthin, nicht in ein Video, in dem
der Zuschauer es für vorgeführt hält.

Keine Namen echter Personen, keine Kundennamen, keine erkennbaren Instanzen
ausser der Demo-Instanz.

## Ein Hinweis zum Ton

Das Produkt argumentiert damit, dass es nichts behauptet, was es nicht gemessen
hat. Ein Video, das das Gegenteil tut, untergräbt genau das Argument. Keine
Superlative, keine Versprechen über Zeitersparnis, keine erfundenen
Kundenstimmen. Zeigen, was dasteht, und sagen, was es bedeutet.
