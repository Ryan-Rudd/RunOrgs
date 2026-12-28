# Choose a computer while hiring

In a live company, use **Employees → Appoint employee**. Describe the outcome and select **Prepare role**, or enter the job manually. The review includes the computer preference. The default is **Automatic**. You can appoint someone without opening any technical controls. The first assignment from a prepared role remains an unsent chat draft.

[Employee review](media/workstation-hiring.png) · [Expanded recommendation](media/workstation-recommendation.png)

Automatic uses the employee’s instructions, expected work and explicit requirements. A proposed computer describes what the worker should receive. Host discovery checks reported capacity and locally available image IDs. **Preview** means discovery could not verify the host. **Setup needs review** means the planner could not satisfy a requirement. You can still save an employee and resolve the issue before startup.

Select **View configuration** for the evidence, operating environment, planned software, CPU, memory, storage, network restrictions, startup behavior and alternatives. [How the planner works](workstation-planning.md) covers the selection rules and supported environments.

## State the requirements

Use **Software and access requirements** on the computer form or **Responsibilities** on an existing employee. Separate entries with commas. Enter names only and leave out credentials.

- **Required software** is mandatory. Use product names such as `LibreOffice Calc` and `Image Tools`. A product outside the supported catalog can block startup. Put optional suggestions in the role instructions.
- **File formats** can include `XLSX, PDF`. Check the application for any required product-specific features.
- **Required websites** accepts public hostnames such as `example.org`. Links with paths, query strings or credentials are rejected.
- **Required integrations** records connection needs for review. A requested tool, account or website never grants access. Check company rules and employee permissions separately.

During new company setup, expand a team member to review their computer. Onboarding can check the execution host before the company exists. Confirm company limits and required accounts after creating the company.

## Customize or reuse a setup

**Fast**, **Balanced** and **Powerful** prioritize different levels of resources. **Specialized** checks the requested software and environment against the available provider. **Customize** starts with the recommended values when available. In **Advanced settings**, choose the environment, select compatible applications and bundles, and review performance. CPU uses increments of half a core. Memory is in MiB. Storage is a monitored budget in GiB. Company limits, available images and host capacity still apply.

Startup is a separate decision. **On demand** is the default. **Always running** may consume host capacity between assignments. **No desktop** disables this employee’s computer. The independent browser remains subject to its own permissions.

Under **Company templates**, save the current selection with a descriptive name such as “Marketing workstation”. A saved template is a separate company record, even if you cancel the hire. It captures explicit preferences. Automatic values are evaluated for the next employee, while Custom can pin the selected environment, software and resource limits.

1. Select a version and choose **Apply template**. Inspect the copy before saving the employee.
2. To publish a revision, select the latest version, edit the settings and choose **Save as** with the next version number. Previous versions remain available.
3. To adopt a revision, apply it individually. A newer version never rewrites existing employee settings. Editing a copied setting detaches the version reference.

Templates keep offline restrictions or follow the receiving employee’s company policy and existing restrictions. They omit per-site exceptions, employee details, account connections, browser state, credentials and file contents. Shared folder references are limited to the company’s Shared folder and its immediate nonprivate subfolders. Check access in Files. Applying a template never grants or mounts a folder. If a selected folder disappears, review it and save a revised template. A company can store 128 versions in total.

## Change an existing computer

Open the employee and choose **Tools** to edit preferences. Saving preferences does not replace a provisioned environment. To apply a change to an existing computer, save work, review the backup, stop the computer and open its operating environment settings in **Computers**. Review the staged plan and confirm the change. Some changes require a restart or migration.

## Verification

The isolated [Electron exercise](../scripts/workstations-hiring.mjs) uses a disposable live company, a synthetic marketing brief and the real host discovery service. It requires a current development build, a reachable local Docker host and a compatible desktop image. Run `node scripts/workstations-hiring.mjs` after building. It writes two screenshots to `docs/media` and the synthetic appointment to `qa/workstations/hired-employee.json` for the dashboard exercise. This exercise does not start the guest or dispatch model work. Guest application launches require a separate runtime check.

To exercise explicit requirements, run `node scripts/workstations-hiring.mjs --requirements`. It records a distinct employee under `qa/workstations/hired-requirements.json`. Both variants passed against the local arm64 host with ten discovered images. After restart, the service reported the following plans.

| Hiring inputs                                                                          | Worker plan                                                                                                      |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Marketing brief, Automatic                                                             | Balanced with browser, Writer, Calc and Impress                                                                  |
| Same brief with required Image Tools and Calc, PDF and XLSX formats, a website and CRM | Balanced with Image Tools, Calc, browser, Writer, Impress and PDF viewer. HTTPS and CRM remained requested only. |

Both workers remained unprovisioned. After editing the saved preference to Fast, the service reported a pending change while retaining the original Balanced plan and revision. Neither exercise installed software or contacted the example website.

Run `npx vitest run src/workstations/WorkstationFields.test.tsx src/workstations/profileTemplates.test.ts src/people src/onboarding src/business/founder` to check form behavior, unsupported configurations, network restrictions, version isolation, sensitive-field exclusion and hiring regressions.
