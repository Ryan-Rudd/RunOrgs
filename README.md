<picture>
  <img src="docs/media/cover.webp" width="100%" alt="RunOrgs — One desktop for your AI teams. Open source, on-demand agents, Apache 2.0.">
</picture>

<p align="center">
  <a href="#try-it-locally">Quick start</a> &nbsp;·&nbsp;
  <a href="#business-workspace">Business workspace</a> &nbsp;·&nbsp;
  <a href="#runorgs-intelligence">Intelligence</a> &nbsp;·&nbsp;
  <a href="#from-a-request-to-a-draft">Live walkthrough</a> &nbsp;·&nbsp;
  <a href="docs/computers.md">Employee computers</a> &nbsp;·&nbsp;
  <a href="docs/README.md">Desktop guide</a> &nbsp;·&nbsp;
  <a href="docs/self-hosting.md">Self-hosting</a> &nbsp;·&nbsp;
  <a href="docs/comparison.md">Compare tools</a> &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

**RunOrgs is an open-source desktop for supervising AI employees across companies.** Give your CEO an assignment, see who picks up each task, take control of a Linux desktop and check a draft against its source.

RunOrgs manages the organization. [Hermes](docs/hermes.md) runs employees on demand. A [direct local worker](docs/implementation/RUNTIMES.md) can also answer stateless requests through a verified local Ollama connection. Employees keep their identities between tasks. In our [local benchmark](docs/benchmarks.md), 100 idle employees needed **zero running Hermes processes**.

[![Eleanor delegates research to Robin and a dependent draft to Sam. Robin is waiting for the owner’s approval and Sam is blocked until the research is ready.](docs/media/hermes-delegation.webp)](docs/media/hermes-delegation.webp)

**Execution preview** · The Fieldwork Press screenshots follow a real local run with three Hermes employees at a fictional publisher. The desktop supports one owner and an optional [local reviewer page](docs/implementation/TEAM.md) for selected reports. Email delivery, purchases and cloud provisioning remain disabled. [See the current feature report](docs/implementation/CURRENT-STATUS.md).

## Try it locally

Install **Node.js 24**, npm and Git on a machine with a graphical desktop.

```sh
git clone https://github.com/Ryan-Rudd/RunOrgs.git
cd RunOrgs
npm ci
npm run doctor
npm run dev
```

### Start with a name and a goal

Choose **Get started**, name your business and describe what you want to do. Select **Create business** to open a supervised team and a draft plan. Spending stays off. You decide when to send the first assignment.

| Describe your business | Review the proposed team and plan |
| --- | --- |
| [![Boca Detail setup with a business name and a weekend detailing goal](docs/media/setup/business.png)](docs/media/setup/business.png) | [![Boca Detail founder plan with three employees and four milestones](docs/media/setup/plan.png)](docs/media/setup/plan.png) |

RunOrgs checks for Hermes in the background. If it needs setup, choose **Download and install** or **Create and connect later**. On macOS, you may need to approve Apple’s tools prompt. Model access is separate.

<details>
<summary>See the install prompt and optional setup paths</summary>

| When Hermes is missing | More options |
| --- | --- |
| [![Download and install Hermes or finish setup later](docs/media/setup/install.png)](docs/media/setup/install.png) | [![Optional founder interview, existing business, manual setup and deployment choices](docs/media/setup/options.png)](docs/media/setup/options.png) |

**More options** opens the guided interview, manual team setup and hosting choices. [Follow the local setup guide](docs/execution-report.md#run-it-locally) for a worked example with Ollama.

</details>

### Chat with an employee

Pick someone under **People** and type an assignment. The message box grows as you write. In a one-to-one chat, the employee’s name and avatar stay in the header. Group replies still identify each speaker.

[![A direct conversation with James Foster and the compact message box](docs/media/simple-chat.png)](docs/media/simple-chat.png)

- **Watch the work** with the monitor button in the header. Sign-in requests, approvals and files appear in the conversation.
- **Check a result** by opening **Activity** under the reply. Expand the computer actions or open **Task details** to see what happened.
- **Find a message** under **… → Search conversation**.

| Reply from a Hermes employee | The same reply with Activity open |
| --- | --- |
| [![James reports the title of the Example Domain page](docs/media/chat-reply.png)](docs/media/chat-reply.png) | [![Activity shows the task timeline and computer actions](docs/media/chat-activity.png)](docs/media/chat-activity.png) |

<details>
<summary>See a new chat, a narrow window and a longer draft</summary>

| Full workspace | New conversation |
| --- | --- |
| [![Fieldwork Press with James selected](docs/media/chat-start.png)](docs/media/chat-start.png) | [![Empty chat with James](docs/media/simple-empty.png)](docs/media/simple-empty.png) |

| Narrow chat | Expanded message box |
| --- | --- |
| [![Message controls below the draft in a narrow window](docs/media/simple-narrow.png)](docs/media/simple-narrow.png) | [![A multiline draft with the send button still visible](docs/media/simple-long.png)](docs/media/simple-long.png) |

The city meeting conversation uses sample messages. The Example Domain screenshots show a live desktop run with a local model.

</details>

### Pick a model in chat

Open an employee’s chat and click **Choose model** beside the message box. The picker groups available models by connection. If nothing is connected yet, choose an account to get started. You never need to type a model ID. Click **Verify and use model** to save it for that employee.

- **Switch models** by clicking the model name, picking another option and choosing **Use model**. Your draft stays in place. When ChatGPT is your only connection and the model supports reasoning effort, the slider opens first. Click the model name above the slider to see the full list.
- **Return to the team’s model** with **Use company default**. Other employees keep their own selections.
- **Already signed in with ChatGPT?** RunOrgs checks the saved Hermes session when you reopen the picker. If the chat bar still says **Choose model**, select a model for this employee. If the list fails to load, try **Refresh models** first.

| Select a model for one employee | Check the model before sending |
| --- | --- |
| [![Employee model picker with a local Ollama catalog](docs/media/setup/model.png)](docs/media/setup/model.png) | [![James’s chat bar showing the selected Qwen model and an unsent request](docs/media/setup/chat.png)](docs/media/setup/chat.png) |

To set a default for the team, open [**Organization settings → Provider and model → Change**](docs/implementation/runtime/company-model.png). [Learn how model selection and key storage work](docs/authentication.md#choose-a-model-for-one-employee).

**Prefer to explore first?** Choose **Explore a demo workspace → Enter demo workspace** for four simulated companies. No model, account or API key is required. [Try the spreadsheet and draft review](#explore-the-offline-demo).

## Give an employee a Linux computer

Describe the work when you hire someone. **Automatic** considers the applications, file types and computing capacity they need. You can review the recommendation, change the configuration or save a reusable company template. A computer starts when the employee needs it. Saved files, application settings and browser profiles stay in a private home between sessions.

[![Computers dashboard with four employees, a live desktop and host capacity](docs/media/workstation-dashboard.png)](docs/computers.md)

On the execution host, start Docker Desktop or Docker Engine with Linux containers. Build the images you want to offer. For example, this builds the business desktop, the TypeScript development variant and a small headless computer for structured data.

```sh
npm run workstation:build -- runorgs runorgs-development alpine
npm run workstation:verify -- runorgs runorgs-development alpine
```

### Give an employee a task and come back to the result

In a live company, turn on **Computers → Linux desktops → Allow Hermes desktop actions**. Open the employee’s chat, click **Supervised** beside the model and choose **Independent**. Leave the viewer closed if you like. Keep the execution host running and awake.

> Visit https://example.org/ in Firefox on your computer. Write the page title and the first sentence from the page in a new Writer document. Leave the document open.

Open the result directly from chat. RunOrgs checks the saved document by reopening a read-only copy. Independent mode lets eligible employees browse public sites and create new local drafts without asking at every step. Existing approval rules still apply. Private data, account access, screenshots and external actions have separate controls.

| Choose once in chat | Open the verified result |
| --- | --- |
| [![Work style menu in James’s chat](docs/media/independent-style.png)](docs/media/independent-style.png) | [![Verified Writer document opened from chat](docs/media/independent-document.png)](docs/media/independent-document.png) |

- **For the team**, set the company default under **Computer approvals**. To use two computers, name the employees and their separate assignments in a message to their manager. Each employee gets a separate task. If one has to wait, chat explains why.
- **For repeat work**, choose **Activity → Save as routine** after an eligible success. Check the procedure in **Business → Automation**, test it and approve the schedule. Set a time zone, a run limit and a budget in model turns. Pause the routine to prevent future launches.
- **For access**, choose **Supervised** to review public browsing and new drafts. **Independent** leaves required reviews and blocked operations in place. Existing workspaces keep their settings until you change them.

[![Two employees reporting independently verified results from separate computers](docs/media/independent-team.png)](docs/media/independent-team.png)

[What ran in the packaged app, how to repeat it and current limits](docs/implementation/INDEPENDENT.md)

### Automatic website access

Ask an employee to open a site. During an approved browser task, Firefox can load scripts, images and styles from other public HTTPS hosts automatically. You can choose **Always ask**, **Automatic** or **Blocked** for public browsing in **Computer approvals**. Private sign-in still requires approval.

**What gets access?** The listed sites limit where the employee can navigate and read. The temporary HTTPS connection is shared by all apps on that employee’s desktop. Company and employee restrictions still apply, including explicit offline mode. When the task ends or you return control, the desktop returns to its saved network policy. [How network rules work](docs/workstation-network.md)

| Instagram in employee Firefox | GitHub in employee Firefox |
| --- | --- |
| [![Instagram login page with external assets loaded](docs/media/employee-instagram.jpg)](docs/media/employee-instagram.jpg) | [![GitHub login page with external assets loaded](docs/media/employee-github.jpg)](docs/media/employee-github.jpg) |

Both public login pages loaded in fresh employee desktops without site-specific asset rules. These checks stopped before authentication.

### Watch an employee browse

In a live company, open **Computers → Linux desktops** and enable **Allow Hermes desktop actions**. A short research task lets you watch an employee use a graphical RunOrgs OS desktop.

> Go to Wikipedia on your computer, search for “Boca Raton, Florida,” open the article and click the History section. Tell me the year the city was incorporated. Leave the browser open there so I can check.

In **Supervised** mode, review **Browse in Firefox** and the listed sites before choosing **Allow once**. You can watch the search and inspect the source on the employee’s desktop. The configured model receives selected page text. Search terms also go to the website, so keep them public.

| [James’s Firefox window](docs/media/employee-firefox-history.png) | [His answer in chat](docs/media/employee-wikipedia-reply.png) |
| --- | --- |
| [![Firefox at the History heading of the Boca Raton article](docs/media/employee-firefox-history.png)](docs/media/employee-firefox-history.png) | [![James reports the incorporation date in RunOrgs](docs/media/employee-wikipedia-reply.png)](docs/media/employee-wikipedia-reply.png) |

In the packaged Mac app, James used Hermes 0.17.0 with a local Qwen model. He typed the search, opened the article, clicked **History** and reported **May 26, 1925**. Firefox stayed open for inspection while network access returned to the offline default. [Repeat the test](docs/computers.md#verify-interactive-work).

### Decide what the employee can access

| Approve the sites for one task | Review the exact image and destination |
| --- | --- |
| [![James requests permission to browse Wikipedia](docs/media/employee-browser-approval.png)](docs/media/employee-browser-approval.png) | [![Calculator showing 851 before sharing with the local model](docs/media/employee-screenshot-review.png)](docs/media/employee-screenshot-review.png) |

For a task without web access, ask the employee to calculate `37 × 23` in Calculator or create a new Writer document or Calc sheet. **Computer approvals** lets you set separate rules for public searches and new drafts. [See supported actions, limits and opt-in tests](docs/computers.md#interactive-desktop-work).

When an employee requests an app screenshot, check the preview and the model provider. **Share this screenshot** sends only that image. **Continue without screenshot** lets the employee use text alone. Login screens and private takeover stay out of screenshot sharing.

### Take over and hand work back

Open **Watch computer → Take control** to step in. Finish your edits, save your work and close any sensitive screens. **Close the computer panel** with the × or the monitor button in chat. RunOrgs returns control and the employee can continue the same task without a new message. If the handback fails, the panel stays open so you can retry.

If chat says **Waiting for you to return control**, choose **Review private session**. Take control if needed, then close the panel. If another window has control, finish there. Losing the connection or quitting the app can leave the computer paused.

### Sign in privately from chat

1. Ask the employee to open the login page and approve the address. The active chat opens private control automatically. If you switched away, choose **Take control privately**.
2. Check the site in Firefox. For a supported single-page login, enter your credentials in the private **Sign in** form beside chat. RunOrgs submits them once to the approved HTTPS site. **Keep passwords and codes out of chat messages.** Complete MFA, redirects or multi-page logins directly in Firefox.
3. Close sensitive screens, then close the panel to hand back control. To keep watching, choose **Return control** and confirm. If the employee needs to read the page, review **Allow signed-in text** separately. Eligible single-site tasks also offer **Return and share page text**. Confirm the active account and model destination before allowing private page content to go to that model for this task.

To avoid retyping a password, open **Vault → Logins → Computer access**. Grant one employee access to a specific login for a limited period. The optional automatic submission applies once per approved private sign-in task on a matching form. Check the account and finish any verification before closing the panel. [Review or revoke saved login access](docs/computers.md#reuse-a-saved-login).

| Private controls in chat | Permission to read after handoff |
| --- | --- |
| [![Empty private sign-in fields during the Example Domain test](docs/media/employee-private-sign-in.png)](docs/media/employee-private-sign-in.png) | [![Separate approval for reading page text after control returns](docs/media/employee-return-control.png)](docs/media/employee-return-control.png) |

In this packaged Mac test, closing the panel handed the same task back to James. After separate approval, Hermes read the Example Domain heading and the desktop returned to offline mode. The fields stayed empty throughout the test. [Review the sign-in safeguards and limitations](docs/computers.md#sign-in-and-return-control).

<details>
<summary>See hiring, desktop control, applications and resource management in the native app</summary>

| Choose a computer | Review the recommendation |
| --- | --- |
| [![Computer selection during appointment](docs/media/workstation-hiring.png)](docs/media/workstation-hiring.png) | [![Automatic recommendation for a marketing employee](docs/media/workstation-recommendation.png)](docs/media/workstation-recommendation.png) |
| **Advanced settings** | **Running desktop** |
| [![Advanced configuration](docs/media/workstation-advanced.png)](docs/media/workstation-advanced.png) | [![Live Linux guest](docs/media/workstation-running.png)](docs/media/workstation-running.png) |
| **Owner takeover** | **Applications** |
| [![Owner controlling a live desktop](docs/media/workstation-takeover.png)](docs/media/workstation-takeover.png) | [![Application inventory and controls](docs/media/workstation-applications.png)](docs/media/workstation-applications.png) |
| **Resource usage** | **Computer lifecycle** |
| [![Measured resource usage](docs/media/workstation-resources.png)](docs/media/workstation-resources.png) | [![Lifecycle and recent operations](docs/media/workstation-lifecycle.png)](docs/media/workstation-lifecycle.png) |
| **Hermes handoff approval** | **Writer document after restart** |
| [![Owner reviewing the researcher's spreadsheet before sharing](docs/media/workstation-hermes-handoff.png)](docs/media/workstation-hermes-handoff.png) | [![Recipient reopening the saved draft in Writer](docs/media/workstation-hermes-writer.png)](docs/media/workstation-hermes-writer.png) |

See the [TypeScript build](docs/media/workstation-build.png), [saved Calc edit](docs/media/workstation-saved-edit.png) and [Text Diff comparison](docs/media/workstation-text-diff.png) from the [employee software checks](docs/workstation-requests.md).

</details>

This preview uses shared-kernel Linux containers for trusted work. Guest networking starts offline. During permitted browser tasks, Firefox loads external assets automatically. The whole employee desktop shares temporary public HTTPS access within company and employee restrictions. Private sign-in input and the live screen stream stay out of model prompts. Sharing an app screenshot requires separate review of that image. Existing Debian 12 homes retain their environment until you apply a migration.

[Setup and security](docs/computers.md) · [Supported images](docs/workstation-images.md) · [Resource management](docs/workstation-resources.md) · [Network controls](docs/workstation-network.md) · [Recovery](docs/workstation-recovery.md) · [Tests and measurements](docs/implementation/WORKSTATIONS.md)

## Customize your team

Each person has an SVG avatar. Pick from six shapes, five expressions and eight colors, or shuffle all three. Open an employee’s **Settings**, click the pencil on their avatar, choose **Use avatar** and save. Edit yours under **Settings → Profile**.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/avatar-dark.webp">
    <img src="docs/media/avatar-light.webp" width="340" alt="Avatar editor showing the mint Bloom character and controls for shape, expression, color and shuffle.">
  </picture>
</p>

## Business workspace

Choose **Get started → More options → Start a new business** to turn an idea, available time and budget into a proposed team and its first assignments. Review the plan before any employee starts. For an existing company, open **Business** in the sidebar.

Start in **Today** to see what needs your attention. **Founder** puts the next assignment above the operating plan. Each milestone shows who owns it and where it stands. Select **Review assignment** to check the brief before authorizing work.

[![Cove Desk founder plan with an assignment for review and four operating milestones](docs/media/business/founder.png)](docs/implementation/FOUNDER.md)

| Track objectives and assignments | Investigate changes in profit |
|---|---|
| [![Projects with a selected objective and its assignments](docs/media/business/projects.png)](docs/media/business/projects.png) | [![Finance results with a margin diagnosis](docs/media/business/diagnosis.png)](docs/media/business/diagnosis.png) |

| To do this | Open |
|---|---|
| Find approvals, late work and blocked tasks across companies | [Today](docs/media/business/today.png) |
| Set measurable goals, assign work and inspect a manager’s review | [Projects](docs/implementation/PROJECTS.md) and [Board](docs/media/business/board.png) |
| Create a CRM with linked quotes, jobs, invoices and follow-ups | [Apps](docs/implementation/APPS.md) · [Screenshot](docs/media/business/apps.png) |
| Investigate lower margins, compare scenarios or set model limits | [Finance](docs/implementation/FINANCE.md) and [Scenarios](docs/media/business/scenarios.png) |
| Teach an allowlisted computer operation and try it with new data | [Automation](docs/implementation/AUTOMATION.md) · [Screenshot](docs/media/business/automation.png) |
| Trace an answer to the records behind it | [Records](docs/implementation/ASK.md) · [Screenshot](docs/media/business/ask.png) |

[![Three submitted employee reports in one project, with links to source work](docs/media/business/reports.png)](docs/implementation/PROJECTS.md)

The [seven-day exercise](docs/implementation/CHALLENGE.md) uses a fictional company, local workers and real public research. It includes an [offline callback demo](examples/cove-desk/README.md), unsent outreach, a critique and a revision. No one was contacted and no sales were made. [See the test evidence](docs/implementation/VERIFICATION.md) and [the model regressions](docs/implementation/BENCHMARKS.md) before relying on the output.

## RunOrgs Intelligence

Ask a live employee **“Should we lower our monthly subscription from $99 to $69?”** Open the assignment to see which methods the employee used, what the numbers support and what evidence is missing. Here the company would need **43.48% more paid customer-months** just to keep revenue level. Profitability also depends on costs.

- In **Intelligence**, record evidence, decisions and experiments. Approve a correction or preference for one conversation, employee, department or company.
- In an employee’s **Expertise** tab, choose relevant packs and playbooks. **Settings → Intelligence** controls context, evaluation and optional revision attempts.
- Ask a designer with file permission to build a local website. Inspect the responsive screenshots, review the file and save the HTML. The inquiry form saves a draft locally. Publication and lead delivery stay with you.
- Open **Assignment details** for the approaches considered, relevant examples, model settings and quality checks. The **Library** includes 23 sourced cases, 20 worked comparisons and 10 industry guides. Prompt changes must qualify in a local trial before the owner can activate them.

[![An actual RunOrgs desktop assignment with an inspected workshop website and a local download](docs/media/judgment/native/website-inspection.png)](docs/intelligence-revision.md)

[Try the local roofing draft](docs/media/judgment/B.html) · [See the exact button edit](docs/media/judgment/F-mobile.jpg) · [Compare a fresh site after feedback](docs/media/judgment/G2-desktop.jpg)

**What we measured.** Hermes and Chrome produced a working local website. The exact label edit and style change needed no model calls. On 24 new short tasks, [RunOrgs Bench](docs/runorgs-bench.md) recorded 16 strict passes for the base model and 13 for the full compiler. Passing the same length limit to the compiler in a [separate replay](docs/intelligence-revision.md#what-changed-when-the-compiler-saw-the-output-limit) brought it to 16 passes. The [earlier paired study](docs/intelligence-benchmark.md) had different results on a different task set. Review business claims before acting, especially when the model supplies numbers or describes buyer interest.

[Engineering report](docs/intelligence-revision.md) · [Setup](docs/intelligence.md#try-it-in-a-live-company) · [Employee runs and deliverables](docs/intelligence-revised-demonstrations.md) · [Prompt trials](docs/intelligence-optimization.md) · [Contribute a method](docs/intelligence-authoring.md)

## From a request to a draft

Here’s what we asked Eleanor, the CEO of Fieldwork Press, in the [desktop test](scripts/desktop-proof.mjs).

> Ask Robin to check https://example.org/ for guidance on using the domain in our handbook.
>
> Then have Sam draft a short email to documentation@example.invalid quoting one full sentence from that page. Leave the draft for my review.

**1. Review the destination.** Eleanor assigned both tasks in order. Robin requested access to the exact URL. Sam’s task waited for Robin’s research. Approving the read allowed one anonymous request for a public page.

**2. Inspect the source.** Under **Computers**, we opened Robin’s private Chrome reader and chose **Take control**. The employee received the page text. We could inspect the live view, return control and reopen the saved source in **Files**.

[![Owner controlling Robin’s live Chrome reader with the example.org text visible and Return control available](docs/media/hermes-live.webp)](docs/media/hermes-live.webp)

**3. Check the quote.** Sam quoted two sentences even though we asked for one. The test confirmed the quote came from the saved source and left the draft pending for review. Approving a draft saves it in **Files**. It cannot send mail.

<p align="center">
  <a href="docs/media/hermes-review.webp"><img width="48%" src="docs/media/hermes-review.webp" alt="Robin requests approval to read only https://example.org/"></a>
  <a href="docs/media/hermes-unsent.webp"><img width="48%" src="docs/media/hermes-unsent.webp" alt="Sam’s separate review shows the recipient, exact quote and disabled delivery"></a>
</p>

<details>
<summary><strong>See the activity history and what survived a restart</strong></summary>

The activity log shows Robin’s approved read, the file it produced and Sam’s request for review. After we quit and reopened the desktop, the three employee sessions, tasks, replies, source file and both approval states were intact. No workers were running.

[![Activity history for the research handoff, from the public read decision to the pending draft](docs/media/hermes-activity.webp)](docs/media/hermes-activity.webp)

[Repeat the test](docs/execution-report.md#repeat-the-acceptance-test) · [Reproduce the screenshots](docs/media/README.md#capture-a-live-hermes-run)

</details>

## Run work in the background

Different employees can work at the same time. RunOrgs defaults to four simultaneous workers on hosts with at least 16 GiB of memory and two on smaller hosts. Existing limits still apply. Each employee handles one active assignment at a time so tasks cannot compete for the same keyboard and mouse. If a computer stays paused after private control disconnects, open it and choose **Continue working** when you’re ready.

In **Settings → Execution**, set the number of simultaneous workers, cap daily attempts, schedule responsibilities or pause an organization. Here, all three identities are available, the worker is idle and the draft is waiting for a human decision.

[![Execution settings with three identities, zero of one workers busy, three attempts used, background operation and scheduling controls](docs/media/hermes-execution.webp)](docs/media/hermes-execution.webp)

| What you control | How it works |
| --- | --- |
| [Jobs and recovery](docs/architecture.md) | The coordinator keeps a SQLite queue, tracks dependencies and recovers interrupted jobs. Hermes handles model turns over Agent Client Protocol 1. |
| [Knowledge and permissions](docs/governance.md) | Approve versioned notes for an employee, department or company. Revoke access, review expiring requests or use emergency controls to stop work. |
| [Browser access](docs/browser-environments.md) | Inspect an approved public read in Chrome or [watch an employee search and follow article links in Firefox](docs/computers.md#interactive-desktop-work). You handle sign-in. |
| [Background operation](docs/self-hosting.md) | Keep the local service running after closing the window, or run `runorgsd` separately so work can continue after quitting the app. The host and provider must stay available. |
| [Usage and capacity](docs/benchmarks.md) | Inspect attempts and provider-reported token counts. Attempt limits do not guarantee a spending cap. |

The standalone service supports authenticated local connections and mutual TLS. We tested the remote connection on loopback. [Hosted providers and Codex sign-in](docs/compatibility.md) still need live account verification. [AWS support](docs/aws.md) covers local profile discovery and deployment planning. We haven’t verified an AWS account or provisioned a cloud browser.

## Explore the offline demo

StrideACI opens midway through a search for 25 prospects. This scripted workspace lets you practice editing a workbook and approving one item from a batch.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/workspace-dark.webp">
  <img src="docs/media/workspace-light.webp" width="100%" alt="StrideACI demo showing company tabs, Eleanor’s three delegations and James’s prospect workbook alongside the conversation.">
</picture>

1. Expand Eleanor’s delegations. James is building a prospect list, Sofia has drafted 11 emails and Marcus has reviewed the criteria.
2. Choose **Take control** on James’s computer, double-click **A3**, edit it and press Enter. **Return control** and check the change in **Files**.
3. Open **Approvals → Send 11 personalized outreach emails**. Deselect all, select Julian’s draft and choose **Approve 1**. Ten drafts stay pending.

[See the demo step by step](docs/README.md#take-over-a-sheet-and-review-one-draft) · [Light screenshot](docs/media/workspace-light.webp) · [Dark screenshot](docs/media/workspace-dark.webp)

## When to use RunOrgs

Choose RunOrgs when you want to follow an assignment from a CEO conversation to the employee’s browser and the final decision in one desktop. For coordinating existing agents, look at [Paperclip](https://github.com/paperclipai/paperclip). For building workflows in code, compare [CrewAI](https://docs.crewai.com/en/introduction) and [LangGraph](https://docs.langchain.com/oss/python/langgraph/overview). [Compare the same task across all four tools](docs/comparison.md).

## Build and contribute

The desktop uses Electron, React, TypeScript and SQLite. The browser preview uses a separate IndexedDB profile and runs the demo only. Live prompts and authorized context go to the selected model provider. Backups contain readable data.

[Build and test](docs/README.md) · [Configure providers](docs/authentication.md) · [Troubleshoot](docs/troubleshooting.md) · [Contribute](CONTRIBUTING.md) · [Report a vulnerability privately](SECURITY.md)

## Open source and hosting

RunOrgs is available under the [Apache License 2.0](LICENSE). You can use, modify, sell and host it under those terms. See the [distribution guide](docs/licensing.md) and [third-party notices](THIRD_PARTY_NOTICES.txt).

You can [self-host the coordinator](docs/self-hosting.md) today. An optional paid **RunOrgs Cloud** for managed workers, computers and backups is on the [roadmap](docs/cloud.md). There’s no hosted service to sign up for yet.
