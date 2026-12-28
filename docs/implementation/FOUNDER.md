# Founder planning, hiring and Business Kits

## Starting a live company

On desktop, choose **Get started**, enter a name and describe the business. **Create business** prepares a supervised team and a starting plan. Spending starts off. If Hermes needs setup, you can choose **Download and install** or **Create and connect later**.

For a guided interview, select **More options**, then **Start a new business** or **Connect an existing business**. The latter sets the stage to Established and offers an owner-controlled import through Integrations after setup. It does not connect an account. **Build your own organization** retains the manual workflow. Browser demos stay simulated.

The short interview extracts candidate buyer, market, explicit currency amounts and hours from ordinary descriptions using local rules. Review the suggestions, correct any misread amounts, or leave unknowns open. **Use your judgment** continues without requiring unsupported estimates. The interview combines the owner's brief with a matching checklist, or a general checklist when none fits. It does not run a research model, estimate market size, validate demand, issue licenses or register a legal business.

Review the proposed kit, team, service configuration and access rules before creating the company. Editing a team is possible before committing. The proposed CEO, research analyst and delivery specialist operate on demand. The app creates real workspace records, reporting relationships, private conversations, folders, a strategic objective, four linked milestones and draft assignments. It leaves customer records empty. No provider call, spending, computer boot, account connection or outreach is triggered by the plan. Configuring a provider separately can check its availability. Browser and desktop access require the applicable provider, company settings and permissions. Explicitly enabling a desktop allows eligible work to request one.

In **Business → Founder**, select **Review assignment** to inspect and edit the proposed work. Only the usual assignment submission sends work to the runtime. Submitting again creates another task. The assignment can include the owner's planning constraints, so leave private material out of the interview. Model requests can consume provider quota. The planning capital and operating budget grant no spending authority.

The operating plan supports changing phase order and starting multiple milestones. Its links use real company objective IDs. The opportunity assessment is a set of questions for investigation. Separate public research, negative evidence, commercial commitments, and revenue. Under **Assumptions and validation**, link the exact version of an approved company fact, observation or result with a verified source and summary. A positive link requires an additional owner decision for full support. Opposing evidence changes the displayed status. A changed, revoked or expired reference is outdated. Linking evidence cannot by itself establish relevance, so check the source against the claim. A pilot experiment proposal enters Intelligence as a pending plan and never contacts customers.

## Appointing an employee

In a live company, open **Appoint employee**, describe a result or enter a profession, then select **Prepare role**. The local role builder proposes a reporting relationship, methods, relevant expertise, quality checks, recurring review duties, tools and a first assignment. Matching is heuristic. Verify role-specific requirements and any regulated decisions with a qualified human. The generated work plan requests research of current standards, which requires subsequent owner submission and source access. Tools are suggestions. They do not install software, schedule jobs or unlock accounts. Review the avatar and all fields before appointment, or use **Advanced configuration** for runtime, desktop and policy options. The first assignment is an editable draft in the new private conversation.

## Local package lifecycle

Use **Business → Founder → Business kits** to review any of twelve built-in manifests, export a public manifest, or choose a local JSON manifest up to 64 KiB. Kits are declarative reference packages for role planning, procedures, skills, applications, connections, desktop requirements and business-specific review criteria. An installed role can seed a separate hiring review. There is no automatic execution, provisioning, remote catalog, payment processing or application installation. Exports serialize only a manifest. Do not put credentials, contacts, internal knowledge or confidential content in any imported package.

The package contract in `src/business/founder/schema.ts` rejects unexpected properties, unbounded components, invalid release numbers and several credential and markup patterns. Content filtering cannot establish that user-written text is public. The author, source and license are unverified metadata on imports. The integrity field is the SHA-256 digest of UTF-8 JSON for the normalized manifest without its integrity field, generated by `seal()`. It detects changed bytes after normalization, not publisher identity. Only numeric major.minor.patch releases are supported. Dependencies pin exact installed versions. Installation checks declared component counts, host compatibility, dependency cycles and incompatible changes to dependencies in use. Updates require a higher version and matching source, author and type. Owners can review and restore one prior version. References cannot be removed while another package requires them. Removing or rolling back a package never removes separately appointed staff or alters company permissions.

## Reproduce

```sh
./node_modules/.bin/vitest run src/business/founder src/onboarding src/people
```

The tests cover founder input extraction, organization creation and strict workspace validation, an editable first assignment, draft-only hiring, contradictory evidence, all twelve catalog entries, rejected imports and dependency-safe rollback. Renderer tests use a stubbed desktop bridge. They verify local behavior, not market demand or runtime execution.
