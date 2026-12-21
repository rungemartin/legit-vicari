# Privacy policy

**App:** Vicari
**Last updated:** 21 December 2026

## Short version

Vicari reads work items from a Jira project and pages from a Confluence space
you choose, computes a risk score per service process, and stores that score.
It does this only when a person presses a button.

It stores no names, no email addresses and no account ids. People appear in the
model as irreversible pseudonyms, and the app evaluates processes, not people.

Nothing leaves Atlassian's infrastructure.

## What the app can access

Five permissions. Each one exists for a named feature, and the app does nothing
with it outside that feature.

| Permission | What it is for |
| --- | --- |
| `read:jira-work` | Read work items of the selected project over the last twelve months, with their changelog. The changelog is the point: concentration is measured from how long each person held the item, and that is reconstructed from assignee changes. |
| `read:page:confluence` | Read page titles, labels and last-modified dates in the one space you pick as your knowledge base, to find which pages document which process. |
| `read:space:confluence` | List the spaces you can see, so that you can pick one. A space is addressable only by its id. |
| `write:page:confluence` | Create a handover page in a space you pick, when you press the button that creates it. |
| `storage:app` | Store the computed result per project, so the page shows a reading instead of recomputing on every visit. |

There is **no external network egress**. The manifest declares none, and the
Forge platform enforces that: an app can only call what its manifest declares.
You can verify this in `manifest.yml` in the public repository, and on the
consent screen when you install.

Confluence is optional. The app declares Jira as required and Confluence as
optional, so it installs on a Jira-only site. The documentation axis and the
handover page are the parts that then stay unavailable, and the app says so
rather than reporting zero coverage.

## When the app reads anything

Only when a person presses **Read this instance**, and only for the project
whose page they are on.

There is no scheduled job, no background trigger and no read on page load. If
nobody presses the button, the app reads nothing, ever. The page then shows the
bundled demo dataset, which is part of the app and touches no instance data.

## How people are handled

The app measures how work concentrates on individuals, so it has to tell them
apart. It does that without knowing who they are.

- An Atlassian account id is turned into an opaque key with HMAC-SHA256 and a
  salt generated once per installation. The salt is stored as a secret in the
  app's own storage and never leaves the installation. Without it the mapping
  cannot be reversed.
- **No display names and no email addresses are stored anywhere**, and none
  reach the scoring layer or the page. A test asserts that no account id, name
  or address survives data acquisition.
- There is no per-person score and no per-person ranking, by design. The
  handover page names the process and leaves a column for a human to fill in
  the names.
- App and bot accounts are removed from the people in the model and reported
  separately as an automation share. An automated process would otherwise look
  like a perfect single-person dependency.

## What the app stores

Per project: the computed score and signal breakdown for each service process,
the measurement window, and the time of the computation. Plus, if you record
them, three judgements that no tool holds: whether a deputy is named, whether
the process is bound by an SLA or compliance, and what a failure would cost.
Each carries the date it was stated and the pseudonymous key of whoever stated
it.

Nothing else. No work item contents, no page contents, no people.

The handover page is written into your Confluence, not into the app, and the
app keeps no copy.

Uninstalling the app removes its storage.

## What the app sends anywhere

Nothing leaves Atlassian. There is no analytics, no telemetry and no error
reporting to a third party. Every call goes to your own site's Jira or
Confluence, and everything the app computes, it computes inside the Forge
runtime on Atlassian infrastructure.

## Whose eyes the app reads with

Deliberately two different answers, for two different reasons.

- **Confluence is read as you.** A knowledge base can hold spaces not everyone
  may see. Reading as the app would let a coverage number reflect pages the
  person looking at it cannot open, and that number would leak what it is not
  allowed to show.
- **Jira is read as the app**, because a future scheduled recomputation has no
  signed-in person. That shifts the authorization duty onto the app, so before
  any such read it checks, as the signed-in person, that they may view the
  project at all. If they may not, nothing is read.
- **The handover page is written as you**, so the app can only write where you
  could write yourself, and the page carries you as its author.

## App logs

The Atlassian installation screen tells you that the app vendor uses app logs
to troubleshoot, and points you here for detail. Here it is.

**This app writes no log output of its own.** There is not a single logging
call in its source code, which you can check in the public repository.

The Forge platform itself records that an app function ran, and records errors
when one fails. Those records stay inside Atlassian's platform. As the
developer, I can view them through the Forge CLI while troubleshooting.

As a site admin you control this. From admin.atlassian.com you can disable the
vendor's access to these logs, or view and download them yourself. Disabling
access does not affect how the app works.

## Contact

Questions about this app or this policy:
https://github.com/rungemartin/legit-vicari/issues
