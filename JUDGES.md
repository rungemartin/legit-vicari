# Vicari: how to install and what to look at

Five minutes, two of them waiting for the install.

## What Vicari does

Vicari finds the service processes that only one person can actually run, and
ranks them by how much it would hurt if that person left.

It measures concentration from **how long each person held the work item**,
not from who was the assignee when it closed. Those two readings disagree more
than you would expect, and that difference is the whole point of the app.

In a live instance those holding periods would be reconstructed from the Jira
changelog. That reader is built and tested, but it is not part of this release:
it needs a Jira read scope, and this version deliberately asks for none. In
this version the holding periods ship with the bundled dataset, already in the
shape the scoring functions take.

## Install

1. Open the [installation link](https://developer.atlassian.com/console/install/b2e81e80-b141-4cec-a3ac-8a66ff3df0e5?signature=AYABeEYZHOl5ti6EWE8OTuBYaBsAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBVqEIVraB%2BPAUzb0i5D3x0wAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNkEAfABQeSTQZqR3QIBEIA7Sg75AA6fNQDR0K8jpNDrGGwkFWc0EYEK%2Ft1vnLy1R7JIZprao9On0W7SVfbYoZRx8Sxj7GBayceC1icAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGPluEMs%2FN%2F8xsjnGQannc0AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMDN8kmII6iEHs%2F55AAgEQgDsGnS6Ie5g4dGIMmOo5WmG43ApAtP1GZOwWuNPfx3M34afXhYEzrI%2FXBSb3bL3yNeU4sKPSkGPth5u%2BVgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAWc86Remlh7yjcKMAaTZPbkAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxjMbiofCbZkuwHMnQCARCAO3WoOF7cDDQlrYUJaHjXgaCwGio%2Fs82FuXGuYr8YZbhDFYvT1MPPhKFAqKxVGxhWeMAa6rJdn5ubfr1%2FAgAAAAAMAAAQAAAAAAAAAAAAAAAAAOUfHRMVJhz5KDEY%2Fc6atbX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLJtDXig%2BdMZ2jTHIven%2B3dehqJc%2Bxh%2BnQ2G3xGSpyYhePDAn7rLB2r13jppXRRxPBFlHKj3VAXj2orw7b9%2F2LzkNY%3D&product=jira)
2. Choose a site you administer. Jira is the only product needed.
3. Approve the two permissions. Both are Confluence, both exist for one
   feature: when you press a button, the app writes a handover page into a
   space you choose. `read:space:confluence` lists the spaces you can write
   to, `write:page:confluence` creates the page. **There is no Jira scope, so
   the app cannot read your work items**, and no external network egress. Both
   calls run as you, not as the app, so it can only write where you could
   write yourself.
4. Open any Jira or Jira Service Management project and select
   **Knowledge risk** in the left sidebar.

That is the whole setup for the page itself. No configuration, no admin page,
nothing to switch on.

**To try the handover page, connect Confluence as well.** The app declares
Jira as required and Confluence as optional, so the install link above gives
you Jira in one click and the rest of the app works without Confluence. If you
want that one feature, install it on Confluence too from the same app in your
site's app management. Without it the handover opens as a preview and the
create button reports that it cannot reach Confluence.

## What you will see, and why it is demo data

**This version always shows a bundled demo dataset. It never reads your
instance.** The page says so with a "Demo data" label in its header.

Under that header sits a **Live mode** switch, visibly off and not operable.
It is there because it is the honest shape of the product: the scoring would not
change with live data, only where the numbers come from. It cannot be switched
on in this version for the same reason the install asked you for nothing. The
app declares no scopes, so there is no path by which it could read your Jira or
Confluence.

That the data is demo data is a deliberate decision, not an unfinished edge. The Jira Cloud REST API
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

- It does not read your Jira or Confluence data. Live data acquisition, the
  scheduled recomputation and the demo/live switch are designed but not built.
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
npm test            # 167 tests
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
