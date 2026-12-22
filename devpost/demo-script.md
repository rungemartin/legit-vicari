# Vicari demo video — screenplay

**Hard limit (checked 20 Dec 2026):** Codegeist 2026 requires a demo video **under 5 minutes**. Judges are not required to watch past five minutes. The video must be uploaded to **YouTube**, made **public**, show the project working, and must not use copyrighted music or third-party trademarks without permission. Source: [codegeist2026.devpost.com](https://codegeist2026.devpost.com) and the [official rules](https://codegeist2026.devpost.com/rules).

**Planned length:** **4:15** (255 seconds). That is 15% under the five-minute cap. Do not run past **4:30**.

**Language:** English.

> **Third pass, 21 Dec 2026, 12:50.** Since the last pass the app gained: a **detail view** on each process name, the **handover page written into Confluence** (not just a preview), a working **Live mode** that reads the instance, an **Automation held X%** badge for agent and app work, and a line that reports what each reading actually did. Shots 9b to 13 are new or rewritten. **The old instruction "do not mention Confluence" is gone: writing the page is now the ending of the film.** If the page looks different from what a shot describes, trust the page.

> **Fourth pass, 22 Dec 2026, 14:50.** Corrections against the shipped app. The claim that the app asks for **no Atlassian permissions** is gone: it asks for five, and Live mode works. The standalone handover button no longer exists, the button lives at the bottom of a process detail view. The agents shot moved **before** the handover as **9b** and runs on demo data (row 5, *Standard account provisioning*, **Automation held 80%**), because the old placement left the handover dialog open and closed at the same time. The "leave out of the video" list no longer forbids what shots 9b and 11 show.

**Speaker:** Martin Runge. Speak the lines; do not read them off the screen.

**Capture in Loom. Submit on YouTube.** Codegeist wants a public YouTube link. Record in Loom, edit there, download the file, upload it to YouTube as Public.

**Loom lets you cut.** Loading waits, the handover spinner, and pauses between sentences can come out in the edit. The **edited** length is what counts: stay under 4:30, planned 4:15.

**Preferred capture:** one Loom recording, then trim. If a line or a click fails, stop and start a new clip from the last clean shot. Stitch the clips in film order.

---

## What the first 30 seconds must show

Who closes a ticket is often not who handled it.

Two rows prove it:

- **Database access and permissions:** the bar fills to **90%**, the dark mark on it sits at **25%**, and the line underneath reads *Assignee view: 25%*.
- **Employee offboarding:** the bar fills to **65%** and the line underneath reads *Never assigned*. That row is marked **Thin data**.

Everything else in the video supports that finding, or it is cut.

---

## Before the first click

Do this with the recorder still off.

1. Use the demo Jira site only. Light theme. The matrix uses fixed colours and does not follow dark mode.
2. Open a project whose left sidebar shows **Knowledge risk**. No customer names, no other people’s names, no other sites in view.
   **Collapse the Jira sidebar before you record.** It lists your other projects by name, and those names go out on a public YouTube video.
3. Browser window wide enough that the **full 1200-pixel matrix** is visible, including point **1** on the far right and the label **One person, no safety net**. If that label is cut off, the window is too narrow. Matrix, prose and table now share one width: if they do not line up on your screen, the window is too narrow.
4. Zoom 100%. Hide the bookmarks bar. One tab only.
5. Open **Knowledge risk**. You may start Loom before the spinner finishes; trim that wait later. Confirm you see:
   - **Demo data**
   - `12 months to 2026-12-01, 10 processes, 9 scored, 1 without a score, computed <today>`
   - the **Live mode** switch, off, with *The scoring is the same either way. Only where the numbers come from differs.* under it
   - the sentence about handling time versus who closed the ticket
   - the matrix
6. Scroll once through the whole page so you know where these sit:
   - table row 1: **Audit evidence request** — Rare, No docs, 3 executions
   - table row 2: **Database access and permissions** — bar at 90%, *Assignee view: 25%*
   - table row 4: **Employee offboarding** — bar at 65%, *Never assigned*, Thin data
   - table row 9: **Password reset and account unlock** — 0.00, 130 executions, **five filled squares** under Safety checks
   - table row 1: **Audit evidence request** — **five empty squares** under Safety checks
   - table row 5: **Standard account provisioning** — badge **Automation held 80%**
   - **Not scored:** row **10** with a grey cross, **Physical access badge**
7. Click the process name **Audit evidence request** to open its detail view, confirm **Draft a handover page** sits at the bottom of it, close both. Then scroll back to the **top**.
8. Do Not Disturb on. Notifications off. Mic checked. No music.
9. Read the spoken lines once against a timer. If the read-through is over 4:20, use the cuts at the bottom before you record.
10. Loom ready: screen + mic, camera off unless you want a small face bubble. Cursor visible. Move the pointer slowly. Record at the highest quality your Loom plan allows.

**Recording order** matches film order if the take holds. If you split, use these clips, then stitch:

| Clip | Shots | Start ready | Stop when |
|---|---|---|---|
| A | 1–4 | Page at the top, loaded | Demo data lines finished |
| B | 5–9b | Matrix fully in frame | Automation badge line finished |
| C | 10–13 | Ranking visible, no dialog open | Closing lines finished, dialog closed |

If the handover click fails, re-record **clip C only**. Do not redo the opening.

---

## Shot list

Times are planned start–end. Durations include pointing and scrolling.

### 1 · 0:00–0:10 · 10s

**Ready:** Knowledge risk open, scrolled to the top. Demo data badge and the window line visible. Matrix just entering the frame.

**Screen:** Hold on the top of the page. Pointer rests near **Demo data**, then the window line.

**Say:**  
This is Vicari, on the Knowledge risk page in Jira. It ranks service processes by how exposed a team is when only one person can actually run them.

### 2 · 0:10–0:18 · 8s

**Ready:** Same view.

**Screen:** Pointer on the grey sentence above the matrix: *Concentration is measured from how long each person held the ticket, not from who closed it.* It sits below the Live mode block, not directly under the header.

**Say:**  
Vicari measures who held the work. Who closed the ticket is a different reading, and the page shows both.

### 3 · 0:18–0:32 · 14s

**Ready:** Table not yet fully in view.

**Screen:** Scroll until rows 2 and 4 are readable. On **Database access and permissions**, point at the bar: first the **90%** at its left, then the **dark mark** sitting partway along it, then the line underneath, *Assignee view: 25%*. Then **Employee offboarding**: the bar at **65%**, and the line underneath, *Never assigned*. Leave the **Thin data** lozenge visible; do not explain it yet.

**Say:**  
Database access and permissions: ninety percent of the handling time sits with one person. The dark mark is where the assignee view puts it, at twenty-five. Employee offboarding was never assigned to anyone at all. Who closes a ticket is often not who handled it.

*The gap between the bar and the mark is the finding. Let it sit on screen for a beat before you move on.*

*This is the finding. It must be on screen and spoken before 0:30. If the scroll is slow, start scrolling during shot 2.*

### 4 · 0:32–0:58 · 26s

**Ready:** Finding already shown.

**Screen:** Scroll back to the top. Pointer on the **Demo data** lozenge, then down to the **Live mode** switch. Leave it off here, you turn it on in shot 11b.

**Say:**  
The Demo data label is there on purpose, and so is this switch. The page opens on a bundled dataset, and the switch reads your own project instead. It opens on demo data because Jira’s API cannot set a creation date: twelve months of history cannot be built on a fresh site, every process would score zero, and the page would look broken. These distributions were measured on four service desks, three real instances, over fifty thousand work items.

*This is the strongest thirty seconds in the video for a security-minded judge. Do not rush it.*

### 5 · 0:58–1:22 · 24s

**Ready:** Top of page.

**Screen:** Scroll so the **whole matrix** is in frame. Point, in order: the horizontal axis label, the vertical **Coverage** axis, the red field and its label **One person, no safety net**, point **1**, then one hollow dashed point (**4** or **5**).

**Say:**  
Concentration runs left to right. Coverage runs bottom to top. Point size is criticality. Bottom right is the dangerous field: one person, no safety net. Each point carries its rank, and the same mark sits beside the row in the table. Hollow points stand on thin data.

### 6 · 1:22–1:44 · 22s

**Ready:** Matrix still visible, or just below it.

**Screen:** Scroll to table row 1. Point at the rank-1 mark, then **Audit evidence request**, then the **Rare** and **No docs** lozenges, then **3** under Executions, then the **five empty squares** under Safety checks.

**Say:**  
Number one is Audit evidence request. Three executions in twelve months. Rare, and no documentation. Five safety checks, none of them met: nothing is protecting this one. Rare processes never get written down, because they do not hurt often enough. And volume dashboards never show them.

### 7 · 1:44–1:56 · 12s

**Ready:** Still on the table.

**Screen:** Brief return to row 4, **Employee offboarding**. Point at **Thin data**. Do not linger.

**Say:**  
Employee offboarding is marked Thin data. Those tickets were never assigned to anyone, so the share comes from the changelog instead, and the row says so rather than printing a confident number.

### 8 · 1:56–2:14 · 18s

**Ready:** Table.

**Screen:** Scroll to row 9. Point at **Password reset and account unlock**, then **0.00**, then **130** executions, then criticality **0.85**, then the **five filled squares** under Safety checks. Then flick the pointer back up to row 1’s five empty squares and down again.

**Say:**  
Password reset and account unlock sits at zero point zero zero, with a hundred and thirty executions and high criticality. All five safety checks are met, so the risk is zero. That is the product’s whole argument: knowledge that is documented and shared is not dangerous, however critical it is. Compare the top row, where all five are empty.

*If you keep only one shot about the safety checks, keep this one. It shows the score is not simply criticality passed through.*

### 9 · 2:14–2:34 · 20s

**Ready:** Row 9 visible.

**Screen:** Scroll below the table to **Not scored**. Point at the row number **10** and its grey **cross**, then **Physical access badge**, then the reason: *No executions in this window, so there is nothing to measure yet.*

**Say:**  
Below the table, Not scored: Physical access badge. No executions in this window, so there is nothing to measure. It carries a cross instead of a point, because it has no place in the matrix. A zero from measurement and a blank from missing data are different things, and Vicari keeps them apart.

### 9b · agents and automation · 18s

**Ready:** Still on the table, still demo data. Row 5, **Standard account provisioning**, carries the badge **Automation held 80%** next to its Thin data and No docs lozenges.

**Screen:** Point at the **Automation held 80%** badge on row 5. Hover it for a beat so the tooltip shows, then move on.

**Say:**  
Agents close tickets now, and that breaks the usual reading. Count an agent as a person and the process looks like a perfect one person dependency, pointing at somebody who is not there. Drop its work and the process falls out of the ranking. Vicari takes agent and app accounts out of the people and reports their share separately. And it says held, not done: a ticket parked on an agent for three weeks is possession, not effort. The risk does not disappear, it changes shape. Nobody left, but nobody understands the automation either, and that is still knowledge risk.

**Why this shot exists:** it is the one thing in the film that only matters in 2026. Do not cut it for time; cut shot 12 instead.

**Optional, only if you want live data in the film:** turn **Live mode** on before this shot and point at the data source line instead, which names the account types it saw and how it treated them. It costs a loading wait and puts your real project names on screen. The demo row makes the same point with no risk.

### 10 · 2:34–2:46 · 12s

**Ready:** Not scored visible.

**Screen:** Scroll up to table row 1 and click the process name **Audit evidence request**. Its detail view opens. Scroll to the bottom of that dialog and press **Draft a handover page**. You may wait in silence until the handover dialog is fully drawn; cut that wait in Loom. Do not talk over a blank modal.

**Say:**  
The score is the diagnosis. This page is the treatment.

### 11 · 2:46–3:28 · 42s

**Ready:** The handover dialog is open on **Handover: Audit evidence request**. The process detail view sits behind it.

**Screen:** Scroll the dialog slowly through these sections, pointing as you name them:

1. **Why this process was flagged** — 100% of handling time, 3 executions, coverage 0%. The rare-process sentence.
2. **Who is involved** — the table with **fill in** under Name.
3. **Documentation that exists** — *None was found.*
4. **What is missing, and what to do about it** — the three actions.

Scroll to the footer. Pick a space in the selector, press **Create this page in Confluence**, and let the link appear.

**Say:**  
It drafts a handover for that process. Why it was flagged. Who is involved: the name column is empty on purpose. Vicari stores no names. It names the process, a person fills in who. Then what documentation exists, what is missing, and what to do about each gap. And then it writes that page into Confluence, as me, into a space I choose.

### 12 · 3:28–3:42 · 14s

**Ready:** Handover dialog closed, back on the ranking.

**Screen:** Close the dialog. Scroll back toward the table, rows 2 and 4 if they fit, otherwise the top of the ranking.

**Say:**  
Who closes a ticket is often not who handled it. Vicari ranks the processes that depend on one person, and turns the top finding into a page someone can act on.

### 13 · 3:42–3:50 · 8s

**Ready:** Page at rest, dialog closed.

**Screen:** Hold two seconds on the ranking, then stop the recording. No end card, no logo sting, no URL read-out.

**Say:**  
*(silence)*

**Planned end after the Loom edit: 3:50 to 4:15.** Raw footage may run longer. Trim spinner, dialog load, and dead air first. If the edit is still over 4:30, use the spoken cuts below.

---

## Spoken text only

**Read from here.** The `Say:` lines in the shot list carry the same content in a longer form. Where the two differ, this section wins.

This is Vicari, on the Knowledge risk page in Jira. It ranks service processes by how badly a team is exposed when only one person can run them.

Vicari measures who held the work. Who closed the ticket is a different thing, and the page shows both.

Database access and permissions: twenty-five percent by assignee, ninety percent by handling time. Employee offboarding: zero, and sixty-five. Who closes a ticket is often not who handled it.

The Demo data label is there on purpose. The page opens on a bundled dataset, and the switch next to it reads your own project instead. It opens on demo data because Jira's API will not let you set a creation date. So you cannot build twelve months of history on a new site. Every process would score zero, and the page would look broken. The numbers in this dataset come from four real service desks, three instances, more than fifty thousand work items.

Concentration runs left to right. Coverage runs bottom to top. Point size is criticality. Bottom right is the dangerous corner: one person, no safety net. Each point carries its rank, and the same mark sits next to the row in the table. Hollow points mean thin data.

Number one is Audit evidence request. Three executions in twelve months. Rare, and no documentation. Rare processes never get written down, because they do not hurt often enough. And volume dashboards never show them.

Employee offboarding is marked Thin data. Nobody was ever assigned, so the number comes from the change history instead. The row says so.

Password reset and account unlock sits at zero point zero zero, with a hundred and thirty executions and high criticality. That zero was measured. The process is covered.

Below the table, Not scored: Physical access badge. No executions in this window, so there is nothing to measure. A measured zero and a missing number are two different things. Vicari keeps them apart.

Agents close tickets now, and that breaks the usual reading. Count an agent as a person, and the process looks like it depends on one person who is not even there. Drop its work, and the process falls out of the ranking. Vicari takes agent and app accounts out of the people, and reports their share on its own. And it says held, not done. A ticket sitting on an agent for three weeks is not work, it is just parked. The risk does not go away, it changes shape. Nobody has left, but nobody understands the automation either, and that is still knowledge risk.

The score is the diagnosis. This page is the treatment.

It drafts a handover for that process. Why it was flagged. Who is involved: the name column is empty on purpose. Vicari stores no names. It names the process, a person fills in who. Then what documentation exists, what is missing, and what to do about each gap. And then it writes that page into Confluence, as me, into a space I choose.

Who closes a ticket is often not who handled it. Vicari ranks the processes that depend on one person, and turns the top finding into a page someone can act on.

---

## If the take runs long

Cut in this order. Each cut is a spoken sentence plus the matching pointer move.

1. **Shot 7, Thin data.** Drop: *Employee offboarding is marked Thin data. Those tickets were never assigned, so the share comes from the changelog, and the row says so.*  
   **Lost:** the on-screen proof that a thin reading is labelled as thin. The 0% / 65% finding in shot 3 stays.

2. **Shot 4, last sentence.** Drop: *The distributions in this dataset were measured on four service desks, three real instances, over fifty thousand work items.*  
   **Lost:** the reason a judge can trust the demo numbers. The Demo data admission stays; that one is not optional.

3. **Shot 10, framing line.** Drop: *The score is the diagnosis. This page is the treatment.* Click the button in silence, then continue with shot 11.  
   **Lost:** the one-line bridge from ranking to handover. The empty name column stays.

Do not cut the finding in the first 30 seconds, the Demo data admission, the two zeros, or the empty name column.

---

## Leave out of the video

- Feature lists, architecture, Forge modules, test counts.
- Rovo, Teamwork Graph, Forge modules, test counts. (Live data and the Confluence write are **in** the film: shots 9b and 11.)
- Real names, customer names, any instance other than the demo site.
- Superlatives, time-saved claims, invented quotes.
- Music.

## Loom edit, then YouTube

1. In Loom, cut every loading wait: page spinner, handover button spinner, empty dialog.
2. Cut pauses longer than about half a second between sentences. Leave a short beat after the finding and after the handover click.
3. If you recorded clips, stitch A → B → C. Check that each join lands on a still page, not mid-scroll.
4. Watch the edit once with sound. Confirm the finding is spoken before 0:30 **in the edited timeline**.
5. Confirm the edited duration is under 4:30, ideally about 4:15.
6. Download from Loom. Upload to YouTube as **Public**. Put that YouTube link on the Devpost form. A Loom share link does not meet the submission rule.
