# Devpost: Vicari

Sicherungskopie der Devpost-Einreichung, Stand 30.11.2026.

Die massgebliche Fassung steht im Devpost-Formular. Diese Datei existiert, damit
der Text nicht nur dort liegt: er ist beim Anlegen eines neuen Projekts die
einzige Sache, die wirklich Arbeit war.

Zusammengesetzt aus dem Rohtext des Formularfelds und der gerenderten
Projektseite. Vor einem Wiedereinfuegen gegen das Original pruefen.

## Metadaten

- Titel: Vicari
- Hackathon: Codegeist 2026: Build with context. Ship with confidence.
- Status am 30.11.2026: Entwurf, 2 von 5 Schritten, 23 Tage bis zur Deadline
- Oeffentliche URL: https://devpost.com/software/understudy-p1iqv8 (traegt noch den alten Projektnamen)
- Built with: forge, atlassian, jira, confluence, typescript, react, rovo, node.js
- Try it out: https://github.com/rungemartin/legit-vicari
- Demo video: fehlt, Pflichtfeld
- Bildergalerie: leer

## Story

_Draft placeholder. This text will be rewritten before the final submission._

## Inspiration

Every team has a process that only one person can actually run. Nobody notices until that person leaves, and then a routine task turns into a week of archaeology. The knowledge was never lost, it was simply never counted.

Tooling for this problem exists for software teams: service catalogues, ownership scorecards, documentation drift detection. The teams with the worst exposure are the ones that write no code at all. Service desk, IT operations, HR, finance and legal run dozens of processes that live in exactly one head, and nothing in their tooling tells them which ones.

## What it does

Vicari scores every process in Jira Service Management on two axes.

**Concentration** measures how heavily execution depends on a single person. Not by counting who was the assignee when the work item closed, but by how much of each work item's lifetime a person actually held it, reconstructed from the changelog. The two readings differ more than you would expect, and that difference is the point.

**Coverage** measures protection through five checks: documentation exists, it has been reviewed in the last twelve months, it is actually executable (steps, responsibilities, required systems), a second person carried a meaningful share of the work, and a deputy is named.

Both are weighted by criticality: volume, SLA or compliance flag, and impact on failure. The result is a matrix where the dangerous quadrant is visible at a glance: one person, no safety net.

The surprise is usually a process that runs four times a year. Rare processes never get documented because nobody feels the pain often enough, and they are invisible in every volume dashboard. Vicari ranks them where they belong.

One click then turns the riskiest process into a handover document in Confluence: who is involved, what documentation exists, what is missing, and which work items are still open. The score is the diagnosis, the handover document is the treatment.

Vicari deliberately evaluates processes, not people. "This process is unprotected" is actionable. "This person is a risk" is a works council problem.

## How we built it

_Draft, subject to change during development._

- `jira:projectPage` with UI Kit for the matrix and the process detail view
- Scheduled trigger for the computation, with results cached in Forge KVS, because scoring thousands of work items and changelogs does not belong in a page load
- Jira REST as the app for work items and changelog history, Confluence REST for documentation metadata and links
- `rovo:agent` so a team lead can simply ask which processes are unprotected
- Teamwork Graph for cross-tool signals and for writing the risk finding back into the graph

## Challenges we ran into

_Draft._

The Jira Cloud REST API does not allow setting a work item creation date, so twelve months of history cannot be synthesised by creating issues. On a fresh evaluation instance every process would score zero and the product would look broken. The fix is a demo mode that reads a bundled dataset from Forge storage, while the scoring function itself stays identical in both modes.

The second challenge was that we did not trust our own model. So we measured it: four service desks across three real Atlassian instances, over fifty thousand work items. That changed four design decisions and confirmed four others.

## Accomplishments that we're proud of

_To be completed._

## What we learned

_To be completed._

## What's next for Vicari

_Draft._

Three signal dimensions are designed but out of scope for the hackathon build: mention concentration in comments, which finds the silent expert that no assignment statistic catches; approver concentration; and shadow processes, where the real procedure lives in a spreadsheet attached to the work item. Beyond that: validation against real history, by computing the score three months before a known departure and checking whether the processes that later caused pain were ranked at the top.
