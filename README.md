<picture>
  <img src="docs/media/cover.webp" width="100%" alt="RunOrgs — One desktop for your AI teams. Open source, local simulation, Apache 2.0.">
</picture>

<p align="center">
  <a href="#try-it-locally">Quick start</a> &nbsp;·&nbsp;
  <a href="docs/README.md">Desktop guide</a> &nbsp;·&nbsp;
  <a href="docs/comparison.md">Compare tools</a> &nbsp;·&nbsp;
  <a href="docs/cloud.md">Roadmap</a> &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

**RunOrgs is a desktop app for supervising AI teams across companies.** Give a goal to a CEO, see who picked up each task, take over a teammate’s spreadsheet and decide which drafts to approve.

**v0.1.0 is a local simulation.** The workspace, file edits and approval history persist. Employees follow scripted workflows on simulated computers. The demo never calls a model, sends email or spends money.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/workspace-dark.webp">
  <img src="docs/media/workspace-light.webp" width="100%" alt="StrideACI demo with the company tabs, Eleanor’s three delegations and James’s prospect workbook open alongside the conversation.">
</picture>

<p align="center">
  Open full size &nbsp;·&nbsp; <a href="docs/media/workspace-dark.webp">Dark</a> &nbsp;·&nbsp; <a href="docs/media/workspace-light.webp">Light</a>
</p>

## Try it locally

Use **Node.js 24**, npm and a desktop session. The demo needs no account or API key.

```sh
git clone https://github.com/Ryan-Rudd/RunOrgs.git
cd RunOrgs
npm ci
npm run dev
```

Choose **Explore a demo workspace → Enter demo workspace**. Four companies open in tabs. The names, activity and business records illustrate the demo. They don’t represent customer deployments.

## Follow one decision

The StrideACI demo opens midway through a request to find 25 prospects and draft outreach. Eleanor has split the work across three teammates.

1. **Inspect the handoff.** Expand the delegations in Eleanor’s conversation. James is building a prospect list, Sofia has drafted 11 emails, and Marcus has reviewed the criteria.
2. **Take control.** In James’s computer, choose **Take control**, double-click cell **A3** and edit it. Press Enter, then **Return control**. The workbook in Files reflects your change.
3. **Approve just one.** Open **Approvals → Send 11 personalized outreach emails**. Deselect all, select Julian’s draft, read it and choose **Approve 1**. Ten drafts stay pending. The decision appears in the activity history.

[See the screens for each step](docs/README.md#take-over-a-sheet-and-review-one-draft) or try a new task in chat with **“Prepare a weekly report”**.

## When to use RunOrgs

Use RunOrgs to try the owner’s side of a workflow before connecting real services. The conversation, editable work and approval record sit in the same workspace. Switch companies to see how permissions and context change.

For managing connected agents, look at [Paperclip](https://github.com/paperclipai/paperclip). For building the execution logic, compare [CrewAI](https://docs.crewai.com/en/introduction) and [LangGraph](https://docs.langchain.com/oss/python/langgraph/overview). [Read the practical differences](docs/comparison.md).

## Build and contribute

The desktop app uses Electron, React, TypeScript and SQLite. The [browser preview](docs/README.md#run-locally) keeps a separate IndexedDB profile. Desktop provider tests can query real model catalogs. Workspace exports contain readable data, so keep them private.

| I want to… | Start here |
| --- | --- |
| Build, test or package the app | [Desktop guide](docs/README.md) |
| Understand storage and permissions | [Native architecture](electron/README.md) |
| Fix a bug or propose a workflow | [Contribution guide](CONTRIBUTING.md) |
| Report a vulnerability | [Private reporting](SECURITY.md) |

## Open source and hosting

RunOrgs is available under the [Apache License 2.0](LICENSE). You can use, modify, sell and host it under those terms. See [distribution guidance](docs/licensing.md) and [third-party notices](THIRD_PARTY_NOTICES.txt).

We’re exploring an optional paid **RunOrgs Cloud** for teams that want managed computers and work that continues when the desktop closes. There’s no hosted service to sign up for today. [Read the roadmap](docs/cloud.md).
