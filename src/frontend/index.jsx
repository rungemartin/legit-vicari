// Projektseite der App: die Rangliste der Prozesse nach Wissensrisiko (US-22).
//
// Diese Ansicht ist die Tabellenvariante der Risiko-Matrix. Sie zeigt dieselben
// Werte, die der Streuplot später in der Fläche zeigt, und ist bewusst zuerst
// gebaut: sie braucht nur UI Kit, keinen zweiten Build, und sie trägt die
// Aussage des Produkts auch ohne Grafik. Der Streuplot kommt obendrauf (US-23).
//
// Die Reihenfolge ist fest, absteigend nach Risiko, und nicht sortierbar. Das
// ist Absicht: die Spalten enthalten Anteile und Indexwerte, und eine Sortierung
// über formatierte Zellen würde "91%" vor "9%" einsortieren. Die Datenschicht
// sortiert nach der Zahl, nicht nach dem Text.
//
// Die Oberfläche ist englisch, weil die App im Marketplace und vor den Judges
// englisch auftritt. Kommentare bleiben deutsch wie im übrigen Code.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  useTheme,
  Box,
  Button,
  DynamicTable,
  Heading,
  Image,
  Inline,
  Label,
  Link,
  List,
  ListItem,
  LoadingButton,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  Pressable,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
  Toggle,
  Tooltip,
  xcss,
} from '@forge/react';
import { invoke, rovo, view } from '@forge/bridge';
import {
  matrixDataUri,
  MATRIX_WIDTH,
  rowMarkerDataUri,
  gapMarkerDataUri,
  MARKER_WIDTH,
  concentrationBarDataUri,
  BAR_WIDTH,
  BAR_HEIGHT,
  coverageChecksDataUri,
  checksWording,
  CHECKS_WIDTH,
  CHECKS_HEIGHT,
  readingsDisagree,
  CHECK_ORDER,
  CHECK_WORDING,
} from './matrixSvg.js';
import { errorDetail } from './errorText.js';
import {
  asShare,
  runWording,
  dangerHeadline,
  scoreFormula,
  contributorSentence,
  BASIS_WORDING,
} from './scoreText.js';

// Luft unter dem letzten Absatz.
//
// Die Projektseite sitzt in einem Rahmen fester Hoehe. Ohne diesen Abstand
// klebt der letzte Satz des Blocks "Not scored" am unteren Rand, und man kann
// nicht weiter scrollen, weil darunter nichts mehr kommt. Das liest sich wie
// eine abgeschnittene Seite.
const footerSpace = xcss({ height: '48px' });

// Zahlenspalten rechtsbuendig. Linksbuendige Zahlen unterschiedlicher Laenge
// lassen das Auge bei jeder Zeile neu suchen, weil die Stellen nicht
// untereinander stehen. Kopfzeile und Werte brauchen dieselbe Ausrichtung,
// sonst steht die Ueberschrift neben ihrer Spalte.
const numberCell = xcss({ textAlign: 'right', paddingBlock: 'space.150' });

// Die letzte Spalte endet an der Zeilenkante. Beim Ueberfahren faerbt Jira die
// Zeile grau ein, und ohne diesen Abstand klebt die Zahl am Rand der Flaeche.
// Kopfzeile und Zelle teilen sich den Wert, sonst stehen Ueberschrift und Zahl
// nicht mehr untereinander.
const lastNumberCell = xcss({
  textAlign: 'right',
  paddingBlock: 'space.150',
  paddingInlineEnd: 'space.150',
});

// Luft ueber und unter dem Inhalt jeder Zelle. `DynamicTable` kennt keine
// Trennlinien, und ohne Abstand verschwimmen zwei Zeilen, die beide aus zwei
// Textzeilen bestehen: der Zusatz einer Zeile sass naeher am Namen der
// naechsten als an seinem eigenen Balken. Der Abstand zwischen den Zeilen ist
// damit sechsmal so gross wie der innerhalb einer Zeile.
const cellPad = xcss({ paddingBlock: 'space.150' });
// Die Tabellen in der Uebergabevorschau haben keine Markerspalte, also klebte
// die erste Spalte am Rahmen. Auf der Projektseite verdeckte die schmale
// Markerspalte denselben Fehler.
const docCell = xcss({ paddingBlock: 'space.150', paddingInline: 'space.150' });

// Wie beim Balken: ohne exakte Breite zentriert sich das Bild in der Spalte,
// ohne Hoehe zieht der Kasten die Zeile auseinander.
// Ein `Pressable` ist ein Knopf, und Knoepfe zentrieren ihren Text. Der
// Prozessname stand dadurch mittig, waehrend die Kennzeichen darunter links
// blieben: eine Treppe in jeder Zeile. Erst durch den Klick aus US-23
// entstanden, vorher war der Name ein schlichter Text.
const nameButton = xcss({ textAlign: 'left' });

// Abgesetzter Kasten fuer einen Befund im Fliesstext.
const calloutBox = xcss({ borderRadius: 'radius.medium' });

// Der Bereichswaehler braucht eine Breite: ohne sie schrumpft er im Fuss des
// Dialogs auf die Breite seines Platzhalters.
const spacePicker = xcss({ width: '280px' });

// Die Datenquelle ist kein Zustand, der Aufmerksamkeit verlangt, sondern eine
// Dauereigenschaft. Als SectionMessage war sie das lauteste Element der Seite
// und uebertoente den Befund darueber, der die eigentliche Aussage ist. Ein
// ruhiger Rahmen statt einer Meldung: erkennbar als zusammengehoerig, aber
// ohne Alarmfarbe. Meldungen bleiben dem vorbehalten, was wirklich eine ist.
const sourceBox = xcss({
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderColor: 'color.border',
  borderRadius: 'radius.large',
  padding: 'space.200',
});

const checksFrame = xcss({ width: `${CHECKS_WIDTH}px`, height: `${CHECKS_HEIGHT}px` });

// Der Rahmen um die Matrix.
//
// Ein Stack mit alignInline="start" hat nicht gewirkt: die Image-Komponente
// zentriert sich in der Breite, die sie bekommt, und in einem Stack bekommt
// ein Kind die volle Breite. Dieser Kasten ist genau so breit wie das Bild,
// also bleibt nichts zu verteilen, egal ob die Zentrierung aus text-align,
// margin: auto oder Flexbox kommt. textAlign deckt den ersten Fall zusaetzlich
// direkt ab, und maxWidth faengt ein schmaleres Fenster ab, damit der Kasten
// nicht aus der Seite laeuft.
// Derselbe Grund wie beim Rahmen um die Matrix: die Image-Komponente
// zentriert sich in der Breite, die sie bekommt. In einer Tabellenzelle war
// das der ganze Rest der Spalte, und der Balken stand mitten im Nichts, weit
// weg von seiner Zahl. Ein Kasten in Balkenbreite laesst nichts zu verteilen.
// Fliesstext auf Breite der Flaeche. Auf einem breiten Monitor lief er ueber
// 140 Zeichen je Zeile, und das Auge verliert beim Ruecksprung die Zeile.
//
// Gewaehlt ist die Breite der Matrix und nicht die typografisch bequemste: so
// haben Text und Bild dieselbe rechte Kante, und die Seite liest sich als eine
// Spalte statt als drei verschieden breite Bloecke. Der Preis sind etwa 100
// Zeichen je Zeile statt der empfohlenen 70. Bei Absaetzen von zwei bis drei
// Zeilen ist das vertretbar; bei laengeren waere es das nicht.
const proseWidth = xcss({ maxWidth: `${MATRIX_WIDTH}px` });

// Obergrenze fuer die ganze Seite.
//
// Die Tabelle nimmt sonst jede Breite, die der Monitor hergibt. Auf einem
// grossen Schirm standen Prozessname und Ausfuehrungen so weit auseinander,
// dass das Auge die Zeile verliert, und die Flaeche schwamm in weissem Raum.
const pageWidth = xcss({ maxWidth: `${MATRIX_WIDTH}px` });

// Ein zurueckhaltender Rahmen um jede Tabelle.
//
// Die Design-Regeln verlangen fuer Tabellen einen abgerundeten aeusseren
// Rahmen und sagen ausdruecklich, dass die blosse Wahl einer
// Standardkomponente das nicht erfuellt. Ohne ihn schwimmen Kopfzeile und
// Zeilen frei auf der Seite und wirken wie eine Voreinstellung, die niemand
// angefasst hat.
//
// `overflow: hidden` ist noetig, damit die Ecken der Tabelle vom Radius
// beschnitten werden; sonst steht die Kopfzeile ueber die Rundung hinaus.
// Zeilentrenner fehlen weiterhin: `DynamicTable` hat keine Eigenschaft dafuer,
// und der Abstand in den Zellen traegt die Trennung stattdessen.
const tableFrame = xcss({
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderColor: 'color.border',
  borderRadius: 'radius.xlarge',
  overflow: 'hidden',
});

// Breite **und** Hoehe. Die Breite nimmt dem Bild den Platz zum Zentrieren,
// die Hoehe nimmt dem Kasten seine eigene Zeilenhoehe: ohne sie zog er die
// Zeile auseinander, und die Assignee-Zahl darunter sass naeher an der
// naechsten Tabellenzeile als an ihrem eigenen Balken.
const barFrame = xcss({ width: `${BAR_WIDTH}px`, height: `${BAR_HEIGHT}px` });

const matrixFrame = xcss({
  width: `${MATRIX_WIDTH}px`,
  maxWidth: '100%',
  textAlign: 'left',
});

// Aus '2025-12-01T00:00:00.000Z' wird '2025-12-01'.
const asDate = (iso) => String(iso).slice(0, 10);

// Anteile werden als Prozent gezeigt, Indexwerte als Zahl. Der Unterschied ist
// inhaltlich: "91 Prozent der Haltezeit" ist ein messbarer Anteil, ein
// Kritikalitätsindex von 0.90 ist eine gewichtete Kennzahl und keine Menge von
// irgendetwas. Beides gleich zu formatieren würde den Index wie eine Messung
// aussehen lassen.
// asShare liegt in scoreText.js, siehe die Begruendung dort.
const asIndex = (value) => value.toFixed(2);

// Die Gründe aus der Datenschicht in Sätze für den Kunden.
//
// Die Schlüssel sind dieselben Zeichenketten wie GAP_NO_EXECUTIONS und
// GAP_NO_ACTOR_DATA in src/matrix/buildMatrix.js, hier aber absichtlich
// wiederholt statt importiert: ein Import würde die ganze Scoring-Schicht in das
// Frontend-Bundle ziehen, obwohl das Frontend nur zwei Beschriftungen braucht.
const GAP_REASONS = {
  noExecutionsInWindow: 'No executions in this window, so there is nothing to measure yet.',
  noActorData: 'Executions were found, but none of them says who did the work.',
};

// Ein Block der Übergabeseite als UI-Kit-Komponenten. Dieselbe Struktur, die
// renderStorageHtml nach Confluence schreibt, hier für die Vorschau. Eine
// Quelle, zwei Darstellungen (US-29).
const HandoverBlock = ({ block, tone }) => {
  if (block.kind === 'paragraph') {
    // Ein hervorgehobener Absatz war fett gesetzter Fliesstext und damit
    // optisch so stark wie die Abschnittsueberschriften darueber. "None was
    // found. This is the first gap to close." las sich als Ueberschrift,
    // obwohl es ein Befund ist. Als abgesetzter Kasten hat es eine eigene
    // Rolle: nicht Gliederung, nicht Fliesstext, sondern Ergebnis.
    if (block.strong) {
      return (
        <Box backgroundColor="color.background.neutral" padding="space.150" xcss={calloutBox}>
          <Text weight="medium">{block.text}</Text>
        </Box>
      );
    }
    return <Text color={tone === 'secondary' ? 'color.text.subtle' : undefined}>{block.text}</Text>;
  }
  if (block.kind === 'list') {
    return (
      <List type="unordered">
        {block.items.map((item, i) => (
          <ListItem key={i}>
            <Text color={tone === 'secondary' ? 'color.text.subtle' : undefined}>{item}</Text>
          </ListItem>
        ))}
      </List>
    );
  }
  if (block.kind === 'actions') {
    return (
      <List type="ordered">
        {block.items.map((item, i) => (
          <ListItem key={i}>
            <Text weight="bold">{item.finding}</Text>
            <Text>{item.action}</Text>
          </ListItem>
        ))}
      </List>
    );
  }
  if (block.kind === 'table') {
    // Derselbe Rahmen wie die Tabellen auf der Projektseite. Ohne ihn war
    // diese die einzige Tabelle der App ohne Rahmen, und die Regeln verlangen
    // ein System ueber alle Flaechen, nicht eines je Flaeche.
    return (
      <Box xcss={tableFrame}>
        <DynamicTable
          head={{
            cells: block.head.map((h, i) => ({
              key: `h${i}`,
              content: <Box xcss={docCell}>{h}</Box>,
            })),
          }}
          rows={block.rows.map((row, r) => ({
            key: `r${r}`,
            cells: row.map((cell, c) => ({
              key: `c${c}`,
              // Dieselbe Polsterung wie in den Tabellen der Projektseite.
              // Ohne sie klebten Kopfzeile und Werte aneinander, und mit dem
              // neuen Rahmen fiel das erst richtig auf.
              content: (
                <Box xcss={docCell}>
                  <Text>{cell}</Text>
                </Box>
              ),
            })),
          }))}
        />
      </Box>
    );
  }
  return null;
};

const App = () => {
  const [matrix, setMatrix] = useState(null);
  const [error, setError] = useState(null);
  // Demo und Live liegen nebeneinander, nicht uebereinander. Wer von Live
  // zurueck auf Demo schaltet, soll nicht erneut auf einen Resolver warten,
  // und ein Live-Lauf soll den Demostand nicht ueberschreiben.
  const [demoMatrix, setDemoMatrix] = useState(null);
  const [liveMatrix, setLiveMatrix] = useState(null);
  const [liveChecked, setLiveChecked] = useState(false);
  const [liveError, setLiveError] = useState(null);
  const [recomputing, setRecomputing] = useState(false);
  // Ob schon nachgesehen wurde, ob ein Lauf abgelegt ist. Die Regeln sagen:
  // einen Erstnutzungszustand erst zeigen, wenn das Laden bestaetigt hat,
  // dass nichts da ist. Ohne das blitzt das Einrichtungsfeld auf und wird
  // vom gespeicherten Lauf wieder verdraengt.
  const [liveLookupDone, setLiveLookupDone] = useState(false);
  // Das Projekt, in dem die Seite steht. Kommt aus dem Kontext, nicht aus
  // einer Eingabe: es gibt genau eines, und danach zu fragen waere eine
  // Frage, deren Antwort die App schon kennt.
  const [projectKey, setProjectKey] = useState(null);
  // Welcher Confluence-Bereich die Wissensdatenbank ist. Das weiss die App
  // nicht und leitet es auch nicht ab (US-25): ein Mensch waehlt einmal.
  const [kbSpace, setKbSpace] = useState(null);
  // Welcher Prozess seine Detailansicht offen hat. Kein Resolver-Aufruf
  // noetig: alle Signale liegen bereits im Punkt, der die Zeile zeichnet.
  const [detail, setDetail] = useState(null);
  // Ob auf dieser Site ueberhaupt Rovo laeuft (US-31).
  //
  // Der Agent gehoert zur App, aber Rovo ist nicht auf jeder Site aktiv. Ein
  // Knopf, der ins Leere fuehrt, ist schlechter als keiner: er behauptet eine
  // Faehigkeit, die diese Instanz nicht hat. `null` heisst "noch nicht
  // gefragt", und solange steht nichts da.
  // Das Thema von Jira, nicht vom Betriebssystem.
  //
  // Die Matrix und die kleinen Marken sind Bilder und erben keine
  // Themefarben: sie tragen ihre Farben selbst. Ohne diese Zeile stand die
  // Matrix als weisser Block auf einer dunklen Seite, die Rangnummern waren
  // fast unsichtbar, und der Balkenhintergrund war heller als der Balken.
  //
  // `useTheme` meldet sich auch wieder, wenn jemand das Thema umschaltet,
  // waehrend die Seite offen ist. Solange die Antwort fehlt, gilt hell: das
  // ist Jiras Voreinstellung, und ein kurzes Aufblitzen in die falsche
  // Richtung faellt bei hell weniger auf als bei dunkel.
  const theme = useTheme();
  const dark = theme?.colorMode === 'dark';

  const [rovoEnabled, setRovoEnabled] = useState(null);
  const [handover, setHandover] = useState(null);
  const [handoverLoading, setHandoverLoading] = useState(false);
  const [handoverError, setHandoverError] = useState(null);
  const [handoverFor, setHandoverFor] = useState(null);

  // Alles, was die Uebergabeseite nach Confluence bringt (US-30).
  // `created` haelt die angelegte Seite samt Adresse, damit der Knopf danach
  // nicht erneut anbietet, was schon getan ist.
  const [spaces, setSpaces] = useState(null);
  const [spacesError, setSpacesError] = useState(null);
  const [space, setSpace] = useState(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(null);
  const [createError, setCreateError] = useState(null);

  const openHandover = (processId) => {
    setHandoverFor(processId);
    setHandoverLoading(true);
    setHandoverError(null);
    // Ein frischer Stand pro Vorschau: eine zuvor angelegte Seite gehoert zu
    // einem fruheren Aufruf, nicht zu diesem.
    setCreated(null);
    setCreateError(null);
    // Die Bereiche erst hier holen, nicht beim Laden der Seite. Wer die
    // Vorschau nie oeffnet, loest auch keinen Confluence-Aufruf aus.
    if (spaces === null) {
      // Den Fehler nicht in eine leere Liste verwandeln. Die erste Fassung tat
      // das, und auf dem Bildschirm stand dann "kein Bereich lesbar", obwohl
      // der Aufruf gescheitert war. Eine falsche Erklaerung ist schlimmer als
      // gar keine: sie schickt den Leser in die falsche Richtung.
      setSpacesError(null);
      invoke('listSpaces')
        .then(setSpaces)
        .catch((cause) => {
          setSpaces([]);
          setSpacesError({ detail: errorDetail(cause) });
        });
    }
    invoke('getHandoverPage', { processId })
      .then(setHandover)
      .catch((cause) => setHandoverError({ detail: errorDetail(cause) }))
      .finally(() => setHandoverLoading(false));
  };

  // Die Bereichsauswahl aus dem letzten Lauf wieder fuellen.
  //
  // Ohne das stand unter einer Zeile, die 232 durchsuchte Seiten meldet, der
  // Satz "ohne Bereich wird nichts durchsucht". Beide stimmten fuer sich: die
  // eine beschreibt den letzten Lauf, der andere den naechsten. Zusammen
  // gelesen widersprechen sie sich, und der Leser hat keinen Anlass, sie
  // auseinanderzuhalten.
  useEffect(() => {
    if (kbSpace || spaces === null || !liveMatrix) return;
    const id = liveMatrix.diagnostics?.docs?.spaceId;
    if (!id) return;
    const match = spaces.find((sp) => String(sp.id) === String(id));
    if (match) setKbSpace({ label: `${match.name} (${match.key})`, value: match.id });
  }, [spaces, liveMatrix, kbSpace]);

  useEffect(() => {
    rovo
      .isEnabled()
      .then(setRovoEnabled)
      // Faellt die Abfrage aus, gilt Rovo als nicht verfuegbar. Lieber einen
      // Knopf zu wenig als einen, der nicht funktioniert.
      .catch(() => setRovoEnabled(false));
  }, []);

  useEffect(() => {
    invoke('getRiskMatrix')
      .then((result) => {
        setDemoMatrix(result);
        setMatrix((current) => current ?? result);
      })
      .catch((cause) => setError({ detail: errorDetail(cause) }));
  }, []);

  useEffect(() => {
    view
      .getContext()
      .then((context) => setProjectKey(context?.extension?.project?.key ?? null))
      // Ohne Projektschluessel bleibt der Live-Modus gesperrt und sagt warum.
      // Lieber gesperrt als ein Knopf, der mit einem leeren Projekt losliest.
      .catch(() => setProjectKey(null));
  }, []);

  // Beim ersten Umschalten nachsehen, ob schon ein Lauf abgelegt ist. Ein
  // vorhandener Stand wird gezeigt, statt stillschweigend neu zu rechnen:
  // Lesen ist billig, ein Lauf ueber eine echte Instanz ist es nicht.
  const ensureSpaces = () => {
    if (spaces !== null) return;
    setSpacesError(null);
    invoke('listSpaces')
      .then(setSpaces)
      .catch((cause) => {
        setSpaces([]);
        setSpacesError({ detail: errorDetail(cause) });
      });
  };

  const switchToLive = () => {
    setLiveChecked(true);
    setLiveError(null);
    ensureSpaces();
    if (liveMatrix) {
      setMatrix(liveMatrix);
      return;
    }
    // Ohne Projektschluessel gibt es nichts nachzusehen. Der Schalter ist in
    // dem Fall ohnehin gesperrt, aber die Reihenfolge der Antworten ist nicht
    // garantiert, und ein Aufruf ohne Projekt ist ein Aufruf zuviel.
    if (!projectKey) {
      setLiveLookupDone(true);
      return;
    }
    invoke('getStoredRun', { projectKey })
      .then((run) => {
        // Nicht `if (run)`: die Bridge liefert fuer ein `null` aus dem
        // Resolver ein leeres Objekt, und das ist wahr.
        if (run?.hasRun) {
          setLiveMatrix(run);
          setMatrix(run);
        }
      })
      .catch((cause) => setLiveError({ detail: errorDetail(cause) }))
      .finally(() => setLiveLookupDone(true));
  };

  const switchToDemo = () => {
    setLiveChecked(false);
    if (demoMatrix) setMatrix(demoMatrix);
  };

  const recompute = () => {
    setRecomputing(true);
    setLiveError(null);
    invoke('recomputeFromLive', { projectKey, kbSpaceId: kbSpace?.value ?? null })
      .then(() => invoke('getStoredRun', { projectKey }))
      .then((run) => {
        if (run?.hasRun) {
          setLiveMatrix(run);
          setMatrix(run);
        }
      })
      .catch((cause) => setLiveError({ detail: errorDetail(cause) }))
      .finally(() => setRecomputing(false));
  };

  if (error) {
    return (
      <SectionMessage appearance="error" title="The risk matrix could not be loaded">
        <Stack space="space.100">
          <Text>
            The page could not reach the app. Reloading usually fixes it. If it keeps happening,
            the app may not be fully installed on this site, and a site administrator can
            reinstall it.
          </Text>
          {error.detail && <Text color="color.text.subtle">{error.detail}</Text>}
        </Stack>
      </SectionMessage>
    );
  }

  if (!matrix) {
    return <Spinner size="medium" label="Computing risk scores" />;
  }

  // Die Breiten sind Anteile, keine Pixel. Der Balken ist 150 Pixel breit und
  // fest: was die Konzentrationsspalte darueber hinaus bekommt, bleibt leer
  // und schiebt Coverage nach rechts weg. Der Platz liegt besser bei den
  // Prozessnamen, die sonst umbrechen.
  const head = {
    cells: [
      // Leere Überschrift: die Spalte trägt die Marke aus der Matrix, und ein
      // Wort darüber ("Point", "#") erklärt weniger als die Marke selbst.
      { key: 'marker', content: '', width: 5 },
      { key: 'process', content: 'Process', width: 26 },
      { key: 'score', content: <Box xcss={numberCell}>Risk</Box>, width: 7 },
      // Eine Spalte statt zweier. Die Marke im Balken sitzt an der
      // Assignee-Stelle, und wo die beiden Lesarten auseinandergehen, steht
      // die Zahl darunter ausgeschrieben.
      { key: 'concentration', content: 'Share held by the top person', width: 19 },
      { key: 'coverage', content: <Box xcss={numberCell}>Coverage</Box>, width: 6 },
      // US-23: nicht erfuellte Pruefungen muessen genauso sichtbar sein wie
      // erfuellte. Die Prozentzahl daneben sagt, dass etwas fehlt, diese
      // Spalte sagt was. Reihenfolge wie im Erklaertext unter der Matrix.
      { key: 'checks', content: 'Safety checks', width: 9 },
      { key: 'criticality', content: <Box xcss={numberCell}>Criticality</Box>, width: 8 },
      { key: 'executions', content: <Box xcss={lastNumberCell}>Executions</Box>, width: 6 },
    ],
  };

  const rows = matrix.points.map((point, index) => ({
    key: point.processId,
    cells: [
      {
        // Dieselbe Marke wie in der Flaeche: Nummer, Farbe und Groesse kommen
        // aus derselben Funktion. Ohne sie muss ein Leser raten, welcher Punkt
        // welche Zeile ist, und bei neun Punkten raet er falsch.
        key: 'marker',
        content: (
          <Box xcss={cellPad}>
            <Image
              src={rowMarkerDataUri(point, index + 1, dark)}
              alt={`Point ${index + 1} in the matrix above`}
              width={MARKER_WIDTH}
            />
          </Box>
        ),
      },
      {
        key: 'process',
        content: (
          <Box xcss={cellPad}>
          <Stack space="space.050">
            {/* Der Name ist der Knopf. `DynamicTable` kennt keinen Klick auf
                die ganze Zeile, nachgeschlagen in der Komponentenreferenz: es
                gibt onSetPage und onRankStart, aber nichts fuer eine Zeile.
                `Pressable` ist das Mittel der Wahl, und der Name ist das, was
                ein Leser ohnehin ansieht, wenn er mehr wissen will. */}
            <Pressable
              onClick={() => setDetail(point)}
              padding="space.0"
              backgroundColor="color.background.neutral.subtle"
              xcss={nameButton}
            >
              <Text weight="bold" color="color.link">{point.label}</Text>
            </Pressable>
            <Inline space="space.050" alignBlock="center">
              {/* Datenqualität steht an der Zeile, nicht in einer Fussnote. Ein
                  Wert, der auf dünner Grundlage steht, muss das dort sagen, wo
                  er gelesen wird. */}
              {point.degraded && (
                <Tooltip content="Less than a quarter of the handling time could be attributed to a person. Treat this row as an indication, not a measurement.">
                  <Lozenge appearance="moved">Thin data</Lozenge>
                </Tooltip>
              )}
              {/* Jede Zeile traegt genau ein Doku-Kennzeichen, auch die guten.
                  Zwei Gruende. Ohne Kennzeichen ist eine Zeile niedriger als
                  ihre Nachbarn, und die Tabelle wird unruhig. Wichtiger: ein
                  fehlendes Kennzeichen liest sich als "nicht geprueft", nicht
                  als "in Ordnung". Was geprueft wurde, soll dastehen.

                  Drei Zustaende statt zwei, weil die Verknuepfungsleiter aus
                  US-18 drei kennt. "Docs guessed" ist der Fall aus US-44: der
                  Artikel wurde ueber Space und Titel gefunden, nicht ueber
                  einen gesetzten Link. Sagt die Oberflaeche das nicht,
                  behauptet das Produkt eine Dokumentation, die zu einem
                  anderen Prozess gehoeren kann. Gelb wie "Thin data", weil es
                  dasselbe meint: die Zahl steht, die Grundlage wackelt. */}
              {point.docLinkBasis === 'none' ? (
                <Tooltip content="No documentation could be linked to this process.">
                  <Lozenge appearance="removed">No docs</Lozenge>
                </Tooltip>
              ) : point.docLinkBasis === 'spaceAndTitleMatch' ? (
                <Tooltip content="Documentation was matched by space and title, not by a link anyone set. This is a guess: confirm it is the right page before relying on it.">
                  <Lozenge appearance="moved">Docs guessed</Lozenge>
                </Tooltip>
              ) : (
                <Tooltip content="Documentation is linked directly from the request type. Whether it is current and usable is what the coverage column measures.">
                  <Lozenge appearance="success">Docs linked</Lozenge>
                </Tooltip>
              )}
              {point.rareProcess && (
                <Tooltip content="Four or fewer executions in the window. Rare does not mean harmless: these are often the processes nobody has practised.">
                  <Lozenge>Rare</Lozenge>
                </Tooltip>
              )}
              {/* Automation ist kein Kopfmonopol, aber auch keine Entwarnung.
                  US-24 verlangt sie getrennt auszuweisen: die Konten selbst
                  zaehlen nicht als Personen, sonst saehe jeder automatisierte
                  Prozess wie eine perfekte Abhaengigkeit von einer Person
                  aus. Dass niemand im Team versteht, was die Automation tut,
                  ist ein eigenes Risiko und gehoert sichtbar gemacht. */}
              {(point.automationHeldShare ?? point.automationShare) > 0 && (
                <Tooltip
                  content={`App or agent accounts held the work items for ${asShare(point.automationHeldShare ?? point.automationShare)} of their runtime. Held time is possession, not effort: a work item parked on an agent accrues time without work being done, so read this as how long the work sat with automation, not as how much automation did. These accounts are not counted as people, otherwise the process would look like a perfect single person dependency on somebody who is not there. What is left for people is what the concentration column measures, and a high number here is why that column may rest on very little.`}
                >
                  {/* "Automated" klang nach Tun. Gemessen ist Haltezeit, also
                      Besitz: ein Vorgang, der auf einem Agenten geparkt ist,
                      sammelt Zeit, ohne dass gearbeitet wird. Das Wort muss
                      sagen, was die Zahl ist. */}
                  <Lozenge appearance="inprogress">{`Automation held ${asShare(point.automationHeldShare ?? point.automationShare)}`}</Lozenge>
                </Tooltip>
              )}
            </Inline>
          </Stack>
          </Box>
        ),
      },
      {
        // Die Rechnung hinter der Zahl. Der Score ist kein Orakel, er ist ein
        // Produkt aus drei Werten, die alle in derselben Zeile stehen.
        key: 'score',
        content: (
          <Box xcss={numberCell}>
            <Tooltip content={scoreFormula(point)}>
              <Text weight="bold">{asIndex(point.score)}</Text>
            </Tooltip>
          </Box>
        ),
      },
      {
        key: 'concentration',
        content: (
          <Box xcss={cellPad}>
          {/* space.0 statt space.050: die zweite Zeile gehoert zur ersten,
              sie ist deren Gegenprobe und kein eigener Punkt. Mehr als diese
              vier Pixel ist nicht zu holen, der Rest des Abstands sind die
              Zeilenkaesten der beiden Text-Elemente, und an deren Zeilenhoehe
              laesst UI Kit nicht heran. */}
          <Stack space="space.0">
            <Inline space="space.100" alignBlock="center">
              <Text weight="bold">{asShare(point.concentration)}</Text>
              <Box xcss={barFrame}>
                <Image
                  src={concentrationBarDataUri(point, dark)}
                  alt={`${asShare(point.concentration)} of the handling time, against ${
                    point.everAssigned ? asShare(point.assigneeTopPersonShare) : 'no'
                  } by assignee`}
                  width={BAR_WIDTH}
                />
              </Box>
            </Inline>
            {/* Nur wo sich die beiden Lesarten widersprechen. In den uebrigen
                Zeilen sagen sie dasselbe, und die Zahl daneben waere Rauschen. */}
            {readingsDisagree(point) && (
              <Text color="color.text.subtle">
                {point.everAssigned
                  ? `Assignee view: ${asShare(point.assigneeTopPersonShare)}`
                  : 'Never assigned'}
              </Text>
            )}
          </Stack>
          </Box>
        ),
      },
      { key: 'coverage', content: <Box xcss={numberCell}><Text>{asShare(point.coverage)}</Text></Box> },
      {
        key: 'checks',
        content: (
          <Box xcss={cellPad}>
            <Tooltip content={checksWording(point.coverageChecks)}>
              <Box xcss={checksFrame}>
                <Image
                  src={coverageChecksDataUri(point.coverageChecks, dark)}
                  alt={checksWording(point.coverageChecks)}
                  width={CHECKS_WIDTH}
                />
              </Box>
            </Tooltip>
          </Box>
        ),
      },
      { key: 'criticality', content: <Box xcss={numberCell}><Text>{asIndex(point.criticality)}</Text></Box> },
      { key: 'executions', content: <Box xcss={lastNumberCell}><Text>{point.executionCount}</Text></Box> },
    ],
  }));

  return (
    <Box xcss={pageWidth}>
    <Stack space="space.200">
      {/* Keine Überschrift mit dem Modultitel: Jira rendert ihn bereits als
          Seitenkopf, eine zweite im Seiteninhalt stünde doppelt da. */}
      {/* Die Aussage zuerst. Jira setzt oben den Modultitel "Knowledge risk",
          und darunter stand bisher nur eine Zeile mit Zeitfenster und Anzahl:
          wer die Seite oeffnete, musste sich die Antwort aus der Tabelle
          selbst zusammensuchen. Gezaehlt wird mit derselben Funktion, die die
          Punkte einfaerbt, damit Satz und Bild nicht auseinanderlaufen. */}
      <Heading size="medium">{dangerHeadline(matrix.points)}</Heading>

      {/* Alles zur Datenquelle in einer Info-Box statt in drei losen Bloecken.
          Die Design-Regeln verlangen, Beispieldaten klar zu kennzeichnen, ohne
          die Oberflaeche mit Entwicklernotizen zu fuellen. Vorher standen
          Kennzeichen, Messfenster, Schalter und Begruendung untereinander und
          sahen aus wie vier Gedanken; es ist einer.

          `information` und nicht `warning`: dass hier Demodaten stehen, ist
          eine Eigenschaft dieser Fassung, kein Fehler und nichts, was der
          Leser beheben muesste.

          Reihenfolge nach Wichtigkeit. Zuerst der Satz, der die Lage erklaert
          und zugleich das staerkste Argument der App traegt: keine
          Berechtigungen, also kein Zugriff. Dann der Schalter als sichtbarer
          Beleg dafuer (US-28). Zuletzt das Messfenster, das nur beschreibt,
          was man sieht.

          Die Box erscheint nur bei Demodaten. Mit Live-Daten gaebe es nichts
          zu kennzeichnen, und der Schalter waere dann bedienbar. */}
      {/* Die Datenquelle: ein ruhiger Kasten, kein Banner. Reihenfolge nach
          Wichtigkeit fuer den Leser: woher die Zahlen kommen, dann der
          Schalter, dann die Einzelheiten des Laufs. Die Zeile mit Fenster und
          Zaehlungen gehoert hierher, denn sie beschreibt die Quelle und
          nicht das Ergebnis. */}
      <Box xcss={proseWidth}>
        <Box xcss={sourceBox}>
          <Stack space="space.150">
            <Text weight="bold">
              {matrix.source === 'demo'
                ? 'Demo data, bundled with the app'
                : `Live data from ${matrix.projectKey}, read ${matrix.ageWording}`}
            </Text>

            <Inline space="space.100" alignBlock="center">
              <Toggle
                id="data-source"
                isChecked={liveChecked}
                isDisabled={projectKey === null}
                onChange={() => (liveChecked ? switchToDemo() : switchToLive())}
              />
              <Label labelFor="data-source">Live mode</Label>
            </Inline>

            {projectKey === null && (
              <Text color="color.text.subtle">
                Live mode needs the project this page sits in, and that could not be read from the
                page context.
              </Text>
            )}

            {matrix.source === 'demo' ? (
              <Stack space="space.050">
                <Text color="color.text.subtle">
                  12 months to {asDate(matrix.window.to)}, {matrix.counts.total} processes,{' '}
                  {matrix.counts.scored} scored, {matrix.counts.dataGaps} without a score,
                  computed {asDate(matrix.computedAt)}
                </Text>
                <Text color="color.text.subtle">
                  The scoring is the same either way. Only where the numbers come from differs.
                </Text>
              </Stack>
            ) : (
              /* Was der Lauf getan hat. Der Beleg dafuer, dass gelesen wurde. */
              <Text color="color.text.subtle">{runWording(matrix)}</Text>
            )}
          </Stack>
        </Box>
      </Box>

      {liveChecked && !liveLookupDone && (
        <Box xcss={proseWidth}>
          <Text color="color.text.subtle">Looking for an earlier reading…</Text>
        </Box>
      )}

      {/* Aufbau wie im Diagnoselauf, der nachweislich gerendert hat: der
          Knopf als direktes Kind des Stacks, kein Inline, kein Select.
          Die Bereichsauswahl fehlt damit, und das sagt die Seite auch. Die
          Ursache des Absturzes an dieser Stelle ist nicht geklaert, nur
          umgangen: die funktionierende Auswahl im Uebergabedialog steht im
          Fuss eines Modals und traegt `shouldWrap`, diese nicht. Das gehoert
          nach dem Hackathon auseinandergenommen, nicht jetzt. */}
      {/* Die Bereichsauswahl ist zurueck, im selben Aufbau wie im
          Uebergabedialog, der seit heute frueh haelt: Inline mit
          `shouldWrap`, der Select in einem Kasten fester Breite. Sie war nie
          die Ursache des Absturzes, sie stand nur hinter ihm. */}
      {liveChecked && liveLookupDone && (
        <Box xcss={proseWidth}>
          <Stack space="space.100">
            <Inline space="space.100" alignBlock="center" shouldWrap>
              <Box xcss={spacePicker}>
                <Select
                  appearance="default"
                  spacing="compact"
                  placeholder={spaces === null ? 'Loading spaces…' : 'Knowledge base space'}
                  isLoading={spaces === null}
                  isDisabled={recomputing}
                  options={(spaces ?? []).map((sp) => ({
                    label: `${sp.name} (${sp.key})`,
                    value: sp.id,
                  }))}
                  value={kbSpace}
                  onChange={setKbSpace}
                />
              </Box>
              <LoadingButton
                appearance="primary"
                isLoading={recomputing}
                isDisabled={projectKey === null}
                onClick={recompute}
              >
                {liveMatrix ? 'Read this instance again' : 'Read this instance'}
              </LoadingButton>
            </Inline>
            <Text color="color.text.subtle">
              {kbSpace
                ? 'The next reading matches documentation by space and title. Vicari does not guess which space holds your knowledge base.'
                : 'Pick a space and the next reading searches it for documentation. Without one it does not, and the coverage axis stays empty. That is different from finding none.'}
            </Text>
          </Stack>
        </Box>
      )}

      {liveError && (
        <Box xcss={proseWidth}>
          <SectionMessage appearance="error" title="This instance could not be read">
            <Stack space="space.100">
              <Text>
                Nothing was stored, and the previous reading, if there was one, is untouched.
              </Text>
              {/* Die Einzelheit nur zeigen, wenn es eine gibt. `errorDetail`
                  gibt null zurueck, wenn nichts Lesbares uebrig bleibt, und
                  ein null-Kind reisst das Rendern ab: die Seite wurde weiss.
                  Jede andere Fehlerstelle der Seite prueft das, diese nicht,
                  und genau das war der Fehler. */}
              {liveError.detail && (
                <Text color="color.text.subtle">{liveError.detail}</Text>
              )}
              {/* Der wahrscheinlichste Grund, und einer, den ein Mensch
                  beheben kann. Die Berechtigungen fuer Lesen und Ablegen
                  kommen erst mit einer erneuten Installation an. */}
              <Text color="color.text.subtle">
                If this app was just updated, its new permissions may not be installed on this
                site yet. A site administrator installs them once.
              </Text>
            </Stack>
          </SectionMessage>
        </Box>
      )}

      {matrix.source === 'live' && matrix.stale && (
        <Box xcss={proseWidth}>
          <SectionMessage appearance="warning" title="This reading is more than a day old">
            <Text>
              Processes change, and a score that is read as current when it is not is worse than
              no score. Read it again before acting on it.
            </Text>
          </SectionMessage>
        </Box>
      )}

      <Box xcss={proseWidth}>
        <Text color="color.text.subtle">
        Concentration is measured from how long each person held the ticket, not from who closed
        it. The dark mark on each bar is where the assignee view puts it. The further it sits from
        the end of the bar, the more that view misses.
        </Text>
      </Box>

      {!matrix.coverageHasDataBasis && (
        <SectionMessage
          appearance="warning"
          title="No documentation could be linked to any process"
        >
          <Text>
            Three of the five coverage checks depend on finding a document, so coverage reads as
            zero everywhere in this run. Read the coverage column as unknown rather than as missing
            documentation until the link between request types and documentation is configured.
          </Text>
        </SectionMessage>
      )}

      {/* Die Matrix als Bild. Steht vor der Tabelle, weil sie die Aussage in
          einer Sekunde transportiert und die Tabelle die Belege liefert.
          Traegt die CSP die Data-URI nicht, bleibt hier der Alt-Text stehen
          und die Tabelle darunter trotzdem vollstaendig. */}
      {/* Eigener Stack mit alignInline="start" nur fuer das Bild: ohne ihn
          zentriert die Image-Komponente sich in der Seitenbreite, waehrend
          Ueberschrift, Text und Tabelle links stehen. Der Stack umschliesst
          allein das Bild, damit die Tabelle ihre volle Breite behaelt. */}
      <Box xcss={matrixFrame}>
        <Image
          src={matrixDataUri(matrix, dark)}
          alt="Risk matrix: concentration on the horizontal axis, coverage on the vertical. The dangerous quadrant is bottom right: one person, no safety net. Point size is criticality, hollow points stand on thin data. Each point carries its rank, and the same point is repeated beside its row in the table below."
          width={MATRIX_WIDTH}
        />
      </Box>

      {/* Die Legende. Ohne sie liest sich die Farbe als Rangfolge: Platz 7 ist
          rot und Platz 6 grau, was wie ein Fehler aussieht und keiner ist. Rot
          heisst "liegt im gefaehrlichen Feld", nicht "hoeheres Risiko", und ein
          kleiner, niedrig bewerteter Prozess kann sehr wohl dort liegen. Dazu
          sagt sie, was die senkrechte Achse ueberhaupt misst. */}
      <Box xcss={proseWidth}>
        <Text color="color.text.subtle">
        Each point is one process, carrying its rank. The same mark sits beside its row below.
        Size is criticality. Colour marks the dangerous quadrant, not the rank: a small, low
        ranked process can sit there too. Hollow points stand on thin data. Coverage is five
        checks, and the five squares in the table below carry them in this order: documentation
        exists, was reviewed in the last twelve months, is executable, a second person carries a
        share of the work, and a deputy is named. A filled square is met, an empty one is not.
        </Text>
      </Box>

      {/* Die Ueberschrift steht ueber dem Rahmen, nicht als `caption` darin.
          Mit Rahmen sah die caption wie ein Titel innerhalb der Tabelle aus,
          waehrend "Not scored" darunter seine Ueberschrift ausserhalb traegt:
          zwei gleichrangige Listen, zwei verschiedene Bauweisen. `label`
          ersetzt die caption fuer Screenreader, so verlangt es die
          Komponente. */}
      <Heading size="medium">Service processes by knowledge risk, highest first</Heading>

      {/* Keine Tabelle ohne Zeilen.
          Zwei Gruende. Erstens die Regel: eine leere Tabelle soll durch einen
          Zustand ersetzt werden und nicht als Raster aus Kopfzeilen
          dastehen. Zweitens ein Absturz: `isFixedSize` misst die Spalten an
          der ersten Zeile, und ohne Zeile gibt es keine. Mit Demodaten faellt
          das nie auf, weil dort immer Punkte da sind. */}
      {matrix.points.length === 0 ? (
        <Box xcss={proseWidth}>
          <Stack space="space.100">
            <Text weight="bold">No process could be scored in this window.</Text>
            <Text color="color.text.subtle">
              {matrix.dataGaps.length > 0
                ? 'Every process found is listed below with the reason it could not be measured.'
                : 'Nothing was found to measure. Either the project holds no finished work in the last twelve months, or the window is empty.'}
            </Text>
          </Stack>
        </Box>
      ) : (
      <Box xcss={tableFrame}>
      <DynamicTable
        head={head}
        rows={rows}
        label="Service processes by knowledge risk, highest first"
        isFixedSize
      />
      </Box>
      )}

      {/* Warum in der Rangliste keine Namen stehen. Die Uebergabeseite sagt
          es, die Tabelle sagte es nicht, und eine Spalte "Top person" ohne
          Person liest sich sonst wie eine Luecke statt wie eine Entscheidung. */}
      <Box xcss={proseWidth}>
        <Text color="color.text.subtle">
        Vicari measures processes, not people, and stores no names. Shares belong to opaque keys.
        The handover page names the process and leaves a column for a human to name the person.
        </Text>
      </Box>

      {/* Der Knopf fuer die Uebergabeseite stand frueher hier und wirkte nur
          auf Platz eins. Das war verwirrend: neun Zeilen, ein Knopf, und kein
          Weg zu den anderen acht. Er sitzt jetzt in der Detailansicht jedes
          Prozesses, wie US-30 es ohnehin verlangt. Hier bleibt nur der
          Hinweis, wo er zu finden ist. */}
      {matrix.points.length > 0 && (
        <Stack space="space.100" alignInline="start">
          <Text color="color.text.subtle">
            Select a process above to see how its score is built and to draft a handover page for
            it: who is involved, what documentation exists, what is missing, and what to do about
            it.
          </Text>

          {/* Der Weg in den Chat (US-31). Steht nur, wenn Rovo auf dieser
              Site laeuft: `rovo.isEnabled()` beantwortet das, und ein Knopf,
              der ins Leere fuehrt, waere schlechter als keiner.

              Die Frage ist mitgegeben, damit der Agent nicht bei null
              anfaengt. Sie ist dieselbe, die das Ticket als Anlass nennt. */}
          {rovoEnabled && (
            <Button
              onClick={() =>
                rovo.open({
                  type: 'forge',
                  agentName: 'Vicari',
                  agentKey: 'vicari-agent',
                  prompt: 'Which processes depend on one person?',
                })
              }
            >
              Ask the Vicari agent in Rovo
            </Button>
          )}
          {handoverError && (
            <SectionMessage appearance="error" title="The handover page could not be built">
              <Stack space="space.100">
                <Text>
                  Try the button again. Nothing above is affected: the ranking and the matrix are
                  already computed.
                </Text>
                {handoverError.detail && (
                  <Text color="color.text.subtle">{handoverError.detail}</Text>
                )}
              </Stack>
            </SectionMessage>
          )}
        </Stack>
      )}

      {/* Die Detailansicht (US-23).
          Zeigt, warum der Wert so hoch ist, und zwar nur aus Zahlen, die
          bereits im Punkt stecken. Die Oberflaeche rechnet nichts nach: das
          ist eine Abnahmebedingung des Tickets und zugleich der Grund, warum
          hier kein Resolver-Aufruf steht. */}
      <ModalTransition>
        {detail && (
          <Modal onClose={() => setDetail(null)} width="medium" shouldScrollInViewport>
            <ModalHeader>
              <ModalTitle>{detail.label}</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Stack space="space.300">
                <Stack space="space.100">
                  <Heading size="small">How the score is built</Heading>
                  {/* Die Rechnung im Klartext. Ohne sie ist 0.78 ein Orakel. */}
                  <Text>{scoreFormula(detail)}</Text>
                  <Text color="color.text.subtle">
                    Criticality combines three weighted factors: volume at 30%, a compliance
                    flag at 30%, and impact if the process fails at 40%. Volume counts
                    logarithmically and deliberately low, because one-person dependencies sit in
                    the low-volume processes. Concentration is the share held by the top person,
                    and the unprotected share is what the five safety checks leave open. A process
                    can be critical and still score low, if it is protected.
                  </Text>
                </Stack>

                <Stack space="space.100">
                  <Heading size="small">Who carries it</Heading>
                  <Text>{contributorSentence(detail)}</Text>
                  {/* Die Gegenueberstellung, die das Produkt traegt. */}
                  <Text>
                    {detail.everAssigned
                      ? `By handling time: ${asShare(detail.concentration)}. By assignee: ${asShare(detail.assigneeTopPersonShare)}.`
                      : `By handling time: ${asShare(detail.concentration)}. No work item in this process was ever assigned, so there is no assignee reading to compare.`}
                  </Text>
                  <Text color="color.text.subtle">
                    This reading is {BASIS_WORDING[detail.concentrationBasis]}.
                  </Text>
                </Stack>

                <Stack space="space.100">
                  <Heading size="small">The five safety checks</Heading>
                  {/* Erfuellte und nicht erfuellte gleich sichtbar, so
                      verlangt es das Ticket. Darum beide Listen, nicht nur
                      die fehlenden. */}
                  <List type="unordered">
                    {CHECK_ORDER.map((name) => (
                      <ListItem key={name}>
                        <Text>
                          <Lozenge appearance={detail.coverageChecks?.[name] ? 'success' : 'removed'}>
                            {detail.coverageChecks?.[name] ? 'met' : 'not met'}
                          </Lozenge>{' '}
                          {CHECK_WORDING[name]}
                        </Text>
                      </ListItem>
                    ))}
                  </List>
                </Stack>

                <Stack space="space.100">
                  <Heading size="small">What this number rests on</Heading>
                  <Text color="color.text.subtle">
                    {detail.executionCount} executions in the window
                    {detail.rareProcess ? ', which counts as rare: four or fewer' : ''}.{' '}
                    {asShare(detail.holderTimeCoverage)} of the total runtime could be attributed
                    to a person.
                  </Text>
                  {(detail.automationHeldShare ?? detail.automationShare) > 0 && (
                    <Text color="color.text.subtle">
                      App or agent accounts held the work items for{' '}
                      {asShare(detail.automationHeldShare ?? detail.automationShare)} of their
                      runtime, and that time belongs to no person. Held time is possession, not
                      effort: a work item parked on an agent accrues time without work being done.
                      A mostly automated process is not a one-person dependency, but it is not an
                      understood process either, and the share above rests on whatever is left.
                    </Text>
                  )}
                  {detail.degraded && (
                    <SectionMessage appearance="warning" title="Thin data">
                      <Text>
                        Less than a quarter of the handling time could be attributed to a person.
                        Read this row as an indication, not a measurement.
                      </Text>
                    </SectionMessage>
                  )}
                </Stack>
              </Stack>
            </ModalBody>
            <ModalFooter>
              {matrix.source === 'live' && (
                <Text color="color.text.subtle">
                  The handover page is built from the bundled dataset in this version. Switch to
                  demo data to draft one.
                </Text>
              )}
              <Button appearance="subtle" onClick={() => setDetail(null)}>
                Close
              </Button>
              {/* Die primaere Aktion dieses Dialogs, und der Grund, warum er
                  je Prozess existiert: der Wert ist die Diagnose, die
                  Uebergabeseite die Behandlung (US-30). */}
              <LoadingButton
                appearance="primary"
                isLoading={handoverLoading}
                // Die Uebergabeseite wird aus dem mitgelieferten Datensatz
                // gebaut. Fuer einen Prozess aus einer Live-Lesung gibt es
                // dort keine Entsprechung, und der Aufruf scheitert mit
                // "Unknown process". Ein Knopf, der sicher scheitert, ist
                // schlechter als keiner.
                isDisabled={matrix.source === 'live'}
                onClick={() => {
                  const processId = detail.processId;
                  setDetail(null);
                  openHandover(processId);
                }}
              >
                Draft a handover page
              </LoadingButton>
            </ModalFooter>
          </Modal>
        )}
      </ModalTransition>

      {/* `large` statt `x-large`: bei voller Breite liefen die Absaetze ueber
          120 Zeichen, und die Regeln verlangen angenehm begrenzte Zeilen. Die
          Tabelle darin braucht nicht mehr. */}
      <ModalTransition>
        {handover && (
          <Modal onClose={() => setHandover(null)} width="large" shouldScrollInViewport>
            {/* Titel in den Kopf statt in den Rumpf. Als erste Zeile des
                Rumpfes klebte er am oberen Rand des Dialogs, weil der Rumpf
                dort keine Polsterung hat. Die Detailansicht nutzt denselben
                Aufbau, damit beide Dialoge gleich aussehen. */}
            <ModalHeader>
              <ModalTitle>{handover.title}</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Stack space="space.200">
                <Text color="color.text.subtle">{handover.lead}</Text>
                {handover.sections.map((section) => (
                  <Stack key={section.heading} space="space.100">
                    <Heading size="small">{section.heading}</Heading>
                    {section.blocks.map((block, i) => (
                      <HandoverBlock key={i} block={block} tone={section.tone} />
                    ))}
                  </Stack>
                ))}
              </Stack>
            </ModalBody>
            <ModalFooter>
              {/* Die primaere Aktion des Dialogs. Vorher stand hier nur ein
                  Satz, der das Schreiben nach Confluence ankuendigte, und der
                  Dialog hatte ueberhaupt keine Aktion ausser Schliessen. */}
              <Stack space="space.100" alignInline="start">
                {created ? (
                  <Text>
                    Created in Confluence: {created.title}.{' '}
                    {created.url ? (
                      <Link href={created.url} openNewTab>
                        Open the page
                      </Link>
                    ) : null}
                  </Text>
                ) : (
                  <Inline space="space.100" alignBlock="center" shouldWrap>
                    <Box xcss={spacePicker}>
                      <Select
                        appearance="default"
                        spacing="compact"
                        placeholder={spaces === null ? 'Loading spaces…' : 'Choose a space'}
                        isLoading={spaces === null}
                        isDisabled={creating}
                        options={(spaces ?? []).map((sp) => ({
                          label: `${sp.name} (${sp.key})`,
                          value: sp.id,
                        }))}
                        value={space}
                        onChange={setSpace}
                      />
                    </Box>
                    <LoadingButton
                      appearance="primary"
                      isLoading={creating}
                      isDisabled={!space}
                      onClick={() => {
                        setCreating(true);
                        setCreateError(null);
                        invoke('createHandoverPage', {
                          processId: handoverFor,
                          spaceId: space.value,
                        })
                          .then(setCreated)
                          .catch((cause) => setCreateError({ detail: errorDetail(cause) }))
                          .finally(() => setCreating(false));
                      }}
                    >
                      Create this page in Confluence
                    </LoadingButton>
                  </Inline>
                )}

                {spacesError && !created && (
                  <SectionMessage appearance="warning" title="The spaces could not be read">
                    <Stack space="space.100">
                      <Text>
                        Vicari is installed in Jira. Writing this page needs it connected to
                        Confluence as well, which a site administrator does once. Everything else
                        on this page works without it.
                      </Text>
                      {spacesError.detail && (
                        <Text color="color.text.subtle">{spacesError.detail}</Text>
                      )}
                    </Stack>
                  </SectionMessage>
                )}

                {!spacesError && spaces !== null && spaces.length === 0 && !created && (
                  <Text color="color.text.subtle">
                    No Confluence space was returned. Vicari creates the page as you, so it only
                    sees spaces you can see yourself.
                  </Text>
                )}

                {createError && (
                  <SectionMessage appearance="error" title="The page was not created">
                    <Stack space="space.100">
                      <Text>
                        Nothing was written. The preview above is unchanged, and you can try
                        another space.
                      </Text>
                      {createError.detail && (
                        <Text color="color.text.subtle">{createError.detail}</Text>
                      )}
                    </Stack>
                  </SectionMessage>
                )}
              </Stack>
            </ModalFooter>
          </Modal>
        )}
      </ModalTransition>

      {matrix.dataGaps.length > 0 && (
        <Stack space="space.100">
          {/* Dieselbe Ueberschriftenstufe wie die Beschriftung der Tabelle
              darueber. Beides sind Listen von Prozessen, und die zweite ist
              der Rangliste gleichrangig, nicht untergeordnet: dass ein Prozess
              nicht bewertet werden kann, ist genauso ein Ergebnis wie ein
              Platz in der Rangfolge. Fett gesetzter Fliesstext liess sie wie
              eine Fussnote aussehen. */}
          <Heading size="medium">Not scored</Heading>
          <Text color="color.text.subtle">
            These processes are kept out of the ranking on purpose. A score of zero would read as
            &quot;no risk&quot;, and that is not what is known about them.
          </Text>
          {/* Dieselbe Tabellenform wie oben, mit denselben Breiten fuer die
              ersten beiden Spalten, damit Marke und Name untereinander stehen.
              Eine andere Form haette diesen Block wie eine Fussnote aussehen
              lassen, und genau das ist er nicht: es sind Prozesse, ueber die
              nichts bekannt ist, und das ist eine eigene Aussage. */}
          <Box xcss={tableFrame}>
          <DynamicTable
            head={{
              cells: [
                { key: 'marker', content: '', width: 5 },
                { key: 'process', content: 'Process', width: 26 },
                { key: 'reason', content: 'Why there is no score', width: 55 },
              ],
            }}
            rows={matrix.dataGaps.map((gap, index) => {
              // Die Nummer laeuft hinter den bewerteten Zeilen weiter, damit
              // die Metazeile aufgeht: zehn Prozesse, neun bewertet, einer
              // ohne Wert. Das Kreuz haelt sie davon ab, als Rang zehn
              // gelesen zu werden.
              const rank = matrix.points.length + index + 1;
              return {
                key: gap.processId,
                cells: [
                  {
                    key: 'marker',
                    content: (
                      <Box xcss={cellPad}>
                        <Image
                          src={gapMarkerDataUri(rank, dark)}
                          alt={`Row ${rank}, no point in the matrix`}
                          width={MARKER_WIDTH}
                        />
                      </Box>
                    ),
                  },
                  {
                    key: 'process',
                    content: (
                      <Box xcss={cellPad}>
                        <Stack space="space.050">
                          <Text weight="bold">{gap.label}</Text>
                          <Inline space="space.050" alignBlock="center">
                            <Lozenge appearance="default">No data</Lozenge>
                          </Inline>
                        </Stack>
                      </Box>
                    ),
                  },
                  {
                    key: 'reason',
                    content: (
                      <Box xcss={cellPad}>
                        <Text color="color.text.subtle">{GAP_REASONS[gap.reason]}</Text>
                      </Box>
                    ),
                  },
                ],
              };
            })}
          />
          </Box>
        </Stack>
      )}

      <Box xcss={footerSpace} />
    </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
