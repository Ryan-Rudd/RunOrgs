# Choosing an AI team tool

[Project home](../README.md) · [Try the demo](README.md#start-with-the-demo) · [Roadmap](cloud.md)

Suppose you want to find 25 potential customers, check the research and approve only one draft. The right starting point depends on which part you’re trying to solve.

| You want to… | Start with | What you work with |
| --- | --- | --- |
| Supervise work from a CEO assignment through a draft | [RunOrgs](../README.md) | Desktop chat, Hermes workers, a Chromium viewer and scoped decisions |
| Coordinate agents that already run | [Paperclip](https://github.com/paperclipai/paperclip) | Company goals, assigned work, agent adapters, budgets and review policies |
| Program a research and writing team | [CrewAI](https://docs.crewai.com/en/introduction) | Python agents, tasks, Crews and event-driven Flows |
| Specify exactly how an interrupted job resumes | [LangGraph](https://docs.langchain.com/oss/python/langgraph/overview) | State, nodes, transitions, checkpoints and interrupts |

## RunOrgs and Paperclip

[Paperclip](https://github.com/paperclipai/paperclip#readme) is the closest comparison. Organization charts, budgets, company boundaries and approvals are shared ideas. Paperclip connects to agent runtimes and tracks the work they perform. If you already have a coding agent and need to assign real issues, inspect runs and govern spending, start there.

RunOrgs gives the owner a desktop view of the CEO conversation, the researcher’s Chrome profile and the draft review. With [Hermes](hermes.md), the owner can authorize a public read, inspect the source and keep a draft for review. Delivery remains disabled. The offline demo also illustrates spreadsheet editing and batch approvals without model access.

[Inspect the handoff test](../tests/computer.e2e.ts) · [Inspect the approval test](../tests/operations.e2e.ts)

## RunOrgs and CrewAI

[CrewAI](https://docs.crewai.com/en/introduction) gives a developer building blocks for assigning roles and work. For this example a developer could implement the researcher and writer in a Crew, then use a Flow to handle results and trigger review. RunOrgs gives an owner a predefined review experience. Its [local workflows](../src/simulation/) are scripted and do not invoke CrewAI.

## RunOrgs and LangGraph

[LangGraph](https://docs.langchain.com/oss/python/langgraph/overview) gives developers control over long-running execution. For the outreach example, a graph could pause before delivery, preserve its state and [resume after a human decision](https://docs.langchain.com/oss/python/langgraph/interrupts). RunOrgs lets you inspect what that decision might look like in a company workspace. Its [decision logic](../src/operations/decision.ts) runs locally.

The examples describe how each project could fit the same task. They do not imply bundled integrations or results from a performance benchmark. Comparison reviewed December 2026 against the project documentation linked above and the RunOrgs 0.1.0 source.
