# Website access and account sign-in

An employee’s Linux computer starts offline. Enable only the websites the job needs. These settings govern the guest, including Firefox and programs that use the supplied HTTPS proxy. The [separate research reader and host browser](browser-environments.md), model provider, connectors and owner integrations have their own controls.

## Choose the sites

Open **Computer settings → Network**. Select the company to set the upper limit for every employee. Select an individual to narrow it. Choosing **Inherit** removes the employee restriction. Disabling the employee’s browsing permission closes guest access. With no company rule, the computer stays offline except during a permitted interactive browser task or private sign-in. These sessions temporarily enable public HTTPS for the entire guest, including background apps and third-party assets. Employee navigation stays limited to the approved sites. Explicit restrictions still apply.

| Mode | What can connect |
| --- | --- |
| Offline | Local guest applications and files. No external website connections. |
| Approved websites only | Public HTTPS on listed hostnames. At least one entry is required. |
| Standard internet access | Public HTTPS on port 443, subject to blocked names and infrastructure restrictions. |
| Custom network policy | Start with public HTTPS, optionally restrict to approved hosts, then apply the block list. An empty approved list in this mode allows all otherwise eligible public sites. |

Use one hostname per line. For example, `example.org` approves the parent only and `*.example.org` approves its subdomains only. A blocked parent also blocks descendants. Enter international domains in ASCII form. URLs, IP literals, ports and embedded credentials are rejected. A sign-in page may need additional identity, asset or redirect hosts. Verify each one with the provider before expanding the list.

**Check a hostname against saved rules** performs a local match. The live connection also depends on DNS, the installed image and the website. Connection counts are per running relay and include background requests. An allowed connection means a TCP connection opened, not that a page loaded or a login succeeded. Firefox may show a generic proxy or connection error. Check the connection state and restrictions in Network. Clearing a permission closes current tunnels and cancels pending decisions. A cached page or downloaded file can remain visible offline.

## Connect an account privately

1. Start the intended employee’s graphical computer. Confirm the company and employee, then **Take control**.
2. Choose **Computer settings → Browser → Open Firefox in private input**. Verify the private indicator and website address before typing. You can also enter private input before focusing an already-open sign-in page.
3. Sign in with an authorized work account and complete MFA yourself. A local host can use a separately approved Vault login. If an existing connector already meets the need, use it instead. To decline, leave access disabled.
4. Verify the signed-in account in Firefox. Close sensitive views before explicitly returning control. A viewer disconnect leaves automation paused. Reclaim control to review the session before resuming it.

Private input pauses automation and restricts live frames and password entry to the controlling lease. It keeps the normal Firefox profile so supported sessions can persist. Each company and employee pair has its own home volume. Firefox stores its cookies, local storage, IndexedDB, bookmarks, preferences and downloads there. The app does not import a personal browser profile. Manage site data, downloads and additional profiles directly in Firefox. The desktop does not provide a verified list of signed-in accounts or an extension approval service.

Sessions expire according to the site. Sign out and revoke access at the provider to retire an account. Removing a Vault grant or changing the network policy cannot revoke an existing server session. Protect the volume, backups and execution host as sensitive data. Processes under the same guest account share access to that account’s files and display. Private input protects the RunOrgs viewer and automation boundary. Use trusted applications and avoid entering secrets on a compromised guest.

## Enforcement and limits

- Graphical v2 images use [Docker’s isolated network](https://docs.docker.com/engine/network/drivers/none/). The legacy computer and Alpine headless environment stay offline. No private service exception, arbitrary proxy configuration or direct network interface is available.
- A [loopback listener](../infra/computer/network.py) forwards HTTPS CONNECT over a dedicated Docker exec stream. Firefox uses [locked proxy settings](../infra/computer/workstation-policies.json). The container receives no Docker socket or host networking. Removing the browser settings cannot create a route.
- The [host relay](../electron/runtime/desktopNetwork.ts) treats that stream as untrusted. It checks the company and employee rules on every new destination, including redirected connections. It resolves absolute DNS names on the execution host and rejects the whole answer if any returned IPv4 or IPv6 address is private, special-purpose, local to an interface or on a directly attached subnet. [Address checks](../electron/runtime/desktopDestination.ts) conservatively exclude ranges in the IANA [IPv4](https://www.iana.org/assignments/iana-ipv4-special-registry/) and [IPv6](https://www.iana.org/assignments/iana-ipv6-special-registry/) registries and additional infrastructure addresses.
- The broker connects to one validated numeric address, preferring IPv4. The initial [TLS server name](https://www.rfc-editor.org/rfc/rfc6066.html#section-3) must match the approved CONNECT authority. The managed browser uses [Mozilla AutoConfig](https://support.mozilla.org/en-US/kb/customizing-firefox-using-autoconfig) to suppress the dummy encrypted hello extension that otherwise triggers the same denial as a hidden identity. Firefox checks the site certificate. The relay does not terminate TLS, install a CA or log URLs, headers, cookies or page contents. Its diagnostics expose aggregate counts and generic reasons.
- This is a connection boundary. It cannot inspect encrypted paths, individual uploads or downloads, or what an allowed shared service does internally. Standard access can send data to public services. Prefer narrowly approved hosts for sensitive work. HTTP, arbitrary TCP ports, UDP, QUIC, encrypted client hellos and private network destinations are unsupported. Use an independently isolated execution host when a stronger boundary is required.

## Reproduce the checks

Run from the repository root with dependencies installed. The desktop checks require a local Docker engine and prebuilt images. They create and remove dedicated disposable resources. The public website check is for a manual demonstration only. Example Domain is a documentation site with no uptime guarantee. Keep it out of monitoring and routine CI.

| Check | Coverage |
| --- | --- |
| `npx vitest run electron/runtime/desktopNetwork.test.ts` | Synthetic DNS and socket tests cover intersecting rules, invalid names, IPv4 and IPv6 exclusions, mixed answers, rebinding, TLS identity, stale decisions, malformed frames and revocation. |
| `node scripts/computer-network.mjs` | Test 7 uses the graphical v2 image. It opens the public Example Domain in Firefox, checks the isolated interfaces, changes rules while running, rejects prohibited targets locally and requests the same read-only page from a guest HTTPS client. The public page screenshot is written to `qa/workstation-website.jpg`. |
| `node scripts/computer-private.mjs` | Test 8 starts an isolated daemon and real Firefox guests. A local sign-in fixture accepts a generated password. Its replacement accepts only a valid persistent cookie. This also checks local storage, IndexedDB, a second employee, private frames, lease expiry and absence of generated secrets in daemon output, snapshots and persisted service data. No live account is used. |

### Local results

All seven synthetic tests passed. Both desktop checks passed on the graphical `runorgs-computer:runorgs-v2` image.

- **Test 7** ran against image ID `sha256:49d7ed826bbcc107c7e0d80a357a224f29cd61c0a5d198f68ec78595b3ab8236`. Loopback was the only active interface. Firefox failed offline and loaded Example Domain under an approved rule. An employee block stopped a hard refresh. Switching to a standard company policy with an employee allowlist restored browsing in the same window. A fresh guest rejected infrastructure destinations and nonstandard ports, completed a certificate-verified HTTPS request under standard policy and returned offline with zero active connections.
- **Test 8** used the actual daemon and dedicated Firefox profiles inside independent employee homes. The first profile restored its cookie and both site storage mechanisms after closing Firefox and replacing the container. The second employee was anonymous with empty site storage at the same origin. Unleased viewers, stale inputs and an expired lease were denied. Generated password, cookie and lease values were absent from checked service artifacts. With Firefox closed, the daemon also applied company and employee network changes to an awake desktop.

These checks do not establish compatibility with an external identity provider, an MFA flow, or a live IPv6-only service. The IPv6 checks covered address policy and resolver fixtures.
