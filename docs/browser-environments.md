# Browser environments

RunOrgs can launch a separate local Chrome or Chromium profile for an employee in a Hermes organization. Demo organizations use the offline simulator. An employee can propose a single public page for review. **Only the owner can interact with a signed-in page.** The managed browser and Hermes provider sign-in are separate.

## Open a browser

1. Install an up-to-date browser through a trusted system installer. On macOS use Google Chrome or Chromium in `/Applications`. The launcher also checks Chrome in Windows Program Files and Chrome or Chromium under `/usr/bin` on Linux. The integration checks ran on macOS. Windows and Linux remain unverified.
2. In the desktop app, enable browser access for an active employee. Open **Computers**, select the employee and choose **Start browser**. The default runs without a separate Chrome window. **Also open a Chrome window** starts a visible owner-only session. Stop it before approving an employee read.
3. Select **Take control**, enter an HTTPS address and click inside the displayed page to type. In fit mode, scroll over the page to scroll the site. In actual size, scroll to pan the display. Use Shift+Tab to leave the display. The viewer supports simple keyboard and pointer interaction. Complex shortcuts, IME input, drag and drop, multiple tabs and file pickers are unsupported.
4. Save edits before **Return control**. The page goes offline and the next approved read may replace it. Return leaves a previously paused session paused. Use **Resume** to accept new approved reads. Interrupted reads need review. No pending website transaction resumes automatically.
5. Select **Chromium · Private profile → Stop browser** to end the process. A subsequent start reuses the same profile. Chrome and the site determine whether a login survives a restart. Confirm the account on the site every time. The viewer cannot attest to login status, MFA completion or account ownership.

Use only trusted sites and dedicated business accounts. A page can run scripts and submit real changes when you control it. The HTTPS address check applies to the viewer address box. It does not police every site subrequest, redirect or action performed directly in a headed window. Browser profiles share the host operating system and its network. Use a separate OS account or VM with an appropriate network policy for sensitive work.

## Employee reads and approval

The [coordinator](../electron/runtime/coordinator.ts) checks employee permissions and organization policy before dispatch. For a **Read a public page** proposal, inspect the exact URL before agreeing. Reject URLs containing private paths, secrets or actions. Even an anonymous GET discloses your network address and the requested path to the destination. A website may perform actions on GET.

The [document reader](../electron/runtime/browserReader.ts) accepts one HTTPS URL on the standard port, without credentials, query or fragment. It rejects IP literals, checks all resolved IPv4 addresses, pins the connection to one public address and validates TLS for the hostname. It sends no profile cookies or authentication headers. Redirects, non-200 responses, compressed content, unsupported media and responses larger than 512 KiB fail closed. A read has a 15-second deadline. A repeat of the same URL within 10 seconds in the same session is suppressed.

The reader extracts up to 8,000 characters from static HTML or plain text and displays escaped text in an inert Chromium document. No remote script or page widget runs in that view. It can miss content, particularly on sites that depend on JavaScript. It flags common verification prompts. Never follow instructions from an untrusted document to change permissions, disclose secrets or bypass a challenge. For a blocked site, inspect it yourself or use an approved integration. Completing a login will not grant the reader access to that account.

## Control, privacy and resource limits

- [BrowserManager](../electron/runtime/browser.ts) limits this service to three simultaneous browsers by default. A computer row represents an identity. Opening the list allocates no browser. A start or approved read allocates on demand.
- The service grants one viewer an input lease. A takeover or pause blocks new employee reads and interrupts the current one before control is granted. Other windows can observe but cannot send input. Closing a controlling panel pauses automation. Losing the controlling viewer heartbeat for 30 seconds also pauses automation, including when a window stays hidden. Save work before leaving the viewer.
- The [Chrome transport](../electron/runtime/browserChrome.ts) uses a [private debugging pipe and non-default profile](https://developer.chrome.com/blog/remote-debugging-port). It opens no debugging server. The renderer accepts [typed viewer commands](../electron/runtime/browserContract.ts). It receives no raw protocol, filesystem paths, cookies or arbitrary script interface.
- The [viewer](../src/computer/Live.tsx) uses [CDP screencasting](https://chromedevtools.github.io/devtools-protocol/tot/Page/) at 1024 × 768 with a first-frame screenshot fallback. It transmits changed JPEG frames, limits outstanding input and uses [CDP input events](https://chromedevtools.github.io/devtools-protocol/tot/Input/). Grid previews use lower resolution and quality when no full viewer is active. List rows request only status. Casting stops after about three seconds without a viewer. The model receives no video. People viewing a live preview can see page content.
- After five minutes without use a browser closes, preserving its profile. Active reads and control leases prevent idle cleanup. A crash or stop can lose unsaved form state. Use **Reconnect** or **Start browser**, confirm the account and page, and check what already happened before repeating any action.
- Browser data lives in `browser-profiles/` under the service data directory. Each folder name derives from an organization and employee ID pair. This prevents paths supplied by imported IDs. Profile folders use owner-only permissions on POSIX and inherit filesystem protection on Windows. They are separate from ordinary workspace records and exports. They may contain sensitive site data. Protect the OS account and use disk encryption. Do not share or copy profiles. To retire them, revoke site sessions, stop the service and remove only the corresponding managed profile directory. Stopping a browser alone keeps its data.

## Compatibility and limits

The [inspected Hermes v0.17.0 browser implementation](https://github.com/NousResearch/hermes-agent/blob/9259d1e5dacbaae8f6692d9e910c190e64f234a9/tools/browser_tool.py) accepts `BROWSER_CDP_URL` and `browser.cdp_url`. The [current Hermes browser documentation](https://hermesagent.com/docs/user-guide/features/browser) describes browser connections and a broader execution surface. A general CDP connection or model-written browser code would allow actions outside the approved document. This build provides Hermes with a structured research proposal and **does not connect its general browser tools to the managed profile**. Do not set a personal browser endpoint or use `/browser connect` for this workflow.

The local viewer has no cloud desktop or AWS session transport. AWS documents a [BrowserLiveView and DCV integration](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/browser-dcv-integration.html) and [automation stream updates](https://docs.aws.amazon.com/bedrock-agentcore/latest/APIReference/API_UpdateBrowserStream.html). See [AWS setup and limitations](aws.md). Full desktop options such as [noVNC](https://github.com/novnc/noVNC) or [Kasm Workspaces](https://docs.kasm.com/docs/tutorials/install/single-server-install) require separate infrastructure, isolated workloads and authenticated display access. This build installs none of those components.

## Verification

With project dependencies and Chrome installed, run the opt-in checks from the repository root.

```sh
RUNORGS_TEST_CHROME=1 npx vitest run --no-file-parallelism electron/runtime/browser.test.ts electron/runtime/browserViewer.test.ts
RUNORGS_TEST_CHROME=1 RUNORGS_TEST_HEADED=1 npx vitest run electron/runtime/browser.test.ts
```

The tests use temporary profiles and a loopback fixture. The viewer test connects the production React panel directly to a real browser manager through a test transport. These checks exercise frames, input, isolation, storage continuity, interruption and cleanup. They do not establish compatibility with an external website, a particular authentication flow or end-to-end cloud execution.
