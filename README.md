# Vicari

**Knowledge Risk Score for Jira Service Management.** Vicari finds the service processes that depend on a single person, before that person goes on leave, changes teams or quits.

> Status: early development. Entry for Atlassian Codegeist 2026 (deadline 22 December 2026). The data model is in place, the scoring engine and UI are being built.

## The problem

Every service team has processes that only one person really knows. Nobody sees it in a dashboard, because the tickets get resolved. It becomes visible the week that person is gone. Vicari makes that risk measurable per process and turns it into a concrete handover action.

## How it works

The unit of assessment is the **JSM request type**. For each process Vicari computes:

```
KRS(process) = criticality x concentration x (1 - coverage)
```

| Factor | What it measures | Source |
|---|---|---|
| Concentration | Share of the top person in the work on this process, time weighted from the issue changelog, not from the final assignee | Jira changelog |
| Coverage | Five checks: documentation exists, reviewed within 12 months, executable, more than one executor, deputy named | Confluence, Jira |
| Criticality | Volume relative to the cohort, SLA or compliance relevance, impact on failure | Jira, configuration |

Design decisions worth knowing:

- **Top person share, not HHI.** "One person carries 83 percent of this process" is a sentence every manager understands, and it does not depend on team size. The Herfindahl index and the number of effective contributors are kept as secondary signals.
- **No false all clear.** When there is not enough data to compute concentration, the score is `null`, never `0`. Zero would mean "no risk", which is the most expensive mistake this product can make. Each result carries its data basis and a `degraded` flag.
- **Automation is reported separately.** App accounts are not counted as people. A process resolved mostly by automation shows up through `automationShare`, not as a one person monopoly.
- **The output is an action, not a number.** For a risky process Vicari generates a handover page in Confluence.

## Privacy

The scoring layer never sees names or Atlassian account IDs. People are represented by an `ActorId`: an HMAC-SHA256 of the account ID with a salt that is generated once per installation and stored in Forge storage. No reverse mapping is stored, so stored scores cannot be read back into names. This is pseudonymisation, not anonymisation: whoever holds both the salt and the list of account IDs could recompute the keys, and only the app runtime has the salt. The UI shows anonymised statements such as "one person carries 80 percent of the handling time".

## Architecture

- **Forge app**, UI Kit, module `jira:projectPage`.
- **Scheduled trigger** computes the scores. Walking issues and changelogs does not fit into the runtime limits of a page request.
- **Forge KVS** stores results and the installation salt. The project page only reads.
- **Demo mode and live mode.** Demo mode uses a synthetic dataset whose distributions are derived from aggregated parameters of real service desks, so the demo looks like real data without containing any.
- **Pure scoring functions.** Everything that needs network access (finding docs, judging executability, filtering app accounts) happens in data acquisition. The scoring functions only take the typed input and are testable without Jira.

## Repository layout

```
manifest.yml              Forge manifest (jira:projectPage, resolver)
src/model/types.ts        Data model: the contract between data, scoring and UI
src/frontend/index.jsx    UI Kit frontend
src/resolvers/index.js    Resolver functions
src/index.js              Function entry point
```

`src/model/types.ts` is a contract. Change it deliberately and with a ticket, every other part of the app builds on it.

## Development

Prerequisites: Node.js 24 (the Forge runtime is `nodejs24.x`), the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/), and a Jira Cloud site with Jira Service Management for testing.

```sh
npm install
npm run lint                 # JavaScript and JSX
npm run typecheck            # the data model contract, no output files
forge deploy -e development
forge install -e development # first time only, choose your site and Jira
forge tunnel                 # local development against the installed app
```

## Dependency audit

`npm audit` reports findings in packages this project does not depend on directly. They come in through `@forge/react`, `@forge/bridge` and `eslint`. The state and the reasoning:

- **Fixed by an override.** `prosemirror-view` is held at `^1.44.0` through the `overrides` block in `package.json`. It arrives via `@atlaskit/forge-react-types` and the version Atlassian pins is below the patched `1.42.3`. The override stays inside the same major, so it carries no API risk, and it clears every high severity finding in the Atlaskit chain.
- **Left alone on purpose.** `glob`, `minimatch` and `markdown-it` inside `@forge/manifest`, a transitive dependency of `@forge/bridge`. Fixing them would mean overriding Atlassian's internal packages across major versions, and the result cannot be validated short of a full deploy. These are denial of service and traversal findings in build time tooling, not in anything the app exposes. Atlassian owns this chain.
- **Dev only.** `js-yaml` and `flatted` come from `eslint` 8, which is end of life. The real fix is eslint 9 with flat config. Not worth doing before the Codegeist deadline; nothing here is shipped.

Do not run `npm audit fix --force` to make the report quieter. What npm proposes is a downgrade of `@forge/react` to an older major.

## Roadmap

1. Scoring engine: concentration, coverage, criticality, tested against the demo dataset
2. App surfaces: risk matrix and process detail view
3. Live data: Jira and Confluence REST, scheduled computation, KVS
4. Handover output: Confluence page generated from a process finding
5. Bonus: Rovo agent and Teamwork Graph integration

## License

Not decided yet. The `MIT` entry in `package.json` comes from the Forge template.
