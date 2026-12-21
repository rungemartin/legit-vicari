# Devpost: Vicari

Sicherungskopie der Devpost-Einreichung, Stand 20.12.2026.

Die massgebliche Fassung steht im Devpost-Formular. Diese Datei existiert, damit
der Text nicht nur dort liegt: er ist beim Anlegen eines neuen Projekts die
einzige Sache, die wirklich Arbeit war.

**Fassung vom 20.12.2026.** Die vorherige Fassung beschrieb fuenf Dinge als
gebaut, die es nicht gibt: Scheduled Trigger mit KVS-Zwischenspeicher, Jira
REST, Confluence REST, `rovo:agent` und Teamwork Graph. Dazu die
Uebergabeseite als Confluence-Seite, waehrend sie bis jetzt eine Vorschau in
der App ist. Ein Juror, der die Story liest und danach `JUDGES.md` oeffnet,
haette den Widerspruch in einer Minute gefunden, und dann steht nicht nur die
Funktionsliste in Frage, sondern jede Zahl im Text. Alles Ungebaute steht
deshalb jetzt unter "What's next".

**Fassung vom 21.12.2026.** Live-Daten, die Confluence-Suche und das Schreiben
der Uebergabeseite sind seitdem gebaut und stehen nicht mehr unter
"What's next". Dafuer sind fuenf Scopes dazugekommen, und die Behauptung "null
Berechtigungen" ist ueberall raus. Neu im Text: wie die App KI-Agenten von
Menschen trennt.

## Metadaten

- Titel: Vicari
- Hackathon: Codegeist 2026: Build with context. Ship with confidence.
- Oeffentliche URL: https://devpost.com/software/understudy-p1iqv8 (traegt noch den alten Projektnamen)
- Built with: forge, atlassian, jira, confluence, rovo, ui-kit, javascript, typescript, node.js
- Try it out: https://github.com/rungemartin/legit-vicari/blob/main/JUDGES.md
- Elevator pitch: Who closes a ticket is rarely who holds the knowledge. Vicari ranks the service processes that depend on one person with no safety net, and drafts the handover page before they leave.
- Kategorie: Apps for Business Teams
- Bonuspreis: nur Best Agents
- Demo video: offen, Pflichtfeld
- Bildergalerie: offen

**Built with:** `react` bleibt raus, UI Kit ist nicht React. `confluence` und
`rovo` sind drin: die App liest Confluence-Seiten, schreibt die Uebergabeseite
dorthin und bringt einen Rovo-Agenten mit.

## Inspiration

Every team has a process that only one person can actually run. Nobody notices
until that person leaves, and then a routine task turns into a week of
archaeology. The knowledge was never lost, it was simply never counted.

Tooling for this problem exists for software teams: service catalogues,
ownership scorecards, documentation drift detection. The teams with the worst
exposure are the ones that write no code at all. Service desk, IT operations,
HR, finance and legal run dozens of processes that live in exactly one head,
and nothing in their tooling tells them which ones.

## What it does

Vicari scores service processes on two axes, over twelve months of execution
history. It opens on a bundled demonstration dataset, and a switch on the page
recomputes everything from the live Jira project it is sitting in.

**Concentration** measures how heavily execution depends on a single person.
Not by counting who was the assignee when the work item closed, but by how much
of each work item's lifetime a person actually held it, reconstructed from the
Jira changelog. The two readings differ more than you would expect, and that
difference is the point. In the bundled dataset, `Database access and
permissions` reads 25 percent by assignee and 90 percent by handling time.
`Employee offboarding` is the sharper case, and the interface states it rather
than printing a number: *Never assigned*. No work item in that process was ever
assigned to anyone, so there is no assignee reading to compare against and no
holding time to measure at all. The score falls back to who appears in the
changelog, the row is marked as thin data, and the number is offered as an
indication rather than a measurement.

**Coverage** measures protection through five checks: documentation exists, it
has been reviewed in the last twelve months, it is actually executable (steps,
responsibilities, required systems), a second person carried a meaningful share
of the work, and a deputy is named. On live data the first three run against
Confluence pages found through a ladder of three rules, and a page matched only
by its title is labelled a guess rather than a link. The two checks no document
can answer are asked of the user and stored alongside the process.

Both are weighted by criticality: volume, SLA or compliance flag, and impact on
failure. The result is a matrix where the dangerous quadrant is visible at a
glance: one person, no safety net.

The surprise is usually a process that runs four times a year. Rare processes
never get documented because nobody feels the pain often enough, and they are
invisible in every volume dashboard. Vicari ranks them where they belong.

**Agents break the usual reading, and the app says so.** When an AI agent or an
automation rule holds work items, every assignee statistic reports a machine as
the owner of the knowledge, and a process can look covered when it is not.
Vicari separates the two: accounts of type `app` are kept out of the human
concentration figure and reported separately as the share of handling time an
automation held. Held is not done. A work item parked on an agent for three
weeks is possession, not effort, and the app labels it that way rather than
calling the process automated.

One click turns a process into a handover document: why it was flagged, who is
involved, what documentation exists, what is missing, and what to do about each
gap. The page is written into a Confluence space the user picks. The score is
the diagnosis, the handover document is the treatment. In this version that
button works on the demonstration dataset; rebuilding the same input from a
stored live run is the one piece of the flow that is not finished, and it is
ticketed.

Vicari deliberately evaluates processes, not people. "This process is
unprotected" is actionable. "This person is a risk" is a works council problem.
The app never stores names. It works on pseudonymous actor keys derived with a
per installation salt, and the handover document leaves a column blank for a
human to fill in. The app names the process, the human names the person.

## How we built it

A Forge app with a `jira:projectPage` module and a `rovo:agent`, built on UI
Kit. It asks for five permissions: read Jira work items, view Confluence
spaces, view Confluence pages, create and update Confluence pages, and app
storage. Each one exists because a named feature needs it, and `PRIVACY.md`
maps every permission to the feature that uses it. There is no network egress:
the app talks to Jira and Confluence and to nothing else. The demo dataset is
part of the bundle.

The architecture is split along one line: everything that computes is pure.
`src/scoring/` has no network access, no Jira calls and no `@forge/*` imports.
Whatever loads the data hands it typed input and gets numbers back; the demo
loader and the live Jira reader both take that same place. That is what makes
the whole model testable without a Jira site at all, and it is why the test
suite runs in under a second.

The risk matrix is generated as an SVG string and handed to the UI Kit `Image`
component as a data URI. Data URIs are documented for sidebar icons, not for
`Image`, so whether the content security policy would pass them was an open
question. It cost one deploy to find out, against an estimated day for the
alternative, which was a second npm project with its own build.

`src/model/types.ts` is the only TypeScript file in the repository, on purpose.
It is the contract between data acquisition, scoring and the UI, and everything
else is plain JavaScript.

## Challenges we ran into

**Twelve months of history cannot be faked.** The Jira Cloud REST API does not
allow setting a work item's creation date. On a fresh evaluation site every
process would score zero and the app would look broken, which tells a judge
nothing about whether the idea works. So the app ships with a bundled dataset:
ten service processes, eight people, twelve months of execution history. The
scoring code is identical to what would run against live data. Only the source
of the executions differs.

**We did not trust our own model, so we measured it.** Four service desks
across three real Atlassian instances, over fifty thousand work items. That
changed four design decisions and confirmed four others. Two findings were
uncomfortable. In one instance, 127 of 490 resolved work items had no
resolution date at all, so anything keyed on the resolution field would
silently undercount volume. And in two of the four instances, not a single
request type had a Confluence link: zero of 38 and zero of 22. A coverage axis
defined purely by an explicit link would collapse to a flat line in most real
instances, which is why documentation discovery is designed as a ladder of
three rules rather than one.

The distribution parameters of the bundled dataset come from those
measurements, and the dataset is tested against the measured corridors rather
than against what looked plausible.

**A missing value is not a zero.** This sounds like a detail and it is the most
expensive mistake this kind of product can make. When the input is not
sufficient to compute concentration, the score is `null` and the result is
flagged, never `0`. A zero would read as "no risk" to exactly the person who
most needs to be warned. The same rule runs through the interface: processes
without a usable basis are kept out of the ranking and listed separately with
the reason, points on thin data are drawn hollow, and a documentation link that
was guessed from a title match is labelled as a guess rather than as a link.

## Accomplishments that we're proud of

**The expected-value oracle.** `test/expected-values.mjs` holds the numbers the
scoring functions must produce. It was written from the tickets before the
implementations existed, by a different author, and every number in it is
annotated with the ticket it comes from. It caught a real defect: an early
version normalised each execution by assigned time, which gave full credit to
whoever closed a work item that had been unassigned for 90 percent of its life.
That is exactly the error the product exists to avoid, and it was in our own
code.

**The app tells you what it does not know.** It says when a number rests on
thin data, when a documentation link is a guess, when a process cannot be
scored at all, and, in the handover document, which questions only a human can
answer. Confidence is cheap to render and expensive to be wrong about.

**309 tests, in two layers.** The oracle checks the numbers against values
derived from the specification. A second layer checks properties that must hold
whatever the numbers are: intervals without gaps or overlaps, no actor key ever
reaching the interface, generated Confluence markup escaping everything that
came from data.

## What we learned

That the gap between the assignee view and the handling time view is not an
edge case. We expected a few percent. Across the measured instances, between 8
and 34 percent of work items are reassigned at least once, and in 4 to 15
percent the assignee is set at or after resolution. Those are the work items
where the dashboard and reality disagree, and they cluster in exactly the
processes worth worrying about.

That measuring your own assumptions is cheaper than defending them later. The
four design decisions we changed after the measurement would all have been
found by the first user, and by then they would have been in the data model.

That the hardest part of a risk product is not computing the risk. It is
refusing to report a number you cannot stand behind, while still being useful
to someone who wants a ranking.

## What's next for Vicari

**The handover document for a live process.** The button writes a real
Confluence page from the demonstration dataset. The live path needs the process
input rebuilt from the stored run, and that is the one part of the flow that is
not finished.

**A scheduled trigger**, so the computation runs overnight instead of on a
button press. The results are already cached in key value storage; what is
missing is the trigger that fills the cache without a person waiting for it.

**A Rovo action against live data.** The agent answers today from the bundled
dataset and says so in its first sentence. Pointing it at a stored live run is
a small step and deliberately not taken under time pressure.

**Teamwork Graph**, for cross tool signals. A person who never touches a work
item but answers every question about the process in chat is invisible to
Vicari today. This was specified, ticketed and then declined for this
submission rather than half built.

**Three more signal dimensions** that are designed and out of scope for the
hackathon build: mention concentration in comments, which finds the silent
expert no assignment statistic catches; approver concentration; and shadow
processes, where the real procedure lives in a spreadsheet attached to the work
item.

**Validation against real history.** Compute the score three months before a
known departure and check whether the processes that later caused pain were
ranked at the top. Until that is done, the model is well reasoned and
unproven, and those are different things.
