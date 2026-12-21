# Privacy policy

**App:** Vicari
**Last updated:** 21 December 2026

## Short version

Vicari does not read your Jira or Confluence content. It ships with a synthetic
demo dataset and displays that.

It asks for two Confluence permissions, and for one reason only: when you press
a button, it writes a handover page into a space you choose. It writes nothing
otherwise and reads nothing from your instance.

## What the app can access

Two Confluence permissions, both for the handover page:

- `read:space:confluence`, to list the spaces you can write to, so that you can
  pick one. A page needs a space, and a space is addressable only by its id.
- `write:page:confluence`, to create that page.

That is the whole list. **No Jira scope, so the app cannot read your work
items**, and no external network egress, so nothing can leave Atlassian's
infrastructure. The Forge platform enforces this: an app can only call what its
manifest declares. You can verify it in `manifest.yml` in the public repository,
and on the consent screen when you install it.

Both calls run as **you**, not as the app. Vicari can therefore only write where
you could write yourself, and the created page carries you as its author. Using
app permissions instead would have given it rights nobody granted it
individually.

Nothing happens without a person pressing a button and choosing a space. There
is no background job and no scheduled run in this version.

Confluence is optional. The app declares Jira as required and Confluence as
optional, so it installs on a Jira-only site and the handover page simply stays
a preview there.

## What the app stores

Nothing, anywhere.

The demo dataset it displays is part of the app bundle. It is read from the
bundle at page load and never written to storage, which is why the app needs no
storage permission.

The handover page is the one thing Vicari writes, and it goes into your
Confluence, not into the app. Vicari keeps no copy of it.

That dataset is synthetic. It was generated from statistical parameters, not
copied from any real instance. The people in it are opaque 64 character keys
derived from placeholder labels, and they correspond to no real person. The
processes, work items and timestamps are invented. A test checks that none of
those keys ever reaches the page.

## What the app sends anywhere

Nothing leaves Atlassian. There is no analytics, no telemetry, no error
reporting to a third party, and no egress to any host outside Atlassian: the
manifest declares none, and the platform enforces that. The only outbound call
of any kind is the one to Confluence described above, and it goes to your own
site.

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
