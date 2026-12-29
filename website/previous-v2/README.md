# RunOrgs / Follow the Paper

Static site with an original Blender camera sequence. The browser selects pre-rendered frames by scroll position. No runtime WebGL, remote fonts, embedded desktop runtime or third-party tracking. The review is a local replay. Only the source screenshots represent an actual RunOrgs session.

## Local preview

Use Node 24. From the website directory run `npm run build`, then `npm start`. Open http://127.0.0.1:4832. The build uses Node standard libraries. To edit, change index.html, the shared partials and public assets, then rebuild and refresh. Do not edit dist directly.

Click or drag the first sheet. Hover the three drawers or use the employee links. Click either sentence to strike it out. Open Computers for the recorded desktop. The Story link and chapter ticks jump to positions on a native scroll track. Reduced motion and data saver use static compositions.

## Verify

From a second shell in website, with the root repo npm dependencies installed and Chrome available, run `npm test`. Use `WEBKIT=1 node tools/check.mjs` for Playwright WebKit. WEBKIT_PATH can override the local executable. Run `node tools/replay.mjs` for pointer drag, hover states, forward/reverse playback, original panels, clipboard success and a video in ../qa/website/preview.webm. The resize checks save screenshots alongside it.

Local checks covered widths 320, 375, 390, 740 landscape, 768, 1024, 1280, 1440 and 1920. Three mobile Lighthouse runs on a locally served indexable build measured 100 performance, 100 accessibility and 100 SEO. Median LCP was 1.7 s, CLS 0, median transfer 333 KiB. The ordinary noindex preview scored 66 SEO. These are lab measurements during development. No field metrics, actual device tests or conversion results are available.

## Art

- Edit art/assignment.blend in Blender 5.3 or modify art/tray.py and regenerate. Frame 0 is the portrait, 20 the brief, 46 the exploded view, 68 review and 94 the ending. Drawer studies follow. The script uses macOS Arial, Arial Bold and Andale Mono for the tiny printed labels, with Blender's built-in fallback on other systems.
- The render script defaults to Blender.app. Set BLENDER to another executable if needed. Run in zsh or bash from website. These commands regenerate the Blender file and both WebP sizes from the source.

```sh
sh art/render.sh 1536 20 0 46 94
sh art/render.sh 704 3 {1..45} {51..93}
sh art/render.sh 800 4 {96..101} {104..109} {112..117}
node art/export.mjs
```

- Raw PNGs go to ../qa/website. Export uses sharp from the parent package. Regenerate the product UI crops from the reviewed docs/media originals with `sh tools/screens.sh` and cwebp. The R comes from ../public/symbol.svg. Instrument Sans variable is locally hosted under the included OFL. The share image uses the hero and can be regenerated from the running server with `node tools/share.mjs`. Rebuild after changing artwork.

## Public build

Serve only dist at the site root. Set SITE_ORIGIN to the verified public origin at build time to generate canonical links, sitemap, social image URLs and indexable robots rules. Without it the output stays noindex. Preview hosting and deployment are separate.

Rebuild on release changes. tools/releases.mjs reads the latest public GitHub release at build time and checks the platform, explicit architecture, URL, file size and availability. Confirm signing and installation separately before publishing any binaries. Missing or unverified assets leave only the source setup. The Run locally action opens that setup directly. No local artifacts are promoted.

If analytics is added, listen for runorgs-event on window. Its detail has a name and placement. Clicks and copies do not prove stars, downloads or installation. The review never sends the selected text.
