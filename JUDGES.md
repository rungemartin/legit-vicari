# Vicari: how to install and what to look at

Five minutes, two of them waiting for the install.

## What Vicari does

Vicari finds the service processes that only one person can actually run, and
ranks them by how much it would hurt if that person left.

It measures concentration from **how long each person held the work item**,
not from who was the assignee when it closed. Those two readings disagree more
than you would expect, and that difference is the whole point of the app.

Those holding periods are reconstructed from the Jira changelog. The app ships
with a demo dataset and reads your own instance when you ask it to, through the
same scoring code either way.

## Install

1. Open the [installation link](https://developer.atlassian.com/console/install/b2e81e80-b141-4cec-a3ac-8a66ff3df0e5?signature=AYABeC26ICGQZqRUdTLdBTg8wysAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBar9IN%2BIoTpHEDQZ66KcZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDL2WMWWr7RyDeJ%2BkkAIBEIA73WduRQ7qczqypsXlU%2FXe1w%2BsWXx%2BcrVPKtaeshDB%2FIiM%2BcfQmpG7hjC%2FQZVmLKHL2xWapQTzeu%2F%2FiyUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFXJ1cWDi2LV02Koq5EkvsMAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMIy58d9lSUNrnC%2BVDAgEQgDun1ZbhegfKxLI2SQMUXIG5oU5swZd%2B9DwBHnuuS1jBRUS%2BY%2Ff17U%2BMPYOigTcSdDpFJB%2BD14KuviVLYgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARRtOO4ElymIjkQs%2FoumbwYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwKLqcEFTZvRGIAsIcCARCAO0UNBZ4x8PHMO44NJXHxtV1E045diSbgXYNU%2FyiHTAw8yOCP2TJFuHdbg8HBw7hJtR1hTya0pW%2FCG5yaAgAAAAAMAAAQAAAAAAAAAAAAAAAAANTj7EmPzoMkQYUgGmjt3sX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLzstzHHzOJR%2FJaaTPqBnUPJtIPZp5n3mXivzZcjhBp%2Fe0cMzOszcADq%2BOtvrygBWOCZ6Ffxdk0xYsNkQvklTD4wpk%3D&product=jira&product=confluence)
2. Choose a site you administer. In the same dialog, leave **Confluence** ticked: Jira is what the app installs on, Confluence is an optional connection that unlocks the documentation search and the handover page. Unticking it installs a working app without those two.
3. Approve the five permissions. Each exists for one named feature, and
   `PRIVACY.md` lists them one by one: reading work items and their changelog
   from a project you open, reading pages in a knowledge base space you pick,
   listing spaces so you can pick one, writing a handover page when you press
   the button, and storing the computed result. There is **no external network
   egress**, and **nothing is read until you press a button**: no scheduled
   job, no read on page load.
4. Open any Jira or Jira Service Management project and select
   **Knowledge risk** in the left sidebar.

That is the whole setup for the page itself. No configuration, no admin page,
nothing to switch on.

**Confluence is the tick box in the install dialog**, not a second trip. The
app declares Jira as required and Confluence as optional, so it installs and
runs on a Jira-only site. With Confluence connected you also get the
documentation search and the handover page written into a space you choose.
Without it the handover opens as a preview only, and the create button says so
rather than failing.

## What you will see, and why it opens on demo data

The page opens on a bundled demo dataset and says so. A **Live mode** switch
sits under that line. Turn it on, pick a knowledge base space, press **Read
this instance**, and the app reads the last twelve months of the project you
are in.

Under a live reading the same line reports what the run actually did, for
example *43 work items over 1 page, grouped by request type, 232 pages scanned
for documentation*. That line is there so you can check the claim rather than
trust it.

**Read the demo data first.** On a fresh evaluation site a live reading will
be thin or empty, and that is not a defect. The Jira Cloud REST API
does not allow setting a work item's creation date, so twelve months of history
cannot be synthesised by creating issues. On a fresh evaluation site every
process would score zero and the app would look broken, which tells you nothing
about whether the idea works.

So the app ships with ten service processes, eight people and twelve months of
execution history. The distribution parameters behind that dataset were not
invented: they were measured across four service desks on three real Atlassian
instances, over fifty thousand work items, and the dataset is tested against
those measured corridors. The scoring code is identical to what would run
against live data; only the source of the executions differs.

## Agents do the work now, and that breaks the usual reading

This is the part worth your attention, because every tool in this category was
designed before agents closed tickets.

A knowledge risk tool asks who could leave. It assumes the people doing the
work are people. On a modern service desk a growing share of the executions
belongs to automation and to agents, and there are three ways to get that
wrong:

1. **Count the agent as a person.** The process then looks like a perfect
   single person dependency: one actor, hundred percent of the handling time.
   It is the worst kind of false alarm, because it points at somebody who is
   not there.
2. **Drop the agent's work.** The process loses most of its volume, its
   criticality falls, and it slides out of the ranking. A process that runs
   two hundred times a year becomes invisible because a machine ran it.
3. **Read automation as safety.** It is not. Nobody leaving does not mean
   nothing is at risk: when the automation breaks, the knowledge to run the
   process by hand may already be gone, and often the knowledge of what the
   automation does is itself held by one person.

Vicari takes the third reading seriously. App and agent accounts are removed
from the people in the concentration measure, so they never produce a phantom
key person. Their share is reported separately on the process, as an
`Automated 62%` badge. The risk does not disappear, it changes shape, and the
page says which shape.

**What that number is, and what it is not.** It measures held time, which is
possession and not effort. A work item parked on an agent accrues time without
work being done, exactly as a ticket sitting in a person's queue over a holiday
does. Read `Automation held 99%` as how long the work sat with automation, not
as how much automation did. It still matters: that share is the reason the
concentration column next to it may rest on very little, and the row says so
with its `Thin data` badge rather than presenting a confident number.

**And it shows its own assumption.** Which account types count as automation is
an assumption about Jira, not a fact Vicari owns. So each reading reports the
account types it actually saw and which of them it treated as machines, in the
line under the data source. If your site uses an account type Vicari does not
know, you see it sitting among the people rather than finding out later that a
number was wrong. That line is there for the same reason as the rest of this
app: a number you cannot check is not worth more than no number.

## What to look at

**The concentration column, and the dark mark on each bar.** The bar fills to
the share measured from handling time. The dark mark is where the assignee view
puts the same process. Where the two disagree, the row says so underneath.

`Database access and permissions` fills to 90 percent and carries the line
*Assignee view: 25 percent*. A dashboard that looks at who closed the ticket
sees almost nothing here. That gap is the whole point of the app, and it is
drawn rather than tabulated so you can see it in one pass down the column.

`Employee offboarding` is the extreme case, and it is worth reading carefully:
its bar fills to 65 percent and the line underneath reads *Never assigned*.
**No work item in this process was ever assigned to anyone**, so there is no
assignee view to compare against and no holding time to measure. The score falls
back to who appears in the changelog, and 65 percent is a share of that, not of
handling time. The bar carries no dark mark, because there is nothing to mark. The row says so: it carries a `Thin data`
badge, and the column is an indication rather than a measurement. This is the
fallback ladder doing its job rather than reporting a confident number.

**The matrix.** Concentration across, coverage up, point size is criticality.
The dangerous quadrant is bottom right: one person, no safety net. Each point
carries its rank, and the same marker sits beside its row in the table, so
colour and relative size carry over. Hollow points stand on thin data, and say
so rather than pretending to a precision they do not have.

**The documentation badge on every row.** Three states, not two: no documentation
found, documentation found by a link somebody set, and documentation found by
matching space and title. The third is a guess and says so. Claiming a document
that belongs to a different process would be worse than claiming none.

**`Audit evidence request` at the top, with three executions.** Rare processes
never get documented, because nobody feels the pain often enough, and they are
invisible in every volume dashboard. Vicari ranks them where they belong.

**The "Not scored" table below the ranking.** It has the same shape as the
ranking above it, and its row carries a cross instead of a point: the number
keeps counting, but there is no place in the matrix for a process nobody can
measure. One process has no executions in the window. It is kept out of the ranking on purpose: a score of zero would read as
"no risk", which is the most expensive mistake this kind of product can make.
Missing data is shown as missing, with the reason stated.

**The Vicari agent in Rovo chat.** Under the table there is a button that opens
Rovo chat with the app's own agent and the question *Which processes depend on
one person?* already asked. The agent answers from the same bundled dataset the
page shows, not from a second calculation, and it says so in its first sentence.
It names the missing safety checks per process and ends with the process that
could not be scored.

The button appears only if Rovo is active on your site. The app asks
`rovo.isEnabled()` and shows nothing where the answer is no, because a button
that leads nowhere is worse than none. If you do not see it, that is the
reason, and nothing else on the page depends on it. The agent needs no
permissions either: its action reads the bundled dataset, like the page.

**The handover button under the table.** It turns the top ranked process into a
document somebody can act on: why it was flagged, who is involved, what
documentation exists, what is missing and what to do about each gap. Names are
left blank on purpose. The app knows shares, not people.

**`Password reset and account unlock` at 0.00**, with 130 executions and high
criticality. That zero is real: the process is fully covered. It is there to show
that a zero from measurement and a zero from ignorance are different things.

## What this version does not do

Said plainly, so you do not go looking:

- The scheduled recomputation is designed but not built. A live reading
  happens when a person presses the button, and not otherwise.
- Three inputs to the coverage axis are not measurable from any tool: whether a
  deputy is named, whether the process is bound by an SLA or compliance, and
  what a failure would cost. They can be recorded per process, and each
  carries the date it was stated so that a stated value never looks like a
  measured one. Where they belong long term is an Assets object on the service,
  not the app's own storage.
- With Confluence connected, the handover document is written to a space you
  choose. Without it, it opens as a preview only.
- There is no Teamwork Graph integration. Reading or writing the graph needs
  scopes, and writing demo findings into a real graph would put invented data
  where search and Rovo would serve it as fact.
- The matrix is a static image. Points carry their rank and the same marker
  appears beside each table row, but the points themselves are not clickable.
  The process names in the table are: each opens a detail view that shows how
  that score is built and offers the handover page for it.
- The page is built for a desktop browser, roughly 1280 pixels and wider. The
  matrix is one image, so on a narrow window its labels shrink with it, and
  below about 768 pixels the table clips values. There are no breakpoints.

## Reading or building the source

```
git clone https://github.com/rungemartin/legit-vicari
cd legit-vicari
npm install
npm test            # 295 tests
npm run lint
npm run typecheck
```

Worth a look if you are judging the engineering:

- `src/scoring/` holds the scoring functions. They are pure: no network, no
  Jira, no `@forge/*` imports, which is what makes them testable without a site.
- `test/expected-values.mjs` is the expected-value oracle. It was written from
  the tickets **before** the implementations existed, by a different author, and
  every number in it is annotated with the ticket it comes from. It caught a real
  defect: an early version normalised each execution by assigned time, which gave
  full credit to whoever closed a work item that had been unassigned for 90
  percent of its life.
- `src/model/types.ts` is the only TypeScript file in the repository, on purpose.
  It is the contract between data acquisition, scoring and the UI.
- `README.md` explains how the two test layers differ and why.
