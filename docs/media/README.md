# RunOrgs artwork and screenshots

[Project home](../../README.md) · [Desktop guide](../README.md) · [Rendering script](../../scripts/docs-media.mjs)

The [cover](cover.webp) and [social card](social.png) use the project’s [R symbol](../../public/symbol.svg), Inter type and an original miniature office illustration. The office is editorial artwork. Every product view below it comes from the running demo.

## Reproduce the assets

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

## Illustration direction

The office was generated with OpenAI ImageGen. Use the checked-in image to reproduce the current cover. For a new illustration, work from this direction.

> Photograph a miniature modernist office model in a dark studio, elevated isometric view. Three brushed-metal desks with warm monitors, a ribbed glass conference room, one tree and three vivid chartreuse lamps. A slim lime line connects the desks along the graphite plinth. Show the entire model centered in a square, with a matte near-black background and crisp silver highlights. Leave out people, lettering, logos and interface elements.

Keep raw captures, personal profiles and unused variants out of commits. Check any new third-party asset terms before distribution.

## Live execution screenshot

[hermes-reader.png](hermes-reader.png) is a desktop capture from the [opt-in three-employee proof](../execution-report.md#repeat-the-acceptance-test). To refresh it, inspect the new run's `03-live.png` in the ignored QA directory. Use only that isolated fictional organization and public reader page. Exclude control tokens, profile paths, private messages and actual customer material. The existing demo workbook images illustrate the separate offline simulator.
