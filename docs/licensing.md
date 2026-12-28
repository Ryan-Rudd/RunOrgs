# Using RunOrgs commercially

[Project home](../README.md) · [Apache License 2.0](../LICENSE) · [Third-party notices](../THIRD_PARTY_NOTICES.txt)

RunOrgs contributors make the original project code and documentation available under **Apache-2.0**. Third-party materials retain their own terms. This is a practical guide to the repository. The [full license](../LICENSE) controls.

## Can I sell a hosted version?

Yes. Both the maintainers and other developers can run the code commercially, modify it and charge for hosting. Apache 2.0 does not reserve hosting to the original authors or require publication of private changes solely because users access a service over a network. A company can keep independently developed service code private.

A future [RunOrgs Cloud](cloud.md) subscription could pay for compute, storage, operations and support. Access to a managed service would be governed by its own terms. No subscription is needed to use this repository, and a source license does not provide compute credits, model keys or access to an operator’s infrastructure.

## What if I distribute a fork or app?

If you provide copies to others, including compiled desktop clients, review section 4. In particular, you should do all of the following as applicable.

1. Give recipients a copy of the Apache License 2.0.
2. Mark modified files with prominent notices describing that you changed them.
3. Retain applicable copyright, patent, trademark and attribution notices in distributed source. If the upstream work contains a NOTICE file, preserve the applicable attributions in an allowed location.
4. Review the licenses of bundled dependencies and assets. Preserve the applicable third-party notices and runtime license files with the distribution.

Run `npm run notices` after dependency changes. Check that `LICENSE` and `THIRD_PARTY_NOTICES.txt` appear in the packaged resources and that runtime license files accompany the build. Inspect new bundled libraries, fonts and marks manually. The inventory includes production packages even when the bundler omits them.

## Names, contributions and patents

Section 6 provides limited use of names to describe origin and reproduce notices. Choose a distinct identity for your own service and avoid suggesting that a fork is an official RunOrgs offering. Provider marks identify the corresponding services. Check each provider’s brand guidance before using a mark in your own marketing.

Contributors keep their copyright. Read [how contributions are licensed](../CONTRIBUTING.md#contribution-terms). Section 3 grants a license to certain patent claims covered by contributions and defines when that patent license terminates. Sections 7 and 8 address warranty and liability.

For commercial distribution, get legal advice on the actual components, branding and contracts you plan to use. See the [Apache Software Foundation’s license text](https://www.apache.org/licenses/LICENSE-2.0) and the [Open Source Initiative’s commercial use FAQ](https://opensource.org/faq#commercial).

## Optional execution software

The desktop ships the RunOrgs adapter. Hermes, browser binaries, AWS CLI, model servers and model weights are separate installations. No model weights, Python virtual environment or cloud credentials are part of the desktop bundle.

- [Hermes Agent at the tested commit](https://github.com/NousResearch/hermes-agent/blob/9259d1e5dacbaae8f6692d9e910c190e64f234a9/LICENSE) is copyright 2025 Nous Research and carries the MIT license. Preserve the upstream license and copyright notice with distributed copies. The optional Hermes container stage retains the checkout and license.
- The [ACP Python SDK](https://github.com/agentclientprotocol/python-sdk), Python environment, Git, uv, operating system and optional container dependencies have their own terms. The desktop notice inventory covers the JavaScript application. Before distributing a built image, inventory the exact image and its Python and OS dependencies and include required notices.
- RunOrgs starts the user's installed Chrome or Chromium. No redistribution of Chrome is included. Check the terms of the browser, model weights, provider account, AWS services and any other component you independently distribute or operate.
