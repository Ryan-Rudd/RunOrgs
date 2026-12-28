<picture>
  <img src="docs/media/cover.webp" width="100%" alt="RunOrgs — One desktop for your AI teams. Open source, on-demand agents, Apache 2.0.">
</picture>

<p align="center">
  <a href="#try-it-locally">Quick start</a> &nbsp;·&nbsp;
  <a href="docs/README.md">Desktop guide</a> &nbsp;·&nbsp;
  <a href="docs/comparison.md">Compare tools</a> &nbsp;·&nbsp;
  <a href="docs/cloud.md">Roadmap</a> &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

**RunOrgs is an open-source desktop for supervising AI employees across companies.** Give a CEO an assignment, see the work they delegate and review a draft against the source that informed it.

**Execution preview.** Choose Hermes to run real employees on demand or try the offline demo with scripted work. The [verified desktop workflow](docs/execution-report.md) used three Hermes employees, local inference, one approved public page and a pending draft. Email delivery, purchases and cloud provisioning are disabled.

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

For the live path, choose **Get started → Run locally**. Use the [tested Hermes installation](docs/authentication.md), select a provider and create a **Founding team**. With Ollama, use a local model with sufficient context such as `qwen3:4b-instruct` at 65,536 tokens. [See the exact launch and verification steps](docs/execution-report.md#run-it-locally).

For the offline tour, choose **Explore a demo workspace → Enter demo workspace**. Four fictional companies open in tabs. The illustrations and workbook below show this mode.

## Observe a real employee

After the owner approves a public URL, the service fetches the document without credentials and opens a restricted reader in a real Chrome profile. The owner can take the controls. The employee receives page text, without a signed-in session or general browser access.

[![RunOrgs showing the owner controlling Robin’s live Chromium reader during the desktop test](docs/media/hermes-reader.png)](docs/media/hermes-reader.png)

[How it works](docs/architecture.md) · [Browser controls](docs/browser-environments.md) · [Policy and approvals](docs/governance.md) · [Self-hosting](docs/self-hosting.md) · [Benchmarks](docs/benchmarks.md)

## Follow one decision

The StrideACI demo opens midway through a request to find 25 prospects and draft outreach. Eleanor has split the work across three teammates.

1. **Inspect the handoff.** Expand the delegations in Eleanor’s conversation. James is building a prospect list, Sofia has drafted 11 emails, and Marcus has reviewed the criteria.
2. **Take control.** In James’s computer, choose **Take control**, double-click cell **A3** and edit it. Press Enter, then **Return control**. The workbook in Files reflects your change.
3. **Approve just one.** Open **Approvals → Send 11 personalized outreach emails**. Deselect all, select Julian’s draft, read it and choose **Approve 1**. Ten drafts stay pending. The decision appears in the activity history.

[See the screens for each step](docs/README.md#take-over-a-sheet-and-review-one-draft) or try a new task in chat with **“Prepare a weekly report”**.

## When to use RunOrgs

Use RunOrgs when a person needs to follow an assignment across a reporting structure, inspect the source and decide whether work may proceed. Each employee keeps a private identity while idle. The coordinator creates a worker when a task becomes eligible.

For managing connected agents, look at [Paperclip](https://github.com/paperclipai/paperclip). For building the execution logic, compare [CrewAI](https://docs.crewai.com/en/introduction) and [LangGraph](https://docs.langchain.com/oss/python/langgraph/overview). [Read the practical differences](docs/comparison.md).

## Build and contribute

The desktop uses Electron, React, TypeScript and SQLite. The [browser preview](docs/README.md#run-locally) keeps a separate IndexedDB profile and supports demonstration work only. Live prompts go to the selected provider. Backups contain readable data.

| I want to… | Start here |
| --- | --- |
| Build, test or package the app | [Desktop guide](docs/README.md) |
| Understand storage and permissions | [Architecture](docs/architecture.md) and [troubleshooting](docs/troubleshooting.md) |
| Fix a bug or propose a workflow | [Contribution guide](CONTRIBUTING.md) |
| Report a vulnerability | [Private reporting](SECURITY.md) |

## Open source and hosting

RunOrgs is available under the [Apache License 2.0](LICENSE). You can use, modify, sell and host it under those terms. See [distribution guidance](docs/licensing.md) and [third-party notices](THIRD_PARTY_NOTICES.txt).

We’re exploring an optional paid **RunOrgs Cloud** for teams that want managed computers and work that continues when the desktop closes. There’s no hosted service to sign up for today. [Read the roadmap](docs/cloud.md).
