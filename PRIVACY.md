# Privacy policy

**App:** Vicari
**Last updated:** 20 December 2026

## Short version

This version of Vicari does not read, transmit or store any personal data. It
does not read your Jira or Confluence content at all. It ships with a synthetic
demo dataset and displays that.

## What the app can access

**Nothing. Vicari requests no permissions at all.**

Its manifest declares no scopes and no external network egress. The Forge
platform enforces both: an app can only call what its manifest declares, so an
app that declares nothing can read nothing, write nothing and send nothing. You
can verify this in `manifest.yml` in the public repository, and on the consent
screen when you install it.

## What the app stores

Nothing, anywhere.

The demo dataset it displays is part of the app bundle. It is read from the
bundle at page load and never written to storage, which is why the app needs no
storage permission.

That dataset is synthetic. It was generated from statistical parameters, not
copied from any real instance. The people in it are opaque 64 character keys
derived from placeholder labels, and they correspond to no real person. The
processes, work items and timestamps are invented. A test checks that none of
those keys ever reaches the page.

## What the app sends anywhere

Nothing. There is no analytics, no telemetry, no error reporting to a third
party, and no outbound network call of any kind. Everything the app computes, it
computes inside the Forge runtime on Atlassian infrastructure.

## App logs

The Atlassian installation screen tells you that the app vendor uses app logs to
troubleshoot, and points you here for detail. Here it is.

**This app writes no log output of its own.** There is not a single logging call
in its source code, which you can check in the public repository.

The Forge platform itself records that an app function ran, and records errors
when one fails. Those records stay inside Atlassian's platform; nothing is sent
anywhere else. As the developer, I can view them through the Forge CLI while
troubleshooting.

As a site admin you control this. From admin.atlassian.com you can disable the
vendor's access to these logs, or view and download them yourself. Disabling
access does not affect how the app works.

## Personal data

None is processed, so there is nothing to retain, export or delete. Uninstalling
the app removes its storage.

## About future versions

A later version is intended to read work item history from your own instance, so
that the scores describe your processes rather than the demo dataset. That
version is not released, and this policy describes only what is released today.

When it is, the design already fixed for it is:

- People are identified by a pseudonym derived with HMAC-SHA256 from the Atlassian
  account ID and a salt generated per installation. The salt never leaves the
  installation, and the mapping is not reversible without it.
- No display names and no email addresses are stored.
- The app evaluates processes, not people. There is no per-person score and no
  per-person ranking, by design.

This policy will be updated before any version that reads instance data is
distributed.

## Contact

Questions about this app or this policy: https://github.com/rungemartin/legit-vicari/issues
