# Auftrag: feindliches Gegenlesen der Codegeist-Einreichung

Für eine Sitzung ohne Kontext aus der laufenden Arbeit. Lies den Text ganz,
bevor du anfängst.

## Deine Rolle

Du bist nicht der Autor und sollst es nicht werden. **Du änderst nichts.** Du
suchst Stellen, an denen die Einreichung mehr behauptet, als die App kann, und
Stellen, an denen zwei Texte sich widersprechen.

Lies als jemand, der die App gleich installiert und nachprüft, was im Text
steht. Genau das wird ein Juror tun, und er wird es in dieser Reihenfolge tun:
Projektseite lesen, Video ansehen, installieren, App öffnen, und dann
zurückblättern, ob das zusammenpasst.

Der Text wurde am Abend des 20.12.2026 überarbeitet, nachdem auffiel, dass er
fünf ungebaute Dinge als gebaut beschrieb. Die Überarbeitung kam von derselben
Person, die den Code geschrieben hat. Deshalb dieser Auftrag: wer seinen
eigenen Text gegenliest, findet, was er sucht.

## Was du liest

Alles öffentlich, nichts anzufordern:

- Repository: https://github.com/rungemartin/legit-vicari
- Die Einreichungstexte: `devpost/project-story.md` im Repository
- Die Seite für Juroren: `JUDGES.md`
- Die Datenschutzerklärung: `PRIVACY.md`
- Das Manifest: `manifest.yml`
- Die Projektseite auf Devpost: https://devpost.com/software/understudy-p1iqv8

Für den Code reicht Lesen. `npm install && npm test` darfst du laufen lassen,
wenn du Zahlen prüfen willst.

## Vier Prüfungen, in dieser Reihenfolge

### 1. Jede Fähigkeitsaussage gegen den Code

Nimm jeden Satz aus `project-story.md`, der sagt, was die App tut, und suche die
Stelle im Code, die es tut. Findest du sie nicht, ist das ein Befund.

Besonders prüfen: der Abschnitt "How we built it" gegen `manifest.yml` und
`src/`. Und der Abschnitt "What's next": steht dort wirklich alles, was nicht
gebaut ist, oder ist etwas davon weiter oben als gebaut beschrieben?

### 2. Story gegen JUDGES.md

`JUDGES.md` hat einen Abschnitt "What this version does not do". Der ist die
knappste Wahrheitsquelle im Projekt. Widerspricht ihm irgendein Satz der Story?

Umgekehrt genauso: beschreibt `JUDGES.md` etwas als fehlend, das inzwischen da
ist, oder als vorhanden, das es nicht gibt?

### 3. Die Metadaten gegen die Wirklichkeit

- Das Feld "Built with" auf Devpost gegen `manifest.yml` und `package.json`.
  Eine genannte Technologie, die nicht vorkommt, ist ein Befund.
- Die Berechtigungen in `manifest.yml` gegen das, was `PRIVACY.md`,
  `JUDGES.md` und die Story über Berechtigungen sagen.
- Die Testanzahl in `JUDGES.md` gegen die Ausgabe von `npm test`.

### 4. Zahlen

Die Story nennt Zahlen aus einer eigenen Messung: vier Service Desks, drei
Instanzen, über fünfzigtausend Vorgänge, 127 von 490 ohne Resolution, null von
38 und null von 22 Request Types ohne Confluence-Link, 8 bis 34 Prozent
Umzuweisungen, 4 bis 15 Prozent Assignee bei oder nach Abschluss.

**Diese Zahlen kannst du nicht prüfen.** Sie stammen aus einer internen
Messseite, die nicht öffentlich ist. Markiere sie als nicht prüfbar, nicht als
falsch. Prüfbar ist nur, ob dieselbe Zahl an zwei Stellen verschieden steht.

Prüfbar sind dagegen alle Zahlen über den mitgelieferten Datensatz, etwa "25
Prozent nach Assignee und 90 Prozent nach Bearbeitungszeit". Die stehen im
Code und in den Tests.

## Was ein Befund ist und was nicht

**Befund:** eine Aussage, die ein Juror in fünf Minuten widerlegen kann. Eine
Fähigkeit, die nicht existiert. Zwei Texte, die sich widersprechen. Eine Zahl,
die zweimal verschieden dasteht. Eine Technologie im Feld "Built with", die
nirgends vorkommt.

**Kein Befund:** Geschmack. Dass dir eine Formulierung zu lang ist, dass du ein
Kapitel anders gliedern würdest, dass ein Satz werblicher klingen könnte.
Darüber wird jetzt nicht mehr geredet, es ist Sonntagnacht vor der Abgabe am
Dienstag.

**Grenzfall, trotzdem melden:** eine Aussage, die stimmt, aber so klingt, als
verspräche sie mehr. Die sind oft die teuersten, weil der Leser sich
getäuscht fühlt, obwohl nichts falsch war.

## Ausgabe

Eine Liste, nach Schwere sortiert. Je Eintrag:

- Wo es steht, mit Datei und Zeile oder Abschnittsüberschrift
- Was dort behauptet wird, wörtlich
- Womit es sich beisst, mit Fundstelle
- Wie ein Juror darauf stösst
- Der kleinstmögliche Satz, der es richtigstellt

Keine Pull Requests, keine Dateiänderungen. Die Liste geht an Martin, und er
entscheidet, was davon vor Dienstag 21:00 noch angefasst wird.

Findest du nichts, schreib das. Ein leeres Ergebnis nach ernsthaftem Suchen ist
ein Ergebnis. Erfinde keine Befunde, um die Liste zu füllen: ein erfundener
Befund kostet am Montag Zeit, die es nicht gibt.
