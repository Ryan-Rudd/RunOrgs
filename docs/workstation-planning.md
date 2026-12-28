# Choosing an employee computer

Leave **Automatic** selected and describe the work in **Role instructions**. Include required products by name. “Process CSV files in the background” can use a small, headless environment. “Build TypeScript websites” calls for a development image and a browser. “Run Excel VBA macros” needs a compatible, licensed installation outside the current Linux catalog.

Hiring records a preference. The host checks compatibility and capacity before a first launch. A computer being recommended does not mean its image is present, its applications are verified, or any accounts are connected. Already provisioned computers keep their saved configuration. Review changes before applying them.

## Profiles and environments

| Choice      | Starting preference                                                    |    Default storage |       Idle timeout |
| ----------- | ---------------------------------------------------------------------- | -----------------: | -----------------: |
| Automatic   | Select Fast, Balanced or Powerful from the work and available capacity |          Inherited |          Inherited |
| Fast        | 1 vCPU, 1,024 MiB                                                      |              5 GiB |          5 minutes |
| Balanced    | 2 vCPU, 2,048 MiB                                                      |             10 GiB |         10 minutes |
| Powerful    | 4 vCPU, 4,096 MiB                                                      |             20 GiB |         15 minutes |
| Specialized | Check the named requirement against supported providers                | Workload dependent | Workload dependent |
| Custom      | Owner-specified limits and applications                                |    Owner selection |    Owner selection |

These are configuration estimates. The scheduler admits work under the smaller applicable host and company limits. The planner can reduce an implicit preference within its range. Explicit allocations that cannot fit produce a blocker. Burst capacity requires separate permission. Storage is monitored, with no hard filesystem quota implied. **Always running** and **No desktop** are separate lifecycle choices.

| Environment        | Applications and constraints                                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| RunOrgs OS         | Debian 13 with a lightweight graphical desktop. Office and browser tools are included. Development, data and media use separately built layers. |
| Ubuntu             | Ubuntu 24.04 LTS desktop, with the same layer choices. Only catalog packages and verified image combinations are considered.                    |
| Alpine             | Headless Python and structured file processing. No desktop, graphical browser or glibc-only software.                                           |
| Existing Debian 12 | Preserves the original office desktop and browser. No new role images or guest networking.                                                      |

The data image includes development tools. A media image cannot currently be combined with a development layer. Desktop browser controls and a Playwright installation are different capabilities. Requiring Playwright, Microsoft Excel, Windows, macOS or GPU hardware does not grant access to a provider. Choose compatible software or supply an appropriate execution environment separately.

## How the decision works

1. The [preference reader](../src/workstations/planSettings.ts) validates version-independent owner selections. Legacy presets retain their explicit sizes. An invalid saved configuration blocks a plan until corrected.
2. [Requirements extraction](../src/workstations/planRequirements.ts) separates named software and constraints from inferred preferences. The role can suggest an everyday tool when task evidence is absent. An ambiguous brief normally starts at Balanced. The planner recognizes common English wording. For unfamiliar names, use an explicit line such as “Required software: HarborPro Desktop” or select the app in advanced settings.
3. [Compatibility checks](../src/workstations/planSelection.ts) compare the [environment registry](../src/workstations/environments.ts) and [application catalog](../src/workstations/catalog.ts), including architecture, dependencies, license flags, conflicting image layers, blocked packages and available image IDs. The UI can produce an unverified preview. An empty inspected image list is a blocker. Only the trusted host can supply installed image digests.
4. [Resource checks](../src/workstations/planResources.ts) apply CPU, memory and storage ceilings. An optional host cost policy needs both CPU and memory rates when a maximum hourly price is supplied. Unknown prices fail that check. The standard local host does not provide dollar estimates.
5. [Ranking](../src/workstations/plan.ts) weighs workload fit, optional tool coverage, graphical needs and efficiency. Trusted callers can supply startup measurements and ranking weights. Hard constraints apply first. The result includes version, revision, desired settings, resolved configuration, optional omissions, alternatives, rejection reasons and confidence. The confidence values are heuristics. Actual running state, app health and observed usage come separately from the host.

The live profile carries purpose, role instructions, success criteria and selected computer preferences. **Software and access requirements** accepts software names, file formats, public hostnames and integrations. Hostnames are treated only as destinations. Do not paste credentials or private URLs. The planning API also accepts structured project, recurring work and stack information from trusted callers. It does not read all company tasks, credentials or browsing history. Input text matching is limited. Check required software explicitly when a comparison, a conditional preference or a negation could be ambiguous.

### Optional advice from an approved hiring brief

A previously prepared hiring brief can include one machine-readable line in the role instructions. Review it before accepting the hire.

```text
Workstation suggestion: {"preferredProfile":"balanced","preferredApps":["writer"]}
```

The planner accepts only Fast, Balanced or Powerful identifiers in lower case and preferences for apps the brief already justifies. A valid hint can break close ties or favor a smaller computer for ambiguous work. It cannot set an image, install a new dependency, change permissions, raise a budget or override an owner selection. Invalid, extra or conflicting fields are ignored. The hiring path makes no additional model call. The optional programmatic advisor receives only capability IDs, supported app IDs, candidate profiles and workload intensity. It gets one attempt and a 1.5-second timeout. No live model or paid service was used to test that callback.

## Acceptance test 12

On December 28, 2026 the [planner suite](../src/workstations/plan.test.ts) passed all **42 tests**. Run it with `npx vitest run src/workstations/plan.test.ts`.

| Scenario                                     | Observed result                                                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Same title, different assignments            | TypeScript and website inspection selected Git, Node.js, npm and Firefox. Python and PostgreSQL work selected Python, virtual environments and the database client. |
| Different titles, identical assignments      | A concierge and an engineer preparing the same repair proposals received identical configurations.                                                                  |
| General duties with no concrete software     | Balanced, with missing information and reduced confidence.                                                                                                          |
| Content research, proposals and social media | Balanced, graphical browser, document editor and image tools. Account authorization remained separate.                                                              |
| Background structured files                  | Fast, headless Alpine and Python. A glibc dependency excluded Alpine.                                                                                               |
| Incompatible applications or hardware        | Unsupported paid and proprietary products, inaccessible architecture, GPU and conflicting layers produced blockers.                                                 |
| Overrides and limited hosts                  | Custom settings survived unchanged. The tests exercised 168 host/profile combinations and checked the min, preferred and peak bounds for every resolution.          |
| Missing or malformed AI advice               | Deterministic fallback, no retry. The stalled callback was aborted using a controlled test clock.                                                                   |

The tests used the actual planner and image manifests with synthetic employees, capacity inputs and image IDs. They establish decision behavior only. They did not measure model judgment or launch guests. See the separate [workstation measurements](workstation-benchmarks.md) for provider-level evidence.
