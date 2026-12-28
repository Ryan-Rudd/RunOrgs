# RunOrgs artwork and screenshots

[Project home](../../README.md) · [Desktop guide](../README.md) · [Rendering script](../../scripts/docs-media.mjs)

The [cover](cover.webp) and [social card](social.png) use the project’s [R symbol](../../public/symbol.svg), Inter type and an original miniature office illustration. Fieldwork Press shows a live Electron session with a local model. StrideACI shows the offline demo.

## Capture the setup walkthrough

With the [local Ollama example](../execution-report.md#run-it-locally) running on port 18756 with both `qwen3:4b-instruct` and `qwen2.5:1.5b` available and a compatible Hermes installation available, run `npm run build` followed by `node scripts/setup-media.mjs`. Set `RUNORGS_TEST_HERMES` if the checkout is outside the default location.

The script uses two temporary profiles. The first points at a missing checkout to show the [installation prompt](setup/install.png). The second captures the [business form](setup/business.png), [additional options](setup/options.png), [founder plan](setup/plan.png), [employee model picker](setup/model.png) and [chat bar](setup/chat.png). It checks the local catalog and leaves the message unsent.

## Chat screenshots

The current model picker, unsent draft, work style and [new conversation](chat-start.png) show James in a temporary Fieldwork Press workspace. The [reply](chat-reply.png) and [expanded Activity](chat-activity.png) come from the same packaged Hermes run as the private sign-in and handback screenshots. To repeat that workflow, follow the [computer guide](../computers.md#sign-in-and-return-control) with `--resume-example --close-panel --capture-example`. The four `simple-*.png` layout examples use a browser preview and fictional messages.

## Capture the Business workspace

After building the desktop, run `node scripts/desktop-business.mjs` to create Cove Desk in a temporary profile. The walkthrough covers the [interview](business/interview.png), [founder plan](business/founder.png), [projects](business/projects.png), [apps](business/apps.png), [automation](business/automation.png), [board](business/board.png) and [records](business/ask.png). The [finance overview](business/finance.png) opens a read-only example for [profit analysis](business/diagnosis.png) and [scenarios](business/scenarios.png).

To refresh [submitted reports](business/reports.png) and [Today](business/today.png), set the local Hermes and Ollama variables below before running the same script. It waits for three local assignments to finish and checks that the decision survives a reload.

## Capture a live Hermes run

Follow the [local setup](../execution-report.md#run-it-locally) with Chrome, the pinned Hermes checkout and a dedicated loopback Ollama instance. From the repository root, adjust the checkout path and port to match your installation.

```sh
npm run build
export RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent"
export RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756
export RUNORGS_TEST_MODEL=qwen3:4b-instruct
npm run proof:desktop -- --approve-example-org --screenshots
```

The [desktop test](../../scripts/desktop-proof.mjs) creates an isolated fictional publisher. It allows one public read of `https://example.org/`, checks the quote against the saved text and leaves the draft pending for an invalid recipient domain. It restarts the desktop and checks the records again. Only use a local model. Its wording may vary.

After a passing run, review the lossless WebP files in `qa/desktop-proof-*/`. Copy only the reviewed images here, replacing the numeric prefix with `hermes-`. Keep the raw captures, logs and profiles private. Check for control tokens, profile paths and personal details before committing.

| Capture | Published view |
| --- | --- |
| `01-delegation.webp` | [CEO handoff and dependent task](hermes-delegation.webp) |
| `02-review.webp` | [Public URL approval](hermes-review.webp) |
| `03-live.webp` | [Owner control of the live reader](hermes-live.webp) |
| `04-unsent.webp` | [Draft awaiting review](hermes-unsent.webp) |
| `05-activity.webp` | [Activity history](hermes-activity.webp) |
| `06-execution.webp` | [Service and worker limits](hermes-execution.webp) |

## Reproduce the cover and demo screenshots

From the repository root, install dependencies with Node.js 24 and have Chrome available.

```sh
npm ci
npm run build
npm run docs:media
```

The script loads the checked-in [office illustration](office.webp) and renders the typography separately. It starts the production browser preview on loopback port 5201. It uses a clean profile per theme and a fixed demo clock. It edits the workbook, selects a single outreach draft and checks that ten remain after approval. No production workspace or provider credentials are required.

For a typography change alone, run `npm run docs:media -- --covers-only`. Check the small-size rendering in both themes and ensure every image has useful alt text. The social card is a 1280 × 640 PNG under 1 MB. [GitHub’s social preview setting](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview) is separate from committing the file.

| View | Dark | Light |
| --- | --- | --- |
| Company, conversation and computer | [Workspace](workspace-dark.webp) | [Workspace](workspace-light.webp) |
| Owner editing the prospect list | [Take control](control-dark.webp) | [Take control](control-light.webp) |
| One selected draft | [Review](review-dark.webp) | [Review](review-light.webp) |
| SVG character editor | [Avatar](avatar-dark.webp) | [Avatar](avatar-light.webp) |

## Illustration direction

The office was generated with OpenAI ImageGen. Use the checked-in image to reproduce the current cover. For a new illustration, work from this direction.

> Photograph a miniature modernist office model in a dark studio, elevated isometric view. Three brushed-metal desks with warm monitors, a ribbed glass conference room, one tree and three vivid chartreuse lamps. A slim lime line connects the desks along the graphite plinth. Show the entire model centered in a square, with a matte near-black background and crisp silver highlights. Leave out people, lettering, logos and interface elements.

Check any new third-party asset terms before distribution.

## Employee Linux desktop screenshots

Follow the [live acceptance instructions](../computers.md#repeat-the-checks) and the separate Files test. Inspect the generated screenshots and the local evidence report. The report must show a successful run with no cleanup failure. Check every image for credentials, identities, host paths and sensitive data. Use the disposable publisher company only.

The [media script](../../scripts/computer-media.mjs) verifies the selected acceptance screenshot hashes, then encodes them as lossless WebP. It takes the Files screenshot from the separate owner transfer test. Replace the example directory with the reviewed run’s directory.

```sh
node scripts/computer-media.mjs qa/computer-acceptance-9d00e6a8 --reviewed
```

Do not commit raw evidence directories, generated office files, guest home data or archives.
