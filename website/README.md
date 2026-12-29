# RunOrgs · A company of one

This directory contains the public site. The interactive office runs locally in the browser. It uses a fictional company, makes no model calls, and sends no outreach. The product tour preserves desktop captures from an earlier build. See the [desktop guide](../README.md) and [current capabilities](../docs/coverage.md) for the alpha.5 workflow. The site never needs access to the desktop's database or credentials.

## Local preview

Use Node 24. Install the repository dependencies with `npm ci` in the repository root if they are missing. The site shares TypeScript, Vite, Playwright and Sharp with the parent project.

```sh
cd website
npm ci
npm run build
npm start
```

Open [localhost on port 4832](http://localhost:4832/). The server reads the static files in `dist`. Rebuild and reload after changes. For hot reloading while editing the story, use `npm run dev` on port 4834. The build generates the supporting pages, so use port 4832 for a full tour.

- Scroll, use the lower prompt, press the left and right arrow keys, or pick a chapter in the menu. Escape closes a dialog or exits exploration. Sound is opt-in.
- Starting with the first employee, choose Explore to orbit, zoom, and inspect desks. Return to story keeps your place. The menu can reset the sample company.
- Deep links include [creation](http://localhost:4832/#creation), [first hire](http://localhost:4832/#employee), [assignment](http://localhost:4832/#assignment), [approvals](http://localhost:4832/#control), [night](http://localhost:4832/#autonomy) and [desktop](http://localhost:4832/#software).
- Decisions last for the current page session. A reload restores the scroll position and starts a new sample. Custom ideas and objectives use the scripted example. No prospect data is live.
- Use `?quality=low` to cap rendering cost or `?static` to test the poster fallback. Reduced motion and data-saving preferences select fixed chapter compositions.

## Production files

- `production/founder.blend` is the editable workstation. Run `blender -b --factory-startup --python-exit-code 1 -P production/founder.py` from this directory to regenerate the scene and `public/models/founder.glb` with Blender 5. This will replace any direct edits to the generated assets.
- `src/world.ts`, `src/camera.ts` and the office modules create the scene, lighting, furniture, staff and camera path. `mail.ts` animates handoffs. `reveal.ts` maps desk positions to the org chart.
- `src/main.ts` controls navigation, gestures, monitor projection and time. `demo.ts` manages the shared sample company. `sound.ts` synthesizes ambient effects using Web Audio.
- `tools/pages.mjs` builds the product, installation, open-source, cloud and policy pages. `tools/screens.sh` exports desktop screenshots from the repository's reviewed captures with cwebp. Font licenses ship in `public/fonts`.
- `previous-v2/` preserves the earlier assignment-tray site for reference. Only the active public directory and the built entry points are published.

## Release configuration

Serve only `dist` at the site root. No deployment runs from the build. Use the following build-time settings when appropriate.

| Setting | Behavior |
| --- | --- |
| `SITE_ORIGIN` | The final public origin enables canonical links, social images, sitemap and indexing. Preview builds default to noindex. |
| `RUNORGS_GITHUB_METADATA=1` | Show a dated GitHub star count on the open-source page when the public API verifies the repository and count. |
| `RUNORGS_WAITLIST_URL` | Public HTTPS endpoint accepting JSON via POST. If unset, the Cloud page states that signups are closed. |

The waitlist sends email, consent set to true, and source set to `runorgs-cloud`. The server should handle consent records, rate limits, deduplication and cross-origin requests. Return a JSON status of `pending`, `subscribed` or `already_subscribed`, or HTTP 409 for a duplicate. A successful HTTP response alone cannot trigger a signup confirmation. Keep private keys off the client.

The build checks public GitHub releases and exposes only verified platform-specific assets. Otherwise the installation guide offers the source workflow. Check signing and installation on the target devices before a binary release.

## Verification

With the built server running and Chrome installed, run these from `website`. Captures and local lab measurements go to `../qa/company`.

```sh
npm test
node tools/visual.mjs final 1440 900
node tools/visual.mjs phone 390 844
node tools/replay.mjs
node tools/resilience.mjs
```

To regenerate the fallback artwork and social preview from the live scene, run these commands and rebuild.

```sh
node tools/visual.mjs poster 1440 900 0 38 60 81 100
node tools/visual.mjs poster 600 1298 0
node tools/share.mjs
npm run build
```

The performance probe records a cold local load, sampled menu interactions and animation callbacks during forward and reverse scrolling. Phone dimensions, touch and pixel ratio are emulated on the desktop GPU. Verify real devices, field Web Vitals and conversion rates separately.
