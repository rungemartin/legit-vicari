# Vicari: how to install and what to look at

Five minutes, two of them waiting for the install.

## What Vicari does

Vicari finds the service processes that only one person can actually run, and
ranks them by how much it would hurt if that person left.

It measures concentration from **how long each person held the work item**,
reconstructed from the changelog, not from who was the assignee when it closed.
Those two readings disagree more than you would expect, and that difference is
the whole point of the app.

## Install

1. Open the [installation link](https://developer.atlassian.com/console/install/b2e81e80-b141-4cec-a3ac-8a66ff3df0e5?signature=AYABeHJsh8fiCWf0CPhg%2Fl8IehUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBQfXg1d%2FeK1ZR2hNBHn2qIAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDF1IZhIqLPO1UW6C5QIBEIA77rN7tUJrJ9vOQ7K%2Fq97qeUCerMoaSTtDa7bStINErQDmrzt3E%2FVxcjvmV%2FhFbxyaEz%2FrHI9wFXnMjCgAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgENcxGqnt%2FeYJ2XgxYe3NHuAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMBgblo5hZvVkNLZ1eAgEQgDtqYAppa2LlQoRGh1Qs2vQ9BbHcpW2hlchHOtef4lOUpIsQacv4yrOxL29Xe8JigyrgR%2BEb4cUWxutmdwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAWi7n6KbaZZN9l8gzSw9U4YAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAz9gx65aSgNnj%2FAXDACARCAOwkMhgJ%2BNxBOeuhruQgoepjy97sx1y1h%2Ff2BdFBLIaIGVF%2FAVJk5dKc51CcLJ7VfJDTmOZld8waC8JEPAgAAAAAMAAAQAAAAAAAAAAAAAAAAACFxguEtTnkz3%2BLFV4%2FToAX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL%2BDlnKmV8P5pQwIVM5GL%2FTOmw4aHaicK3ycO7RBsTg0PgI%2BCsFGSkAN8iA7TWQ7aGprJHp%2BxH7Mn51FKalS9KwpLc%3D&product=jira)
2. Choose a site you administer. Jira is the only product needed.
3. Approve the permissions. The app asks for `storage:app` and nothing else:
   it reads no Jira data in this version. See "What this version does not do".
4. Open any Jira or Jira Service Management project and select
   **Knowledge risk** in the left sidebar.

That is the whole setup. No configuration, no admin page, nothing to switch on.

## What you will see, and why it is demo data

**This version always shows a bundled demo dataset. It never reads your
instance.** The page says so with a "Demo data" label in its header.

That is a deliberate decision, not an unfinished edge. The Jira Cloud REST API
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

**The two concentration columns.** `Database access and permissions` reads 25
percent by assignee and 90 percent by handling time. A dashboard that looks at
who closed the ticket sees nothing here. `Employee offboarding` is the extreme
case: 0 percent by assignee, 65 percent by handling time, because somebody
always closes it other than the person who did the work.

**The matrix.** Concentration across, coverage up, point size is criticality.
The dangerous quadrant is bottom right: one person, no safety net. Hollow points
stand on thin data, and say so rather than pretending to a precision they do not
have.

**`Audit evidence request` at the top, with three executions.** Rare processes
never get documented, because nobody feels the pain often enough, and they are
invisible in every volume dashboard. Vicari ranks them where they belong.

**The "Not scored" list below the table.** One process has no executions in the
window. It is kept out of the ranking on purpose: a score of zero would read as
"no risk", which is the most expensive mistake this kind of product can make.
Missing data is shown as missing, with the reason stated.

**`Password reset and account unlock` at 0.00**, with 130 executions and high
criticality. That zero is real: the process is fully covered. It is there to show
that a zero from measurement and a zero from ignorance are different things.

## What this version does not do

Said plainly, so you do not go looking:

- It does not read your Jira or Confluence data. Live data acquisition, the
  scheduled recomputation and the demo/live switch are designed but not built.
- There is no Confluence handover document yet, no Rovo agent and no Teamwork
  Graph integration.
- The matrix is a static image. Points are not clickable, and the process detail
  view is not built.
- The matrix uses fixed colours, so it does not follow Jira's dark theme.

## Reading or building the source

```
git clone https://github.com/rungemartin/legit-vicari
cd legit-vicari
npm install
npm test            # 129 tests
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
