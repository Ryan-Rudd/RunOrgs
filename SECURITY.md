# Reporting a security problem

[Report a vulnerability privately on GitHub](https://github.com/Ryan-Rudd/RunOrgs/security/advisories/new). Choose **Report a vulnerability** from the repository's Security tab if you need to navigate there. Please keep the details out of public issues, pull requests and screenshots.

Tell us which commit or version you tested, the operating system, whether you used Electron or the browser preview, and what a user would have to do to trigger the issue. Describe the expected protection and what you observed. Use a new demo profile with invented data. Never include credentials, customer records, an exported workspace, a database, a real provider response or an unredacted diagnostic log.

During the preview, fixes target the latest code on `main`. There is no automatic updater. Check the repository for fixes and [back up your data](electron/README.md#local-storage-and-migrations) before rebuilding. We can coordinate a fix and disclosure with you in the private report.

## Where data goes

- Company data, attachments and recordings live in readable local storage. Exports are readable too. A workspace lock hides the interface. Use OS account controls and disk encryption to protect the files.
- Desktop provider checks contact the selected endpoint with the credentials you supply. Only test endpoints you trust. Enter credentials in the dedicated desktop fields and keep them out of chats, documents and environment files.
- The demo records approvals locally. Mail, payments, external computer sessions and employee inference are simulated. Unexpected transmission of company data, access across company boundaries or a bypass of a native permission check are all appropriate reasons to report privately.

See [native boundaries and credentials](electron/README.md) for implementation details.
