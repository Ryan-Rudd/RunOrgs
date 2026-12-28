# Usefulness review

Run `node_modules/.bin/vitest run electron/intelligence/quality` from the repository root. The runtime imports only the evaluator and evidence checks. The pair runner grades each candidate independently, without labels or its alternative. A pair is distinguished when the useful answer attracts no flags and the weak one attracts at least one. A tie fails that test.

| Synthetic set | Distinguished on first run | Useful answers flagged | Distinguished on replay |
| --- | ---: | ---: | ---: |
| Development | 20/20 | 0 | 20/20 |
| Independently authored | 2/12 | 0 | 12/12 |

The initial independent misses included generic planning lists that repeated a noun from the request, unsupported claims of authorization, unsubstantiated outcomes and a qualitative answer to a numerical decision. The reviewer was revised after seeing those misses. Both sets are now regression fixtures. A fresh blind set is needed to estimate generalization. These counts measure the grader's behavior on synthetic writing, without measuring employee improvement or real-world business outcomes.

The English-language checks favor specific, actionable feedback and skip weak signals. Plain standard recommendations can pass. Timing and quantities in an experimental design can be proposed without claiming an actual result. A local reference can excuse a missing figure but cannot establish that the source supports the claim. Related figures, conflicting approvals for different matters, paraphrases, changed denominators and unstated assumptions can fool the checks. A receipt establishes an artifact exists. Separate tests have to establish its correctness and rendered appearance.

The design separates deterministic checks from subjective assessment as discussed in [Anthropic's guide to agent evaluation](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). The pair runner awards no points for length, a confound discussed in [Length-Controlled AlpacaEval](https://arxiv.org/abs/2404.04475).
