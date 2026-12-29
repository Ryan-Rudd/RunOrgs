# Report a security issue

Use [private vulnerability reporting on GitHub](https://github.com/Ryan-Rudd/RunOrgs/security/advisories/new). Keep sensitive details out of public issues and pull requests.

Include the commit or version, OS, component, steps using synthetic data, expected protection and observed result. For employee computers, specify the access mode, whether the employee was active and what happened after revocation. Omit credentials, real company data, browser profiles, databases, exports, private screenshots and raw diagnostics.

## Boundaries in this build

- RunOrgs is a single-owner desktop app. Use a trusted machine, local runtime and Docker engine. The app lock hides the workspace while existing work can continue.
- The offline example is separate from live work. Live assignments can start [Hermes](docs/hermes.md) and send authorized context to a local model. Employee directories do not contain a compromised host process.
- Use a dedicated, minimally privileged account for [website access](docs/linux.md#use-a-signed-in-website). Sign in privately. A site can make changes even when loading a page. Revoking a grant stops future use. It cannot undo actions already taken.
- Protect Docker volumes, exported files and backups independently. The app backup excludes Linux desktop volumes. Read [storage and recovery](docs/linux.md#operator-notes) before removing an employee computer.
